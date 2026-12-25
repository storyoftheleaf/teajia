export interface AsyncResultGuard {
  isCurrent: () => boolean;
  cancel: () => void;
}

export function createAsyncResultGuard(): AsyncResultGuard {
  let current = true;
  return {
    isCurrent: () => current,
    cancel: () => { current = false; },
  };
}

export type TrackingResult<T> =
  | { status: 'found'; inquiry: T }
  | { status: 'missing' }
  | { status: 'unavailable' };

/** The API returns null only for 404. A failed connection cannot prove absence. */
export async function loadTrackingRequest<T>(load: () => Promise<T | null>): Promise<TrackingResult<T>> {
  try {
    const inquiry = await load();
    return inquiry === null ? { status: 'missing' } : { status: 'found', inquiry };
  } catch { return { status: 'unavailable' }; }
}

// Shared with the worker that prices each requested pack and names the invoice line.
export function inquiryPacking(item: Record<string, any>): { packGrams: number; packs: number } | null {
  const packGrams = item.packGrams ?? item.quantityGrams ?? item.qty;
  const packs = item.packs ?? 1;
  if (!Number.isInteger(packGrams) || packGrams <= 0 || packGrams > 9999
    || !Number.isInteger(packs) || packs < 1 || packs > 99
    || (item.quantityGrams != null && packGrams * packs !== item.quantityGrams)) return null;
  return { packGrams, packs };
}

export function inquiryPackingLabel(item: Record<string, any>): string {
  const packing = inquiryPacking(item);
  if (!packing) return '';
  const amount = item.category === 'ware' ? `${packing.packGrams} pcs` : `${packing.packGrams} g`;
  return packing.packs > 1 ? `${packing.packs} × ${amount}` : amount;
}

export function trackingItemQuantity(item: { category?: string; quantityGrams?: number; packGrams?: number; packs?: number }): string {
  if (item.category !== 'tea') return `×${item.quantityGrams}`;
  const packs = Number(item.packs);
  const grams = Number(item.packGrams);
  if (Number.isInteger(packs) && packs > 0 && Number.isFinite(grams) && grams > 0) {
    return `${packs > 1 ? `${packs} × ` : ''}${grams}g`;
  }
  return `${item.quantityGrams}g`;
}

export interface AgreedOrderItem {
  id: string;
  product_id?: string | null;
  public_store_slug?: string | null;
  name: string;
  quantity: number;
  quantity_unit?: 'g' | 'unit';
  unit_price_usd: number;
  line_total_usd: number;
  reorder_path?: string | null;
}

export function agreedItemForDisplay(item: AgreedOrderItem) {
  return {
    id: item.product_id || item.id,
    lineKey: item.id,
    ...(item.reorder_path ? { reorderPath: item.reorder_path } : {}),
    name: item.name,
    category: item.quantity_unit === 'unit' ? 'ware' as const : 'tea' as const,
    quantityGrams: Number(item.quantity),
    pricePerGram: Number(item.unit_price_usd),
    totalPrice: Number(item.line_total_usd),
  };
}

/**
 * The saved order's lines for the receipt, each joined to the basket line it
 * came from.
 *
 * The shop answers with what it saved: its own price for each line, and a name
 * that carries the pack in brackets ("Ya Bao Cake (50 g)") for the invoice. The
 * receipt and the WhatsApp message state the pack themselves, so the basket's
 * plain name is kept. Each basket line is claimed once: 2 x 25 g and one 50 g
 * of the same tea weigh the same, and matching on tea and weight alone gave
 * both saved lines the first line's packing.
 */
export function receiptItems<T extends { id: string; name: string; quantityGrams: number; variant?: string; packGrams?: number; packs?: number }>(
  basket: readonly T[],
  saved: readonly AgreedOrderItem[],
) {
  const unclaimed = [...basket];
  const sameLine = (item: T, line: AgreedOrderItem) => item.id === line.product_id && item.quantityGrams === Number(line.quantity);
  // The saved name ends with the pack it was priced at, which tells two lines of one weight apart.
  const samePack = (item: T, line: AgreedOrderItem) => {
    const size = item.packGrams ?? item.quantityGrams;
    return new RegExp(`\\(${(item.packs ?? 1) > 1 ? `${item.packs} × ` : ''}${size} (g|pcs)\\)$`).test(line.name);
  };
  return saved.map(line => {
    const exact = unclaimed.findIndex(item => sameLine(item, line) && samePack(item, line));
    const at = exact >= 0 ? exact : unclaimed.findIndex(item => sameLine(item, line));
    const original = at >= 0 ? unclaimed.splice(at, 1)[0] : undefined;
    const agreed = agreedItemForDisplay(line);
    return { ...original, ...agreed, name: original?.name ?? agreed.name, variant: original?.variant || '' };
  });
}

/** Original intent remains evidence; the accepted invoice is what is sold. */
export function orderDisplayItems(inquiry: {
  items_json?: string;
  invoice_items?: AgreedOrderItem[];
  order?: { status?: string } | null;
} | null | undefined): (ReturnType<typeof agreedItemForDisplay> & { packGrams?: number; packs?: number; variant?: string })[] {
  if (inquiry?.order?.status !== 'Draft' && Array.isArray(inquiry?.invoice_items)) {
    return inquiry.invoice_items.map(agreedItemForDisplay);
  }
  try {
    const items = JSON.parse(inquiry?.items_json || '[]');
    return Array.isArray(items) ? items : [];
  } catch { return []; }
}

// The invoice adds its pack to the name. Only drop the second copy of the
// basket when every line, pack and amount still matches the saved request.
export function matchesOrderRequest(
  requested: ReturnType<typeof orderDisplayItems>,
  agreed: ReturnType<typeof orderDisplayItems>,
): boolean {
  return requested.length === agreed.length && requested.every((item, index) => {
    const sale = agreed[index];
    const quantity = trackingItemQuantity(item);
    const isTea = item.category === 'tea';
    const suffix = inquiryPackingLabel(item);
    return item.id === sale.id && item.quantityGrams === sale.quantityGrams &&
      isTea === (sale.category === 'tea') && item.totalPrice === sale.totalPrice &&
      ((suffix !== '' && sale.name === `${item.name} (${suffix})`) || (item.name === sale.name && quantity === trackingItemQuantity(sale)));
  });
}

export function refundProgress(
  order: { status?: string; refund_required?: boolean | number; refunded_usd?: number } | null | undefined,
  journey?: { stage: string } | null,
): string | null {
  if (order?.status !== 'Void') return null;
  if (order.refund_required) return Number(order.refunded_usd) > 0 ? 'Cancelled · refund in progress' : 'Cancelled · refund due';
  if (Number(order.refunded_usd) > 0) return 'Cancelled · refunded';
  // The buyer's closed stage already names the cancellation. Staff and old
  // receipts without a journey still need a visible status.
  return journey?.stage === 'closed' ? null : 'Cancelled';
}
