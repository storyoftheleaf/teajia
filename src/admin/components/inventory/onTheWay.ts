import type { LedgerTransaction } from '../../../lib/ledgerStore';
import type { PurchaseTrackingRow } from '../../../lib/api';
import type { TeaCompassEntry } from '../../../components/curate/types';
import { entryIsRejected } from '../../../components/curate/types';
import { canonicalCurrency } from '../../../lib/currency';
import type { InventoryReceiptLine } from '../../types';

// Stock's On the way tab (Adrian, 2026-12-23): everything bought or about to be
// bought that is not on the shelf yet, one row a tea. Three records feed it and
// none is copied: the draft orders (Next order), the shop's orders with their
// receipt lines, and the arrivals noted in Curate. This file only reads them
// into one shape; what a tap does lives in onTheWayActions.ts.

export type WayStep = 'next' | 'ordered' | 'shipped';
export const WAY_STEPS: readonly { value: WayStep | 'arrived'; label: string }[] = [
  { value: 'next', label: 'Next order' }, { value: 'ordered', label: 'Ordered' },
  { value: 'shipped', label: 'Shipped' }, { value: 'arrived', label: 'Arrived' },
];
export const wayStepLabel = (step: WayStep | 'arrived') => WAY_STEPS.find(option => option.value === step)!.label;

/** One purchase of one tea. A tea bought twice has two, and each arrives by itself. */
export interface WayPart {
  key: string;
  /** want: wanted, not on an order yet. draft: on the next order. line: on a placed order. arrival: noted in Curate. */
  kind: 'want' | 'draft' | 'line' | 'arrival';
  /** The receipt line, arrival or draft line it is; the entry for a want. */
  id: string;
  orderId: string | null;
  receiptId: string | null;
  entryId: string | null;
  productId: string | null;
  name: string;
  type: string;
  vendorName: string;
  vendorId: string | null;
  unit: 'g' | 'unit';
  /** Null while nobody said how much. */
  quantity: number | null;
  /** What this purchase costs in all, in its own money. Null is not known; 0 is free. */
  cost: number | null;
  currency: string | null;
  /** The day it was ordered, or null when nobody recorded an order. */
  orderedAt: string | null;
  step: WayStep;
  tracking: string | null;
  /** Arrivals in Curate that are this same purchase, closed when it arrives. */
  covers: string[];
}

export interface WayRow {
  id: string;
  entryId: string | null;
  productId: string | null;
  name: string;
  type: string;
  vendorName: string;
  vendorId: string | null;
  /** The furthest along any part of it is. */
  step: WayStep;
  parts: WayPart[];
}

export const NO_SUPPLIER = 'Unknown';
type Entry = Pick<TeaCompassEntry, 'id' | 'name' | 'shopName' | 'chineseName' | 'type' | 'category' | 'vendorName' | 'vendorId' | 'status' | 'decision'
  | 'priceAmount' | 'priceCurrency' | 'pricePerUnitGrams' | 'buyTotal' | 'buyQuantityGrams' | 'buyQuantityUnits'>;
const text = (value: unknown) => (typeof value === 'string' && value.trim() ? value.trim() : null);
const number = (value: unknown) => (value === null || value === undefined || value === '' || !Number.isFinite(Number(value)) ? null : Number(value));
const money = (value: unknown) => { const code = text(value); return code && code !== 'UNK' ? canonicalCurrency(code) ?? code : null; };

/** This much of the tea at what was paid, else at the price agreed: the worker's
 *  own rule (capturedHolding.ts). Null when no price or no size was said. */
export function quotedCost(entry: Pick<Entry, 'priceAmount' | 'pricePerUnitGrams' | 'priceCurrency' | 'category' | 'buyTotal' | 'buyQuantityGrams' | 'buyQuantityUnits'> | undefined, quantity: number | null, unit: 'g' | 'unit'): { cost: number; currency: string } | null {
  const paid = number(entry?.buyTotal);
  const amount = paid ?? number(entry?.priceAmount);
  const currency = money(entry?.priceCurrency);
  if (!entry || amount === null || quantity === null || !currency) return null;
  const basis = paid !== null ? number(unit === 'unit' ? entry.buyQuantityUnits : entry.buyQuantityGrams)
    : unit === 'unit' ? 1 : number(entry.pricePerUnitGrams);
  if (basis !== null && basis > 0) return { cost: amount * quantity / basis, currency };
  return amount === 0 ? { cost: 0, currency } : null;
}

