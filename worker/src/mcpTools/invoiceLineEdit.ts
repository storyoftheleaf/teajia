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
import { ID_LIST, idList } from '../idList';
import { describeLineChange } from '../invoiceEdit';
import { roundUsd as money } from '../invoiceDomain';
import { resolvePaymentRecipientUserId } from '../teaMasterSales';
import { discountAmount, discountLinePercent, isDiscountLine } from '../invoiceDiscount';
import { discountLineName } from '../../../shared/invoiceDiscountLine';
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
  lineVersions: string[];
  stockTaken: boolean;
  sellerId: string | null;
  shippingUsd: number;
  stockChecks: StockCheck[];
  lines: DraftLine[];
  agent: string;
};

type StockCheck = { id: string; unit: 'g' | 'unit'; before: number };
const lineVersion = `json_array(li.rowid, li.id, li.product_id, li.custom_name, li.quantity,
  li.price_at_sale, li.quantity_unit, li.stock_owner_user_id, li.sales_grant_id,
  li.owner_share_type, li.owner_share_value, li.stock_place_id)`;

async function findInvoice(env: ToolEnv, accountId: string, args: any): Promise<Row | null> {
  const id = str(args?.invoice_id, 100);
  const number = str(args?.invoice_number, 100);
  if (!id && !number) return null;
  return env.DB.prepare(
    `SELECT id, invoice_number, status, payment_status, inventory_deducted, fulfillment_claim_token, sold_by_user_id, shipping_cost_usd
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
            ${lineVersion} AS version, COALESCE(NULLIF(p.given_name, ''), p.product_name, li.custom_name) AS name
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
export function planLines(existing: Row[], args: any): { lines: DraftLine[]; retainedIds: string[] } | { error: string; note?: string; index?: number } {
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
  const retained = teas.filter(row => !removed.has(row.id));
  const lines = [
    ...retained.map(row => changed.get(row.id) ?? asDraftLine(row)),
    ...added,
  ];
  if (!lines.length) return { error: 'invoice_would_be_empty', note: 'To cancel the whole invoice, use void_invoice.' };
  if (lines.length > 50) return { error: 'too_many_lines' };
  return { lines, retainedIds: retained.map(row => String(row.id)) };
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
       FROM products WHERE account_id = ? AND id IN ${ID_LIST}`,
  ).bind(accountId, idList(ids)).all<Row>();
  return new Map((rows.results ?? []).map(row => [String(row.id), row]));
}

