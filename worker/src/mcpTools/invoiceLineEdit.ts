/**
 * Add, change and take off lines on an unpaid Draft invoice, for agents
 * (Adrian, 2026-12-06: "We need to build it out so it can shift and add
 * things", after Ivan's Liu Bao samples had to join an invoice already made).
 *
 * The app's line editor and set_invoice_discount refuse an invoice whose stock
 * has been taken, and make_invoice takes stock as it writes. So an invoice made
 * from a plain request could not be corrected at all, only voided and made
 * again. This tool edits it in place, so the pay link stays the same link:
 *
 *   - The new lines go through the shop's own line check (authorizeDraftLines,
 *     the one draft_invoice uses), are written in one batch guarded on the
 *     invoice still being the unpaid Draft the preview saw, and the change is
 *     written on the invoice's timeline in the app editor's own words
 *     (describeLineChange).
 *   - When the invoice's stock has been taken, each tea's difference moves
 *     through the one stock path (env.stockMovements): more grams are a sale,
 *     fewer are a return, each with its own idempotency key and this invoice
 *     as its source. When it has not been taken, stock is not touched.
 *   - A discount line is kept at its percent and worked out again.
 *
 * Only Draft: a Pending invoice holds stock per tea, which the app's editor
 * already handles.
 */
import { describeLineChange } from '../invoiceEdit';
import { discountLinePercent, isDiscountLine, writeInvoiceDiscount } from '../invoiceDiscount';
import { agentName, str } from './curateIntake';
import { authorizeDraftLines, readDraftLines, type DraftLine } from './priceLinks';
import type { ToolEnv, ToolHandler, ToolModule } from './registry';
import { consumeTicket, INVALID_TICKET, issueTicket, previewEnvelope } from './tickets';

type Row = Record<string, any>;
type EditTicket = {
  kind: 'invoice:edit_lines';
  accountId: string;
  userId: string;
  invoiceId: string;
  /** The line rows the preview saw, so a confirm after another edit is refused. */
  seen: string[];
  lines: DraftLine[];
  agent: string;
};

const money = (n: number) => Math.round(n * 100) / 100;

async function findInvoice(env: ToolEnv, accountId: string, args: any): Promise<Row | null> {
  const id = str(args?.invoice_id, 100);
  const number = str(args?.invoice_number, 100);
  if (!id && !number) return null;
  return env.DB.prepare(
    `SELECT id, invoice_number, status, payment_status, inventory_deducted, fulfillment_claim_token
       FROM invoices WHERE account_id = ? AND deleted_at IS NULL AND ${id ? 'id = ?' : 'invoice_number = ?'}`,
  ).bind(accountId, id ?? number).first<Row>();
}

async function refusal(env: ToolEnv, accountId: string, invoice: Row): Promise<string | null> {
  if (invoice.status !== 'Draft') return 'Only a Draft invoice. A Pending one is edited in Sales (Edit invoice).';
  if (invoice.payment_status === 'paid') return 'This invoice is paid.';
  if (invoice.fulfillment_claim_token) return 'This invoice is being edited or fulfilled elsewhere. Try again in a moment.';
  const paid = await env.DB.prepare(
    `SELECT COALESCE(SUM(amount_usd), 0) AS paid FROM invoice_payments WHERE invoice_id = ? AND account_id = ? AND status = 'confirmed'`,
  ).bind(invoice.id, accountId).first<Row>();
  return Number(paid?.paid) > 0 ? 'Money has been received on this invoice.' : null;
}

async function currentLines(env: ToolEnv, accountId: string, invoiceId: string): Promise<Row[]> {
  const rows = await env.DB.prepare(
    `SELECT li.id, li.product_id, li.custom_name, li.quantity, li.price_at_sale, li.quantity_unit,
            COALESCE(NULLIF(p.given_name, ''), p.product_name, li.custom_name) AS name
       FROM invoice_line_items li LEFT JOIN products p ON p.id = li.product_id AND p.account_id = ?
      WHERE li.invoice_id = ? AND (li.account_id = ? OR li.account_id IS NULL)
      ORDER BY li.rowid`,
  ).bind(accountId, invoiceId, accountId).all<Row>();
  return rows.results ?? [];
}