/** What the shelf already says about a product: its type and the Curate tea it came from. */
type Shelf = (productId: string) => { type?: string; entryId?: string | null } | undefined;
const outstanding = (line: InventoryReceiptLine) => Math.max(0, Number(line.expected_quantity) - Number(line.received_quantity) - Number(line.cancelled_quantity));

function orderParts(row: PurchaseTrackingRow, entries: ReadonlyMap<string, Entry>, shelf: Shelf): WayPart[] {
  const { purchase, receipt } = row;
  if (!receipt || ['received', 'cancelled', 'planned'].includes(receipt.state) || (purchase && ['received', 'cancelled'].includes(purchase.status))) return [];
  let items: Record<string, unknown>[] = [];
  try { const read = JSON.parse(purchase?.items_json || '[]'); if (Array.isArray(read)) items = read; } catch { /* the lines still say what is due */ }
  const shipped = purchase?.status === 'shipped' || receipt.state === 'in_transit';
  return receipt.lines.flatMap(line => {
    const quantity = outstanding(line);
    if (!(quantity > 0)) return [];
    const item = items.find(candidate => candidate.receipt_line_id === line.id) ?? items.find(candidate => candidate.product_id === line.product_id);
    const entryId = text(item?.compass_entry_id) ?? text(shelf(line.product_id)?.entryId);
    const entry = entryId ? entries.get(entryId) : undefined;
    const facts = line as InventoryReceiptLine & { original_cost_amount?: number | null; original_cost_currency?: string | null };
    const total = number(facts.original_cost_amount);
    const expected = Number(line.expected_quantity);
    const cost = total === null || !(expected > 0) ? null : total * quantity / expected;
    return [{
      key: `line:${line.id}`, kind: 'line' as const, id: line.id, orderId: purchase?.id ?? null, receiptId: receipt.id, entryId, productId: line.product_id,
      name: line.product_name, type: text(shelf(line.product_id)?.type) ?? text(entry?.type) ?? '',
      vendorName: text(purchase?.vendor_name) ?? text(receipt.vendor_name) ?? NO_SUPPLIER, vendorId: text(purchase?.vendor_id) ?? null,
      unit: line.unit, quantity, cost, currency: money(facts.original_cost_currency),
      orderedAt: text(purchase?.created_at), step: shipped ? 'shipped' as const : 'ordered' as const,
      tracking: text((purchase as { tracking_number?: string | null } | null)?.tracking_number), covers: [],
    }];
  });
}

function arrivalPart(row: PurchaseTrackingRow, entries: ReadonlyMap<string, Entry>): WayPart | null {
  const arrival = row.arrival_proposal as (NonNullable<PurchaseTrackingRow['arrival_proposal']> & { product_id?: string | null; product_type?: string | null; purpose?: string; tracking_number?: string | null }) | null | undefined;
  // A free sample on its way is a sample, and stays in Samples.
  if (!arrival || arrival.purpose === 'sample') return null;
  const entry = arrival.compass_entry_id ? entries.get(arrival.compass_entry_id) : undefined;
  const unit = arrival.unit === 'unit' ? 'unit' as const : 'g' as const;
  const quantity = number(arrival.quantity);
  const quoted = quotedCost(entry, quantity, unit);
  return {
    key: `arrival:${arrival.id}`, kind: 'arrival', id: arrival.id, orderId: row.purchase?.id ?? null, receiptId: null, entryId: arrival.compass_entry_id ?? null, productId: arrival.product_id ?? null,
    name: text(entry?.shopName) ?? text(arrival.tea_name) ?? text(arrival.product_name) ?? 'Unnamed tea', type: text(entry?.type) ?? text(arrival.product_type) ?? '',
    vendorName: text(arrival.vendor_name) ?? text(entry?.vendorName) ?? NO_SUPPLIER, vendorId: text(entry?.vendorId),
    unit, quantity, cost: quoted?.cost ?? null, currency: quoted?.currency ?? null, orderedAt: text(row.purchase?.created_at),
    step: arrival.acquisition_state === 'in_transit' || row.purchase?.status === 'shipped' ? 'shipped' : 'ordered',
    tracking: text(arrival.tracking_number), covers: [],
  };
}

