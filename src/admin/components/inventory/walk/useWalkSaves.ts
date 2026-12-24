import { useCallback, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { ApiError, api } from '../../../../lib/api';
import { stockPlacesKey } from '../../../../lib/stockPlacesApi';
import type { Product } from '../../../types';
import { isTeaware } from '../phone/groupStock';
import { firstPhotoSlot, photoFieldUpdate, uploadProductPhoto } from '../stock/quickPhotoModel';
import { buildProductUpdatePayload } from '../../../productUpdatePayload';
import type { CountPlan } from './shelfWalk';

export type WalkPhoto = { url: string; state: 'saving' | 'saved' | 'failed'; why?: string };

/** The shelf walk's two writes: one recount a tea with its split, and photos that save while he walks on. */
export function useWalkSaves() {
  const queryClient = useQueryClient();
  const [photos, setPhotos] = useState<ReadonlyMap<string, WalkPhoto>>(new Map());
  const waiting = useRef(new Map<string, { product: Product; file: File; uploaded?: string }>());
  // Two photos of one tea are saved in turn, each on top of the last.
  const latest = useRef(new Map<string, Pick<Product, 'imageUrl' | 'additionalImages'>>());
  const line = useRef<Promise<unknown>>(Promise.resolve());

  const note = useCallback((id: string, patch: Partial<WalkPhoto>) => setPhotos(now => {
    const held = now.get(id);
    return held || patch.url ? new Map(now).set(id, { url: '', state: 'saving', ...held, ...patch }) : now;
  }), []);

  const send = useCallback((id: string) => {
    line.current = line.current.then(async () => {
      const job = waiting.current.get(id);
      if (!job) return;
      note(id, { state: 'saving', why: undefined });
      try {
        job.uploaded ??= await uploadProductPhoto(job.file);
        const held = latest.current.get(id) ?? job.product;
        const slot = firstPhotoSlot(held);
        if (!slot) throw new Error('This tea has three photos already.');
        const update = photoFieldUpdate(held, slot, job.uploaded);
        await api.products.updateByDomain(id, buildProductUpdatePayload(update.field, update.value)!);
        latest.current.set(id, { imageUrl: held.imageUrl, additionalImages: held.additionalImages, [update.field]: update.value });
        if (waiting.current.get(id) === job) waiting.current.delete(id);
        note(id, { state: 'saved' });
      } catch (reason) {
        note(id, { state: 'failed', why: reason instanceof Error && reason.message ? reason.message : 'The photo did not save.' });
      }
    });
  }, [note]);

  const addPhoto = useCallback((product: Product, file: File) => {
    waiting.current.set(product.id, { product, file });
    note(product.id, { url: URL.createObjectURL(file), state: 'saving' });
    send(product.id);
  }, [note, send]);

  // One key per tea and total, kept across a failed try, so a retry never counts twice.
  const keys = useRef(new Map<string, string>());
  const counted = useRef(new Map<string, number>());
  const saveCount = useCallback(async (product: Product, plan: CountPlan, onBooks: number) => {
    const key = `${product.id}:${plan.total}`;
    if (!keys.current.has(key)) keys.current.set(key, crypto.randomUUID());
    try {
      if (counted.current.get(product.id) !== plan.total) {
        await api.stockMovements.create(product.id, {
          movement_type: 'recount', unit: isTeaware(product) ? 'unit' : 'g', expected_balance: onBooks, balance: plan.total,
          idempotency_key: keys.current.get(key)!, note: 'Shelf walk',
        });
        counted.current.set(product.id, plan.total);
      }
      if (plan.amounts.length) await api.stockPlaces.setForProduct(product.id, { amounts: plan.amounts, expected_total: plan.total, note: 'Shelf walk' });
      counted.current.delete(product.id);
      keys.current.delete(key);
    } catch (reason) {
      if (reason instanceof ApiError && reason.status === 409) {
        keys.current.delete(key); counted.current.delete(product.id);
        throw new Error('The stock moved while you were counting. Save again.');
      }
      throw new Error(`${reason instanceof Error && reason.message ? reason.message : 'The count did not save.'} Save again.`);
    } finally {
      await queryClient.invalidateQueries({ queryKey: stockPlacesKey(product.id) });
    }
  }, [queryClient]);

  return { photos, addPhoto, retryPhoto: send, saveCount };
}
