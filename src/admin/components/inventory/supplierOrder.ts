import { useCallback, useMemo, useState } from 'react';
import { inSavedOrder } from '../../../components/shared/useDragReorder';
import type { Product } from '../../types';
import { teaPlace } from './TeaPlace';

// One order of suppliers for every tab of Stock (Adrian, 2026-12-23: "Make samples
// the same order as all teas and the other ones ... publish is the model"). It is
// read from the Published teas, never from the teas on the tab, so a supplier keeps
// its place when the tab changes. Where he has dragged one, that place wins.

const SAVED = 'teajia-stock-seller-order';
/** The phone kept an order of its own before the two were one; it is read while nothing newer is saved. */
const SAVED_ON_PHONE = 'teajia.stockPhone.order.vendor';
const NOBODY = 'unknown';

/** One supplier, however the tab spells the name or says there is none. */
export function supplierKey(name: string | null | undefined): string {
  const key = (name ?? '').trim().replace(/\s+/g, ' ').toLowerCase();
  return !key || key === 'no supplier' || key === 'unknown supplier' ? NOBODY : key;
}

/** Most published teas first, then most teas, then by name; teas with no supplier last. */
export function publishedOrder(products: readonly Product[]): string[] {
  const counts = new Map<string, { published: number; all: number }>();
  for (const product of products) {
    if (product.status === 'Archived') continue;
    const key = supplierKey(product.vendor);
    const count = counts.get(key) ?? { published: 0, all: 0 };
    count.all += 1;
    if (teaPlace(product) === 'published') count.published += 1;
    counts.set(key, count);
  }
  return [...counts]
    .sort(([a, x], [b, y]) => Number(a === NOBODY) - Number(b === NOBODY) || y.published - x.published || y.all - x.all || a.localeCompare(b))
    .map(([key]) => key);
}

function readSaved(): string[] {
  for (const place of [SAVED, SAVED_ON_PHONE]) {
    try {
      const saved: unknown = JSON.parse(localStorage.getItem(place) ?? 'null');
      if (Array.isArray(saved) && saved.length) return [...new Set(saved.filter((key): key is string => typeof key === 'string').map(supplierKey))];
    } catch { /* storage blocked, or not a list */ }
  }
  return [];
}

/** Every supplier in the one order: his dragged places, then the Published order, then the rest (such as one with only samples) by name. */
export function everySupplier(published: readonly string[], saved: readonly string[], names: readonly string[]): string[] {
  const known = new Set(published);
  const others = [...new Set([...names.map(supplierKey), ...saved])].filter(key => !known.has(key)).sort((a, b) => a.localeCompare(b));
  const all = [...published, ...others].sort((a, b) => Number(a === NOBODY) - Number(b === NOBODY));
  // No supplier stays last for suppliers added since a drag, unless he dragged it up.
  return inSavedOrder(all, key => key, saved[saved.length - 1] === NOBODY ? saved.slice(0, -1) : saved);
}

/** The whole order after a drag: `shown` is one tab's suppliers as they now stand; the others keep their places. */
export function afterDrag(everyone: readonly string[], shown: readonly string[]): string[] {
  // Two spellings of one supplier on a tab are one place.
  const here = new Set(shown.map(supplierKey));
  const moved = [...here];
  let at = 0;
  return everyone.map(key => (here.has(key) ? moved[at++] : key));
}

export interface SupplierOrder {
  /** A tab's suppliers in the one order. */
  sort: <T>(items: readonly T[], nameOf: (item: T) => string) => T[];
  /** Keeps a dragged order for every tab: `shown` is the tab's suppliers as they now stand. */
  keep: (shown: readonly string[]) => void;
}

export function useSupplierOrder(products: readonly Product[], teaware: boolean): SupplierOrder {
  const [saved, setSaved] = useState(readSaved);
  const published = useMemo(() => publishedOrder(products.filter(product => (product.type === 'Teaware') === teaware)), [products, teaware]);
  const sort = useCallback<SupplierOrder['sort']>((items, nameOf) => inSavedOrder(items, item => supplierKey(nameOf(item)), everySupplier(published, saved, items.map(nameOf))), [published, saved]);
  const keep = useCallback<SupplierOrder['keep']>(shown => {
    const next = afterDrag(everySupplier(published, saved, shown), shown);
    try { localStorage.setItem(SAVED, JSON.stringify(next)); } catch { /* private mode: the order lasts this visit */ }
    setSaved(next);
  }, [published, saved]);
  return useMemo(() => ({ sort, keep }), [sort, keep]);
}