function asDraftLine(row: Row): DraftLine {
  return row.product_id
    ? { productId: String(row.product_id), grams: Number(row.quantity), pricePerGramUsd: Number(row.price_at_sale) }
    : { productId: null, customName: String(row.custom_name ?? 'Item'), grams: Number(row.quantity), pricePerGramUsd: Number(row.price_at_sale) };
}

/**
 * The lines after the edit: the invoice's own lines in their order with each
 * change and removal applied, then the added lines. Each change or removal
 * names its line by line_id, or by product_id (the first line of that tea).
 */
export function planLines(existing: Row[], args: any): { lines: DraftLine[] } | { error: string; note?: string; index?: number } {
  const teas = existing.filter(row => !isDiscountLine(row));
  const pick = (ref: Row | undefined, used: Set<string>) => {
    const lineId = str(ref?.line_id, 100);
    const productId = str(ref?.product_id, 100);
    return teas.find(row => !used.has(row.id) && (lineId ? row.id === lineId : !!productId && row.product_id === productId));
  };

  const removed = new Set<string>();
  const removals = Array.isArray(args?.remove) ? args.remove : [];
  for (let index = 0; index < removals.length; index++) {
    const ref = typeof removals[index] === 'string' ? { line_id: removals[index] } : removals[index];
    const row = pick(ref, removed);
    if (!row) return { error: 'line_not_found', note: 'Name each line by line_id or product_id.', index };
    removed.add(row.id);
  }

  const changed = new Map<string, DraftLine>();
  const changes = Array.isArray(args?.change) ? args.change : [];
  for (let index = 0; index < changes.length; index++) {
    const ref = changes[index] as Row;
    const row = pick(ref, new Set([...removed, ...changed.keys()]));
    if (!row) return { error: 'line_not_found', note: 'Name each line by line_id or product_id.', index };
    const line = asDraftLine(row);
    const amount = ref?.grams ?? ref?.pieces;
    if (amount !== undefined) {
      if (typeof amount !== 'number' || !Number.isFinite(amount) || amount <= 0) return { error: 'amount_must_be_positive', index };
      if (!line.productId && !Number.isInteger(amount)) return { error: 'pieces_must_be_whole', index };
      line.grams = amount;
    }
    const price = ref?.price_per_gram_usd ?? ref?.price_per_piece_usd;
    if (price !== undefined) {
      if (typeof price !== 'number' || !Number.isFinite(price) || price < 0) return { error: 'price_must_be_zero_or_more', index };
      line.pricePerGramUsd = price;
    }
    if (amount === undefined && price === undefined) return { error: 'nothing_to_change', note: 'Give grams (or pieces) and/or a price.', index };
    changed.set(row.id, line);
  }

  let added: DraftLine[] = [];
  if (Array.isArray(args?.add) && args.add.length) {
    const read = readDraftLines(args.add);
    if (!Array.isArray(read)) return { ...read, note: 'In add, each line is product_id, grams and price_per_gram_usd, or name, pieces and price_per_piece_usd.' };
    added = read;
  }

  if (!removed.size && !changed.size && !added.length) return { error: 'nothing_to_change', note: 'Give add, change or remove.' };
  const lines = [
    ...teas.filter(row => !removed.has(row.id)).map(row => changed.get(row.id) ?? asDraftLine(row)),
    ...added,
  ];
  if (!lines.length) return { error: 'invoice_would_be_empty', note: 'To cancel the whole invoice, use void_invoice.' };
  if (lines.length > 50) return { error: 'too_many_lines' };
  return { lines };
}

/** Each tea's change in amount, from the lines before to the lines after. Pieces with no stock record are left out. */
export function stockDifferences(before: DraftLine[], after: DraftLine[]): Map<string, number> {
  const sums = new Map<string, number>();
  for (const [lines, sign] of [[before, -1], [after, 1]] as const) {
    for (const line of lines) {
      if (!line.productId) continue;
      sums.set(line.productId, (sums.get(line.productId) ?? 0) + sign * line.grams);
    }
  }
  for (const [id, delta] of sums) {
    const rounded = Math.round(delta * 1000) / 1000;
    if (rounded === 0) sums.delete(id); else sums.set(id, rounded);
  }
  return sums;
}

