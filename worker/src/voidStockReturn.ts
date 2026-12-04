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
    /** The storage place the line was taken from (invoice_line_items.stock_place_id); it comes back there. */
    placeId?: string | null;
  },
): { statements: S[]; balanceAfter: number } {
  const { accountId, product, quantity, invoiceId, invoiceNumber, userEmail, note, placeId } = args;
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
  const ledgerId = crypto.randomUUID();
  stmts.push(db.prepare(
    `INSERT INTO stock_ledger (id, product_id, delta, balance_after, movement_unit, reason, source_invoice_id, source_invoice_number, user_email, note, account_id)
     VALUES (?, ?, ?, ?, ?, 'VOID', ?, ?, ?, ?, ?)`
  ).bind(ledgerId, product.id, quantity, balanceAfter, pieces ? 'unit' : 'gram',
    invoiceId, invoiceNumber, userEmail, note, accountId));

  // Back at the place it left (worker/src/stockPlaces.ts). The total grows by
  // the same amount, so the split still adds up; a place since archived keeps
  // the row and every read counts it as not placed.
  if (placeId && quantity > 0) {
    stmts.push(db.prepare(
      `INSERT INTO product_stock_places (account_id, product_id, place_id, amount, updated_at)
       SELECT ?, ?, ?, ?, datetime('now') WHERE EXISTS (SELECT 1 FROM stock_places WHERE id = ? AND account_id = ?)
       ON CONFLICT(product_id, place_id) DO UPDATE SET amount = amount + excluded.amount, updated_at = excluded.updated_at`
    ).bind(accountId, product.id, placeId, quantity, placeId, accountId));
    stmts.push(db.prepare(
      `INSERT INTO stock_place_moves (id, account_id, product_id, from_place_id, to_place_id, amount, ledger_id, note, user_email)
       SELECT ?, ?, ?, NULL, ?, ?, ?, ?, ? WHERE EXISTS (SELECT 1 FROM stock_places WHERE id = ? AND account_id = ?)`
    ).bind(crypto.randomUUID(), accountId, product.id, placeId, quantity, ledgerId, note ?? `Void ${invoiceNumber ?? invoiceId}`, userEmail, placeId, accountId));
  }

  return { statements: stmts as S[], balanceAfter };
}
