// Voiding or cancelling an invoice that took stock puts each line back on the
// shelf it left. Tea is counted in grams (`stock_grams`); teaware in whole
// pieces (`quantity_units`), the same split `applyStockMovement` uses. Every
// door that gives an invoice's stock back (the Orders screen's void and
// cancel, and the agent's void_invoice) builds its returns here, so a teapot
// comes back as a teapot, at the place it left, and a tea that had sold out is
// on sale again.

import { LISTING_OF_PRODUCT } from './listingOfProduct';
import { stockUnitOf } from './stockUnit';

export type InvoiceStockReturn = {
  accountId: string;
  invoiceId: string;
  invoiceNumber: string | null;
  userEmail: string | null;
  note: string | null;
  reason: 'VOID' | 'CANCELLATION_RETURN';
  /** The lease held on the invoice. Without it every statement here does nothing. */
  claimToken: string;
};

/**
 * What to run, in one batch with the void itself, to give back everything the
 * invoice took. Call it while holding the invoice's lease: the lines are read
 * here, after the claim, so an edit or a payment that landed just before it is
 * counted. The lines are the truth of what left, not the stock history: an
 * invoice corrected after its stock was taken moves the difference under
 * another reason, and an order settled as taken by hand moved nothing at all.
 * The one exception is a tea the seller said came from outside counted stock
 * (make_invoice, marked OUTSIDE_STOCK): it gets back only what did leave.
 */
export async function invoiceStockReturnStatements(
  db: D1Database, input: InvoiceStockReturn,
): Promise<D1PreparedStatement[]> {
  const { accountId, invoiceId, claimToken, note } = input;
  // A tea whose private offer was withdrawn goes back to the holding it came from.
  const { results } = await db.prepare(
    `SELECT li.quantity, li.stock_place_id, sold.id AS sold_id, p.id, p.type, p.source_compass_entry_id
       FROM invoice_line_items li
       JOIN products sold ON sold.id = li.product_id AND sold.account_id = ?
       JOIN products p ON p.account_id = sold.account_id AND p.id =
         CASE WHEN sold.personal_offer_withdrawn_at IS NOT NULL THEN COALESCE(sold.personal_offer_source_id, sold.id) ELSE sold.id END
      WHERE li.invoice_id = ? AND (li.account_id = ? OR li.account_id IS NULL)
      ORDER BY li.rowid`
  ).bind(accountId, invoiceId, accountId).all<{
    quantity: number; stock_place_id: string | null; sold_id: string; id: string; type: string | null; source_compass_entry_id: string | null;
  }>();
  const outside = await db.prepare(
    `SELECT product_id, -SUM(delta) AS taken FROM stock_ledger WHERE source_invoice_id = ? AND account_id = ?
      GROUP BY product_id HAVING SUM(reason = 'OUTSIDE_STOCK') > 0`
  ).bind(invoiceId, accountId).all<{ product_id: string; taken: number }>();
  const leftFromCounted = new Map((outside.results ?? []).map(row => [row.product_id, Math.max(0, Number(row.taken) || 0)]));

  const held = 'EXISTS (SELECT 1 FROM invoices WHERE id = ? AND account_id = ? AND fulfillment_claim_token = ?)';
  const heldValues = [invoiceId, accountId, claimToken];
  const statements: D1PreparedStatement[] = [];
  for (const line of results ?? []) {
    let quantity = Number(line.quantity) || 0;
    const counted = leftFromCounted.get(line.sold_id);
    if (counted !== undefined) {
      quantity = Math.min(quantity, counted);
      leftFromCounted.set(line.sold_id, counted - quantity);
    }
    if (!(quantity > 0)) continue;
    const { pieces, column, unit } = stockUnitOf(line);

    // The linked Curate entry reads the product's status, so it goes first.
    if (line.source_compass_entry_id) statements.push(db.prepare(
      `UPDATE tea_compass_entries SET status = 'in_stock', updated_at = datetime('now')
        WHERE id = ? AND status = 'depleted' AND ${held}
          AND EXISTS (SELECT 1 FROM products WHERE id = ? AND account_id = ? AND status = 'Sold Out')`
    ).bind(line.source_compass_entry_id, ...heldValues, line.id, accountId));
    statements.push(db.prepare(
      `UPDATE products SET ${column} = COALESCE(${column}, 0) + ?,
         sold_out_at = CASE WHEN status = 'Sold Out' THEN NULL ELSE sold_out_at END,
         status = CASE WHEN status = 'Sold Out' THEN 'Active' ELSE status END
       WHERE id = ? AND account_id = ? AND ${held}`
    ).bind(quantity, line.id, accountId, ...heldValues));
    // Listings mirror grams only; applyStockMovement leaves pieces alone. A
    // listing's own word for on sale is 'active', in lower case, and it is on
    // sale again only when the tea itself is (updated just above).
    const back = `status IN ('Sold Out', 'archived') AND EXISTS (SELECT 1 FROM products WHERE id = ? AND account_id = ? AND status = 'Active')`;
    statements.push(db.prepare(
      `UPDATE product_listings SET ${pieces ? '' : 'stock_grams = COALESCE(stock_grams, 0) + ?,'}
         sold_out_at = CASE WHEN ${back} THEN NULL ELSE sold_out_at END,
         status = CASE WHEN ${back} THEN 'active' ELSE status END,
         updated_at = datetime('now')
       WHERE ${LISTING_OF_PRODUCT} AND ${held}`
    ).bind(...(pieces ? [] : [quantity]), line.id, accountId, line.id, accountId, line.id, ...heldValues));

    // Read back inside the batch: two lines of one tea each record their own balance.
    const ledgerId = crypto.randomUUID();
    statements.push(db.prepare(
      `INSERT INTO stock_ledger (id, product_id, delta, balance_after, movement_unit, reason, source_invoice_id, source_invoice_number, user_email, note, account_id)
       SELECT ?, p.id, ?, p.${column}, ?, ?, ?, ?, ?, ?, p.account_id FROM products p
        WHERE p.id = ? AND p.account_id = ? AND ${held}`
    ).bind(ledgerId, quantity, unit, input.reason, invoiceId, input.invoiceNumber, input.userEmail, note,
      line.id, accountId, ...heldValues));

    // Back at the place it left (worker/src/stockPlaces.ts). The total grows by
    // the same amount, so the split still adds up; a place since archived keeps
    // the row and every read counts it as not placed.
    if (!line.stock_place_id) continue;
    const place = `EXISTS (SELECT 1 FROM stock_places WHERE id = ? AND account_id = ?) AND ${held}`;
    const placeValues = [line.stock_place_id, accountId, ...heldValues];
    statements.push(db.prepare(
      `INSERT INTO product_stock_places (account_id, product_id, place_id, amount, updated_at)
       SELECT ?, ?, ?, ?, datetime('now') WHERE ${place}
       ON CONFLICT(product_id, place_id) DO UPDATE SET amount = amount + excluded.amount, updated_at = excluded.updated_at`
    ).bind(accountId, line.id, line.stock_place_id, quantity, ...placeValues));
    statements.push(db.prepare(
      `INSERT INTO stock_place_moves (id, account_id, product_id, from_place_id, to_place_id, amount, ledger_id, note, user_email)
       SELECT ?, ?, ?, NULL, ?, ?, ?, ?, ? WHERE ${place}`
    ).bind(crypto.randomUUID(), accountId, line.id, line.stock_place_id, quantity, ledgerId,
      note ?? `${input.reason === 'VOID' ? 'Void' : 'Cancelled'} ${input.invoiceNumber ?? invoiceId}`, input.userEmail, ...placeValues));
  }
  return statements;
}