async function productsFor(env: ToolEnv, accountId: string, ids: string[]): Promise<Map<string, Row>> {
  if (!ids.length) return new Map();
  const rows = await env.DB.prepare(
    `SELECT id, type, stock_grams, quantity_units, COALESCE(NULLIF(given_name, ''), product_name) AS name
       FROM products WHERE account_id = ? AND id IN (${ids.map(() => '?').join(', ')})`,
  ).bind(accountId, ...ids).all<Row>();
  return new Map((rows.results ?? []).map(row => [String(row.id), row]));
}

const unitOf = (p: Row | undefined) => (p?.type === 'Teaware' ? 'unit' : 'g') as 'unit' | 'g';
const stockOf = (p: Row | undefined) => Number((p?.type === 'Teaware' ? p?.quantity_units : p?.stock_grams) ?? 0);

function describe(lines: DraftLine[], names: Map<string, Row>) {
  return lines.map(line => ({
    item: line.productId ? String(names.get(line.productId)?.name ?? line.productId) : line.customName,
    [line.productId && unitOf(names.get(line.productId)) === 'g' ? 'grams' : 'pieces']: line.grams,
    unit_price_usd: line.pricePerGramUsd,
    line_total_usd: money(line.grams * line.pricePerGramUsd),
  }));
}

const total = (lines: DraftLine[]) => money(lines.reduce((sum, line) => sum + line.grams * line.pricePerGramUsd, 0));

