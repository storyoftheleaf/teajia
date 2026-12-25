/**
 * make_invoice: one plain request in, a working pay link out.
 *
 * Making Max's invoice by hand (TJB-00008, 2026-11-29) took eleven tool calls
 * across five areas: find the tea in Curate because it was still on a
 * shipment, read its quote and work the price out (leaf x3, freight at cost,
 * at today's rate), accept the arrival, set the new product live but private,
 * add the cups and the teapot, make the customer, write the invoice without
 * moving the box that sat outside counted stock, take the sold grams out, and
 * read back the pay link. Adrian wants any agent (Grok, Duet, Hermes) to do
 * that from one sentence.
 *
 * So this tool does the reading and the arithmetic itself and shows the whole
 * plan in one preview: who the customer is, which record each line is, where
 * its price comes from, what happens to stock, and which steps will run. A
 * line it cannot settle comes back as a question with the candidates, and no
 * confirmation token is issued until every line is settled.
 *
 * On confirm it does NOT write anything of its own. Each step is the existing
 * tool, called through the same dispatcher an agent's call goes through, so
 * each step keeps its own scope check, its own preview and confirm, and its
 * own line in list_agent_changes (create_customer, curate_approve_arrival,
 * curate_promote_tea, set_archive_status, draft_invoice). The one exception is
 * taking sold stock out, which goes through the shop's one stock path
 * (applyStockMovement, as a sale against the invoice), because remove_stock
 * counts grams only and cannot say "sale".
 *
 * Prices come from the shop's own rule: the shelf price when the tea has one
 * (shelfPricesFor), else the Curate quote run through the same addPricingFields
 * the shelf uses, so a quoted tea is priced exactly as it will be once its cost
 * is recorded.
 */
import { lookupRateToUsd, accountFreightDefaults, addPricingFields, shelfPricesFor } from '../productPricing';
import { agentName, str } from './curateIntake';
import { payLinkGap } from './paymentDetails';
import type { ToolAuth, ToolEnv, ToolHandler, ToolModule } from './registry';
import { consumeTicket, INVALID_TICKET, issueTicket, previewEnvelope } from './tickets';

type Row = Record<string, any>;
type Unit = 'g' | 'unit';

interface Prep { tool: 'curate_approve_arrival' | 'curate_promote_tea'; id: string; adds?: number }
interface PlannedLine {
  asked: string;
  label: string;
  unit: Unit;
  quantity: number;
  unit_price_usd: number;
  price_from: string;
  line_total_usd: number;
  from_stock: boolean;
  product_id: string | null;
  curate_tea_id: string | null;
  custom_name: string | null;
  prepare: Prep | null;
  make_live: boolean;
  stock_before: number | null;
  stock_after: number | null;
}
interface PlannedCustomer { action: 'use' | 'create'; id: string | null; name: string; whatsapp: string | null; email: string | null }
interface Plan { customer: PlannedCustomer; lines: PlannedLine[]; total_usd: number; display_currency: string; notes: string | null }
interface Question { line?: number; about: string; ask: string; candidates?: unknown[] }

type MakeInvoiceTicket = { kind: 'invoices:make'; accountId: string; userId: string; plan: string; agent: string };

const money = (n: number) => Math.round(n * 100) / 100;
const CODE = /^v\d+t\d+$/i;

function calls(env: ToolEnv) {
  if (!env.toolCalls) throw new Error('Tool calls are unavailable here');
  return env.toolCalls;
}

/** A preview then its confirm, through the ordinary dispatcher. */
async function confirmStep(env: ToolEnv, name: string, args: Row): Promise<Row> {
  const preview = await calls(env).call(name, args);
  if (!preview?.confirmation_token) return { error: preview?.error ?? 'no_preview', step: name, detail: preview };
  const done = await calls(env).call(name, { ...args, confirm: preview.confirmation_token });
  if (done?.error || done?.committed === false) return { error: done.error ?? 'not_committed', step: name, detail: done };
  return done;
}

