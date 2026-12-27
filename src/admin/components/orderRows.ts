import { sendStates, sentDay } from './sendStates';
import type { InvoiceWithItems, SendSummary } from '../types';
import { refundProgress } from '../../lib/orderTrackingDomain';
import { roundUsd } from '../../components/shared/paymentClaimDomain';
import { readPersonalTeaMoney } from '../../lib/personalTeaMoney';
import { enteredNumber } from '../productUpdatePayload';
import { formatRupiah } from '../../lib/baliOrder';
import { baliSettled } from './baliSale';
import { baliReceipt } from '../../lib/baliReceipt';
import { usd } from './sendType';

/** One row of GET /api/invoices: the invoice with what the worker adds up for it. */
export type OrderFacts = InvoiceWithItems & { computed_total?: number; buyer_received_at?: string | null };

/** Where an order stands, as the words over the Sales list sort it. */
export type OrderPlace = 'draft' | 'unpaid' | 'ship' | 'done' | 'void';

export const isQuoteDraft = (order: Pick<OrderFacts, 'status' | 'quote_before_payment' | 'bali'>) =>
  !order.bali && order.status === 'Draft' && order.quote_before_payment === true;

/** Only the saved revision can be accepted. A requested quote can also carry a stored zero. */
export function quoteAcceptance(order: Pick<OrderFacts, 'status' | 'quote_before_payment' | 'bali' | 'shipping_quote_status' | 'shipping_quote_revision' | 'shipping_cost_usd' | 'computed_total'>) {
  if (!isQuoteDraft(order) || order.shipping_quote_status !== 'confirmed') return null;
  const revision = order.shipping_quote_revision;
  const shipping = readPersonalTeaMoney(enteredNumber(order.shipping_cost_usd), 'USD')?.amount;
  const subtotal = enteredNumber(order.computed_total);
  if (revision === undefined || !Number.isSafeInteger(revision) || revision < 0 ||
      shipping === undefined || subtotal === null || subtotal < 0) return null;
  return { revision, shipping, total: roundUsd(subtotal + shipping) };
}

export const orderTotal = (order: OrderFacts) => (Number(order.computed_total) || 0) + (Number(order.shipping_cost_usd) || 0);
const owed = (order: OrderFacts) => Number(order.payment?.outstanding_usd) || 0;

/** What an order still brings in: the worker's figure, or the whole total when it sent none. */
export const orderOwed = (order: OrderFacts) => (order.payment ? owed(order) : order.payment_status === 'paid' ? 0 : orderTotal(order));

/** The two currencies stay separate, even with both kinds of orders in one list. */
export function salesTotal(orders: OrderFacts[], outstanding: boolean): string {
  let dollars: number | null = null;
  let rupiah: number | null = null;
  for (const order of orders) {
    const { bali } = order;
    if (!bali) {
      const amount = outstanding ? orderOwed(order) : orderTotal(order);
      dollars = dollars === null ? amount : dollars + amount;
    } else {
      const active = baliReceipt({ ...order, bali }).bali;
      if (active.total_idr != null && (outstanding ? active.state === 'quoted' : baliSettled(active))) {
        const amount = outstanding ? active.total_idr - active.paid_idr : active.total_idr;
        rupiah = rupiah === null ? amount : rupiah + amount;
      }
    }
  }
  return [dollars === null ? null : usd(dollars), rupiah === null ? null : formatRupiah(rupiah)].filter(Boolean).join(' · ');
}

export function orderPlace(order: OrderFacts): OrderPlace {
  if (order.status === 'Void' || order.bali?.state === 'cancelled') return 'void';
  if (order.status === 'Draft') return 'draft';
  if (order.bali) {
    if (!baliSettled(order.bali) || order.payment_status !== 'paid') return 'unpaid';
    return order.status === 'Filled' ? 'done' : 'ship';
  }
  const settled = orderTotal(order) === 0 || (order.payment_status === 'paid' && owed(order) <= 0);
  if (!settled) return 'unpaid';
  return order.status === 'Filled' ? 'done' : 'ship';
}

/** Paid, its stock taken out, nothing left to quote or collect. */
export function canShip(order: OrderFacts): boolean {
  if (order.bali && (!baliSettled(order.bali) || order.stock_exception)) return false;
  return order.status === 'Pending' && order.shipping_quote_status !== 'requested' && order.payment_status === 'paid' && order.inventory_deducted && owed(order) <= 0;
}

