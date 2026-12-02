// Voiding a fulfilled invoice puts each line back on the shelf it left.
// Tea is counted in grams (`stock_grams`); teaware in whole pieces
// (`quantity_units`), the same split `applyStockMovement` uses. Both void
// doors (the Orders screen and the agent's void_invoice) build their
// returns here, so a voided teapot comes back as a teapot and never as
// grams added to a column teaware does not use. Each door keeps its own
// sold-out restore, keyed on the balanceAfter returned here.

type Bindable = { prepare(sql: string): { bind(...values: unknown[]): unknown } };

export type VoidedProduct = {
  id: string;
  type?: string | null;
  stock_grams?: number | null;
  quantity_units?: number | null;
};

export function voidStockReturnStatements<S>(
  db: Bindable,
  args: {
    accountId: string;
    product: VoidedProduct;
    quantity: number;
    invoiceId: string;
    invoiceNumber: string | null;
    userEmail: string | null;
    note: string | null;
  },
): { statements: S[]; balanceAfter: number } {
  const { accountId, product, quantity, invoiceId, invoiceNumber, userEmail, note } = args;
  const pieces = product.type === 'Teaware';
  const column = pieces ? 'quantity_units' : 'stock_grams';
  const balanceAfter = Number((pieces ? product.quantity_units : product.stock_grams) ?? 0) + quantity;
  const stmts: unknown[] = [];

  stmts.push(db.prepare(`UPDATE products SET ${column} = COALESCE(${column}, 0) + ? WHERE id = ? AND account_id = ?`)
    .bind(quantity, product.id, accountId));
  // Listings mirror grams only; applyStockMovement leaves them alone for pieces.
  if (!pieces) {
    stmts.push(db.prepare(`UPDATE product_listings SET stock_grams = stock_grams + ?, updated_at = datetime('now') WHERE id = ?`)
      .bind(quantity, `list_${product.id}`));
  }
  stmts.push(db.prepare(
    `INSERT INTO stock_ledger (id, product_id, delta, balance_after, movement_unit, reason, source_invoice_id, source_invoice_number, user_email, note, account_id)
     VALUES (?, ?, ?, ?, ?, 'VOID', ?, ?, ?, ?, ?)`
  ).bind(crypto.randomUUID(), product.id, quantity, balanceAfter, pieces ? 'unit' : 'gram',
    invoiceId, invoiceNumber, userEmail, note, accountId));

  return { statements: stmts as S[], balanceAfter };
}
