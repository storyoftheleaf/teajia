import type { Product } from '../../admin/types';
import { useTeaCompassStore } from '../../lib/teaCompassStore';
import { normalizeTeaType } from '../../wisdom/vocabulary';

/** The one record of a shelf tea: the one it has (`saved`), the one already
 *  begun on this device, or a new one filled with what the shelf knows. */
export function startShelfTeaRecord(product: Pick<Product, 'id' | 'givenName' | 'productName' | 'type' | 'vendor' | 'vendorId'>): { id: string; saved: boolean } {
  const store = useTeaCompassStore.getState();
  const mine = (entry: { draftProductId?: string }) => entry.draftProductId === product.id;
  const kept = store.entries.find(mine);
  if (kept) return { id: kept.id, saved: true };
  const begun = store.pendingEntries.find(mine);
  if (begun) return { id: begun.id, saved: false };
  const teaware = product.type === 'Teaware';
  const id = store.startNewCapture(teaware ? 'teaware' : 'tea');
  // Stock says "Sheng Puer" where a record says "Sheng".
  const type = teaware ? 'Teaware' : normalizeTeaType(product.type);
  store.updateEntry(id, {
    name: product.givenName || product.productName,
    ...(type ? { type } : {}),
    // The tea's own supplier, never the last one used in Bring in.
    vendorId: product.vendorId || undefined,
    vendorName: product.vendor || undefined,
    draftProductId: product.id,
  });
  return { id, saved: false };
}