function draftParts(transactions: readonly LedgerTransaction[], entries: ReadonlyMap<string, Entry>): WayPart[] {
  return transactions.filter(tx => tx.direction === 'purchase' && tx.status === 'draft').flatMap(tx => tx.items.map(item => {
    const entry = item.compassEntryId ? entries.get(item.compassEntryId) : undefined;
    const quantity = number(item.priceIsPerGram ? item.quantityGrams : item.quantityUnits);
    return {
      key: `draft:${tx.id}:${item.id}`, kind: 'draft' as const, id: item.id, orderId: null, receiptId: null, entryId: item.compassEntryId ?? null, productId: item.productId ?? null,
      name: text(entry?.shopName) ?? item.name, type: text(item.type) ?? text(entry?.type) ?? '',
      vendorName: text(tx.counterpartyName) ?? NO_SUPPLIER, vendorId: text(tx.counterpartyId),
      unit: item.priceIsPerGram ? 'g' as const : 'unit' as const, quantity: quantity && quantity > 0 ? quantity : null,
      cost: item.unpriced || !quantity ? null : item.pricePerUnit * quantity, currency: item.unpriced ? null : money(item.currency),
      orderedAt: null, step: 'next' as const, tracking: null, covers: [],
    };
  }));
}

const sameTea = (a: WayPart, b: WayPart) => (!!a.entryId && a.entryId === b.entryId) || (!!a.productId && a.productId === b.productId);

/**
 * Every tea on its way, once each. A purchase noted in Curate and then ordered
 * at the shop for the same amount is one parcel, so the order speaks for it. A
 * different amount may be a second purchase, so it stays as its own part and
 * he can leave it unticked.
 */
export function readOnTheWay(input: {
  tracking: readonly PurchaseTrackingRow[]; transactions: readonly LedgerTransaction[]; entries: readonly Entry[];
  shelf?: Shelf;
}): WayRow[] {
  const entries = new Map(input.entries.map(entry => [entry.id, entry]));
  const lines = input.tracking.flatMap(row => orderParts(row, entries, input.shelf ?? (() => undefined)));
  const parts: WayPart[] = [...lines];
  for (const row of input.tracking) {
    const arrival = arrivalPart(row, entries);
    if (!arrival) continue;
    const twin = lines.find(line => sameTea(line, arrival) && line.unit === arrival.unit && line.quantity === arrival.quantity && !line.covers.length);
    if (twin) { twin.covers.push(arrival.id); if (arrival.step === 'shipped') twin.step = 'shipped'; } else parts.push(arrival);
  }
  parts.push(...draftParts(input.transactions, entries));
  for (const entry of input.entries) {
    if (entryIsRejected(entry) || (entry.decision !== 'selected' && entry.status !== 'want')) continue;
    if (entry.status === 'in_stock' || parts.some(part => part.entryId === entry.id)) continue;
    parts.push({
      key: `want:${entry.id}`, kind: 'want', id: entry.id, orderId: null, receiptId: null, entryId: entry.id, productId: null,
      name: text(entry.shopName) ?? text(entry.name) ?? text(entry.chineseName) ?? 'Unnamed tea', type: text(entry.type) ?? '',
      vendorName: text(entry.vendorName) ?? NO_SUPPLIER, vendorId: text(entry.vendorId), unit: entry.category === 'teaware' ? 'unit' : 'g',
      quantity: null, cost: null, currency: null, orderedAt: null, step: 'next', tracking: null, covers: [],
    });
  }
  const rows: WayRow[] = [];
  for (const part of parts) {
    const row = rows.find(candidate => candidate.parts.some(other => sameTea(other, part)));
    if (row) {
      row.parts.push(part);
      row.entryId ??= part.entryId; row.productId ??= part.productId; row.type ||= part.type;
      if (rank(part.step) > rank(row.step)) row.step = part.step;
    } else {
      rows.push({ id: part.entryId ?? part.productId ?? part.key, entryId: part.entryId, productId: part.productId, name: part.name, type: part.type, vendorName: part.vendorName, vendorId: part.vendorId, step: part.step, parts: [part] });
    }
  }
  return rows.sort((a, b) => a.vendorName.localeCompare(b.vendorName) || rank(a.step) - rank(b.step) || a.name.localeCompare(b.name));
}
const rank = (step: WayStep) => ({ next: 0, ordered: 1, shipped: 2 })[step];

