import { useRef, useState, type DragEvent } from 'react';
import { Camera, ImagePlus } from 'lucide-react';
import { BottomSheet } from '../../../../components/shared/BottomSheet';
import { TYPOGRAPHY_CLASSES as T } from '../../../../designTokens';
import { selectIsOwnerTier, useAppStore } from '../../../../lib/store';
import { api } from '../../../../lib/api';
import { mediaUrl } from '../../../../lib/mediaUrl';
import type { Product } from '../../../types';
import type { SaveField } from './MiniPageSheets';
import { firstPhotoSlot, photoFieldUpdate, reorderPhotos, type PhotoSlot } from './quickPhotoModel';
import { usePhotoEditor } from '../../../../components/shared/usePhotoEditor';
import { looksLikePhoto } from '../../../../components/vendors/facePhotoFile';

export interface QuickPhotoSheetProps { product: Product; onSave: SaveField; onClose: () => void }
type PendingPhoto = { file: File; slot: PhotoSlot; replace: boolean; url?: string };
const slotLabel = (slot: PhotoSlot) => slot === 'main' ? 'Main photo' : `Photo ${Number(slot) + 1}`;

export function QuickPhotoSheet({ product, onSave, onClose }: QuickPhotoSheetProps) {
  const owner = useAppStore(selectIsOwnerTier);
  const [replaceSlot, setReplaceSlotState] = useState<PhotoSlot | null>(null);
  // Read when the file arrives, so Replace can open the picker in the same tap.
  const replaceRef = useRef<PhotoSlot | null>(null);
  const setReplaceSlot = (slot: PhotoSlot | null) => { replaceRef.current = slot; setReplaceSlotState(slot); };
  const [pending, setPending] = useState<PendingPhoto | null>(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [error, setError] = useState<string | null>(null);
  const busyRef = useRef(false);
  const latestProduct = useRef(product);
  if (latestProduct.current.id !== product.id) latestProduct.current = product;
  const [, redraw] = useState(0);
  const shown = latestProduct.current;
  const camera = useRef<HTMLInputElement>(null);
  const library = useRef<HTMLInputElement>(null);
  const autoSlot = firstPhotoSlot(shown);
  const chosenSlot = replaceSlot || autoSlot;
  const existing = ([['main', shown.imageUrl], ['1', shown.additionalImages?.[0]], ['2', shown.additionalImages?.[1]]] as const).filter(([, url]) => Boolean(url));
  // Drag a photo onto another to put it there (Adrian, 2026-12-18); the first is the main one.
  const [dragFrom, setDragFrom] = useState<number | null>(null);
  const [dragOver, setDragOver] = useState<number | null>(null);
  async function movePhoto(from: number, to: number) {
    if (from === to || busyRef.current) return;
    const next = reorderPhotos(latestProduct.current, from, to);
    busyRef.current = true; setBusy(true); setError(null); setStatus('Saving the order…');
    try {
      await onSave('imageUrl', next.imageUrl);
      await onSave('additionalImages', next.additionalImages);
      latestProduct.current = { ...latestProduct.current, imageUrl: next.imageUrl ?? '', additionalImages: next.additionalImages }; redraw(n => n + 1);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'The new order could not be saved. Try again.');
    } finally { busyRef.current = false; setBusy(false); setStatus(''); }
  }
  // Photos dropped from the computer anywhere on the sheet are added one after
  // another, HEIC included, each through the photo editor (Adrian, 2026-12-18).
  async function dropFiles(event: DragEvent) {
    const files = [...(event.dataTransfer.files ?? [])].filter(looksLikePhoto);
    if (!files.length) return;
    event.preventDefault();
    if (busyRef.current || pending) return;
    setReplaceSlot(null); // a drop adds; it never replaces a photo picked earlier
    for (let i = 0; i < files.length; i++) {
      if (!firstPhotoSlot(latestProduct.current)) { setError('Three photos is the most; replace one to change it.'); break; }
      if (!await choose(files[i], i < files.length - 1)) break;
    }
  }

  async function persist(candidate: PendingPhoto, keepOpen = false): Promise<boolean> {
    if (busyRef.current) return false;
    busyRef.current = true; setBusy(true); setError(null); setPending(candidate);
    let next = candidate;
    try {
      if (!next.url) {
        setStatus('Uploading photo…');
        const extension = next.file.name.split('.').pop()?.replace(/[^a-z0-9]/gi, '').toLowerCase() || 'jpg';
        // A unique upload keeps the old image intact if saving the product fails.
        const url = await api.uploadImage(next.file, { filename: `product-photo-${crypto.randomUUID()}.${extension}` });
        next = { ...next, url }; setPending(next);
      }
      setStatus('Saving photo…');
      const current = latestProduct.current;
      const occupied = next.slot === 'main' ? current.imageUrl : current.additionalImages?.[Number(next.slot) - 1];
      if (!next.replace && occupied?.trim()) throw new Error('That photo slot has just been filled. Choose another photo slot before trying again.');
      const update = photoFieldUpdate(current, next.slot, next.url!);
      await onSave(update.field, update.value);
      // The sheet keeps what it saved, so the next dropped photo lands in the next place.
      latestProduct.current = { ...current, [update.field]: update.value }; redraw(n => n + 1);
      setPending(null); if (!keepOpen) onClose();
      return true;
    } catch (reason) {
      setPending(next);
      setError(reason instanceof Error ? reason.message : 'The photo could not be saved. Try again.');
      return false;
    } finally { busyRef.current = false; setBusy(false); setStatus(''); }
  }
  const { editPhoto, photoEditor } = usePhotoEditor();
  async function choose(picked?: File, keepOpen = false): Promise<boolean> {
    const slot = replaceRef.current || firstPhotoSlot(latestProduct.current);
    if (!picked || !slot || busyRef.current) return false;
    if (camera.current) camera.current.value = '';
    if (library.current) library.current.value = '';
    if (!looksLikePhoto(picked)) { setError('Choose a photo file.'); return false; }
    const file = await editPhoto(picked, { title: 'Product photo' });
    if (!file) return false;
    return persist({ file, slot, replace: replaceRef.current !== null }, keepOpen);
  }
  function discardPending() {
    setPending(null); setError(null);
    if (camera.current) camera.current.value = '';
    if (library.current) library.current.value = '';
  }
  const pickerDisabled = busy || Boolean(pending) || !chosenSlot;
  return <BottomSheet open title="Photos" description={product.givenName || product.productName} onOpenChange={open => { if (!open && !busyRef.current) onClose(); }}>
    <div className="stock-mini-sheet space-y-3 px-2 pb-3 text-tea-text" onDragOver={event => { if (event.dataTransfer.types.includes('Files')) event.preventDefault(); }} onDrop={event => void dropFiles(event)}>
      {replaceSlot && <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-tea-border bg-tea-accent-sub px-3">
        <p className={`${T.link} text-tea-text-sec`}>Replacing {slotLabel(replaceSlot).toLowerCase()}</p>
        <button type="button" disabled={busy || Boolean(pending)} onClick={() => setReplaceSlot(null)} className={`${T.link} min-h-tap px-2 text-tea-gold disabled:opacity-50`}>Cancel replacement</button>
      </div>}
      {photoEditor}
      <input ref={camera} type="file" accept="image/*" capture="environment" className="hidden" aria-label="Take product photo" onChange={event => void choose(event.target.files?.[0])} />
      <input ref={library} type="file" accept="image/*" className="hidden" aria-label="Choose product photo" onChange={event => void choose(event.target.files?.[0])} />
      {/* The photos first and large: what is already there is what he looks at (Adrian, 2026-12-18). */}
      {existing.length > 0 && <div className="quick-photo-grid" data-testid="quick-photo-grid">
        {existing.map(([slot, url], index) => <figure key={slot}
          className={`quick-photo-tile${dragFrom === index ? ' is-dragging' : ''}${dragOver === index && dragFrom !== index ? ' is-over' : ''}`}
          draggable={!busy && !pending && existing.length > 1}
          onDragStart={event => { setDragFrom(index); event.dataTransfer.effectAllowed = 'move'; event.dataTransfer.setData('text/plain', String(index)); }}
          onDragOver={event => { if (dragFrom === null) return; event.preventDefault(); setDragOver(index); }}
          onDragLeave={() => setDragOver(current => current === index ? null : current)}
          onDrop={event => { if (dragFrom === null) return; event.preventDefault(); event.stopPropagation(); const from = dragFrom; setDragFrom(null); setDragOver(null); void movePhoto(from, index); }}
          onDragEnd={() => { setDragFrom(null); setDragOver(null); }}>
          <img src={mediaUrl(url!)} alt={slotLabel(slot)} draggable={false} />
          <figcaption>
            <span>{index === 0 ? 'Main' : index + 1}</span>
            <button type="button" disabled={busy || Boolean(pending)} aria-label={`Replace ${slotLabel(slot).toLowerCase()}`} aria-pressed={replaceSlot === slot}
              onClick={() => { setReplaceSlot(slot); setError(null); library.current?.click(); }} className="btn-quiet btn-sm">Replace</button>
          </figcaption>
        </figure>)}
      </div>}
      {existing.length > 1 && <p className={`${T.link} text-tea-text-dim`}>Drag a photo to change the order. The first one leads.</p>}
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" disabled={pickerDisabled} onClick={() => library.current?.click()} className="btn-secondary btn-sm inline-flex items-center gap-1.5"><ImagePlus size={14} aria-hidden="true" />Add a photo</button>
        <button type="button" disabled={pickerDisabled} onClick={() => camera.current?.click()} className="btn-quiet btn-sm inline-flex items-center gap-1.5"><Camera size={14} aria-hidden="true" />Take one</button>
        {!autoSlot && !replaceSlot && <span className={`${T.link} text-tea-text-sec`}>Three photos is the most; replace one to change it.</span>}
      </div>
      {busy && <p role="status" className={`${T.link} text-tea-text-sec`}>{status}</p>}
      {error && <p role="alert" className={`${T.link} text-tea-text-sec`}>{error}</p>}
      {pending && !busy && <div className="space-y-2 rounded-xl border border-tea-border bg-tea-surface p-3">
        <p className={`${T.link} break-words text-tea-text-sec`}>{pending.file.name} is ready to retry.</p>
        <div className="flex flex-wrap gap-2"><button type="button" onClick={() => void persist(pending)} className="btn-primary btn-sm">Retry saving photo</button><button type="button" onClick={discardPending} className="btn-quiet btn-sm">Choose another</button></div>
      </div>}
      {owner && !pending && !busy && <a className="btn-quiet btn-sm" href={'/admin/stock/gallery-proposals/' + encodeURIComponent(product.id)}>Stage private gallery</a>}
    </div>
  </BottomSheet>;
}
