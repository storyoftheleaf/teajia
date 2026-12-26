import type { ExchangeRate } from '../../types';
import type { PurchaseTrackingRow } from '../../../lib/api';
import { canonicalCurrency, rateToUsd } from '../../../lib/currency';
import type { LedgerTransaction } from '../../../lib/ledgerStore';
import { ledgerItemAmount } from '../../../components/curate/curatePricing';
import { NO_SUPPLIER } from './onTheWay';

// What the shop has spent with its suppliers (Adrian, 2026-12-26: "Yes, build
// it", spending-today-and-after.png). Read from the orders On the way already
// holds, so it counts every order the shop has, whichever device placed it. A
// tea only noted by hand is not an order: its price is a quote, and the same
// parcel is often ordered as well.

export interface SpendGap {
  /** The receipt line that takes the amount, or null when the order's teas were never matched. */
  lineId: string | null;
  name: string;
}
export interface SpendOrder {
  id: string;
  /** The shop's order, or null for a parcel that came from an invoice alone. */
  purchaseId: string | null;
  supplier: string;
  /** When it was ordered. */
  at: string;
  /** What is known of it, in each money it was paid in. */
  parts: { amount: number; currency: string }[];
  /** Its teas nobody has priced. */
  gaps: SpendGap[];
  /** The money its other teas or the order itself are in. */
  currency: string | null;
}

const text = (value: unknown) => (typeof value === 'string' && value.trim() ? value.trim() : null);
const figure = (value: unknown) => (value === null || value === undefined || value === '' || !Number.isFinite(Number(value)) ? null : Number(value));
const moneyKey = (value: unknown) => { const code = text(value); return code && code !== 'UNK' ? canonicalCurrency(code) ?? code : null; };
type Line = NonNullable<PurchaseTrackingRow['receipt']>['lines'][number] & { original_cost_amount?: number | null; original_cost_currency?: string | null };

function itemsOf(json: string | null | undefined): Record<string, unknown>[] {
  try { const read = JSON.parse(json || '[]'); return Array.isArray(read) ? read.filter(item => item && typeof item === 'object') : []; } catch { return []; }
}
/** What one line of an order's own list comes to. The builder writes a total, Curate a price for each. */
function itemCost(item: Record<string, unknown>): number | null {
  const total = figure(item.line_total) ?? figure(item.total_cost);
  if (total !== null) return total;
  const each = figure(item.pricePerUnit) ?? figure(item.unit_price);
  const quantity = figure(item.quantity) ?? figure(item.quantity_grams);
  return each === null || quantity === null ? null : each * quantity;
}

export function spendOrders(tracking: readonly PurchaseTrackingRow[], transactions: readonly LedgerTransaction[]): SpendOrder[] {
  const orders: SpendOrder[] = [];
  for (const { id, purchase, receipt } of tracking) {
    if (!purchase && !receipt) continue;
    if (purchase && ['cancelled', 'pending'].includes(purchase.status)) continue;
    if (receipt && (receipt.state === 'cancelled' || receipt.state === 'planned')) continue;
    const parts: SpendOrder['parts'] = [];
    const gaps: SpendGap[] = [];
    const take = (cost: number | null, currency: string | null, gap: SpendGap) => {
      if (cost === null || (cost !== 0 && !currency)) gaps.push(gap);
      else if (currency) parts.push({ amount: cost, currency });
    };
    const lines = (receipt?.lines ?? []) as Line[];
    for (const line of lines) {
      const kept = Number(line.expected_quantity) - Number(line.cancelled_quantity);
      if (!(kept > 0)) continue;
      const cost = figure(line.original_cost_amount);
      take(cost === null ? null : cost * kept / Number(line.expected_quantity), moneyKey(line.original_cost_currency), { lineId: line.id, name: line.product_name });
    }
    for (const item of itemsOf(purchase?.items_json)) {
      if (lines.some(line => line.id === item.receipt_line_id || (!!item.product_id && line.product_id === item.product_id))) continue;
      take(itemCost(item), moneyKey(item.currency) ?? moneyKey(purchase?.display_currency), { lineId: null, name: text(item.name) ?? text(item.product_name) ?? 'Unnamed tea' });
    }
    // Nothing said tea by tea, but the shop recorded what the whole order came to.
    const whole = figure(purchase?.total_usd);
    if (!parts.length && whole) { parts.push({ amount: whole, currency: 'USD' }); gaps.length = 0; }
    // A parcel nobody ordered or priced was a gift or a count, not a purchase.
    if (!purchase && !parts.length) continue;
    if (!parts.length && !gaps.length && !lines.length) gaps.push({ lineId: null, name: 'The order' });
    orders.push({
      id, purchaseId: purchase?.id ?? null, supplier: text(purchase?.vendor_name) ?? text(receipt?.vendor_name) ?? NO_SUPPLIER,
      at: text(purchase?.created_at) ?? text((receipt as { created_at?: string } | null)?.created_at) ?? '', parts, gaps,
      currency: parts[0]?.currency ?? moneyKey(purchase?.display_currency),
    });
  }
  // An order confirmed on this device that never reached the shop is still money spent.
  for (const tx of transactions) {
    if (tx.direction !== 'purchase' || tx.status !== 'confirmed' || tx.purchaseOrderId) continue;
    const priced = tx.items.filter(item => !item.unpriced);
    orders.push({
      id: `device:${tx.id}`, purchaseId: null, supplier: text(tx.counterpartyName) ?? NO_SUPPLIER, at: tx.createdAt,
      parts: priced.flatMap(item => { const currency = moneyKey(item.currency) ?? moneyKey(tx.currency); return currency ? [{ amount: ledgerItemAmount(item), currency }] : []; }),
      gaps: tx.items.filter(item => item.unpriced).map(item => ({ lineId: null, name: item.name })), currency: moneyKey(tx.currency),
    });
  }
  return orders;
}