async function product(env: ToolEnv, auth: ToolAuth, id: string) {
  return env.DB.prepare('SELECT * FROM products WHERE id = ? AND account_id = ?').bind(id, auth.accountId).first<Row>();
}
async function curateTea(env: ToolEnv, auth: ToolAuth, id: string) {
  return env.DB.prepare('SELECT * FROM tea_compass_entries WHERE id = ? AND account_id = ?').bind(id, auth.accountId).first<Row>();
}
async function productForTea(env: ToolEnv, auth: ToolAuth, tea: Row) {
  return env.DB.prepare('SELECT * FROM products WHERE account_id = ? AND (id = ? OR source_compass_entry_id = ?) ORDER BY (id = ?) DESC LIMIT 1')
    .bind(auth.accountId, tea.draft_product_id ?? null, tea.id, tea.draft_product_id ?? null).first<Row>();
}
async function pendingArrival(env: ToolEnv, auth: ToolAuth, teaId: string | null, productId: string | null) {
  return env.DB.prepare(
    `SELECT * FROM curate_receipt_proposals WHERE account_id = ? AND status = 'pending'
       AND ((? IS NOT NULL AND compass_entry_id = ?) OR (? IS NOT NULL AND product_id = ?))
     ORDER BY created_at DESC LIMIT 1`,
  ).bind(auth.accountId, teaId, teaId, productId, productId).first<Row>();
}

const unitOf = (p: Row | null, tea: Row | null): Unit =>
  (p ? p.type === 'Teaware' : tea?.category === 'teaware') ? 'unit' : 'g';
const stockOf = (p: Row | null, unit: Unit) => p ? Number((unit === 'unit' ? p.quantity_units : p.stock_grams) ?? 0) : 0;
const nameOf = (p: Row | null, tea: Row | null) =>
  String(p?.given_name || p?.product_name || tea?.shop_name || tea?.name || tea?.given_name || 'Unnamed');

/** The shop's price for a quoted tea: the shelf rule, fed the quote as if it were the cost. */
function quotedPrice(tea: Row, p: Row | null, rates: Map<string, number>, freight: Awaited<ReturnType<typeof accountFreightDefaults>>) {
  const amount = Number(tea.price_amount);
  const per = Number(tea.price_per_unit_grams);
  if (!(amount > 0) || !(per > 0) || !tea.price_currency) return null;
  if (!lookupRateToUsd(rates, tea.price_currency)) return null;
  const priced = addPricingFields({
    ...(p ?? { type: tea.type ?? 'Tea' }), fixed_retail_price_usd: null,
    cost_amount: amount, cost_currency: tea.price_currency, quantity_purchased: per,
  }, rates, freight);
  const value = priced.retail_price_per_gram_usd;
  return typeof value === 'number' && Number.isFinite(value) && value > 0
    ? { price: value, from: `Curate quote ${amount} ${tea.price_currency} per ${per} g: leaf x3, freight added at cost, today's rate` }
    : null;
}

async function findRecord(env: ToolEnv, query: string): Promise<{ productId?: string; teaId?: string; question?: Omit<Question, 'line'> }> {
  if (!CODE.test(query)) {
    const found = await calls(env).call('search_tea', { query, limit: 5 });
    const matches: Row[] = found?.matches ?? [];
    if (matches.length && !found.ambiguous && Number(matches[0].match_score) >= 0.6) return { productId: String(matches[0].id) };
    if (matches.length && found.ambiguous) {
      return { question: { about: query, ask: 'Several shop records match. Send product_id for the one meant.',
        candidates: matches.map(m => ({ product_id: m.id, name: m.display_name ?? m.product_name, stock_grams: m.stock_grams, quantity_units: m.quantity_units, status: m.status })) } };
    }
  }
  const curate = await calls(env).call('curate_find', { query, limit: 5 });
  const teas: Row[] = curate?.teas ?? [];
  const exact = teas.filter(t => String(t.code).toLowerCase() === query.toLowerCase()
    || String(t.name ?? '').toLowerCase() === query.toLowerCase());
  const pick = exact.length === 1 ? exact[0] : teas.length === 1 ? teas[0] : null;
  if (pick) return { teaId: String(pick.id) };
  if (teas.length) {
    return { question: { about: query, ask: 'Several Curate teas match. Send curate_tea_id for the one meant.',
      candidates: teas.map(t => ({ curate_tea_id: t.id, code: t.code, name: t.name, vendor: t.vendor, price: t.price })) } };
  }
  return { question: { about: query, ask: 'Nothing in the shop or in Curate matches. Check the name, or for a piece with no stock record send name, pieces and unit_price_usd.' } };
}

