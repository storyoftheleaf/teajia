import { useRef, useState } from 'react';
import { Button } from '../../../components/shared/Button';
import type { Product } from '../../types';
import { effectivePurpose } from './domain';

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

const LABEL: Record<Exclude<TeaPlace, 'sample'>, string> = { private: 'Private', shop: 'Shop', published: 'Published' };

export function TeaPlaceSwitch({ product, write, publish }: {
  product: PlaceFields;
  write: (change: PlaceWrite) => Promise<void>;
  /** Opens the listing review, where the shop's own gates put the tea live. */
  publish: () => Promise<void>;
}) {
  const busy = useRef(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const place = teaPlace(product);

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
        <Button key={to} type="button" variant="chip" size="sm" disabled={pending}
          aria-pressed={place === to} onClick={() => void go(to)}>
          {LABEL[to]}
        </Button>
      ))}
    </div>
    {place === 'sample' && <p className="text-ui-12 text-tea-text-sec">Kept as a sample</p>}
    {error && <p role="alert" className="text-ui-12 text-tea-text-sec">{error}</p>}
  </div>;
}