/** Grams and pieces are never added together. */
export function wayAmounts(parts: readonly WayPart[]): { grams: number; pieces: number } {
  return parts.reduce((sum, part) => part.unit === 'g' ? { ...sum, grams: sum.grams + (part.quantity ?? 0) } : { ...sum, pieces: sum.pieces + (part.quantity ?? 0) }, { grams: 0, pieces: 0 });
}
export function amountWords(parts: readonly WayPart[]): string {
  const { grams, pieces } = wayAmounts(parts);
  return [grams ? `${Math.round(grams * 10) / 10 >= 1000 ? Math.round(grams).toLocaleString('en-US') : Math.round(grams * 10) / 10} g` : '', pieces ? `${pieces} ${pieces === 1 ? 'piece' : 'pieces'}` : ''].filter(Boolean).join(' + ');
}
/** What the parts cost, a total for each money. `missing` counts the parts nobody priced. */
export function wayCosts(parts: readonly WayPart[]): { totals: { amount: number; currency: string }[]; missing: number } {
  const totals = new Map<string, number>();
  let missing = 0;
  for (const part of parts) {
    if (part.cost === null || (part.cost !== 0 && !part.currency)) { missing += 1; continue; }
    if (part.currency) totals.set(part.currency, (totals.get(part.currency) ?? 0) + part.cost);
  }
  return { totals: [...totals].map(([currency, amount]) => ({ currency, amount })), missing };
}
/** Cost for a gram, in its own money, when every part is weighed and priced in one money. */
export function wayCostPerGram(row: WayRow): number | null {
  const { grams, pieces } = wayAmounts(row.parts);
  const { totals, missing } = wayCosts(row.parts);
  return !missing && !pieces && grams > 0 && totals.length === 1 ? totals[0].amount / grams : null;
}
/** The parts that can be put on the shelf: placed, with an amount. */
export const arrivable = (parts: readonly WayPart[]) => parts.filter(part => (part.kind === 'line' || part.kind === 'arrival') && part.quantity !== null);

export interface WaySupplier { key: string; label: string; vendorId: string | null; rows: WayRow[] }
export function waySuppliers(rows: readonly WayRow[]): WaySupplier[] {
  const groups = new Map<string, WaySupplier>();
  for (const row of rows) {
    const group = groups.get(row.vendorName) ?? { key: row.vendorName, label: row.vendorName === NO_SUPPLIER ? 'Unknown supplier' : row.vendorName, vendorId: null, rows: [] };
    group.vendorId ??= row.vendorId; group.rows.push(row); groups.set(row.vendorName, group);
  }
  return [...groups.values()];
}
/** "3 to order · 2 ordered", "shipped", "ordered 1 Dec": the supplier's line in the side bar. */
export function supplierNote(group: WaySupplier, day: (at: string) => string): string {
  const count = (step: WayStep) => group.rows.filter(row => row.step === step).length;
  const said = (['next', 'ordered', 'shipped'] as const).filter(step => count(step));
  if (said.length === 1 && said[0] !== 'next') {
    const days = new Set(group.rows.flatMap(row => row.parts).map(part => part.orderedAt && day(part.orderedAt)).filter(Boolean));
    return said[0] === 'ordered' && days.size === 1 ? `ordered ${[...days][0]}` : said[0];
  }
  return said.map(step => `${count(step)} ${step === 'next' ? 'to order' : step}`).join(' · ');
}
