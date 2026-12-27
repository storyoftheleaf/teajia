import { BALI_PICKUP_CASH, BALI_PICKUP_REQUEST, MAX_BALI_FARE_IDR, baliPriceIdr, formatRupiah, type BaliMethod, type BaliOrder } from '../../src/lib/baliOrder';
import { currencyInText } from '../../src/lib/currency';
import { goSendArea } from '../../src/lib/goSendAreas';
import { idList, ID_LIST } from './idList';
import type { PaymentMethodRow } from './profileDomain';
import { CHECKOUT_HOLD_DEADLINE_SQL } from './usCheckoutShipping';

const UBUD_PICKUP_DESTINATION = 'Pickup in Ubud, Bali';

// The destination appears on the tracking link. Only the area may leave
// Sales, and its estimate is never a fare.
export function baliDestination(method: BaliMethod, location: string): string {
  if (method === 'pickup') return UBUD_PICKUP_DESTINATION;
  return goSendArea(location)?.location ?? 'GoSend from Ubud, Bali';
}

// Fields needed to rebuild a receipt from an invoice, never from query parameters.
// The stock hold is verified independently before a payment is offered.
export const BALI_COLUMNS = `i.bali_method,i.bali_rate,i.bali_subtotal_idr,i.bali_fare_idr,
  i.bali_unavailable,i.shipping_quote_revision,i.order_payment_deadline`;

export function baliOrder(row: Record<string, any> | undefined | null): BaliOrder | undefined {
  if (!row || (row.bali_method !== 'gosend' && row.bali_method !== 'pickup')) return;
  const deadline = row.order_payment_deadline as string | null;
  const fare = row.bali_fare_idr as number | null;
  const subtotal = Number(row.bali_subtotal_idr);
  const total = fare == null ? null : subtotal + fare;
  const paid = row.payment_status === 'paid';
  const active = Date.parse(deadline ?? '') > Date.now() &&
    (!('active_deadline' in row) || Boolean(row.active_deadline));
  const state: BaliOrder['state'] = row.status === 'Void' ? 'cancelled' : paid ? 'paid'
    : row.status === 'Draft' ? row.bali_unavailable ? 'unavailable' : 'requested'
    : active && total !== null ? 'quoted' : 'expired';
  return {
    method: row.bali_method, state, rate: row.bali_rate, subtotal_idr: subtotal,
    fare_idr: fare, total_idr: total, paid_idr: paid && total !== null ? total : 0,
    revision: row.shipping_quote_revision, deadline,
  };
}

export async function loadBaliOrders(db: D1Database, ids: string[], accountId?: string): Promise<Map<string, BaliOrder>> {
  const orders = new Map<string, BaliOrder>();
  if (!ids.length) return orders;
  const rows = await db.prepare(
    `SELECT i.id,i.status,i.payment_status,${BALI_COLUMNS}, ${CHECKOUT_HOLD_DEADLINE_SQL} AS active_deadline
     FROM invoices i WHERE i.id IN ${ID_LIST} AND i.bali_method IS NOT NULL
       ${accountId ? 'AND i.account_id=?' : ''}`
  ).bind(idList(ids), ...(accountId ? [accountId] : [])).all();
  for (const row of rows.results ?? []) {
    const local = baliOrder(row);
    if (local) orders.set(String(row.id), local);
  }
  return orders;
}

export function baliShelfTotal(lines: Array<{ quantity: number; price_at_sale: number }>, rate: number): number {
  // Catalogue packs are already priced in USD. Undo fractional per-gram storage
  // before converting so 25 * 0.28 never pushes an exact price up one step.
  return lines.reduce((sum, line) => sum + baliPriceIdr(line.quantity * line.price_at_sale, rate), 0);
}

/** Keep the seller attribution separate from the account that takes the money.
 * Unassigned shop stock has no individual payee. The flagship's older owner
 * records live in account_members, with a nullable accounts.owner_user_id. */
export async function baliPaymentRecipient(db: D1Database, accountId: string, stockOwner: string | null) {
  if (stockOwner) return stockOwner;
  const owners = await db.prepare(`SELECT m.user_id FROM accounts a
    JOIN account_members m ON m.account_id=a.id AND m.status='active' AND m.role='owner'
    WHERE a.id=? AND (a.owner_user_id IS NULL OR a.owner_user_id=m.user_id)
    LIMIT 2`).bind(accountId).all<{ user_id: string }>();
  return owners.results.length === 1 ? owners.results[0].user_id : null;
}

export function baliBank(method: Pick<PaymentMethodRow, 'method_type'|'label'|'instructions'|'account_identifier'>): boolean {
  if (method.method_type !== 'bank_transfer' || !(method.account_identifier?.trim() || method.instructions?.trim())) return false;
  const text = [method.label, method.instructions].filter(Boolean).join(' ');
  return (currencyInText(text) === 'IDR' || /\brupiah\b/i.test(text)) &&
    !/\b(?:USD|EUR|AUD|CAD|GBP|SGD|TWD|CNY|MYR|JPY|HKD|ACH|routing number)\b/i.test(text);
}