async function planLine(env: ToolEnv, auth: ToolAuth, raw: Row, index: number,
  rates: Map<string, number>, freight: Awaited<ReturnType<typeof accountFreightDefaults>>): Promise<PlannedLine | Question> {
  const asked = str(raw?.tea, 200) ?? str(raw?.name, 200) ?? str(raw?.product_id, 100) ?? str(raw?.curate_tea_id, 100) ?? `line ${index + 1}`;
  const grams = raw?.grams; const pieces = raw?.pieces;
  const hasGrams = typeof grams === 'number' && Number.isFinite(grams) && grams > 0;
  const hasPieces = typeof pieces === 'number' && Number.isInteger(pieces) && pieces > 0;
  if (hasGrams === hasPieces) return { line: index, about: asked, ask: 'Give either grams (tea) or whole pieces (teaware), not both or neither.' };
  const given = raw?.unit_price_usd;
  if (given != null && (typeof given !== 'number' || !Number.isFinite(given) || given < 0)) {
    return { line: index, about: asked, ask: 'unit_price_usd must be a number, 0 for a free line.' };
  }
  const fromStock = raw?.from_stock !== false;
  // Curate records are read straight from the table here, so the key must be allowed to read Curate.
  const curateOk = calls(env).can('curate_get_tea');
  const noCurate = { line: index, about: asked, ask: 'This connection may not read Curate, so it cannot use a Curate tea or arrival. Send product_id for a shop record, or make a key with Curate access.' };

  let p: Row | null = null; let tea: Row | null = null; let arrival: Row | null = null;
  const productId = str(raw?.product_id, 100); const teaId = str(raw?.curate_tea_id, 100); const arrivalId = str(raw?.arrival_id, 100);
  if (productId) {
    p = await product(env, auth, productId);
    if (!p) return { line: index, about: asked, ask: 'No product with that id in this shop.' };
  } else if (arrivalId) {
    if (!curateOk) return noCurate;
    arrival = await env.DB.prepare("SELECT * FROM curate_receipt_proposals WHERE id = ? AND account_id = ? AND status = 'pending'").bind(arrivalId, auth.accountId).first<Row>();
    if (!arrival) return { line: index, about: asked, ask: 'No pending arrival with that id.' };
    if (arrival.product_id) p = await product(env, auth, String(arrival.product_id));
    if (arrival.compass_entry_id) tea = await curateTea(env, auth, String(arrival.compass_entry_id));
  } else if (teaId) {
    if (!curateOk) return noCurate;
    tea = await curateTea(env, auth, teaId);
    if (!tea) return { line: index, about: asked, ask: 'No Curate tea with that id in this shop.' };
  } else if (str(raw?.tea, 200)) {
    const found = await findRecord(env, String(raw.tea).trim());
    if (found.question) {
      // A piece that is in no record at all is still sellable as a line of its own.
      if (hasPieces && given != null && !found.question.candidates) {
        return customLine(asked, String(raw.tea).trim(), pieces, given);
      }
      return { line: index, ...found.question };
    }
    if (found.productId) p = await product(env, auth, found.productId);
    if (found.teaId) tea = await curateTea(env, auth, found.teaId);
  } else if (str(raw?.name, 200)) {
    if (!hasPieces || given == null) return { line: index, about: asked, ask: 'A line with no stock record needs pieces and unit_price_usd.' };
    return customLine(asked, String(raw.name).trim(), pieces, given);
  } else {
    return { line: index, about: asked, ask: 'Say which tea or piece: tea (a name or code), product_id, curate_tea_id, or name for a piece with no record.' };
  }

  if (!p && tea) p = await productForTea(env, auth, tea);
  if (!tea && curateOk && p?.source_compass_entry_id) tea = await curateTea(env, auth, String(p.source_compass_entry_id));
  const unit = unitOf(p, tea);
  if (unit === 'unit' && !hasPieces) return { line: index, about: asked, ask: 'This is teaware: give whole pieces, not grams.' };
  if (unit === 'g' && !hasGrams) return { line: index, about: asked, ask: 'This is tea: give grams, not pieces.' };
  const quantity = unit === 'g' ? grams : pieces;
  if (p?.status === 'Archived') return { line: index, about: asked, ask: `${nameOf(p, tea)} is archived. Bring it back first, or choose another record.`, candidates: [{ product_id: p.id }] };

  // Stock: what is on hand, and an arrival that is on its way when that is short.
  const before = p ? stockOf(p, unit) : 0;
  let prepare: Prep | null = null;
  if (!arrival && curateOk && fromStock && before < quantity) arrival = await pendingArrival(env, auth, tea?.id ?? null, p?.id ?? null);
  if (arrival && fromStock) {
    const arrivalUnit: Unit = arrival.unit === 'unit' ? 'unit' : 'g';
    if (arrivalUnit !== unit) return { line: index, about: asked, ask: 'The arrival on its way is in a different unit from this line.' };
    prepare = { tool: 'curate_approve_arrival', id: String(arrival.id), adds: Number(arrival.quantity) };
  } else if (!p && tea) {
    prepare = { tool: 'curate_promote_tea', id: String(tea.id) };
  }
  const onHand = before + (prepare?.adds ?? 0);
  if (fromStock && onHand < quantity) {
    return { line: index, about: asked,
      ask: `Only ${onHand} ${unit === 'g' ? 'g' : 'pieces'} of ${nameOf(p, tea)} in stock and nothing on its way. Record the arrival first, or send from_stock: false if this went from outside counted stock.`,
      candidates: [{ product_id: p?.id ?? null, curate_tea_id: tea?.id ?? null, in_stock: before }] };
  }

  // Price: what the person said, else the shelf, else the Curate quote.
  let unitPrice: number | null = null; let priceFrom = '';
  if (given != null) { unitPrice = given; priceFrom = 'given in the request'; }
  if (unitPrice == null && p) {
    const shelf = (await shelfPricesFor(env, auth.accountId, [String(p.id)])).get(String(p.id));
    if (shelf != null && shelf > 0) { unitPrice = shelf; priceFrom = unit === 'g' ? 'shelf price' : 'shelf price per piece'; }
  }
  if (unitPrice == null && tea && unit === 'g') {
    const q = quotedPrice(tea, p, rates, freight);
    if (q) { unitPrice = q.price; priceFrom = q.from; }
  }
  if (unitPrice == null) {
    return { line: index, about: asked, ask: `No price on record for ${nameOf(p, tea)}. Send unit_price_usd (${unit === 'g' ? 'per gram' : 'per piece'}).`,
      candidates: [{ product_id: p?.id ?? null, curate_tea_id: tea?.id ?? null }] };
  }

  return {
    asked, label: nameOf(p, tea), unit, quantity, unit_price_usd: unitPrice, price_from: priceFrom,
    line_total_usd: money(quantity * unitPrice), from_stock: fromStock,
    product_id: p ? String(p.id) : null, curate_tea_id: tea ? String(tea.id) : null, custom_name: null,
    prepare, make_live: !p || p.status !== 'Active',
    stock_before: p || prepare ? before : null,
    stock_after: p || prepare ? onHand - (fromStock ? quantity : 0) : null,
  };
}

