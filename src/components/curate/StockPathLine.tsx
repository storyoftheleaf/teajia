import { Link } from 'react-router-dom';
import type { Product } from '../../admin/types';
import { useLibraryPurchases } from '../../lib/libraryPurchaseState';
import { sharedTeaRecordHref } from '../../lib/sharedTeaRecord';
import { useTeaCompassStore } from '../../lib/teaCompassStore';
import { teaPath } from '../../../shared/needsYou/teaPath';
import { TeaPathLine, type TeaPathActions } from './TeaPathLine';
import { useWisdomEntryIds } from './useWisdomEntryIds';

/** The tea's path line in the Stock panel, for a Stock tea with a Library
 *  card: the same line, from the same rule, as the tea's Library page and its
 *  Waiting row, so the two places can never disagree (the Curate and Waiting
 *  plan, slice 12). `entryId` is the Library card the panel already found. */
export function StockPathLine({ product, entryId }: { product: Product; entryId: string }) {
  const entry = useTeaCompassStore(state => state.entries.find(item => item.id === entryId));
  const purchases = useLibraryPurchases();
  const wisdomEntryIds = useWisdomEntryIds(!!entry);
  if (!entry) return null;
  const purchase = purchases.stateFor({ entryId: entry.id, productId: product.id, chosen: entry.decision === 'selected' });
  const arrivalWaiting = (purchases.receiptProposals ?? []).some(receipt => receipt.status === 'pending' && receipt.compass_entry_id === entry.id);
  const path = teaPath({ entry, purchaseStatus: purchase.status, arrivalWaiting, stock: product, wisdomEntry: wisdomEntryIds ? wisdomEntryIds.has(product.id) : undefined });
  const library = { label: 'Open in Library', to: sharedTeaRecordHref(entry.id) };
  const here = { label: '', hint: 'Fill it in here' };
  const actions: TeaPathActions = {
    arrival: library, taste: library, decide: library, stock: library,
    amount: here, cost: here, writeup: { label: 'Write it up', to: `/admin/products/${encodeURIComponent(product.id)}/story` },
    priced: here, photo: here, public: here, entry: library,
  };
  return <div data-testid="stock-path-line">
    <TeaPathLine path={path} actions={actions} />
  </div>;
}
