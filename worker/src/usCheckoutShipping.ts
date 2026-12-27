type ParcelLine = { quantity: number; quantity_unit: string };

/** A single approved parcel profile for retail tea exports. */
export function quoteUsCheckoutShipping(
  lines: ParcelLine[],
  rateUsdPerKg: string | undefined,
  packagingGrams: string | undefined,
  maxPackedGrams: string | undefined,
): { usd: number; packedGrams: number } | null {
  if (!/^\d+(\.\d{1,2})?$/.test(rateUsdPerKg ?? '') ||
      !/^\d+$/.test(packagingGrams ?? '') || !/^\d+$/.test(maxPackedGrams ?? '') ||
      !lines.length || lines.some(line => line.quantity_unit !== 'g' ||
        !Number.isSafeInteger(line.quantity) || line.quantity <= 0)) return null;

  const rateCents = Math.round(Number(rateUsdPerKg) * 100);
  const maxGrams = Number(maxPackedGrams);
  const packedGrams = lines.reduce((sum, line) => sum + line.quantity, Number(packagingGrams));
  const costInThousandthsOfACent = packedGrams * rateCents;
  if (rateCents <= 0 || !Number.isSafeInteger(maxGrams) || !Number.isSafeInteger(costInThousandthsOfACent) ||
      packedGrams > maxGrams) return null;

  const cents = Math.round(costInThousandthsOfACent / 1000);
  return cents > 0 ? { usd: cents / 100, packedGrams } : null;
}

// Callers supply the invoice as i. Even after old holds are cleaned up, every
// stocked line must still be covered before this checkout can take payment.
export const CHECKOUT_HOLD_DEADLINE_SQL = `CASE WHEN NOT EXISTS (
            SELECT 1 FROM invoice_line_items li
            WHERE li.invoice_id = i.id AND li.account_id = i.account_id AND li.product_id IS NOT NULL
            GROUP BY li.product_id
            HAVING SUM(li.quantity) > COALESCE((
              SELECT SUM(h.held_grams) FROM stock_holds h
              WHERE h.invoice_id = i.id AND h.account_id = i.account_id AND h.product_id = li.product_id
                AND julianday(h.expires_at) > julianday('now')
            ), 0)
          ) THEN CASE WHEN i.order_payment_deadline IS NOT NULL THEN
            CASE WHEN julianday(i.order_payment_deadline)>julianday('now') THEN i.order_payment_deadline END
          ELSE (
            SELECT h.expires_at FROM stock_holds h
            WHERE h.invoice_id = i.id AND h.account_id = i.account_id
              AND julianday(h.expires_at) > julianday('now')
            ORDER BY julianday(h.expires_at) LIMIT 1
          ) END END`;

// All of these expressions refer to the same invoice alias, i.
export const US_WEBSITE_ORDER_SQL = `(i.fulfillment_method='us_shipping'
  AND EXISTS (
    SELECT 1 FROM inquiries request JOIN accounts shop ON shop.id=request.account_id
    WHERE request.id=i.source_inquiry_id AND request.account_id=i.account_id
      AND request.source='website' AND shop.slug='teajia-bali' AND shop.personal_inventory_user_id IS NULL
  ))`;

/**
 * Callers alias invoices as i. A saved quote is private until the shop accepts.
 * A previous acceptance leaves a deadline even on reopening, so an older
 * tea-first order keeps its terms. Personal sellers and pickup are separate.
 */
// A new local order also waits for the shop. Legacy pickup has no local currency snapshot.
const unaccepted = `i.order_payment_deadline IS NULL AND (i.bali_method IS NOT NULL OR ${US_WEBSITE_ORDER_SQL})`;
export const US_QUOTE_DRAFT_SQL = `CASE WHEN i.status='Draft' AND ${unaccepted} THEN 1 ELSE 0 END`;

// Cancelling before acceptance ends the request whether postage was saved or
// still unknown. Accepted orders keep their deadline and payment history.
export const US_PRIVATE_QUOTE_SQL = `CASE WHEN (i.status='Draft' OR
  (i.status='Void' AND i.payment_status='unpaid'))
  AND ${unaccepted} THEN 1 ELSE 0 END`;

// Once stock has been deducted the invoice no longer needs a temporary hold.
export const US_CHECKOUT_HOLD_EXPIRED_SQL = `CASE WHEN i.status='Pending' AND i.inventory_deducted=0
  AND ${US_WEBSITE_ORDER_SQL} AND (${CHECKOUT_HOLD_DEADLINE_SQL}) IS NULL THEN 1 ELSE 0 END`;

export const US_QUOTE_NOT_READY = 'Confirm shipping and accept the order before taking payment.';
