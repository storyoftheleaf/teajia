// Which shelf column a product's stock lives in. Tea is counted in grams
// (`stock_grams`, mirrored on its listing); teaware in whole pieces
// (`quantity_units`, no listing mirror). Every door that takes stock off or
// puts it back on asks here, so a teapot is never checked or moved as grams.

export type StockUnitProduct = {
  type?: string | null;
  stock_grams?: number | null;
  quantity_units?: number | null;
};

export type StockUnit = {
  pieces: boolean;
  column: 'quantity_units' | 'stock_grams';
  /** stock_ledger.movement_unit */
  unit: 'unit' | 'gram';
  onHand: number;
};

export function stockUnitOf(product: StockUnitProduct | null | undefined): StockUnit {
  const pieces = product?.type === 'Teaware';
  return {
    pieces,
    column: pieces ? 'quantity_units' : 'stock_grams',
    unit: pieces ? 'unit' : 'gram',
    onHand: Number((pieces ? product?.quantity_units : product?.stock_grams) ?? 0) || 0,
  };
}

/** True when a batch failed on either non-negative stock trigger. */
export function isNegativeStockError(error: unknown): boolean {
  return /(stock_grams|quantity_units) cannot be negative/i.test(String((error as Error)?.message || error));
}
