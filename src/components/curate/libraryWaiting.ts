import type { Product } from '../../admin/types';
import type { CuratePurchaseReceipt } from '../../lib/api';
import type { LibraryPurchaseState } from '../../lib/libraryPurchaseState';
import { sharedStockRecordId } from '../../lib/sharedTeaRecord';
import type { TeaCompassEntry } from '../TeaCompass/types';
import { needsYou, stockOnlyTea, type NeedsYouTea } from '../../../shared/needsYou/needsYou';
import type { WaitingGroupId } from '../../../shared/needsYou/kinds';

// The Library's Waiting tab: the phone's teas, their Stock records and
// arrivals, read through the one "needs you" rule in shared/needsYou/.

export type { WaitingGroupId };

export interface WaitingGroup {
  id: WaitingGroupId;
  title: string;
  entries: TeaCompassEntry[];
  /** Stock teas with no Library card. */
  stockOnly: Product[];
}

type WaitingItem = { entry: TeaCompassEntry } | { product: Product };

export function libraryWaiting({ entries, allEntries = entries, products, proposals, purchaseStatusFor, wisdomEntryIds }: {
  entries: readonly TeaCompassEntry[];
  /** Every Library card, rejected ones too, so a Stock tea with any card is
   *  never read as having none. Defaults to `entries`. */
  allEntries?: readonly TeaCompassEntry[];
  products: readonly Product[];
  proposals: readonly CuratePurchaseReceipt[];
  purchaseStatusFor: (entry: TeaCompassEntry, productId?: string) => LibraryPurchaseState['status'];
  /** Product ids with an approved Tea Wisdom entry; left out until loaded. */
  wisdomEntryIds?: ReadonlySet<string>;
}): WaitingGroup[] {
  const waitingArrivals = new Set(proposals.filter(p => p.status === 'pending' && p.compass_entry_id).map(p => p.compass_entry_id as string));
  const byId = new Map(products.map(product => [product.id, product]));
  const teas: NeedsYouTea<WaitingItem>[] = [];
  for (const entry of entries) {
    if (entry.status === 'pass') continue;
    const productId = sharedStockRecordId(entry, products);
    teas.push({
      item: { entry },
      entry,
      stock: productId ? byId.get(productId) ?? null : null,
      purchaseStatus: purchaseStatusFor(entry, productId),
      arrivalWaiting: waitingArrivals.has(entry.id),
      wisdomEntry: wisdomEntryIds && productId ? wisdomEntryIds.has(productId) : undefined,
    });
  }
  // A Stock record any card points to is that card's, whatever its state.
  const linked = new Set<string>();
  for (const entry of allEntries) {
    if (entry.draftProductId) linked.add(entry.draftProductId);
  }
  const cardIds = new Set(allEntries.map(entry => entry.id));
  for (const product of products) {
    if (product.status === 'Archived' || product.inventoryPurpose === 'sample') continue;
    if (linked.has(product.id) || (product.sourceCompassEntryId && cardIds.has(product.sourceCompassEntryId))) continue;
    teas.push(stockOnlyTea({ product }, product, wisdomEntryIds ? wisdomEntryIds.has(product.id) : undefined));
  }
  return needsYou(teas).map(group => ({
    id: group.id,
    title: group.title,
    entries: group.items.flatMap(item => 'entry' in item ? [item.entry] : []),
    stockOnly: group.items.flatMap(item => 'product' in item ? [item.product] : []),
  }));
}
