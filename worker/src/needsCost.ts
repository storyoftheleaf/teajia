// Teas in the shop that were filed without what they cost (Adrian,
// 2026-12-15: "sometimes I won't put the cost in to start and I'll have to do
// that later... a small section in Your Table"). A tea with stock and no cost
// cannot be priced (cost x3 plus freight), so it waits on the owner. Your
// Table's Your shop lists the newest few, each filled in place through the
// product's own commercial update (PUT /api/products/:id/commercial).
import { STORED_TEA_TYPES } from '../../src/wisdom/vocabulary';
import { TEA_VENDOR_CODE } from './mcpTools/curateIntake';
import { teaShortCode } from '../../src/lib/shortCodes';
import type { NeedsCost } from '../../src/lib/needsCostTypes';

export async function readNeedsCost(db: D1Database, accountId: string): Promise<NeedsCost> {
  const types = [...STORED_TEA_TYPES];
  const where = `p.account_id = ? AND p.cost_amount IS NULL AND COALESCE(p.stock_grams, 0) > 0
    AND COALESCE(p.status, '') <> 'Archived' AND p.type IN (${types.map(() => '?').join(', ')})`;
  const [rows, total] = await Promise.all([
    db.prepare(
      `SELECT p.id, COALESCE(p.given_name, p.product_name) AS name, p.stock_grams AS grams, p.quantity_purchased AS purchased,
              tea_compass_entries.vendor_tea_number AS tea_number, tea_compass_entries.category AS tea_category,
              ${TEA_VENDOR_CODE} AS vendor_code
         FROM products p
         LEFT JOIN tea_compass_entries ON tea_compass_entries.id = p.source_compass_entry_id AND tea_compass_entries.account_id = p.account_id
        WHERE ${where}
        ORDER BY p.created_at DESC
        LIMIT 6`,
    ).bind(accountId, ...types).all<{ id: string; name: string | null; grams: number; purchased: number | null; tea_number: number | null; tea_category: string | null; vendor_code: string | null }>(),
    db.prepare(`SELECT count(*) AS n FROM products p WHERE ${where}`).bind(accountId, ...types).first<{ n: number }>(),
  ]);
  return {
    total: Number(total?.n ?? 0),
    teas: (rows.results ?? []).map(row => ({
      id: row.id,
      name: (row.name ?? '').trim() || 'A tea',
      short_code: teaShortCode(row.vendor_code, row.tea_number == null ? null : Number(row.tea_number), row.tea_category),
      grams: Number(row.grams),
      purchased: row.purchased != null && Number(row.purchased) > 0 ? Number(row.purchased) : null,
    })),
  };
}