function customLine(asked: string, name: string, pieces: number, price: number): PlannedLine {
  return {
    asked, label: name, unit: 'unit', quantity: pieces, unit_price_usd: price, price_from: 'given in the request',
    line_total_usd: money(pieces * price), from_stock: false, product_id: null, curate_tea_id: null,
    custom_name: name, prepare: null, make_live: false, stock_before: null, stock_after: null,
  };
}

async function planCustomer(env: ToolEnv, auth: ToolAuth, raw: Row): Promise<PlannedCustomer | Question> {
  const name = str(raw?.name, 200);
  const whatsapp = str(raw?.whatsapp, 40); const email = str(raw?.email, 200);
  const id = str(raw?.customer_id, 100);
  if (id) {
    const row = await env.DB.prepare('SELECT id, name, whatsapp, email FROM customers WHERE id = ? AND account_id = ?').bind(id, auth.accountId).first<Row>();
    if (!row) return { about: 'customer', ask: 'No customer with that id in this shop.' };
    return { action: 'use', id: String(row.id), name: String(row.name), whatsapp: whatsapp ?? row.whatsapp ?? null, email: row.email ?? null };
  }
  if (!name) return { about: 'customer', ask: 'Say who the invoice is for: customer.name, or customer.customer_id.' };
  const found = await calls(env).call('find_customer', { query: name });
  const matches: Row[] = found?.matches ?? [];
  const exact = matches.filter(m => String(m.name ?? '').trim().toLowerCase() === name.toLowerCase());
  if (exact.length === 1) return { action: 'use', id: String(exact[0].id), name: String(exact[0].name), whatsapp: whatsapp ?? exact[0].whatsapp ?? null, email: exact[0].email ?? null };
  const close = exact.length > 1 ? exact : matches.filter(m => Number(m.match_score) >= 0.85);
  if (close.length && raw?.new_customer !== true) {
    return { about: 'customer', ask: `Customers close to "${name}" already exist. Send customer.customer_id for one of them, or customer.new_customer: true to add a new one.`,
      candidates: close.map(m => ({ customer_id: m.id, name: m.name, whatsapp: m.whatsapp, email: m.email })) };
  }
  return { action: 'create', id: null, name, whatsapp, email };
}