export function baliAwaitingMessage(local: BaliOrder): string {
  if (local.state === 'cancelled') return 'This order was cancelled.';
  if (local.state === 'expired') return 'The hold ended. Contact the shop before paying.';
  if (local.state === 'unavailable') return 'GoSend is unavailable. Choose pickup in Ubud or ask us to check again.';
  if (local.method === 'pickup') return BALI_PICKUP_REQUEST;
  return 'We’ll check the fare from Ubud and confirm the total before you pay.';
}

export const BALI_ORDER_LOCK = 'This Bali order has a fixed rupiah price. Use its delivery and transfer actions in Sales.';
export const BALI_STALE = 'The order changed. Review the latest delivery details first.';

export function verifyBaliFare(order: BaliOrder, fare: unknown, reviewedTotal: unknown) {
  if (typeof fare !== 'number' || !Number.isSafeInteger(fare) || fare < 0 || fare > MAX_BALI_FARE_IDR
      || (order.method === 'pickup' && fare !== 0)) {
    return { error: order.method === 'pickup' ? 'Pickup is free.' : 'Enter the fare in whole rupiah.' };
  }
  if (order.subtotal_idr + fare !== reviewedTotal || !Number.isSafeInteger(reviewedTotal)) {
    return { error: BALI_STALE };
  }
  return { fare, shippingUsd: Math.round((fare / order.rate) * 100) / 100 };
}

/** A fallback never places an order or acquires stock. One conditional update
 * wins against the other phone, buyer retries, and a shop accepting a quote. */
export async function changeBaliRequest(db: D1Database, input: {
  accountId: string; invoiceId: string; action: 'pickup' | 'unavailable' | 'retry'; revision: number; customer: boolean;
}): Promise<boolean> {
  const { accountId, invoiceId, revision, action, customer } = input;
  const method: BaliMethod = action === 'pickup' ? 'pickup' : 'gosend';
  const result = await db.prepare(`UPDATE invoices AS i
    SET bali_method=?, fulfillment_method=?, bali_unavailable=?, shipping_quote_status='requested',
      shipping_quote_revision=shipping_quote_revision+1, bali_fare_idr=NULL, shipping_cost_usd=0,
      shipping_destination=COALESCE(?, shipping_destination),
      delivery_address=CASE WHEN ?='pickup' THEN NULL ELSE delivery_address END,
      status='Draft', order_payment_deadline=NULL
    WHERE i.account_id=? AND i.id=? AND (i.bali_method='gosend'
          OR (i.bali_method='pickup' AND i.status='Pending' AND ?='pickup' AND ?=0))
      AND i.shipping_quote_revision=? AND i.deleted_at IS NULL AND i.inventory_deducted=0
      AND i.fulfillment_claim_token IS NULL AND i.payment_status='unpaid'
      AND NOT EXISTS (SELECT 1 FROM invoice_payments p WHERE p.invoice_id=i.id AND p.status IN ('claimed','confirmed'))
      AND (i.status='Draft' OR (?=0 AND i.status='Pending' AND julianday(i.order_payment_deadline)<=julianday('now')))
      AND (?<>'retry' OR i.bali_unavailable=1 OR i.status='Pending')
      AND (?<>'unavailable' OR (i.bali_unavailable=0 AND i.status='Draft'))`)
    .bind(method, method === 'pickup' ? 'bali_pickup' : null, Number(action === 'unavailable'),
      method === 'pickup' ? UBUD_PICKUP_DESTINATION : null, method, accountId, invoiceId,
      action, Number(customer), revision, Number(customer), action, action).run();
  return result.meta.changes === 1;
}

/** A transfer or in-person receipt settles the full accepted IDR amount. Keep the matching USD
 * book value for the existing accounting and inventory ledger, never convert
 * the buyer's payment at today's rate. */
export function baliTransfer(
  local: BaliOrder, totalUsd: number, body: Record<string, unknown>, source: 'operator' | 'customer',
): Record<string, unknown> | { error: string } {
  const amount = source === 'operator' ? body.amount_idr : body.amount;
  const label = body.method_label ?? body.method;
  if (typeof label === 'string' && /\bcash\b/i.test(label) &&
      (source !== 'operator' || local.method !== 'pickup' || label !== BALI_PICKUP_CASH)) {
    return { error: 'Only the shop can record cash for a pickup.' };
  }
  if (local.total_idr === null || !Number.isSafeInteger(amount) || amount !== local.total_idr ||
      (source === 'customer' && body.currency !== 'IDR') ||
      (body.currency != null && body.currency !== 'IDR') ||
      'amount_usd' in body || 'amount_original' in body || (source === 'operator' ? 'amount' in body : 'amount_idr' in body)) {
    return { error: local.total_idr == null ? BALI_ORDER_LOCK : 'Enter the confirmed total of ' + formatRupiah(local.total_idr) + '.' };
  }
  return { amount_usd: totalUsd, amount_original: amount, currency: 'IDR', method: body.method,
    method_label: body.method_label, reference: body.reference, note: body.note };
}
