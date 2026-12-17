/**
 * `flag_recount`: mark teas as needing a hand count, or take the mark off.
 *
 * Adrian, 2026-12-17: many published teas carry their purchase weight, never
 * weighed since, or a number made up to get them live. They stay on sale, but
 * each should read "needs a count" in Stock and Your Table until he weighs it.
 * That mark is the tea's existing `recheck_stock` flag, the one Stock's recount
 * flag sets and `needsCount()` reads; a recount (Manage, the Recount sheet or
 * count_stock) clears it. This tool only sets or clears the flag: no stock,
 * price or listing moves.
 */
import type { ToolAuth, ToolDefinition, ToolEnv, ToolModule } from './registry';
import { consumeTicket, INVALID_TICKET, issueTicket, previewEnvelope, type TicketPayload } from './tickets';

interface FlagRecountTicket extends TicketPayload {
  kind: 'flag_recount';
  productIds: string[];
  flag: 0 | 1;
}

type Row = { id: string; given_name: string | null; product_name: string | null; status: string | null; stock_grams: number | null; quantity_units: number | null; recheck_stock: number | null; stock_verified_at: string | null };

const MAX_TEAS = 60;

function ids(raw: unknown): string[] {
  const list = Array.isArray(raw) ? raw : [];
  const clean = [...new Set(list.map(v => (typeof v === 'string' ? v.trim() : '')).filter(Boolean))];
  if (clean.length === 0) throw new Error('product_ids is required: one or more product ids from search_tea.');
  if (clean.length > MAX_TEAS) throw new Error(`At most ${MAX_TEAS} teas at a time.`);
  return clean;
}

async function readRows(env: ToolEnv, accountId: string, productIds: string[]): Promise<Row[]> {
  const marks = productIds.map(() => '?').join(',');
  const result = await env.DB.prepare(
    `SELECT id, given_name, product_name, status, stock_grams, quantity_units, recheck_stock, stock_verified_at
       FROM products WHERE account_id = ? AND id IN (${marks})`
  ).bind(accountId, ...productIds).all<Row>();
  return result.results ?? [];
}

async function toolFlagRecount(env: ToolEnv, auth: ToolAuth, args: any): Promise<unknown> {
  const confirm = typeof args?.confirm === 'string' ? args.confirm.trim() : '';
  if (confirm) {
    const t = await consumeTicket<FlagRecountTicket, 'flag_recount'>(env, confirm, 'flag_recount', auth);
    if (!t) return INVALID_TICKET;
    const marks = t.productIds.map(() => '?').join(',');
    const result = await env.DB.prepare(
      `UPDATE products SET recheck_stock = ?, updated_at = datetime('now') WHERE account_id = ? AND id IN (${marks})`
    ).bind(t.flag, auth.accountId, ...t.productIds).run();
    return { committed: true, action: 'flag_recount', needs_count: t.flag === 1, teas_changed: result.meta?.changes ?? t.productIds.length, product_ids: t.productIds };
  }

  const productIds = ids(args?.product_ids);
  const flag: 0 | 1 = args?.clear === true ? 0 : 1;
  const rows = await readRows(env, auth.accountId, productIds);
  const found = new Set(rows.map(row => row.id));
  const missing = productIds.filter(id => !found.has(id));
  if (rows.length === 0) return { error: 'not_found', message: 'None of those ids is a tea in this shop. Find them with search_tea.', missing };
  const changing = rows.filter(row => Number(row.recheck_stock ?? 0) !== flag);
  if (changing.length === 0) return { action: 'flag_recount', nothing_to_change: true, message: flag ? 'Every one of those teas already needs a count.' : 'None of those teas has the needs-a-count mark.', ...(missing.length ? { not_found: missing } : {}) };
  const token = await issueTicket<FlagRecountTicket>(env, { kind: 'flag_recount', accountId: auth.accountId, productIds: changing.map(row => row.id), flag }, auth.tokenId);
  const name = (row: Row) => row.given_name || row.product_name || row.id;
  return previewEnvelope({
    action: 'flag_recount',
    read_back: flag
      ? `Mark ${changing.length} tea${changing.length === 1 ? '' : 's'} as needing a hand count. Stock and listings stay as they are; the mark comes off when each is counted.`
      : `Take the needs-a-count mark off ${changing.length} tea${changing.length === 1 ? '' : 's'}.`,
    teas: changing.map(row => ({ id: row.id, name: name(row), status: row.status, on_hand: row.stock_grams ?? row.quantity_units ?? null, last_counted_at: row.stock_verified_at })),
    already_so: rows.filter(row => Number(row.recheck_stock ?? 0) === flag).map(row => ({ id: row.id, name: name(row) })),
    ...(missing.length ? { not_found: missing } : {}),
  }, token);
}

const defs: ToolDefinition[] = [
  {
    name: 'flag_recount',
    scope: 'stock:write',
    description: 'Mark teas as needing a hand count (their stock number is a purchase weight or a guess), so Stock and Your Table show "needs a count" until someone weighs them; clear:true takes the mark off. Changes no stock, price or listing; a count with count_stock clears the mark by itself. Up to 60 teas at once. Two steps: read the preview back, and send confirm only after Adrian said yes.',
    inputSchema: {
      type: 'object',
      properties: {
        product_ids: { type: 'array', items: { type: 'string' }, description: 'Product ids from search_tea or get_tea.' },
        clear: { type: 'boolean', description: 'true to take the mark off instead.' },
        confirm: { type: 'string', description: 'The confirmation_token from the preview, sent only after Adrian said yes.' },
      },
      additionalProperties: false,
    },
    annotations: { destructiveHint: false, idempotentHint: true },
  },
];

export const stockRecheckTools: ToolModule = {
  area: 'stock-recheck',
  defs,
  handlers: { flag_recount: toolFlagRecount },
};
