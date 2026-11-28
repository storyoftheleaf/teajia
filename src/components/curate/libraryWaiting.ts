import type { Product } from '../../admin/types';
import type { CuratePurchaseReceipt } from '../../lib/api';
import type { LibraryPurchaseState } from '../../lib/libraryPurchaseState';
import { sharedStockRecordId } from '../../lib/sharedTeaRecord';
import type { TeaCompassEntry } from '../TeaCompass/types';
import { needsYou, type NeedsYouTea } from '../../../shared/needsYou/needsYou';
import type { WaitingGroupId } from '../../../shared/needsYou/kinds';

// The Library's Waiting tab: the phone's teas, their Stock records and
// arrivals, read through the one "needs you" rule in shared/needsYou/.

export type { WaitingGroupId };

export interface WaitingGroup {
  id: WaitingGroupId;
  title: string;
  entries: TeaCompassEntry[];
}

export function libraryWaiting({ entries, products, proposals, purchaseStatusFor, wisdomEntryIds }: {
  entries: readonly TeaCompassEntry[];
  products: readonly Product[];
  proposals: readonly CuratePurchaseReceipt[];
  purchaseStatusFor: (entry: TeaCompassEntry, productId?: string) => LibraryPurchaseState['status'];
  /** Product ids with an approved Tea Wisdom entry; left out until loaded. */
  wisdomEntryIds?: ReadonlySet<string>;
}): WaitingGroup[] {
  const waitingArrivals = new Set(proposals.filter(p => p.status === 'pending' && p.compass_entry_id).map(p => p.compass_entry_id as string));
  const byId = new Map(products.map(product => [product.id, product]));
  const teas: NeedsYouTea<TeaCompassEntry>[] = [];
  for (const entry of entries) {
    if (entry.status === 'pass') continue;
    const productId = sharedStockRecordId(entry, products);
    teas.push({
      item: entry,
      entry,
      stock: productId ? byId.get(productId) ?? null : null,
      purchaseStatus: purchaseStatusFor(entry, productId),
      arrivalWaiting: waitingArrivals.has(entry.id),
      wisdomEntry: wisdomEntryIds && productId ? wisdomEntryIds.has(productId) : undefined,
    });
  }
  return needsYou(teas).map(group => ({ id: group.id, title: group.title, entries: group.items }));
}
