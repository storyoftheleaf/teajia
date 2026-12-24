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

/**
 * Callers alias invoices as i. A saved quote is private until the shop accepts.
 * A previous acceptance leaves a deadline even on reopening, so an older
 * tea-first order keeps its terms. Personal sellers and pickup are separate.
 */
export const US_QUOTE_DRAFT_SQL = `CASE WHEN i.status='Draft'
  AND i.fulfillment_method='us_shipping' AND i.order_payment_deadline IS NULL
  AND EXISTS (
    SELECT 1 FROM inquiries request JOIN accounts shop ON shop.id=request.account_id
    WHERE request.id=i.source_inquiry_id AND request.account_id=i.account_id
      AND request.source='website' AND shop.slug='teajia-bali' AND shop.personal_inventory_user_id IS NULL
  ) THEN 1 ELSE 0 END`;

export const US_QUOTE_NOT_READY = 'Confirm shipping and accept the order before taking payment.';