const editInvoiceLines: ToolHandler = async (env, auth, args) => {
  const invoice = await findInvoice(env, auth.accountId, args);
  if (!invoice) return { error: 'invoice_not_found', note: 'Give invoice_id or invoice_number.' };
  const refused = await refusal(env, auth.accountId, invoice);
  if (refused) return { error: 'invoice_not_editable', note: refused };

  const rows = await currentLines(env, auth.accountId, invoice.id);
  const plan = planLines(rows, args);
  if (!('lines' in plan)) {
    return { ...plan, lines: rows.filter(row => !isDiscountLine(row)).map(row => ({ line_id: row.id, product_id: row.product_id, name: row.name, quantity: Number(row.quantity), unit_price_usd: Number(row.price_at_sale) })) };
  }
  const before = rows.filter(row => !isDiscountLine(row)).map(asDraftLine);
  const discountRow = rows.find(row => isDiscountLine(row));
  const discountPercent = discountRow ? discountLinePercent(discountRow) ?? 0 : 0;
  const stockTaken = Number(invoice.inventory_deducted) === 1;
  const differences = stockTaken ? stockDifferences(before, plan.lines) : new Map<string, number>();
  const productIds = [...new Set([...before, ...plan.lines].map(line => line.productId).filter((id): id is string => !!id))];
  const products = await productsFor(env, auth.accountId, productIds);

  const authorized = await authorizeDraftLines(env, auth, plan.lines);
  if (!Array.isArray(authorized)) return authorized;

  const confirm = str(args?.confirm, 100);
  if (!confirm) {
    const stock = [...differences].map(([id, delta]) => {
      const p = products.get(id);
      return { item: String(p?.name ?? id), now: stockOf(p), after: stockOf(p) - delta, unit: unitOf(p) };
    });
    const short = stock.find(row => row.after < 0);
    if (short) return { error: 'not_enough_stock', note: `${short.item} has ${short.now} ${short.unit} in stock.` };
    const ticket: EditTicket = {
      kind: 'invoice:edit_lines', accountId: auth.accountId, userId: auth.userId, invoiceId: String(invoice.id),
      seen: rows.map(row => String(row.id)), lines: plan.lines, agent: agentName(args),
    };
    const token = await issueTicket(env, ticket, auth.tokenId);
    return previewEnvelope({
      action: 'edit_invoice_lines',
      invoice: { id: invoice.id, invoice_number: invoice.invoice_number, status: invoice.status },
      lines_now: describe(before, products),
      lines_after: describe(plan.lines, products),
      total_now_usd: total(before),
      total_after_usd: total(plan.lines),
      ...(discountPercent ? { discount: `${discountPercent}% kept and worked out again on the new lines` } : {}),
      stock: stockTaken ? (stock.length ? stock : 'No tea changes amount, so stock does not move.') : 'This invoice has not taken stock, so stock does not move.',
      note: 'The pay link stays the same link and shows the new lines. Nothing is sent to the customer.',
    }, token);
  }

  const ticket = await consumeTicket<EditTicket, 'invoice:edit_lines'>(env, confirm, 'invoice:edit_lines', auth);
  if (!ticket || ticket.userId !== auth.userId || ticket.invoiceId !== invoice.id
    || ticket.seen.join(',') !== rows.map(row => String(row.id)).join(',')
    || JSON.stringify(ticket.lines) !== JSON.stringify(plan.lines)) return INVALID_TICKET;

  // The lines are written again in one batch, only while the invoice is the
  // unpaid Draft the preview saw, with its stock in the same state.
  const guard = `EXISTS (SELECT 1 FROM invoices WHERE id = ? AND account_id = ? AND status = 'Draft'
    AND inventory_deducted = ? AND fulfillment_claim_token IS NULL AND COALESCE(payment_status, '') != 'paid')`;
  const guardValues = [invoice.id, auth.accountId, stockTaken ? 1 : 0];
  const oldIds = rows.filter(row => !isDiscountLine(row)).map(row => String(row.id));
  const statements: D1PreparedStatement[] = [
    env.DB.prepare(`DELETE FROM invoice_line_items WHERE id IN (${oldIds.map(() => '?').join(', ')}) AND ${guard}`)
      .bind(...oldIds, ...guardValues),
    ...authorized.map(line => env.DB.prepare(
      `INSERT INTO invoice_line_items
         (id, account_id, invoice_id, product_id, custom_name, quantity, price_at_sale, stock_owner_user_id, sales_grant_id, owner_share_type, owner_share_value, quantity_unit)
       SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ? WHERE ${guard}`,
    ).bind(crypto.randomUUID(), auth.accountId, invoice.id, line.product_id, line.custom_name ?? null, line.quantity, line.price_at_sale,
      line.stock_owner_user_id, line.sales_grant_id, line.owner_share_type, line.owner_share_value, line.quantity_unit ?? 'g', ...guardValues)),
  ];
  const nameMap = new Map([...products].map(([id, p]) => [id, String(p.name ?? id)]));
  const toWords = (lines: DraftLine[]) => lines.map(line => ({ product_id: line.productId, custom_name: line.customName ?? null, quantity: line.grams, price_at_sale: line.pricePerGramUsd }));
  const change = describeLineChange(toWords(before), toWords(plan.lines), nameMap);
  statements.push(env.DB.prepare(
    `INSERT INTO activity_logs (id, action, details, user_email, entity_type, entity_id, account_id)
     SELECT ?, 'INVOICE_EDITED', ?, ?, 'invoice', ?, ? WHERE ${guard}`,
  ).bind(crypto.randomUUID(), `Invoice ${invoice.invoice_number} edited via MCP, ${ticket.agent}${change ? `: ${change}` : ''}.`,
    auth.userEmail, invoice.id, auth.accountId, ...guardValues));
  const results = await env.DB.batch(statements);
  if (Number(results[0]?.meta?.changes ?? 0) !== oldIds.length) {
    return { error: 'invoice_changed_since_preview', note: 'Nothing was changed. Preview again before confirming.' };
  }

  const done: string[] = [`Wrote ${plan.lines.length} lines on ${invoice.invoice_number}`];
  if (discountPercent) {
    const written = await writeInvoiceDiscount(env, auth.accountId, invoice.id, discountPercent, 'Draft');
    done.push(written.ok ? `Worked the ${discountPercent}% discount out again` : `The ${discountPercent}% discount could not be written again: set it with set_invoice_discount`);
  }

  // Each tea's difference, through the one stock path, as this invoice's own sale or return.
  const stock: Row[] = [];
  for (const [productId, delta] of differences) {
    const p = products.get(productId);
    const unit = unitOf(p);
    if (!env.stockMovements) {
      return { committed: true, partial: true, invoice_number: invoice.invoice_number, done, stock_not_moved: 'stock path unavailable', note: 'The lines are saved. Move the stock by hand.' };
    }
    const fresh = (await productsFor(env, auth.accountId, [productId])).get(productId);
    const current = stockOf(fresh);
    const moved = await env.stockMovements.apply({ accountId: auth.accountId, userId: auth.userId, email: auth.userEmail }, productId, {
      movement_type: delta > 0 ? 'sale' : 'return', unit, quantity: Math.abs(delta), balance: null, expected_balance: current,
      idempotency_key: `edit_invoice_lines:${invoice.id}:${ticket.seen.join('.').slice(0, 60)}:${productId}`, destination_product_id: null,
      note: `${delta > 0 ? 'Added to' : 'Taken off'} ${invoice.invoice_number} via edit_invoice_lines, ${ticket.agent}`, batch_id: null,
      source_invoice_id: String(invoice.id), source_invoice_number: String(invoice.invoice_number), source_compass_entry_id: null,
    });
    if (moved.status >= 400) {
      return {
        committed: true, partial: true, invoice_number: invoice.invoice_number, done, stock,
        stock_not_moved: { item: String(p?.name ?? productId), by: -delta, unit, detail: moved.value },
        note: 'The lines are saved. This tea\'s stock did not move: correct it with add_stock or remove_stock.',
      };
    }
    stock.push({ item: String(p?.name ?? productId), before: current, after: current - delta, unit });
    done.push(`${delta > 0 ? 'Took' : 'Put back'} ${Math.abs(delta)} ${unit} of ${String(p?.name ?? productId)} ${delta > 0 ? 'out of' : 'into'} stock`);
  }

  const payUrl = env.invoicePayLinks ? await env.invoicePayLinks.payUrl(auth.accountId, invoice.id).catch(() => null) : null;
  return {
    committed: true,
    invoice_number: invoice.invoice_number,
    total_usd: money(total(plan.lines) - (discountPercent ? Math.round(total(plan.lines) * discountPercent) / 100 : 0)),
    pay_url: payUrl,
    stock,
    done,
    note: 'Same pay link as before. Nothing was sent to the customer.',
  };
};

