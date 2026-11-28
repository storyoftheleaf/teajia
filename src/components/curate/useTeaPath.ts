import type { Product } from '../../admin/types';
import { useLibraryPurchases } from '../../lib/libraryPurchaseState';
import type { TeaCompassEntry } from '../TeaCompass/types';
import { teaPath } from '../../../shared/needsYou/teaPath';
import { useWisdomEntryIds } from './useWisdomEntryIds';

/** One tea's path, worked out one way for every place that shows it (the
 *  Library page and the Stock panel): the same inputs to `teaPath()`.
 *  `stock` is the tea's own Stock record, when it has one. */
export function useTeaPath(entry: TeaCompassEntry | undefined, stock: Product | undefined, enabled = true) {
  const purchases = useLibraryPurchases();
  const wisdomEntryIds = useWisdomEntryIds(!!entry && entry.category === 'tea' && enabled);
  if (!entry) return null;
  const purchase = purchases.stateFor({ entryId: entry.id, productId: stock?.id ?? entry.draftProductId, chosen: entry.decision === 'selected' });
  const arrivalWaiting = (purchases.receiptProposals ?? []).some(receipt => receipt.status === 'pending' && receipt.compass_entry_id === entry.id);
  const wisdomEntry = wisdomEntryIds && stock ? wisdomEntryIds.has(stock.id) : undefined;
  const path = teaPath({ entry, purchaseStatus: purchase.status, arrivalWaiting, stock: stock ?? null, wisdomEntry });
  return { path, purchase, purchases };
}
