import type { QueryClient } from '@tanstack/react-query';
import { SHOP_ORDERS_KEY } from '../../../components/curate/shopOrders';
import { addTeaToDraftOrder, releaseTeaFromOrder, removeTeaFromDraftOrders } from '../../../components/curate/orderBuy';
import { addToNextOrder, takeOffNextOrder } from '../../../components/curate/nextOrder';
import { AGENT_KEYS } from '../../../components/curate/AgentInbox';
import { api } from '../../../lib/api';
import { LIBRARY_RECEIPTS_KEY } from '../../../lib/libraryPurchaseState';
import { refreshCommerceQueries } from '../../../lib/refreshCommerce';
import { useTeaCompassStore } from '../../../lib/teaCompassStore';
import { effectivePurpose } from './domain';
import { NO_SUPPLIER, type WayPart, type WayStep } from './onTheWay';
import type { WayChoice } from './stock/WayAdd';

// What a tap in Stock's On the way tab does. Each one goes through the door the
// record already has: the order, its receipt line, or the arrival.

/** Everything that reads orders, arrivals, samples or the shelf, once. */
export async function refreshOnTheWay(client: QueryClient, accountId: string | null): Promise<void> {
  for (const queryKey of [['purchase-tracking'], ['on-the-way-arrived'], ['curate-samples-only'], ['library-purchase-history'], LIBRARY_RECEIPTS_KEY, SHOP_ORDERS_KEY, AGENT_KEYS.arriving]) {
    void client.invalidateQueries({ queryKey });
  }
  await refreshCommerceQueries(client, accountId);
}

export interface CameIn { part: WayPart; quantity: number; rest: 'none' | 'coming' }

/** Puts each tea that came on the shelf, one after the other. One that fails is
 *  said by name and stays on the way; the others are still in. `tap` is the
 *  same for a retry, so nothing is ever added twice. */
export async function putInStock(came: readonly CameIn[], tap: string, onProgress: (done: number) => void): Promise<{ done: WayPart[]; failed: { part: WayPart; why: string }[]; sampleGrams: number }> {
  const done: WayPart[] = [];
  const failed: { part: WayPart; why: string }[] = [];
  let sampleGrams = 0;
  for (const { part, quantity, rest } of came) {
    try {
      const result = await api.onTheWay.arrive({ kind: part.kind === 'line' ? 'line' : 'proposal', id: part.id, quantity, rest, covers: part.covers, idempotency_key: `${tap}:${part.id}` });
      sampleGrams += result.sample_grams_joined;
      done.push(part);
      if (part.entryId && rest === 'none') useTeaCompassStore.getState().updateEntry(part.entryId, { status: 'in_stock' });
    } catch (error) {
      failed.push({ part, why: error instanceof Error ? error.message : 'It could not be saved. Try again.' });
    }
    onProgress(done.length + failed.length);
  }
  return { done, failed, sampleGrams };
}

/** Ordered or shipped. A tea on an order travels in that order's parcel, so the order says it. */
export async function setWayStep(parts: readonly WayPart[], step: Exclude<WayStep, 'next'>): Promise<void> {
  const lines = parts.filter(part => part.kind === 'line');
  for (const orderId of new Set(lines.flatMap(part => part.orderId ?? []))) await api.purchaseOrders.updateStatus(orderId, step);
  // The receipt says it too when it was marked there, or when no order stands behind it.
  for (const receiptId of new Set(lines.filter(part => !part.orderId || step === 'ordered').flatMap(part => part.receiptId ?? []))) {
    await api.inventoryReceipts.updateState(receiptId, step === 'shipped' ? 'in_transit' : 'ordered').catch(error => { if (step === 'shipped') throw error; });
  }
  const arrivals = parts.flatMap(part => part.kind === 'arrival' ? [part.id] : part.covers);
  for (const id of arrivals) await api.onTheWay.setArrival(id, { step: step === 'shipped' ? 'in_transit' : 'ordered' });
}

