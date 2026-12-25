import { LISTING_OF_PRODUCT } from './listingOfProduct';
import { authorizeInvoiceLines, buildSettlementStatements, resolvePaymentRecipientUserId,
  type InvoiceSaleLineInput } from './teaMasterSales';
import { loadInvoiceLedgerTotals, loadLedgerInvoice, PAYMENT_EPSILON, settledUsd } from './invoiceDomain';
import { listStockPlaces, placeHoldingMost, readStockSplit, takeForSale, totalGuardFor, writeSplitStatements, type StockSplit } from './stockPlaces';

export type PaidStockResult = { state: 'not_due' | 'already_deducted' | 'deducted' | 'blocked'; reason?: string };

/**
 * The confirmed ledger, never a customer claim or a stale status word, authorizes this transition.
 *
 * `takenByHand` is the seller's word that the order's tea and pieces already
 * left the shelf outside the invoice (a hand-over counted off in Stock before
 * the money came, as with Max's TJB-00008). The order is settled exactly as a
 * paid order is, ready to mark handed over, but no stock moves a second time.
 * A later cancel still returns the goods, because they come back physically.
 */
export async function deductStockForPaidInvoice(
  env: { DB: D1Database },
  input: { accountId: string; invoiceId: string; actorUserId: string; actorRole: string; actorEmail: string | null; allowZeroTotal?: boolean; takenByHand?: boolean },
): Promise<PaidStockResult> {
  const { accountId, invoiceId } = input;
  const invoice = await env.DB.prepare(
    `SELECT * FROM invoices WHERE id=? AND account_id=? AND deleted_at IS NULL`
  ).bind(invoiceId, accountId).first() as Record<string, any> | null;
  if (!invoice || invoice.status === 'Void' || invoice.status === 'Filled') return { state: 'not_due' };
  if (Number(invoice.inventory_deducted) === 1) return { state: 'already_deducted' };
  const priced = await loadLedgerInvoice(env, invoiceId, accountId);
  if (!priced || (priced.total_usd <= 0 && !input.allowZeroTotal)) return { state: 'not_due' };
  const ledger = await loadInvoiceLedgerTotals(env, [invoiceId]);
  if (settledUsd(ledger.get(invoiceId)) < priced.total_usd - PAYMENT_EPSILON) return { state: 'not_due' };

  const token = crypto.randomUUID();
  const claimed = await env.DB.prepare(
    `UPDATE invoices SET fulfillment_claim_token=?, fulfillment_claimed_at=datetime('now')
      WHERE id=? AND account_id=? AND inventory_deducted=0 AND status IN ('Draft','Pending')
        AND (fulfillment_claim_token IS NULL OR fulfillment_claimed_at IS NULL
          OR fulfillment_claimed_at < datetime('now','-5 minutes')) RETURNING id`
  ).bind(token, invoiceId, accountId).first();
  if (!claimed) return { state: 'blocked', reason: 'invoice_busy' };
  const release = async () => {
    try {
      await env.DB.prepare(
        `UPDATE invoices SET fulfillment_claim_token=NULL, fulfillment_claimed_at=NULL
         WHERE id=? AND account_id=? AND fulfillment_claim_token=?`
      ).bind(invoiceId, accountId, token).run();
    } catch { /* a failed cleanup will expire with the invoice lease */ }
  };

  try {
    // Recheck money after obtaining the invoice lease; shipping may have changed.
    const current = await loadLedgerInvoice(env, invoiceId, accountId);
    const currentLedger = await loadInvoiceLedgerTotals(env, [invoiceId]);
    if (!current || (current.total_usd <= 0 && !input.allowZeroTotal) ||
      settledUsd(currentLedger.get(invoiceId)) < current.total_usd - PAYMENT_EPSILON) {
      await release();
      return { state: 'not_due' };
    }
    const lineResult = await env.DB.prepare(
      `SELECT id,product_id,custom_name,quantity,price_at_sale,quantity_unit,stock_owner_user_id,
              sales_grant_id,owner_share_type,owner_share_value,stock_place_id
       FROM invoice_line_items WHERE invoice_id=? AND account_id=?`
    ).bind(invoiceId, accountId).all();
    const lines = (lineResult.results ?? []) as Array<Record<string, any>>;
    if (lines.length === 0) { await release(); return { state: 'blocked', reason: 'invoice_has_no_lines' }; }

    const sellerUserId = String(invoice.sold_by_user_id || input.actorUserId);
    let sellerRole = input.actorRole;
    if (invoice.sold_by_user_id) {
      const seller = await env.DB.prepare(
        `SELECT u.platform_role,am.role,am.status AS membership_status FROM users u
         LEFT JOIN account_members am ON am.user_id=u.id AND am.account_id=?
         WHERE u.id=? LIMIT 1`
      ).bind(accountId, sellerUserId).first() as Record<string, any> | null;
      if (!seller) { await release(); return { state: 'blocked', reason: 'invoice_seller_not_authorized' }; }
      sellerRole = ['platform_owner','platform_admin'].includes(String(seller.platform_role || '')) ||
        (seller.role === 'owner' && seller.membership_status === 'active') ? 'owner' : 'staff';
      if (sellerRole === 'staff' && seller.membership_status !== 'active') {
        await release(); return { state: 'blocked', reason: 'invoice_seller_not_authorized' };
      }
    }
    const authorized = await authorizeInvoiceLines(env, {
      accountId, actorUserId: sellerUserId,
      actorRole: sellerRole,
      lines: lines as InvoiceSaleLineInput[],
    });
    const quantities = new Map<string, number>();
    for (const line of authorized) if (line.product_id) {
      quantities.set(line.product_id, (quantities.get(line.product_id) ?? 0) + Number(line.quantity));
    }
    const products = new Map<string, Record<string, any>>();
    if (input.takenByHand) quantities.clear();
    for (const [productId, quantity] of quantities) {
      const product = await env.DB.prepare(
        `SELECT id,type,quantity_units,stock_grams,status,source_compass_entry_id FROM products WHERE id=? AND account_id=?`
      ).bind(productId, accountId).first() as Record<string, any> | null;
      const otherHolds = await env.DB.prepare(
        `SELECT COALESCE(SUM(held_grams),0) AS held FROM stock_holds
         WHERE account_id=? AND product_id=? AND invoice_id!=?
           AND (expires_at IS NULL OR julianday(expires_at) > julianday('now'))`
      ).bind(accountId, productId, invoiceId).first() as { held: number } | null;
      if (!product || quantity > Number((product.type === 'Teaware' ? product.quantity_units : product.stock_grams) || 0) - Number(otherHolds?.held || 0)) {
        await release();
        return { state: 'blocked', reason: `insufficient_stock:${productId}` };
      }
      products.set(productId, product);
    }

    // Where each line's tea is taken from (worker/src/stockPlaces.ts): the place
    // chosen on the invoice, else the place holding the most of it. The line
    // keeps the place it was taken from, so a void puts it back there.
    const places = await listStockPlaces(env.DB, accountId);
    const chosenPlace = new Map(lines.map(line => [String(line.id), line.stock_place_id ? String(line.stock_place_id) : null]));
    const splits = new Map<string, { before: StockSplit; after: StockSplit }>();
    const takenFrom = new Map<string, string | null>();
    if (places.length && !input.takenByHand) for (const line of authorized) {
      if (!line.product_id || !products.has(line.product_id)) continue;
      const product = products.get(line.product_id)!;
      const column = product.type === 'Teaware' ? 'quantity_units' : 'stock_grams';
      if (!splits.has(line.product_id)) {
        const before = await readStockSplit(env.DB, accountId, line.product_id, Number(product[column] || 0), places);
        splits.set(line.product_id, { before, after: before });
      }
      const split = splits.get(line.product_id)!;
      const asked = chosenPlace.get(String(line.id));
      const placeId = asked && places.some(place => place.id === asked) ? asked : placeHoldingMost(split.after);
      split.after = takeForSale(split.after, placeId, Number(line.quantity));
      takenFrom.set(String(line.id), placeId);
    }

    const stmts: D1PreparedStatement[] = [];
    for (const [lineId, placeId] of takenFrom) stmts.push(env.DB.prepare(
      `UPDATE invoice_line_items SET stock_place_id=? WHERE id=? AND account_id=?`
    ).bind(placeId, lineId, accountId));
    for (const line of authorized) stmts.push(env.DB.prepare(
      `UPDATE invoice_line_items SET stock_owner_user_id=?,sales_grant_id=?,owner_share_type=?,owner_share_value=?,quantity_unit=?
       WHERE id=? AND account_id=?`
    ).bind(line.stock_owner_user_id, line.sales_grant_id, line.owner_share_type, line.owner_share_value,line.quantity_unit??'g', line.id, accountId));
    for (const [productId, quantity] of quantities) {
      const product = products.get(productId)!;
      const column = product.type === 'Teaware' ? 'quantity_units' : 'stock_grams';
      stmts.push(env.DB.prepare(
        `UPDATE products SET ${column}=CASE WHEN COALESCE(${column},0) - COALESCE((SELECT SUM(held_grams)
          FROM stock_holds WHERE account_id=? AND product_id=? AND invoice_id!=?
          AND (expires_at IS NULL OR julianday(expires_at) > julianday('now'))),0) >= ?
          THEN COALESCE(${column},0)-? ELSE -1 END
         WHERE id=? AND account_id=? AND EXISTS (SELECT 1 FROM invoices WHERE id=? AND account_id=? AND fulfillment_claim_token=?)`
      ).bind(accountId, productId, invoiceId, quantity, quantity, productId, accountId, invoiceId, accountId, token));
      if (column === 'stock_grams') stmts.push(env.DB.prepare(
        `UPDATE product_listings SET stock_grams=MAX(0,COALESCE(stock_grams,0)-?),updated_at=datetime('now')
         WHERE ${LISTING_OF_PRODUCT} AND EXISTS (SELECT 1 FROM invoices WHERE id=? AND account_id=? AND fulfillment_claim_token=?)`
      ).bind(quantity, productId, invoiceId, accountId, token));
      const ledgerId = crypto.randomUUID();
      stmts.push(env.DB.prepare(
        `INSERT INTO stock_ledger (id,product_id,delta,balance_after,movement_unit,reason,source_invoice_id,source_invoice_number,user_email,note,account_id)
         SELECT ?,?,-?,p.${column},'${product.type === 'Teaware' ? 'unit' : 'gram'}','PAYMENT_CONFIRMED',?,?,?,'Reserved for paid order',?
         FROM products p WHERE p.id=? AND p.account_id=?
         AND EXISTS (SELECT 1 FROM invoices WHERE id=? AND account_id=? AND fulfillment_claim_token=?)`
      ).bind(ledgerId, productId, quantity, invoiceId, invoice.invoice_number, input.actorEmail, accountId,
        productId, accountId, invoiceId, accountId, token));
      const split = splits.get(productId);
      if (split) stmts.push(...writeSplitStatements(env.DB,
        { accountId, productId, email: input.actorEmail, note: `Invoice ${invoice.invoice_number ?? invoiceId}`, ledgerId },
        split.before, split.after, totalGuardFor(accountId, productId, column, split.after.total)));
      if (Number(product[column]) - quantity <= 0 && product.status !== 'Sold Out') {
        stmts.push(env.DB.prepare("UPDATE products SET status='Sold Out',sold_out_at=datetime('now') WHERE id=? AND account_id=?")
          .bind(productId, accountId));
        stmts.push(env.DB.prepare(`UPDATE product_listings SET status='Sold Out',updated_at=datetime('now') WHERE ${LISTING_OF_PRODUCT}`)
          .bind(productId));
        if (product.source_compass_entry_id) stmts.push(env.DB.prepare(
          "UPDATE tea_compass_entries SET status='depleted',updated_at=datetime('now') WHERE id=? AND status='in_stock'"
        ).bind(product.source_compass_entry_id));
      }
    }
    stmts.push(env.DB.prepare('DELETE FROM stock_holds WHERE invoice_id=? AND account_id=?').bind(invoiceId, accountId));
    if (input.takenByHand) stmts.push(env.DB.prepare(
      `INSERT INTO activity_logs (id, action, details, user_email, entity_type, entity_id, account_id)
       SELECT ?, 'INVOICE_STOCK_TAKEN_BY_HAND', ?, ?, 'invoice', ?, ?
       WHERE EXISTS (SELECT 1 FROM invoices WHERE id=? AND account_id=? AND fulfillment_claim_token=?)`
    ).bind(crypto.randomUUID(), `Invoice ${invoice.invoice_number ?? invoiceId}: stock already taken out by hand, none taken again`,
      input.actorEmail, invoiceId, accountId, invoiceId, accountId, token));
    stmts.push(...buildSettlementStatements(env, {
      accountId,
      invoice: { ...invoice, sold_by_user_id: sellerUserId },
      lines: authorized as unknown as Array<Record<string, unknown>>,
    }));
    stmts.push(env.DB.prepare(
      `UPDATE invoices SET sold_by_user_id=COALESCE(sold_by_user_id,?),
        payment_recipient_user_id=COALESCE(payment_recipient_user_id,?),
        status='Pending',inventory_deducted=1,stock_exception=NULL,
        fulfillment_claim_token=NULL,fulfillment_claimed_at=NULL
       WHERE id=? AND account_id=? AND fulfillment_claim_token=? AND inventory_deducted=0`
    ).bind(sellerUserId, resolvePaymentRecipientUserId(authorized), invoiceId, accountId, token));
    await env.DB.batch(stmts);
    return { state: 'deducted' };
  } catch (error) {
    await release();
    return { state: 'blocked', reason: /stock_grams cannot be negative/i.test(String(error))
      ? 'insufficient_stock' : (error instanceof Error ? error.message : 'stock_deduction_failed') };
  }
}

/**
 * Money on an order was just confirmed: take its stock if that settled it, and
 * leave the reason on the order when the shelf could not give it. Every door
 * that confirms money (the Payments panel, Mark paid, PayPal, the agent tools)
 * runs this one step.
 */
export async function takeStockForConfirmedPayment(
  env: { DB: D1Database }, invoiceId: string,
  by: { accountId: string; userId: string; role: string; email?: string | null },
): Promise<PaidStockResult> {
  const stock = await deductStockForPaidInvoice(env, {
    accountId: by.accountId, invoiceId, actorUserId: by.userId,
    actorRole: by.role, actorEmail: by.email ?? null,
  });
  if (stock.state === 'blocked') {
    await env.DB.prepare('UPDATE invoices SET stock_exception=? WHERE id=? AND account_id=? AND inventory_deducted=0')
      .bind(stock.reason || 'stock_deduction_failed', invoiceId, by.accountId).run();
  }
  return stock;
}
