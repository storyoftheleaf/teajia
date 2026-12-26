import type { TeaCompassEntry } from '../TeaCompass/types';
import type { Product } from '../../admin/types';
import { sharedTeaRecordId } from '../../lib/sharedTeaRecord';
import { useTeaCompassStore } from '../../lib/teaCompassStore';
import { normalizeTeaType } from '../../wisdom/vocabulary';

type ShelfTea = Pick<Product, 'id' | 'sourceCompassEntryId' | 'givenName' | 'productName' | 'chineseName' | 'type' | 'form' | 'year' | 'vendor' | 'vendorId'>;

/** What any new record of a shelf tea is filled with: what the shelf knows, and the link to it. */
export function shelfTeaFields(product: ShelfTea): Partial<TeaCompassEntry> {
  // Stock says "Sheng Puer" where a record says "Sheng".
  const type = product.type === 'Teaware' ? 'Teaware' : normalizeTeaType(product.type);
  const year = Number(product.year);
  return {
    name: product.productName || product.givenName || '',
    shopName: product.givenName || null,
    ...(product.chineseName ? { chineseName: product.chineseName } : {}),
    ...(type ? { type } : {}),
    ...(product.form ? { form: product.form as TeaCompassEntry['form'] } : {}),
    ...(Number.isFinite(year) && year > 0 ? { year } : {}),
    // The tea's own supplier, never the last one used in Bring in.
    vendorId: product.vendorId || undefined,
    vendorName: product.vendor || undefined,
    draftProductId: product.id,
  };
}

/** The one record of a shelf tea: the one it has (`saved`), the one already
 *  begun on this device, or a new one filled with what the shelf knows. */
export function startShelfTeaRecord(product: ShelfTea): { id: string; saved: boolean } {
  const store = useTeaCompassStore.getState();
  const kept = sharedTeaRecordId(product, store.entries);
  if (kept) return { id: kept, saved: true };
  const begun = sharedTeaRecordId(product, store.pendingEntries);
  if (begun) return { id: begun, saved: false };
  const id = store.startNewCapture(product.type === 'Teaware' ? 'teaware' : 'tea');
  store.updateEntry(id, shelfTeaFields(product));
  return { id, saved: false };
}