export interface Spending {
  orders: number;
  /** The money everything below is said in: the one most orders were paid in. */
  currency: string;
  total: number;
  /** Newest first. */
  months: { key: string; label: string; amount: number }[];
  /** Most first. */
  suppliers: { name: string; amount: number }[];
  missing: SpendOrder[];
  /** Orders left out of the sums because their money has no rate, by currency. */
  noRate: Record<string, number>;
}

const MONTH = (key: string, now: Date) => new Date(`${key}-15T12:00:00Z`)
  .toLocaleDateString('en-US', { month: 'long', timeZone: 'UTC', ...(key.slice(0, 4) === String(now.getUTCFullYear()) ? {} : { year: 'numeric' }) });

/** Sums the orders in one money. An order in a money the shop has no rate for is left out whole and counted, never read at 1. */
export function readSpending(orders: readonly SpendOrder[], rates: readonly ExchangeRate[] | null | undefined, now = new Date()): Spending {
  const uses = new Map<string, number>();
  for (const order of orders) for (const currency of new Set(order.parts.map(part => part.currency))) uses.set(currency, (uses.get(currency) ?? 0) + 1);
  const usable = [...uses].sort((a, b) => b[1] - a[1]);
  const currency = (usable.length > 1 ? usable.find(([code]) => rateToUsd(rates, code)) : usable[0])?.[0] ?? usable[0]?.[0] ?? 'USD';
  const into = (amount: number, from: string): number | null => {
    if (from === currency || amount === 0) return amount;
    const paid = rateToUsd(rates, from), shown = rateToUsd(rates, currency);
    return paid && shown ? amount / paid * shown : null;
  };
  const months = new Map<string, number>(), suppliers = new Map<string, number>();
  const noRate: Record<string, number> = {};
  let total = 0;
  for (const order of orders) {
    const amounts = order.parts.map(part => into(part.amount, part.currency));
    const stuck = order.parts[amounts.indexOf(null)];
    if (stuck) { noRate[stuck.currency] = (noRate[stuck.currency] ?? 0) + 1; continue; }
    if (!amounts.length) continue;
    const amount = amounts.reduce<number>((sum, value) => sum + value!, 0);
    total += amount;
    suppliers.set(order.supplier, (suppliers.get(order.supplier) ?? 0) + amount);
    const month = order.at.slice(0, 7);
    if (/^\d{4}-\d{2}$/.test(month)) months.set(month, (months.get(month) ?? 0) + amount);
  }
  return {
    orders: orders.length, currency, total, noRate,
    months: [...months].sort((a, b) => b[0].localeCompare(a[0])).map(([key, amount]) => ({ key, label: MONTH(key, now), amount })),
    suppliers: [...suppliers].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([name, amount]) => ({ name, amount })),
    missing: orders.filter(order => order.gaps.length > 0),
  };
}