const LINE_REF = {
  line_id: { type: 'string' },
  product_id: { type: 'string', description: 'Instead of line_id: the first line of this tea.' },
};

export const invoiceLineEditTools: ToolModule = {
  area: 'invoice-line-edit',
  defs: [
    {
      name: 'edit_invoice_lines', scope: 'sales:write',
      description: 'Add, change or take off lines on an unpaid Draft invoice, including one made by make_invoice whose stock was already taken. The pay link stays the same. When stock was taken, each tea\'s difference moves through stock (more is a sale, less goes back). A discount is kept at its percent. get_invoice gives the lines. Two steps: read the preview, confirm only after the owner agrees.',
      inputSchema: {
        type: 'object',
        properties: {
          invoice_id: { type: 'string' },
          invoice_number: { type: 'string', description: 'Used if invoice_id is omitted.' },
          add: {
            type: 'array',
            description: 'New lines: product_id, grams and price_per_gram_usd (0 for free), or name, pieces and price_per_piece_usd for a piece with no stock record.',
            items: {
              type: 'object',
              properties: {
                product_id: { type: 'string' }, grams: { type: 'number' }, price_per_gram_usd: { type: 'number' },
                name: { type: 'string' }, pieces: { type: 'integer' }, price_per_piece_usd: { type: 'number' },
              },
              additionalProperties: false,
            },
          },
          change: {
            type: 'array',
            description: 'Lines to change: name the line, then the new grams (or pieces) and/or price.',
            items: {
              type: 'object',
              properties: { ...LINE_REF, grams: { type: 'number' }, pieces: { type: 'integer' }, price_per_gram_usd: { type: 'number' }, price_per_piece_usd: { type: 'number' } },
              additionalProperties: false,
            },
          },
          remove: {
            type: 'array',
            description: 'Lines to take off, each named by line_id or product_id.',
            items: { type: 'object', properties: LINE_REF, additionalProperties: false },
          },
          agent: { type: 'string' },
          confirm: { type: 'string' },
        },
        additionalProperties: false,
      },
    },
  ],
  handlers: { edit_invoice_lines: editInvoiceLines },
};

