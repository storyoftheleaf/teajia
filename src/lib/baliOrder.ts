/** Local shop orders keep the accepted price in whole rupiah. No live conversion on a receipt. */
export const MAX_BALI_FARE_IDR = 999_999_999;
export const BALI_PICKUP_CASH = 'Cash at pickup';
export const BALI_PICKUP_REQUEST = 'We’ll arrange a time and place in Ubud. You can pay cash at pickup.';

/** Show one local collection deadline in the receipt, shop reply and confirmation email. */
export function baliHoldTime(deadline: string) {
  return new Date(deadline).toLocaleString('en-GB', {
    timeZone: 'Asia/Makassar', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit',
  }) + ' Bali time';
}

export type BaliMethod = 'gosend' | 'pickup';
export interface BaliOrder {
  method: BaliMethod;
  state: 'requested' | 'unavailable' | 'quoted' | 'expired' | 'paid' | 'cancelled';
  /** Rupiah per USD at the time the catalogue lines were priced. */
  rate: number;
  subtotal_idr: number;
  fare_idr: number | null;
  total_idr: number | null;
  paid_idr: number;
  revision: number;
  deadline: string | null;
}

/** Match the storefront's whole-thousand shelf price on each catalogue line.
 * The courier fare is entered in whole rupiah and never takes this rounding. */
export function baliPriceIdr(usd: number, rate: number): number {
  if (!Number.isFinite(usd) || usd < 0 || !Number.isFinite(rate) || rate <= 0) return NaN;
  // Remove the fractional residue from multiplying a stored per-gram price by its weight.
  const lineUsd = Math.round(usd * 100) / 100;
  const price = Math.ceil(lineUsd * rate / 1000) * 1000;
  return Number.isSafeInteger(price) ? price : NaN;
}

const rupiah = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 });
export function formatRupiah(amount: number): string {
  return Number.isSafeInteger(amount) && amount >= 0 ? 'Rp' + rupiah.format(amount) : '—';
}