export function canShipNoChargeOrder(order: OrderFacts): boolean {
  // The dedicated ship RPC rechecks a zero balance and deducts stock before
  // changing status. A shortage leaves the invoice Pending and stock intact.
  return !order.bali && order.status === 'Pending' && order.shipping_quote_status !== 'requested' && !order.stock_exception && Number(order.computed_total) === 0 && Number(order.shipping_cost_usd || 0) === 0;
}

/** The one thing about an order that asks for a look, or null when it runs as it should. */
export function orderTrouble(order: OrderFacts): string | null {
  if (order.status === 'Void') return refundProgress(order);
  if (order.stock_exception) return order.payment_status === 'paid' ? 'Paid, stock needs attention' : 'Stock needs attention';
  if (order.bali) {
    if (baliReceipt({ ...order, bali: order.bali }).bali.state === 'expired') return 'Hold expired';
    if (order.bali.state === 'unavailable') return 'Unavailable';
    if (order.bali.state === 'requested') return order.bali.method === 'gosend' ? 'Check fare' : 'Awaiting acceptance';
    if (order.bali.state === 'paid' && !order.inventory_deducted) return 'Check stock';
    return null;
  }
  if (isQuoteDraft(order)) return quoteAcceptance(order) ? 'Shipping saved' : 'Quote needed';
  if (order.status === 'Draft' && order.source_inquiry_id) return 'Pending request';
  if (order.status === 'Pending' && order.shipping_quote_status === 'requested') return order.payment_status === 'paid' ? 'Tea paid, shipping quote needed' : 'Shipping quote needed';
  if (order.status === 'Pending' && order.inventory_deducted && owed(order) > 0) return 'Shipping balance due';
  if (order.status === 'Pending' && order.payment_status === 'paid' && !order.inventory_deducted) return 'Stock not taken out yet';
  return null;
}

/**
 * The line under a name: what needs a look first, then what the person did
 * with the invoice, or where the parcel is once it has gone.
 */
export function orderWords(order: OrderFacts, send: SendSummary | null): string[] {
  const trouble = orderTrouble(order);
  if (order.bali) {
    const pickup = order.bali.method === 'pickup';
    const method = pickup ? 'Pickup' : 'GoSend';
    if (trouble) return [method, trouble];
    if (order.status === 'Filled') {
      const day = sentDay(order.fulfilled_at ?? null);
      return [method, [pickup ? 'Collected' : 'Dispatched', day].filter(Boolean).join(' ')];
    }
    if (canShip(order)) return [method, pickup ? 'Ready for pickup' : 'Ready to book'];
    return [method];
  }
  // The payment link is unavailable until acceptance. Only the next step matters here.
  if (trouble && isQuoteDraft(order)) return [trouble];
  const words = [trouble];
  if (order.status === 'Draft') words.push('Draft');
  if (order.status === 'Void') return words.filter((word): word is string => Boolean(word));
  if (order.status === 'Filled') {
    const received = sentDay(order.buyer_received_at ?? null);
    const shipped = sentDay(order.fulfilled_at ?? null);
    words.push(received ? `Received ${received}` : shipped ? `Shipped ${shipped}` : 'Shipped');
  } else if (canShipNoChargeOrder(order)) words.push('No charge, ready to ship');
  else if (send) words.push(...sendStates(send).filter(state => state.part === 'opened' || state.part === 'looked').map(state => state.label));
  return words.filter((word): word is string => Boolean(word));
}

/**
 * The send an order is, for the actions both share. Its money and status are
 * the order's own; what the person did with it comes from the list of sends,
 * when that list has it.
 */
export function sendFromOrder(order: OrderFacts, send?: SendSummary): SendSummary {
  const lines = (order.items?.length ?? 0);
  return {
    kind: 'invoice', id: order.id, title: order.invoice_number, to: order.customer_name || null, sent_at: order.created_at,
    live: order.status !== 'Void', teas: send?.teas || lines, total_usd: orderTotal(order), payment_status: order.payment_status,
    opened_times: send?.opened_times ?? 0, first_opened_at: send?.first_opened_at ?? null, last_opened_at: send?.last_opened_at ?? null,
    teas_opened: send?.teas_opened ?? 0, counted_before: send?.counted_before ?? 0, orders: 1,
    link: null, collection_id: null, status: order.status, payment_reported: (Number(order.payment?.claims_pending) || 0) > 0,
  };
}