/** One parcel's number. A number means it has left. */
export async function setWayTracking(parts: readonly WayPart[], number: string): Promise<void> {
  const text = number.trim();
  for (const orderId of new Set(parts.filter(part => part.kind === 'line' && part.orderId).map(part => part.orderId!))) {
    await api.purchaseOrders.setTracking(orderId, text);
    if (text) await api.purchaseOrders.updateStatus(orderId, 'shipped');
  }
  for (const part of parts) if (part.kind === 'arrival') await api.onTheWay.setArrival(part.id, { tracking_number: text });
}

/** How much of a wanted tea to order, in the unit the row shows. Grams go through Buy's own
 *  door, which turns them into whole cakes for a tea priced by the cake; an emptied amount
 *  takes it off the order, still wanted. */
export function sayHowMuch(part: WayPart, amount: number | null): void {
  if (!part.entryId) return;
  if (amount === null) { if (part.kind === 'draft') takeOffNextOrder(part.entryId); return; }
  addToNextOrder(part.entryId, amount, part.unit);
}

/** Wanted teas join their supplier's draft order, ready for the basket. */
export function readyTheOrder(parts: readonly WayPart[]): void {
  for (const part of parts) if (part.kind === 'want' && part.entryId) addTeaToDraftOrder(part.entryId);
}

/** It is not coming, or no longer wanted. What is still due on an order is cancelled there, a
 *  purchase noted in Curate is turned down, and a tea to order goes back to Samples. A tea with
 *  leaf on the shelf (`held`) stays in stock; one that is also on Next order (`still`) stays wanted. */
export async function takeOffTheWay(parts: readonly WayPart[], { held, still }: { held: boolean; still: boolean }): Promise<void> {
  for (const part of parts) {
    if (part.kind === 'line') await api.inventoryReceipts.cancelRemaining(part.id);
    for (const id of part.kind === 'arrival' ? [part.id] : part.covers) await api.compass.rejectReceiptProposal(id);
  }
  const { getEntry, updateEntry } = useTeaCompassStore.getState();
  for (const entryId of still ? [] : new Set(parts.flatMap(part => part.entryId ?? []))) {
    removeTeaFromDraftOrders(entryId);
    releaseTeaFromOrder(entryId);
    if (['want', 'incoming', 'noted'].includes(getEntry(entryId)?.status ?? '')) updateEntry(entryId, { status: held ? 'in_stock' : 'noted' });
  }
}

/** A tea bought outside Next order. One Curate knows is noted there, as Curate's own Bought
 *  does; a tea only the shelf knows becomes an order of one line. `tap` is the same for a retry. */
export async function putOnTheWay({ product, entryId, name, vendor, ware }: WayChoice, quantity: number, step: Exclude<WayStep, 'next'>, tap: string): Promise<void> {
  const unit = ware ? 'unit' as const : 'g' as const;
  if (entryId) {
    const noted = await api.compass.proposeReceipt(entryId, {
      purpose: product && effectivePurpose(product) === 'personal' ? 'personal' : 'working', quantity, unit, acquisition_kind: 'purchase', idempotency_key: `way:${tap}`, product_name: name, separate_holding: true,
      ...(product ? { product_id: product.id, product_type: product.type } : {}),
    });
    if (step === 'shipped') await api.onTheWay.setArrival(noted.id, { step: 'in_transit' });
    // It is bought now, so it leaves Next order.
    removeTeaFromDraftOrders(entryId);
    const { getEntry, updateEntry } = useTeaCompassStore.getState();
    if (getEntry(entryId)?.status !== 'in_stock') updateEntry(entryId, { status: 'incoming' });
    return;
  }
  if (!product) return;
  const placed = await api.purchaseOrders.create({
    vendor_name: vendor || NO_SUPPLIER, vendor_id: product.vendorId ?? undefined, status: step, idempotency_key: `way:${tap}`,
    items_json: JSON.stringify([{ product_id: product.id, product_name: name, quantity, unit, ...(ware ? {} : { quantity_grams: quantity }) }]),
  });
  if (placed.receipt_id) return;
  // The shop could not match the tea, so the order it opened goes too.
  await api.purchaseOrders.updateStatus(placed.id, 'cancelled').catch(() => {});
  throw new Error(placed.unresolved_items?.[0]?.reason ?? 'It could not be put on the way. Try again.');
}