/** The pay methods the seller's pay link will offer, by label. Bank numbers never leave the profile. */
async function payMethods(env: ToolEnv, auth: ToolAuth): Promise<string[]> {
  const rows = await env.DB.prepare(
    `SELECT pm.label FROM payment_methods pm JOIN contributors c ON c.id = pm.contributor_id
      WHERE c.user_id = ? AND pm.is_published = 1 ORDER BY pm.position`,
  ).bind(auth.userId).all<Row>().catch(() => ({ results: [] as Row[] }));
  return (rows.results ?? []).map(r => String(r.label || 'Payment'));
}

const STEP_SCOPES: Record<string, string> = {
  create_customer: 'create_customer', curate_approve_arrival: 'curate_approve_arrival',
  curate_promote_tea: 'curate_promote_tea', set_archive_status: 'set_archive_status', draft_invoice: 'draft_invoice',
};

async function buildPlan(env: ToolEnv, auth: ToolAuth, args: Row): Promise<{ plan: Plan | null; questions: Question[]; steps: string[] }> {
  const rawLines = Array.isArray(args?.lines) ? args.lines : [];
  const questions: Question[] = [];
  if (!rawLines.length) questions.push({ about: 'lines', ask: 'Give at least one line.' });
  if (rawLines.length > 30) questions.push({ about: 'lines', ask: 'At most 30 lines on one invoice.' });
  const rateRows = await env.DB.prepare('SELECT currency, rate_to_usd FROM exchange_rates').all<Row>();
  const rates = new Map<string, number>((rateRows.results ?? []).map(r => [String(r.currency), Number(r.rate_to_usd)]));
  const freight = await accountFreightDefaults(env, auth.accountId, rates);

  const customer = await planCustomer(env, auth, args?.customer ?? {});
  if ('ask' in customer) questions.push(customer);
  const lines: PlannedLine[] = [];
  for (let i = 0; i < Math.min(rawLines.length, 30); i++) {
    const planned = await planLine(env, auth, rawLines[i] ?? {}, i, rates, freight);
    if ('ask' in planned) questions.push(planned); else lines.push(planned);
  }
  // Two lines drawing on one record must fit its stock together.
  const drawn = new Map<string, number>();
  for (const line of lines) if (line.from_stock && line.product_id) drawn.set(line.product_id, (drawn.get(line.product_id) ?? 0) + line.quantity);
  for (const line of lines) {
    if (line.product_id && line.from_stock && line.stock_after != null && (drawn.get(line.product_id) ?? 0) > line.stock_after + line.quantity) {
      questions.push({ about: line.label, ask: `Lines for ${line.label} together take more than is in stock.` });
    }
  }

  const steps: string[] = [];
  if (!('ask' in customer) && customer.action === 'create') steps.push('create_customer');
  for (const line of lines) {
    if (line.prepare) steps.push(line.prepare.tool);
    if (line.make_live) steps.push('set_archive_status');
  }
  steps.push('draft_invoice');
  const refused = [...new Set(steps)].filter(step => !calls(env).can(STEP_SCOPES[step] ?? step));
  if (refused.length) questions.push({ about: 'connection', ask: `This connection may not run ${refused.join(', ')}. Make a key with the scopes those tools need.` });
  if (questions.length || 'ask' in customer) return { plan: null, questions, steps };
  return {
    plan: {
      customer, lines,
      total_usd: money(lines.reduce((sum, line) => sum + line.quantity * line.unit_price_usd, 0)),
      display_currency: str(args?.display_currency, 10) ?? 'USD',
      notes: str(args?.notes, 2000),
    },
    questions, steps,
  };
}

