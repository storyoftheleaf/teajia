import { isTwoPlaceTea, twoPlaceOrder } from '../../src/lib/twoPlaceTea';
import { idList, ID_LIST } from './idList';
import { inquiryPacking } from './inquiryDomain';

/**
 * Why an order holding a tea kept in two places cannot be taken, or null: a
 * whole cake ships from Hong Kong by itself, one at a time, and a part is
 * handed over in Bali. The cart reads the same rule (`src/lib/twoPlaceTea.ts`).
 */
export async function twoPlaceOrderRefusal(
  db: D1Database, accountId: string, items: ReadonlyArray<Record<string, unknown>>, inBali: boolean,
): Promise<string | null> {
  const ids = [...new Set(items.map(item => String(item.id ?? '')).filter(isTwoPlaceTea))];
  if (!ids.length) return null;
  const rows = await db.prepare(`SELECT id, piece_weight_g, stock_grams FROM products WHERE account_id=? AND id IN ${ID_LIST}`)
    .bind(accountId, idList(ids)).all<{ id: string; piece_weight_g: number | null; stock_grams: number | null }>();
  const byId = new Map(rows.results.map(row => [row.id, row]));
  const { goes, problem } = twoPlaceOrder(items.map(item => {
    const id = String(item.id ?? '');
    const row = byId.get(id);
    return { id, ...(inquiryPacking(item) ?? { packGrams: 0, packs: 0 }), pieceGrams: row?.piece_weight_g, stockG: row?.stock_grams };
  }));
  if (problem) return problem;
  if (goes === 'ships' && inBali) return 'The whole cake ships from Hong Kong. Choose shipping instead of Bali.';
  if (goes === 'bali' && !inBali) return 'Part of the cake is handed over in Bali. Choose pickup or GoSend in Bali.';
  return null;
}
