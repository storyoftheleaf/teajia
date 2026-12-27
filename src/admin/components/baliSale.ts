import { formatRupiah, MAX_BALI_FARE_IDR, type BaliOrder } from '../../lib/baliOrder';
import { baliReceipt, type BaliReceipt } from '../../lib/baliReceipt';
import { enteredNumber } from '../productUpdatePayload';
import type { InvoicePaymentRecord, InvoiceWithItems } from '../types';

/** Keep the weight in the sheet's quantity column when the cart also included it in the name. */
export function baliLineName(name: string, quantity: number, unit?: 'g' | 'unit'): string {
  if (unit === 'unit') return name;
  const suffix = /(?:\(\s*(\d+(?:\.\d+)?)\s*g\s*\)|\s+(\d+(?:\.\d+)?)\s*g)\s*$/i.exec(name);
  if (!suffix || Number(suffix[1] ?? suffix[2]) !== quantity) return name;
  return name.slice(0, suffix.index).trimEnd() || name;
}

/** A tracking reference is plain text, shared only with the buyer on this order. */
export function goSendTracking(order: InvoiceWithItems, typed?: string) {
  if (order.bali?.method !== 'gosend') return undefined;
  return (typed ?? order.tracking_number)?.trim() || undefined;
}

/** The operator can type digits or paste the shop's own Rp40.000. Never strip a decimal or a sign. */
export function enteredRupiah(text: string): number | null {
  const digits = text.trim().replace(/^Rp\s*/i, '');
  if (!/^(?:[0-9]+|[1-9][0-9]{0,2}(?:\.[0-9]{3})+)$/.test(digits)) return null;
  const value = enteredNumber(digits.replace(/\./g, ''));
  return Number.isSafeInteger(value) ? value : null;
}

export function baliQuote(bali: BaliOrder, text: string) {
  const fare = bali.method === 'pickup' ? 0 : enteredRupiah(text);
  if (bali.state !== 'requested' || fare === null || fare > MAX_BALI_FARE_IDR ||
      !Number.isSafeInteger(bali.revision) || bali.revision < 0 ||
      !Number.isSafeInteger(bali.subtotal_idr) || bali.subtotal_idr <= 0) return null;
  const total = bali.subtotal_idr + fare;
  if (!Number.isSafeInteger(total)) return null;
  return {
    bali_action: 'quote', expected_shipping_quote_revision: bali.revision,
    bali_fare_idr: fare, expected_total_idr: total,
  } as const;
}

export function baliSettled(bali: BaliOrder): boolean {
  return bali.state === 'paid' && bali.paid_idr > 0
    && bali.paid_idr === baliReceipt({ bali, status: 'Pending' }).bali.total_idr;
}

export function canCancelBali(order: InvoiceWithItems): boolean {
  return !!order.bali && (order.status === 'Draft' || order.status === 'Pending')
    && order.bali.state !== 'cancelled' && order.payment?.claims_pending === 0;
}

/** A cancellation only creates a debt. Record the single full transfer after the seller made it. */
export function baliRefund(order: InvoiceWithItems, raw: string) {
  const { bali } = order;
  const amount = enteredRupiah(raw);
  if (!bali || order.status !== 'Void' || bali.state !== 'cancelled' || !order.refund_required ||
    order.payment?.claims_pending !== 0 || amount == null || amount <= 0 ||
    amount !== bali.paid_idr || amount !== bali.total_idr) return null;
  return { amount_idr: amount, request_id: `bali_refund_${order.id}` };
}

/** A reported transfer must name this invoice, currency and full amount. A claim never counts as a receipt. */
export function matchesBaliClaim(order: InvoiceWithItems, claim: InvoicePaymentRecord): boolean {
  return claim.invoice_id === order.id && claim.claimed_by === 'customer' && claim.status === 'claimed'
    && claim.currency === 'IDR' && claim.amount_original != null && claim.amount_original === order.bali?.total_idr;
}

export function baliTransfer(order: InvoiceWithItems, raw: string, reference: string, claim?: InvoicePaymentRecord) {
  const { bali } = order;
  const amount = enteredRupiah(raw);
  if (!bali || order.status !== 'Pending' || order.payment_status !== 'unpaid'
    || bali.paid_idr !== 0 || !Number.isSafeInteger(bali.revision) || bali.revision < 0
    || amount === null || amount <= 0 || amount !== bali.total_idr) return null;
  // A buyer who reported on time can still have that transfer checked after the hold ends.
  const reported = Boolean(order.payment && order.payment.claims_pending > 0);
  if (claim) return reported && (bali.state === 'quoted' || bali.state === 'expired') && matchesBaliClaim(order, claim)
    ? { kind: 'confirm', id: claim.id } as const : null;
  const receipt = baliReceipt({ ...order, bali });
  if (reported || !(receipt.deadlineMs > Date.now()) || receipt.bali.state !== 'quoted' || receipt.bali.total_idr !== amount) return null;
  // One full transfer per accepted revision. A lost answer or a second tab retries the same ledger write.
  return { kind: 'record', input: {
    amount_idr: amount, method_label: 'Bank transfer', request_id: `bali_payment_${order.id}_${bali.revision}`,
    ...(reference.trim() ? { reference: reference.trim() } : {}),
  } } as const;
}

export function baliReply(order: BaliReceipt, url?: string): string | null {
  const { bali, canPay } = baliReceipt(order);
  if (bali.state === 'unavailable') {
    return 'We couldn’t get a GoSend driver for this trip. There’s nothing to pay. You can choose free pickup in Ubud or ask us to check again on your order page.';
  }
  if (!url || !canPay || bali.total_idr == null || bali.fare_idr == null) return null;
  const trip = bali.method === 'pickup'
    ? 'Pickup in Ubud is free. Let’s arrange a time.'
    : `GoSend from Ubud is ${formatRupiah(bali.fare_idr)}. We’ll book a driver once your transfer arrives.`;
  return `Thanks for your order! ${trip} Your total is ${formatRupiah(bali.total_idr)}. You can pay here ${url}`;
}