function describe(plan: Plan, steps: string[], methods: string[], gap: string | null) {
  return {
    action: 'make_invoice',
    customer: plan.customer.action === 'create'
      ? { new_customer: plan.customer.name, whatsapp: plan.customer.whatsapp, email: plan.customer.email }
      : { existing_customer: plan.customer.name, customer_id: plan.customer.id },
    lines: plan.lines.map(line => ({
      item: line.label,
      quantity: line.unit === 'g' ? `${line.quantity} g` : `${line.quantity} piece${line.quantity === 1 ? '' : 's'}`,
      unit_price_usd: line.unit_price_usd, line_total_usd: line.line_total_usd, price_from: line.price_from,
      record: line.product_id ? { product_id: line.product_id } : line.curate_tea_id ? { curate_tea_id: line.curate_tea_id } : 'no stock record',
      first: line.prepare?.tool === 'curate_approve_arrival' ? `accept the arrival of ${line.prepare.adds} ${line.unit === 'g' ? 'g' : 'pieces'} into stock`
        : line.prepare?.tool === 'curate_promote_tea' ? 'link the Curate tea to the shop as a private record' : null,
      set_active_but_private: line.make_live,
      stock: line.stock_before == null ? 'no stock record'
        : line.from_stock ? `${line.stock_before} → ${line.stock_after}` : `left alone at ${line.stock_after}`,
    })),
    total_usd: plan.total_usd,
    display_currency: plan.display_currency,
    notes: plan.notes,
    pay_link_offers: gap ? null : methods,
    ...(gap ? { pay_link_missing: gap } : {}),
    steps,
    note: 'Read this to the seller. Confirming runs each step through its own tool and returns the pay link. Nothing is sent to the customer.',
  };
}

