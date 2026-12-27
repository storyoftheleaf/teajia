import type { InvoicePayment, OrderJourney } from './api';
import { BALI_PICKUP_REQUEST, baliPriceIdr, formatRupiah, MAX_BALI_FARE_IDR, type BaliOrder } from './baliOrder';

/** Display the same saved price in every currency setting, even after rates move. */
export function baliLinePrice(usd: number, bali: BaliOrder): string {
  return formatRupiah(baliPriceIdr(usd, bali.rate));
}

export type BaliReceipt = {
  bali: BaliOrder;
  status: string;
  journey?: OrderJourney | null;
  payment?: InvoicePayment | null;
};

// An old dollar-denominated link can still be in a returning buyer’s cache.
// Only hand off to the invoice’s private payment page, never to a generic pay link.
function isRupiahLink(href: string | null, total: number) {
  if (!href) return false;
  try {
    const { protocol, pathname, searchParams: query } = new URL(href, 'https://teajia.com');
    if (protocol !== 'https:' && protocol !== 'http:') return false;
    if (!/^\/people\/[^/]+\/pay\/?$/.test(pathname) || !query.get('t')) return false;
    const currency = query.get('currency');
    return (!currency || currency === 'IDR') && (!query.has('amount') || (currency === 'IDR' && Number(query.get('amount')) === total));
  } catch { return false; }
}

/** No prior fare or payment invitation survives the deadline, even on an open tab. */
export function baliReceipt({ bali, status, journey, payment }: BaliReceipt) {
  const pickup = bali.method === 'pickup';
  const deadline = bali.deadline ?? payment?.payment_deadline;
  const deadlineMs = deadline ? Date.parse(deadline) : NaN;
  const cancelled = status === 'Void' || bali.state === 'cancelled' || (journey?.stage === 'closed' && bali.state !== 'paid');
  const expired = bali.state === 'quoted' && (payment?.hold_expired || !(deadlineMs > Date.now()));
  const state = cancelled ? 'cancelled' : expired ? 'expired' : bali.state;
  const quote = state === 'quoted' && status === 'Pending';
  const total = (state === 'paid' || quote) && bali.fare_idr != null && bali.total_idr != null &&
    Number.isSafeInteger(bali.subtotal_idr) && bali.subtotal_idr > 0 &&
    Number.isSafeInteger(bali.fare_idr) && bali.fare_idr >= 0 && bali.fare_idr <= MAX_BALI_FARE_IDR &&
    (!pickup || bali.fare_idr === 0) &&
    Number.isSafeInteger(bali.total_idr) && bali.total_idr === bali.subtotal_idr + bali.fare_idr
    ? bali.total_idr : null;
  const pending = (quote || state === 'expired') && payment && payment.claims_pending > 0;
  const payable = quote && !pending && total != null && bali.paid_idr === 0 && Number.isFinite(bali.rate) && bali.rate > 0 &&
    Number.isSafeInteger(bali.revision) && bali.revision >= 0 &&
    (!payment?.bali || (payment.bali.state === 'quoted' && payment.bali.method === bali.method &&
      payment.bali.revision === bali.revision && payment.bali.total_idr === total && payment.bali.paid_idr === 0));
  const canPayCash = pickup && payable;
  const canPay = payable && Boolean(payment?.has_methods && isRupiahLink(payment.pay_url, total));
  const shown: BaliOrder = { ...bali, state, total_idr: total };
  const stage = (stage: OrderJourney['stage'], label: string, detail: string | null = null): OrderJourney =>
    ({ stage, label, detail, at: journey?.stage === stage ? journey.at : null });
  const describe = (): OrderJourney => {
    if (state === 'cancelled') return stage('closed', 'Order cancelled');
    if (state === 'paid') {
      if (pickup && (status === 'Filled' || journey?.stage === 'sent')) return { ...stage('closed', 'Picked up in Ubud'), at: journey?.at ?? null };
      if (journey?.stage === 'sent' || journey?.stage === 'closed') return journey;
      return stage('paid', 'Paid in full', pickup ? 'We’ll confirm your pickup in Ubud privately.' : 'We’ll let you know when your tea is on its way.');
    }
    if (pending) return stage('confirmed', 'Payment reported', 'We’re checking your transfer. Please wait for confirmation.');
    if (state === 'expired') return stage('received', 'Quote expired', 'Contact the shop before sending a payment.');
    if (state === 'unavailable') return stage('received', 'GoSend is unavailable', 'We couldn’t confirm this trip. Pick up your tea in Ubud or ask us to check the route again later.');
    if (state === 'quoted' && total == null) return stage('received', 'Please check with the shop', 'We couldn’t verify the quote. Contact us before paying.');
    if (quote && total != null) {
      return stage(bali.paid_idr > 0 ? 'part_paid' : 'awaiting_payment', pickup ? 'Pickup in Ubud' : 'Your delivery quote',
        canPayCash ? (canPay ? 'Pay cash at pickup or transfer the total in advance.' : 'Pay in cash when you collect your order.') :
          !canPay ? 'Contact the shop to arrange payment.' :
          'We’ve checked the route. Please confirm you’ll be there to receive your tea.');
    }
    return pickup
      ? stage('received', 'Pickup requested', BALI_PICKUP_REQUEST)
      : stage('received', 'Waiting for the fare', 'The shop is checking whether a driver can reach your pin.');
  };
  return { bali: shown, journey: describe(), canPay, canPayCash, deadline, deadlineMs, amount: formatRupiah(total ?? bali.subtotal_idr) };
}
