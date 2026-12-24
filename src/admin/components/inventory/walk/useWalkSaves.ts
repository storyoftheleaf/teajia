import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { create } from 'zustand';
import { useQueryClient } from '@tanstack/react-query';
import { ApiError, api } from '../../../../lib/api';
import { stockPlacesKey, type StockPlacesSplit } from '../../../../lib/stockPlacesApi';
import { useAppStore } from '../../../../lib/store';
import type { Product } from '../../../types';
import { isTeaware } from '../phone/groupStock';
import { firstPhotoSlot, photoFieldUpdate, uploadProductPhoto } from '../stock/quickPhotoModel';
import { buildProductUpdatePayload } from '../../../productUpdatePayload';
import type { CountPlan } from './shelfWalk';

export type WalkPhoto = { url: string; name: string; state: 'saving' | 'saved' | 'failed'; why?: string };

type PhotoFields = Pick<Product, 'imageUrl' | 'additionalImages'>;
type Queue = { product: Product; jobs: Array<{ file: File; uploaded?: string }>; latest?: PhotoFields };

// Held outside the page: leaving the walk must not lose a photo still on its way, or one to try again.
const queues = new Map<string, Queue>();
const useWalkPhotos = create<{ photos: ReadonlyMap<string, WalkPhoto> }>(() => ({ photos: new Map() }));
// Photos of one tea are saved in turn, each on top of the last.
let line: Promise<unknown> = Promise.resolve();

if (typeof window !== 'undefined') {
  window.addEventListener('beforeunload', event => { if ([...queues.values()].some(queue => queue.jobs.length)) event.preventDefault(); });
}

function note(key: string, patch: Partial<WalkPhoto> | null) {
  useWalkPhotos.setState(({ photos }) => {
    const next = new Map(photos);
    if (patch) next.set(key, { url: '', name: '', state: 'saving', ...next.get(key), ...patch });
    else next.delete(key);
    return { photos: next };
  });
}

function send(key: string) {
  line = line.then(async () => {
    const queue = queues.get(key);
    if (!queue?.jobs.length) return;
    note(key, { state: 'saving', why: undefined });
    try {
      while (queue.jobs.length) {
        const job = queue.jobs[0];
        job.uploaded ??= await uploadProductPhoto(job.file);
        const held = queue.latest ?? queue.product;
        const slot = firstPhotoSlot(held);
        if (!slot) throw new Error('This tea has three photos already.');
        const update = photoFieldUpdate(held, slot, job.uploaded);
        await api.products.updateByDomain(queue.product.id, buildProductUpdatePayload(update.field, update.value)!);
        queue.latest = { imageUrl: held.imageUrl, additionalImages: held.additionalImages, [update.field]: update.value };
        queue.jobs.shift();
      }
      note(key, { state: 'saved' });
    } catch (reason) {
      note(key, { state: 'failed', why: reason instanceof Error && reason.message ? reason.message : 'The photo did not save.' });
    }
  });
}

/** The shelf walk's two writes: one recount a tea with its split, and photos that save while he walks on. */
export function useWalkSaves() {
  const queryClient = useQueryClient();
  const scope = useAppStore(state => `${state.activeAccountId}:${state.activeUserId}|`);
  const all = useWalkPhotos(state => state.photos);
  const photos = useMemo(() => new Map([...all].filter(([key]) => key.startsWith(scope)).map(([key, photo]) => [key.slice(scope.length), photo])), [all, scope]);
  // A new visit reads each tea's photos afresh, unless some are still waiting.
  useEffect(() => { for (const queue of queues.values()) if (!queue.jobs.length) queue.latest = undefined; }, []);

  const addPhoto = useCallback((product: Product, file: File) => {
    const key = scope + product.id;
    const queue = queues.get(key) ?? { product, jobs: [] };
    if (!queue.latest) queue.product = product;
    queue.jobs.push({ file });
    queues.set(key, queue);
    note(key, { url: URL.createObjectURL(file), name: product.givenName || product.productName, state: 'saving' });
    send(key);
  }, [scope]);
  const retryPhoto = useCallback((id: string) => send(scope + id), [scope]);
  const discardPhoto = useCallback((id: string) => { queues.delete(scope + id); note(scope + id, null); }, [scope]);

  // One key per tea, books and total, kept across a failed try, so a retry never counts twice.
  const keys = useRef(new Map<string, string>());
  const counted = useRef(new Map<string, number>());
  // Where the tea was before this count. A count that half saved is finished from
  // these, never from places the new total has already been fitted into.
  const [before, setBefore] = useState<ReadonlyMap<string, StockPlacesSplit['places']>>(new Map());
  const saveCount = useCallback(async (product: Product, plan: CountPlan, onBooks: number, places: StockPlacesSplit['places']) => {
    const key = `${product.id}:${onBooks}:${plan.total}`;
    if (!keys.current.has(key)) keys.current.set(key, crypto.randomUUID());
    const forget = () => {
      keys.current.delete(key); counted.current.delete(product.id);
      setBefore(now => { const next = new Map(now); next.delete(product.id); return next; });
    };
    setBefore(now => (now.has(product.id) ? now : new Map(now).set(product.id, places)));
    try {
      if (counted.current.get(product.id) !== plan.total) {
        await api.stockMovements.create(product.id, {
          movement_type: 'recount', unit: isTeaware(product) ? 'unit' : 'g', expected_balance: onBooks, balance: plan.total,
          idempotency_key: keys.current.get(key)!, note: 'Shelf walk',
        });
        counted.current.set(product.id, plan.total);
      }
      if (plan.amounts.length) await api.stockPlaces.setForProduct(product.id, { amounts: plan.amounts, expected_total: plan.total, note: 'Shelf walk' });
      forget();
    } catch (reason) {
      if (reason instanceof ApiError && reason.status === 409 && typeof reason.data?.current_balance === 'number') {
        forget();
        throw new Error('The stock moved while you were counting. Save again.');
      }
      throw new Error(`${reason instanceof Error && reason.message ? reason.message : 'The count did not save.'} Save again.`);
    } finally {
      await queryClient.invalidateQueries({ queryKey: stockPlacesKey(product.id) });
    }
  }, [queryClient]);

  return { photos, addPhoto, retryPhoto, discardPhoto, saveCount, placesBefore: (id: string) => before.get(id) };
}