const makeInvoice: ToolHandler = async (env, auth, args) => {
  const confirm = str(args?.confirm, 100);
  const { plan, questions, steps } = await buildPlan(env, auth, args ?? {});
  if (!plan) return { ready: false, questions, note: 'Nothing was written. Answer these (ask the seller where needed) and call make_invoice again with the same request plus the answers.' };
  const methods = await payMethods(env, auth);

  if (!confirm) {
    const ticket: MakeInvoiceTicket = { kind: 'invoices:make', accountId: auth.accountId, userId: auth.userId, plan: JSON.stringify(plan), agent: agentName(args) };
    return previewEnvelope(describe(plan, steps, methods, await payLinkGap(env, auth.userId)), await issueTicket(env, ticket, auth.tokenId));
  }
  const ticket = await consumeTicket<MakeInvoiceTicket, 'invoices:make'>(env, confirm, 'invoices:make', auth);
  if (!ticket || ticket.userId !== auth.userId) return INVALID_TICKET;
  if (ticket.plan !== JSON.stringify(plan)) {
    return { error: 'stale_preview', message: 'Something changed since the preview (stock, a price, a record). Nothing was written. Preview again.' };
  }

  const agent = agentName(args);
  const done: string[] = [];
  let written: Row | null = null;
  const stopped = (failure: Row) => ({
    error: 'stopped_partway', failed_step: failure.step, detail: failure.detail ?? failure, done,
    ...(written ? { invoice_id: written.invoice_id, invoice_number: written.invoice_number, pay_url: written.pay_url ?? null } : {}),
    note: written
      ? 'The invoice is already written: do NOT call make_invoice again, it would write a second one. Take the remaining stock out with remove_stock, as listed in done.'
      : 'The steps listed in done went through and stay. Fix the failed step and call make_invoice again: it picks up from what is now in the shop.',
  });

  let customerId = plan.customer.id;
  if (plan.customer.action === 'create') {
    const made = await confirmStep(env, 'create_customer', { name: plan.customer.name, whatsapp: plan.customer.whatsapp ?? undefined, email: plan.customer.email ?? undefined });
    if (made.error) return stopped(made);
    customerId = String(made.customer?.id);
    done.push(`Added customer ${plan.customer.name}`);
  }

  const productIds: (string | null)[] = [];
  const prepared = new Map<string, string>();
  for (const line of plan.lines) {
    let productId = line.product_id;
    const preparedKey = line.prepare ? `${line.prepare.tool}:${line.prepare.id}` : '';
    if (line.prepare && prepared.has(preparedKey)) {
      // Two lines on one tea or arrival: it is accepted or linked once.
      productId = prepared.get(preparedKey) ?? productId;
    } else if (line.prepare) {
      const step = line.prepare.tool === 'curate_approve_arrival'
        ? await confirmStep(env, 'curate_approve_arrival', { arrival_id: line.prepare.id, agent })
        : await confirmStep(env, 'curate_promote_tea', { tea_id: line.prepare.id, agent });
      if (step.error) return stopped(step);
      productId = String(step.product_id ?? step.id ?? productId ?? '');
      if (!productId) return stopped({ step: line.prepare.tool, detail: 'no product id came back' });
      prepared.set(preparedKey, productId);
      done.push(line.prepare.tool === 'curate_approve_arrival' ? `Accepted ${line.prepare.adds} ${line.unit} of ${line.label} into stock` : `Linked ${line.label} to the shop`);
    }
    if (productId && line.make_live) {
      const p = await product(env, auth, productId);
      if (p && p.status !== 'Active') {
        const live = await confirmStep(env, 'set_archive_status', { product_id: productId, archived: false, reason: `On an invoice via make_invoice, ${agent}` });
        if (live.error) return stopped(live);
        done.push(`Set ${line.label} Active (still private)`);
      }
    }
    productIds.push(productId);
  }

  const invoice = await confirmStep(env, 'draft_invoice', {
    customer_name: plan.customer.name, ...(customerId ? { customer_id: customerId } : {}),
    ...(plan.customer.whatsapp ? { customer_whatsapp: plan.customer.whatsapp } : {}),
    display_currency: plan.display_currency, ...(plan.notes ? { notes: plan.notes } : {}), agent,
    lines: plan.lines.map((line, i) => line.custom_name
      ? { name: line.custom_name, pieces: line.quantity, price_per_piece_usd: line.unit_price_usd }
      : { product_id: productIds[i], grams: line.quantity, price_per_gram_usd: line.unit_price_usd }),
  });
  if (invoice.error) return stopped(invoice);
  written = invoice;
  done.push(`Wrote invoice ${invoice.invoice_number}`);

  // Take the sold stock out, as a sale against this invoice, for the lines that came from stock.
  const stock: Row[] = [];
  for (let i = 0; i < plan.lines.length; i++) {
    const line = plan.lines[i]; const productId = productIds[i];
    if (!productId) continue;
    const p = await product(env, auth, productId);
    const current = stockOf(p, line.unit);
    if (!line.from_stock) {
      // Marked in the stock history, so voiding the invoice does not add what never left (voidStockReturn.ts).
      await env.DB.prepare(
        `INSERT INTO stock_ledger (id, product_id, delta, balance_after, movement_unit, reason, source_invoice_id, source_invoice_number, user_email, note, account_id)
         VALUES (?, ?, 0, ?, ?, 'OUTSIDE_STOCK', ?, ?, ?, ?, ?)`
      ).bind(crypto.randomUUID(), productId, current, line.unit === 'unit' ? 'unit' : 'gram', invoice.invoice_id, invoice.invoice_number,
        auth.userEmail, `${line.quantity} ${line.unit} sold from outside counted stock`, auth.accountId).run();
      stock.push({ item: line.label, left_alone_at: current }); continue;
    }
    if (!env.stockMovements) return stopped({ step: 'take_stock', detail: 'stock path unavailable' });
    const moved = await env.stockMovements.apply({ accountId: auth.accountId, userId: auth.userId, email: auth.userEmail }, productId, {
      movement_type: 'sale', unit: line.unit, quantity: line.quantity, balance: null, expected_balance: current,
      idempotency_key: `make_invoice:${invoice.invoice_id}:${i}`, destination_product_id: null,
      note: `Sold to ${plan.customer.name} on ${invoice.invoice_number} via make_invoice, ${agent}`, batch_id: null,
      source_invoice_id: String(invoice.invoice_id), source_invoice_number: String(invoice.invoice_number), source_compass_entry_id: null,
    });
    if (moved.status >= 400) return stopped({ step: 'take_stock', detail: { item: line.label, ...(moved.value as Row) } });
    stock.push({ item: line.label, before: current, after: current - line.quantity, unit: line.unit });
    done.push(`Took ${line.quantity} ${line.unit} of ${line.label} out of stock`);
  }

  // Every tea on it has now left: out of stock above, or from outside counted stock as the seller said.
  // The invoice says so, so neither a payment nor a fulfil takes any of it out again.
  const outside = plan.lines.filter((line, i) => productIds[i] && !line.from_stock).map(line => `${line.quantity} ${line.unit} ${line.label}`).join(', ');
  if (productIds.some(Boolean)) {
    await env.DB.prepare(`UPDATE invoices SET inventory_deducted = 1${outside ? ", notes = trim(COALESCE(notes, '') || char(10) || ?)" : ''} WHERE id = ? AND account_id = ?`)
      .bind(...(outside ? [`Left from outside counted stock: ${outside}.`] : []), invoice.invoice_id, auth.accountId).run();
  }

  return {
    committed: true,
    invoice_id: invoice.invoice_id,
    invoice_number: invoice.invoice_number,
    customer: { id: customerId, name: plan.customer.name },
    total_usd: invoice.total_usd,
    pay_url: invoice.pay_url ?? null,
    ...(invoice.pay_url ? {} : { pay_url_missing: invoice.pay_url_missing ?? 'No pay link yet.' }),
    pay_link_offers: methods,
    stock,
    done,
    note: 'Give the seller the pay link. Nothing was sent to the customer.',
  };
};

