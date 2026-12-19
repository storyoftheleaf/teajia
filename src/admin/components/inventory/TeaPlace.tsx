import { useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Button } from '../../../components/shared/Button';
import { api } from '../../../lib/api';
import type { Product } from '../../types';
import { CountFreshness } from './CountFreshness';
import { effectivePurpose } from './domain';
import { stockPlacesKey } from '../../../lib/stockPlacesApi';

/**
 * Every tea sits in one place (Adrian, 2026-12-16):
 * Private is his own cabinet, never sold. Shop is tea he is open to sell by
 * invoice or a private link, not on the public shop. Published is on the shop.
 * Samples keep their own purpose and sit outside the three.
 */
export type TeaPlace = 'private' | 'shop' | 'published' | 'sample';

type PlaceFields = Pick<Product, 'inventoryPurpose' | 'isSample' | 'isPersonal' | 'status' | 'isPublic' | 'shownInShop'>;

export function teaPlace(product: PlaceFields): TeaPlace {
  const purpose = effectivePurpose(product);
  if (purpose === 'personal') return 'private';
  if (purpose === 'sample') return 'sample';
  const live = (product.status === 'Active' || product.status === 'Sold Out') && !!product.isPublic && !!product.shownInShop;
  return live ? 'published' : 'shop';
}

export type PlaceWrite =
  | { field: 'inventoryPurpose'; value: 'personal' | 'working' }
  | { field: 'shownInShop' | 'isPublic'; value: false };

/** The writes that move a tea, in order. Published is reached through the listing review, which keeps its gates. */
export function placeWrites(product: PlaceFields, to: 'private' | 'shop'): PlaceWrite[] {
  const writes: PlaceWrite[] = [];
  const purpose = effectivePurpose(product);
  if (to === 'private') {
    if (product.shownInShop) writes.push({ field: 'shownInShop', value: false });
    if (product.isPublic) writes.push({ field: 'isPublic', value: false });
    if (purpose !== 'personal') writes.push({ field: 'inventoryPurpose', value: 'personal' });
    return writes;
  }
  if (teaPlace(product) === 'published') writes.push({ field: 'shownInShop', value: false });
  if (purpose !== 'working') writes.push({ field: 'inventoryPurpose', value: 'working' });
  return writes;
}

/**
 * A tea in Shop goes Published only once it has been counted by hand
 * (Adrian, 2026-12-16): the day of the count and where it is kept come
 * first. The server holds the same rule (worker/src/productPublication.ts);
 * teaware keeps its own count.
 */
export function needsCountBeforePublishing(product: Pick<Product, 'type' | 'stockVerifiedAt'> & PlaceFields): boolean {
  return product.type !== 'Teaware' && !product.stockVerifiedAt && teaPlace(product) === 'shop';
}

export function countedOn(at: string): string {
  const d = new Date(at);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

const LABEL: Record<Exclude<TeaPlace, 'sample'>, string> = { private: 'Private', shop: 'Shop', published: 'Published' };

export function TeaPlaceSwitch({ product, write, publish, count, countLine = true }: {
  product: PlaceFields & Pick<Product, 'id' | 'type' | 'stockVerifiedAt'>;
  write: (change: PlaceWrite) => Promise<void>;
  /** Opens the listing review, where the shop's own gates put the tea live. */
  publish: () => Promise<void>;
  /** Opens the count, which records the day and where the tea is kept. */
  count?: (trigger: HTMLElement) => void;
  /** False where the count already stands beside the stock (the Stock tea rail). */
  countLine?: boolean;
}) {
  const busy = useRef(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const place = teaPlace(product);
  const uncounted = needsCountBeforePublishing(product);
  const showCount = countLine && place !== 'private' && place !== 'sample' && product.type !== 'Teaware';
  const places = useQuery({
    queryKey: stockPlacesKey(product.id),
    queryFn: () => api.stockPlaces.forProduct(product.id),
    enabled: showCount && !!product.stockVerifiedAt,
    staleTime: 60_000,
  });
  const keptAt = (places.data?.stock_places?.places ?? []).filter(row => row.amount > 0).map(row => row.name);

  const go = async (to: Exclude<TeaPlace, 'sample'>) => {
    if (busy.current || to === place) return;
    busy.current = true;
    setPending(true);
    setError('');
    try {
      if (to === 'published') {
        if (effectivePurpose(product) !== 'working') await write({ field: 'inventoryPurpose', value: 'working' });
        await publish();
      } else {
        for (const change of placeWrites(product, to)) await write(change);
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not move the tea. Try again.');
    } finally {
      busy.current = false;
      setPending(false);
    }
  };

  return <div className="flex flex-col items-end gap-1">
    <div role="group" aria-label="Where this tea sits" className="flex flex-wrap justify-end gap-1.5">
      {(Object.keys(LABEL) as Array<keyof typeof LABEL>).map(to => (
        <Button key={to} type="button" variant="chip" size="sm" disabled={pending || (to === 'published' && uncounted)}
          aria-pressed={place === to} onClick={() => void go(to)}>
          {LABEL[to]}
        </Button>
      ))}
    </div>
    {showCount && <p className="flex flex-wrap items-center justify-end gap-x-1 text-ui-12 text-tea-text-sec">
      <CountFreshness product={product} />
      {product.stockVerifiedAt
        ? <>Counted {countedOn(product.stockVerifiedAt)}{keptAt.length > 0 && <> · {keptAt.join(', ')}</>}</>
        : 'Not counted'}
      {count && <> · <button type="button" className="tap-target text-tea-gold" onClick={event => count(event.currentTarget)}>{product.stockVerifiedAt ? 'Count again' : 'Count it'}</button></>}
    </p>}
    {place === 'sample' && <p className="text-ui-12 text-tea-text-sec">Kept as a sample</p>}
    {error && <p role="alert" className="text-ui-12 text-tea-text-sec">{error}</p>}
  </div>;
}
