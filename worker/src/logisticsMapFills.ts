// What the owner fills in on the logistics map (Purchases > Map), kept in the
// shop rather than one browser (Adrian, 2026-12-16). One row per filled field,
// keyed the way the map names it: `<route>:<field>`, `place:<id>:hub`,
// `border:<key>:paper`, `lane:<id>:answer`, `parcel:via`, `parcel:tracking`.
// Rates are never kept here: a rate typed on the map is a what-if on that
// device, and prices change only in Shipping rates. Owner only (the route
// handlers check); every read and write is scoped to the account.

import { isShopFillKey } from '../../src/lib/logisticsMapFills';

export { isShopFillKey };
type Env = { DB: D1Database };

export class MapFillError extends Error {
  constructor(message: string, public status = 400) { super(message); }
}

const MAX_VALUE = 4000;

function checkValue(key: string, value: unknown): string {
  if (key.endsWith(':paper')) {
    const v = value as { ok?: unknown; note?: unknown } | null;
    if (!v || typeof v !== 'object' || typeof v.ok !== 'boolean' || (v.note != null && typeof v.note !== 'string')) {
      throw new MapFillError('Paperwork is { ok, note }.');
    }
  } else if (key.endsWith(':days')) {
    if (!(typeof value === 'number' && Number.isFinite(value) && value >= 0) && typeof value !== 'string') throw new MapFillError('Days is a number of days.');
  } else if (typeof value !== 'string') {
    throw new MapFillError('This field is text.');
  }
  const json = JSON.stringify(value);
  if (json.length > MAX_VALUE) throw new MapFillError(`Keep it under ${MAX_VALUE} characters.`);
  return json;
}

export async function listMapFills(env: Env, accountId: string): Promise<Record<string, unknown>> {
  const rows = (await env.DB.prepare('SELECT fill_key, value_json FROM logistics_map_fills WHERE account_id = ? ORDER BY fill_key')
    .bind(accountId).all<{ fill_key: string; value_json: string }>()).results ?? [];
  const out: Record<string, unknown> = {};
  for (const r of rows) {
    try { out[r.fill_key] = JSON.parse(r.value_json); } catch { /* a row that does not parse is left out */ }
  }
  return out;
}

/** Saves one field, or clears it when value is null. */
export async function saveMapFill(env: Env, scope: { accountId: string; userId: string }, key: unknown, value: unknown) {
  if (typeof key !== 'string' || !isShopFillKey(key)) throw new MapFillError('The map does not keep that field in the shop.');
  if (value === null || value === undefined || value === '') {
    await env.DB.prepare('DELETE FROM logistics_map_fills WHERE account_id = ? AND fill_key = ?').bind(scope.accountId, key).run();
    return { key, value: null };
  }
  const json = checkValue(key, value);
  await env.DB.prepare(`INSERT INTO logistics_map_fills (account_id, fill_key, value_json, updated_by, updated_at) VALUES (?, ?, ?, ?, datetime('now'))
    ON CONFLICT(account_id, fill_key) DO UPDATE SET value_json = excluded.value_json, updated_by = excluded.updated_by, updated_at = excluded.updated_at`)
    .bind(scope.accountId, key, json, scope.userId).run();
  return { key, value };
}
