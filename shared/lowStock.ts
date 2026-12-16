/**
 * What counts as low stock, one rule for the site and the connector
 * (worker/src/mcp.ts LOW_STOCK_SQL says the same in SQL; keep them together).
 * A tea on sale is low below its threshold in grams. Teaware is counted in
 * pieces and is low only when none is left: a 100 g threshold means nothing
 * to a teapot (2026-12-15).
 */
export type LowStockFields = {
  type: string | null | undefined;
  status?: string | null;
  stockGrams: number | null | undefined;
  quantityUnits?: number | null;
  lowStockThreshold: number | null | undefined;
};

export function isLowStock(p: LowStockFields): boolean {
  if (p.status != null && p.status !== 'Active' && p.status !== 'Sold Out') return false;
  if (p.lowStockThreshold == null) return false;
  if (p.type === 'Teaware') return (p.quantityUnits ?? 0) <= 0;
  return (p.stockGrams ?? 0) < p.lowStockThreshold;
}
