import { libraryWaiting } from '../../../components/curate/libraryWaiting';
import { libraryEntryRejected } from '../../../components/TeaCompass/librarySupplierGroups';
import type { TeaCompassEntry } from '../../../components/curate/types';
import type { CuratePurchaseReceipt } from '../../../lib/api';
import { sharedStockRecordId } from '../../../lib/sharedTeaRecord';
import { GROUP_TITLES, type WaitingGroupId } from '../../../../shared/needsYou/kinds';
import type { Product } from '../../types';
import { curateHoldingAsProduct } from './sampleRows';
import type { SampleHolding } from './phone/PhoneSamplesList';

// Stock's "Needs you" (Adrian, 2026-12-25: "yes" to needs-you-today-and-after.png):
// only what needs his decision, read by the same rule as Curate's Waiting.
// What a tea is merely missing (a price, a photo) is a filter word instead.

export const NEEDS_GROUPS = ['arrival', 'taste', 'decide'] as const;
export type NeedsGroup = typeof NEEDS_GROUPS[number];

/** A Stock row that waits on him. `needsAmount` is what came or the sample's
 *  weight, never what is on the shelf. */
export type NeedsProduct = Product & { needs?: NeedsGroup; needsEntryId?: string; needsAmount?: number | null; needsAmountText?: string };

/** A ware is tried, never tasted. */
export const needsTitle = (group: NeedsGroup, wares: boolean) => wares && group === 'decide' ? 'Tried, want it?' : GROUP_TITLES[group];

function amountOf(group: NeedsGroup, entry: TeaCompassEntry, receipts: readonly CuratePurchaseReceipt[]): { needsAmount: number | null; needsAmountText: string } {
  if (group !== 'arrival') {
    const grams = entry.sampleGrams ?? null;
    return { needsAmount: grams, needsAmountText: grams == null ? '' : `${grams.toLocaleString('en-US')} g` };
  }
  const sum = (unit: 'g' | 'unit') => receipts.filter(receipt => receipt.compass_entry_id === entry.id && (receipt.unit === 'g') === (unit === 'g')).reduce((total, receipt) => total + receipt.quantity, 0);
  const grams = sum('g'), pieces = sum('unit');
  return { needsAmount: grams || pieces || null,
    needsAmountText: [grams && `${grams.toLocaleString('en-US')} g`, pieces && `${pieces.toLocaleString('en-US')} ${pieces === 1 ? 'piece' : 'pieces'}`].filter(Boolean).join(', ') };
}

/** A Library card with nothing on the shelf, as a row Stock's side bar can open. */
export const cardAsProduct = (entry: TeaCompassEntry): Product => ({
  ...curateHoldingAsProduct({ entry: { id: entry.id }, stock_grams: 0, sample_grams: entry.sampleGrams ?? null, samples: [] } as unknown as SampleHolding, entry),
  imageUrl: entry.photos?.find(Boolean) ?? '',
});

/** What a tea still waits for on its way to the shop, after his decision: the
 *  same groups Your Table counts, each a quiet word under Needs you. A cost is
 *  the filter word "No cost". */
export const SHELF_WAITS = ['stock', 'amount', 'writeup', 'entry', 'priced', 'photo', 'public'] as const satisfies readonly WaitingGroupId[];
export type ShelfWait = typeof SHELF_WAITS[number];
export const isShelfWait = (value: string | null): value is ShelfWait => (SHELF_WAITS as readonly (string | null)[]).includes(value);
export interface ShelfWaiting { id: ShelfWait; title: string; rows: NeedsProduct[] }

/** Each of those groups with its teas, on one side of Stock, counted by the same rule as Your Table. */
export function shelfWaits({ entries, products, proposals, purchaseStatusFor, wares, wisdomEntryIds }: Pick<Parameters<typeof libraryWaiting>[0], 'entries' | 'products' | 'proposals' | 'purchaseStatusFor' | 'wisdomEntryIds'> & { wares: boolean }): ShelfWaiting[] {
  const shelf = new Map(products.map(product => [product.id, product]));
  return libraryWaiting({ entries: entries.filter(entry => !libraryEntryRejected(entry)), allEntries: entries, products, proposals, purchaseStatusFor, wisdomEntryIds }).flatMap((group): ShelfWaiting[] => {
    if (!isShelfWait(group.id)) return [];
    const taken = new Set<string>();
    const cards = group.entries.filter(entry => (entry.category === 'teaware') === wares).flatMap((entry): NeedsProduct[] => {
      const productId = sharedStockRecordId(entry, products);
      if (productId && taken.has(productId)) return [];
      if (productId) taken.add(productId);
      const base = (productId && shelf.get(productId)) || cardAsProduct(entry);
      return [{ ...base, productName: base.productName || 'Unnamed tea', vendor: base.vendor || entry.vendorName || undefined }];
    });
    const rows = [...cards, ...group.stockOnly.filter(product => (product.type === 'Teaware') === wares)];
    return rows.length ? [{ id: group.id, title: group.title, rows }] : [];
  });
}

/** Every tea that needs a decision, once, on one side of Stock. `held` keeps the
 *  teas just answered where they were, so an answer can be undone. */
export function needsYouRows({ entries, products, proposals, purchaseStatusFor, wares, held }: {
  entries: readonly TeaCompassEntry[];
  products: readonly Product[];
  proposals: readonly CuratePurchaseReceipt[];
  purchaseStatusFor: Parameters<typeof libraryWaiting>[0]['purchaseStatusFor'];
  wares: boolean;
  held: ReadonlySet<string>;
}): { rows: NeedsProduct[]; count: number } {
  const side = entries.filter(entry => (entry.category === 'teaware') === wares);
  const waiting = libraryWaiting({ entries: side.filter(entry => !libraryEntryRejected(entry)), allEntries: entries, products, proposals, purchaseStatusFor });
  const groupOf = new Map<string, NeedsGroup>();
  for (const group of NEEDS_GROUPS) for (const entry of waiting.find(found => found.id === group)?.entries ?? []) groupOf.set(entry.id, group);
  const count = [...groupOf.keys()].filter(id => !held.has(id)).length;
  for (const id of held) groupOf.set(id, 'decide');
  const pending = proposals.filter(receipt => receipt.status === 'pending');
  const shelf = new Map(products.map(product => [product.id, product]));
  const taken = new Set<string>();
  const rows = side.flatMap((entry): NeedsProduct[] => {
    const needs = groupOf.get(entry.id);
    if (!needs) return [];
    const productId = sharedStockRecordId(entry, products);
    // Two records of one shelf tea stay two rows; only the first wears the shelf's own.
    const onShelf = productId && !taken.has(productId) ? shelf.get(productId) : undefined;
    if (onShelf) taken.add(onShelf.id);
    const base = onShelf ?? cardAsProduct(entry);
    return [{ ...base, productName: base.productName || 'Unnamed tea', vendor: base.vendor || entry.vendorName || undefined, needs, needsEntryId: entry.id, ...amountOf(needs, entry, pending) } as NeedsProduct];
  });
  return { rows, count };
}