/** Teas already on the invoice that never left counted stock (make_invoice with from_stock false): their stock stays as it is. */
async function soldFromOutside(env: ToolEnv, invoiceId: string, before: DraftLine[]): Promise<string[]> {
  const { results } = await env.DB.prepare(
    'SELECT product_id FROM stock_ledger WHERE source_invoice_id = ? GROUP BY product_id HAVING SUM(delta) < 0',
  ).bind(invoiceId).all<Row>();
  const taken = new Set((results ?? []).map(row => String(row.product_id)));
  return before.flatMap(line => line.productId && !taken.has(line.productId) ? [line.productId] : []);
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

const lineSum = (lines: DraftLine[]) => lines.reduce((sum, line) => sum + line.grams * line.pricePerGramUsd, 0);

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
  for (const id of stockTaken ? await soldFromOutside(env, invoice.id, before) : []) differences.delete(id);
  const productIds = [...new Set([...before, ...plan.lines].map(line => line.productId).filter((id): id is string => !!id))];
  const products = await productsFor(env, auth.accountId, productIds);
  const lineVersions = rows.map(row => String(row.version));
  const stockChecks = Array.from(differences.keys(), id => {
    const product = products.get(id);
    return { id, unit: unitOf(product), before: stockOf(product) };
  });

  const sellerId: string | null = invoice.sold_by_user_id ?? null;
  const shippingUsd = Number(invoice.shipping_cost_usd);
  const subtotalAfter = lineSum(plan.lines);
  const discount = discountAmount(money(subtotalAfter), discountPercent);
  const totalAfter = money(subtotalAfter - discount + shippingUsd);
  const authorized = await authorizeDraftLines(env, auth, plan.lines, sellerId);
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
      lineVersions, stockTaken, stockChecks, sellerId, shippingUsd, lines: plan.lines, agent: agentName(args),
    };
    const token = await issueTicket(env, ticket, auth.tokenId);
    return previewEnvelope({
      action: 'edit_invoice_lines',
      invoice: { id: invoice.id, invoice_number: invoice.invoice_number, status: invoice.status },
      lines_now: describe(before, products),
      lines_after: describe(plan.lines, products),
      total_now_usd: money(lineSum(rows.map(asDraftLine)) + shippingUsd),
      total_after_usd: totalAfter,
      ...(discountPercent ? { discount: `${discountPercent}% kept and worked out again on the new lines` } : {}),
      stock: stockTaken ? (stock.length ? stock : 'No tea changes amount, so stock does not move.') : 'This invoice has not taken stock, so stock does not move.',
      note: 'The pay link stays the same link and shows the new lines. Nothing is sent to the customer.',
    }, token);
  }

  const ticket = await consumeTicket<EditTicket, 'invoice:edit_lines'>(env, confirm, 'invoice:edit_lines', auth);
  if (!ticket || ticket.userId !== auth.userId || ticket.invoiceId !== invoice.id
    || ticket.sellerId !== sellerId || ticket.shippingUsd !== shippingUsd
    || ticket.stockTaken !== stockTaken || JSON.stringify(ticket.lineVersions) !== JSON.stringify(lineVersions)
    || JSON.stringify(ticket.stockChecks) !== JSON.stringify(stockChecks)
    || JSON.stringify(ticket.lines) !== JSON.stringify(plan.lines)) return INVALID_TICKET;

  const claimToken = crypto.randomUUID();
  const guard = 'EXISTS (SELECT 1 FROM invoices WHERE id = ? AND account_id = ? AND fulfillment_claim_token = ?)';
  const guardValues = [invoice.id, auth.accountId, claimToken];
  // The first write claims the invoice only while every relevant row still
  // agrees with the preview. The claim, all guarded edits and its release
  // share one D1 transaction, so a concurrent change cannot split them.
  const statements = [env.DB.prepare(
    `UPDATE invoices SET fulfillment_claim_token = ?, fulfillment_claimed_at = datetime('now')
       WHERE id = ? AND account_id = ? AND status = 'Draft' AND deleted_at IS NULL AND inventory_deducted = ?
         AND fulfillment_claim_token IS NULL AND COALESCE(payment_status, '') != 'paid'
         AND sold_by_user_id IS ? AND COALESCE(shipping_cost_usd, 0) = ?
         AND (SELECT COALESCE(SUM(amount_usd), 0) FROM invoice_payments
               WHERE invoice_id = invoices.id AND account_id = invoices.account_id AND status = 'confirmed') <= 0
         AND (SELECT COUNT(*) FROM invoice_line_items
               WHERE invoice_id = invoices.id AND (account_id = invoices.account_id OR account_id IS NULL)) = ?
         AND NOT EXISTS (
           SELECT 1 FROM invoice_line_items li WHERE li.invoice_id = invoices.id
             AND (li.account_id = invoices.account_id OR li.account_id IS NULL)
             AND ${lineVersion} NOT IN (SELECT value FROM json_each(?))
         )
         AND NOT EXISTS (
           SELECT 1 FROM json_each(?) AS wanted
           LEFT JOIN products p ON p.id = json_extract(wanted.value, '$.id') AND p.account_id = invoices.account_id
           WHERE p.id IS NULL OR p.personal_offer_source_id IS NOT NULL
             OR CASE WHEN p.type = 'Teaware' THEN 'unit' ELSE 'g' END <> json_extract(wanted.value, '$.unit')
             OR COALESCE(CASE WHEN p.type = 'Teaware' THEN p.quantity_units ELSE p.stock_grams END, 0)
                  <> json_extract(wanted.value, '$.before')
         )`,
  ).bind(claimToken, invoice.id, auth.accountId, stockTaken ? 1 : 0, sellerId, shippingUsd, lineVersions.length,
    JSON.stringify(lineVersions), JSON.stringify(stockChecks))];

  const stock: Row[] = [];
  const done: string[] = [`Wrote ${plan.lines.length} lines on ${invoice.invoice_number}`];
  for (const { id, unit, before: balance } of stockChecks) {
    const delta = differences.get(id)!;
    const item = String(products.get(id)?.name ?? id);
    const movement = await env.stockMovements?.prepareInvoice?.(
      { accountId: auth.accountId, userId: auth.userId, email: auth.userEmail }, id, {
        movement_type: delta > 0 ? 'sale' : 'return', unit, quantity: Math.abs(delta), balance: null,
        expected_balance: balance, idempotency_key: `edit_invoice_lines:${claimToken}:${stock.length}`,
        destination_product_id: null, batch_id: null, source_compass_entry_id: null,
        source_invoice_id: String(invoice.id), source_invoice_number: String(invoice.invoice_number),
        note: `${delta > 0 ? 'Added to' : 'Taken off'} ${invoice.invoice_number} via edit_invoice_lines, ${ticket.agent}`,
      }, { id: String(invoice.id), claimToken },
    );
    if (movement?.status !== 201 || !movement.statements) {
      return { error: 'stock_reconciliation_unavailable', item, detail: movement?.value,
        note: 'No invoice changes were saved. Preview again before confirming.' };
    }
    statements.push(...movement.statements);
    stock.push({ item, before: balance, after: balance - delta, unit });
    done.push(`${delta > 0 ? 'Took' : 'Put back'} ${Math.abs(delta)} ${unit} of ${item} ${delta > 0 ? 'out of' : 'into'} stock`);
  }

  statements.push(env.DB.prepare(
    `DELETE FROM invoice_line_items WHERE invoice_id = ? AND (account_id = ? OR account_id IS NULL)
       AND id NOT IN (SELECT value FROM json_each(?)) AND ${guard}`,
  ).bind(invoice.id, auth.accountId, JSON.stringify(plan.retainedIds), ...guardValues));
  for (const [index, line] of authorized.entries()) {
    statements.push(env.DB.prepare(
      `INSERT INTO invoice_line_items
         (id, account_id, invoice_id, product_id, custom_name, quantity, price_at_sale, stock_owner_user_id, sales_grant_id,
          owner_share_type, owner_share_value, quantity_unit)
       SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ? WHERE ${guard}
       ON CONFLICT(id) DO UPDATE SET quantity = excluded.quantity, price_at_sale = excluded.price_at_sale,
         quantity_unit = excluded.quantity_unit, stock_owner_user_id = excluded.stock_owner_user_id,
         sales_grant_id = excluded.sales_grant_id, owner_share_type = excluded.owner_share_type,
         owner_share_value = excluded.owner_share_value`,
    ).bind(plan.retainedIds[index] ?? crypto.randomUUID(), auth.accountId, invoice.id, line.product_id, line.custom_name ?? null, line.quantity,
      line.price_at_sale, line.stock_owner_user_id, line.sales_grant_id, line.owner_share_type, line.owner_share_value,
      line.quantity_unit ?? 'g', ...guardValues));
  }
  if (discount > 0) {
    statements.push(env.DB.prepare(
      `INSERT INTO invoice_line_items (id, account_id, invoice_id, product_id, custom_name, quantity, price_at_sale)
       SELECT ?, ?, ?, NULL, ?, 1, ? WHERE ${guard}`,
    ).bind(crypto.randomUUID(), auth.accountId, invoice.id, discountLineName(discountPercent), -discount, ...guardValues));
    done.push(`Worked the ${discountPercent}% discount out again`);
  }

  const nameMap = new Map([...products].map(([id, p]) => [id, String(p.name ?? id)]));
  const toWords = (lines: DraftLine[]) => lines.map(line => ({ product_id: line.productId, custom_name: line.customName ?? null, quantity: line.grams, price_at_sale: line.pricePerGramUsd }));
  const change = describeLineChange(toWords(before), toWords(plan.lines), nameMap);
  statements.push(env.DB.prepare(
    `INSERT INTO activity_logs (id, action, details, user_email, entity_type, entity_id, account_id)
     SELECT ?, 'INVOICE_EDITED', ?, ?, 'invoice', ?, ? WHERE ${guard}`,
  ).bind(claimToken, `Invoice ${invoice.invoice_number} edited via MCP, ${ticket.agent}${change ? `: ${change}` : ''}.`,
    auth.userEmail, invoice.id, auth.accountId, ...guardValues));
  statements.push(env.DB.prepare(
    'UPDATE invoices SET payment_recipient_user_id = ?, fulfillment_claim_token = NULL, fulfillment_claimed_at = NULL WHERE id = ? AND account_id = ? AND fulfillment_claim_token = ?',
  ).bind(resolvePaymentRecipientUserId(authorized), ...guardValues));

  try {
    const results = await env.DB.batch(statements);
    if (Number(results[0]?.meta?.changes ?? 0) !== 1) {
      return { error: 'invoice_changed_since_preview', note: 'No invoice changes were saved. Preview again before confirming.' };
    }
  } catch {
    // The transaction may have committed before its response was lost. The
    // audit row is written in that transaction and identifies this exact edit.
    const recorded = await env.DB.prepare('SELECT 1 FROM activity_logs WHERE id = ? AND account_id = ?')
      .bind(claimToken, auth.accountId).first();
    if (!recorded) return { error: 'invoice_edit_failed', note: 'No invoice changes were saved. Preview again before confirming.' };
  }

  const payUrl = env.invoicePayLinks ? await env.invoicePayLinks.payUrl(auth.accountId, invoice.id).catch(() => null) : null;
  return {
    committed: true,
    invoice_number: invoice.invoice_number,
    total_usd: totalAfter,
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