const LINE_SCHEMA = {
  type: 'object',
  properties: {
    tea: { type: 'string', description: 'What the seller called it: a name, Chinese name or code (V33T1, Y562). The tool finds it in the shop, then in Curate, then on an incoming shipment.' },
    product_id: { type: 'string', description: 'Only to settle a question the preview asked.' },
    curate_tea_id: { type: 'string', description: 'Only to settle a question the preview asked.' },
    arrival_id: { type: 'string', description: 'A pending arrival to accept for this line.' },
    name: { type: 'string', description: 'For a piece with no record anywhere (a teapot sold once): its name, with pieces and unit_price_usd.' },
    grams: { type: 'number', description: 'For tea.' },
    pieces: { type: 'integer', description: 'For teaware, whole pieces.' },
    unit_price_usd: { type: 'number', description: 'Per gram for tea, per piece for teaware. Leave out to use the shelf price or the Curate quote. 0 is a free line.' },
    from_stock: { type: 'boolean', description: 'Default true: take it out of stock. false when it left from outside counted stock, or was already counted out.' },
  },
  additionalProperties: false,
};

export const invoiceRequestTools: ToolModule = {
  area: 'invoice-request',
  defs: [{
    name: 'make_invoice', scope: 'sales:write',
    description: 'Make a whole invoice from one plain request and return its pay link: "Max took 100 g of the Shuixian that is coming in, the 1993 box (not from stock), 6 cups at $12 and a $200 teapot". Give the customer and the lines as the seller said them. The tool finds each tea in the shop or in Curate (also teas still on a shipment), prices it by the shop rule (shelf price, else the Curate quote: leaf x3, freight added at cost, today\'s rate) unless a price is given, adds the customer if new, accepts an incoming arrival when stock is needed, and takes sold stock out unless from_stock is false. First call returns either questions (nothing written; answer them and call again) or a preview of the whole plan and a confirmation token. Read the preview to the seller and confirm only after they agree. Works for the signed-in seller\'s own shop and pay details. To correct an invoice already made, change it in place (change_invoice_line); never make a second one.',
    inputSchema: {
      type: 'object',
      properties: {
        customer: {
          type: 'object',
          properties: {
            name: { type: 'string' }, customer_id: { type: 'string' }, whatsapp: { type: 'string' }, email: { type: 'string' },
            new_customer: { type: 'boolean', description: 'Only when the preview asked: add a new customer although a similar one exists.' },
          },
          additionalProperties: false,
        },
        lines: { type: 'array', items: LINE_SCHEMA },
        display_currency: { type: 'string', description: 'Defaults to USD.' },
        notes: { type: 'string' },
        agent: { type: 'string', description: 'Your name, for the history.' },
        confirm: { type: 'string', description: 'The confirmation token from the preview, sent with the same request.' },
      },
      required: ['customer', 'lines'], additionalProperties: false,
    },
  }],
  handlers: { make_invoice: makeInvoice },
};
