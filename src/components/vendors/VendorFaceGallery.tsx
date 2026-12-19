import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ImagePlus, Loader2, Trash2, X } from 'lucide-react';
import { useAppStore } from '../../lib/store';
import { Button } from '../shared/Button';
import { VendorFace } from './VendorFace';
import { VendorFaceAdjustButton, VendorFacePhotoButton } from './VendorFacePhotoButton';
import {
  orderFaceVendors,
  removeVendorFace,
  restoreVendorFace,
  saveVendorFace,
  suggestVendorForFile,
  faceVendorLine,
  useRefreshVendorFaces,
  type FaceVendor,
  type LooseFace,
} from './vendorFaces';
import { looksLikePhoto, pastedPhotos, prepareFacePhoto } from './facePhotoFile';

/**
 * Every vendor as a face, in People > Suppliers. Tap a face for the vendor's
 * page (contacts, teas, purchases); the camera on each tile adds or changes
 * the face photo there and then, and the crop beside it reframes the photo
 * already there (crop in, drag, zoom) in the shared photo editor, so the
 * gallery fills in and tidies up as Adrian goes. Placed and picked photos
 * open centred on the face.
 *
 * Placing faces: drop a batch of photos on the page (or "Add photos to
 * place"), and they wait in a tray above the vendors. Drag one onto a vendor,
 * or tap it and then tap the vendor, and it is saved as that vendor's face.
 * The last placement can be undone. A face whose file name names a vendor
 * rings that vendor while it is picked up.
 *
 * Takes the list the Suppliers tab has already searched and filtered, so the
 * search box and "need info" filter work here too.
 */

/** The last change, for Undo: a face placed from the tray, or a face taken off. */
interface Placed { vendorId: string; vendorName: string; previous: string | null; previousOriginal: string | null; face?: LooseFace }

let faceKeySeq = 0;
/**
 * The faces still to place, kept for the whole visit rather than the screen
 * (Adrian, 2026-12-18: "then I go into the vendor, the images disappear. When
 * I go back... that should stay open until they're all placed"). Opening a
 * vendor and coming back finds the tray as it was; a reload starts empty.
 */
let trayFaces: LooseFace[] = [];
/** The account the tray belongs to: another account never sees these faces. */
let trayAccount: string | null = null;
/** True while a gallery is on screen; a photo that finishes opening after leaving goes straight into the kept tray. */
let galleryMounted = false;
function trayFor(account: string | null): LooseFace[] {
  if (trayAccount !== account) {
    trayFaces.forEach(f => URL.revokeObjectURL(f.preview));
    trayFaces = [];
    trayAccount = account;
  }
  return trayFaces;
}
const FACE_DRAG_TYPE = 'application/x-teajia-face';

export const VendorFaceGallery: React.FC<{ vendors: FaceVendor[] }> = ({ vendors }) => {
  const { withPhoto, withoutPhoto } = useMemo(() => orderFaceVendors(vendors), [vendors]);
  const missingFaces = vendors.filter(v => !v.hasFace).length;
  const refresh = useRefreshVendorFaces();

  const account = useAppStore(state => state.activeAccountId);
  const [loose, setLoose] = useState<LooseFace[]>(() => trayFor(account));
  const looseRef = useRef(loose);
  looseRef.current = loose;
  const lastRef = useRef<Placed | null>(null);
  const accountRef = useRef(account);
  // Switching account while the gallery is open empties the tray and the undo.
  useEffect(() => {
    if (accountRef.current === account) return;
    accountRef.current = account;
    looseRef.current.forEach(f => URL.revokeObjectURL(f.preview));
    if (lastRef.current?.face) URL.revokeObjectURL(lastRef.current.face.preview);
    setLoose([]); setLast(null); setHeld(null);
  }, [account]);
  useEffect(() => { trayFaces = loose; trayAccount = account; }, [loose, account]);
  useEffect(() => {
    galleryMounted = true;
    return () => {
      galleryMounted = false;
      // The undo is gone with the screen, so the face it kept is released.
      if (lastRef.current?.face) URL.revokeObjectURL(lastRef.current.face.preview);
    };
  }, []);
  const [held, setHeld] = useState<string | null>(null);
  const [savingOn, setSavingOn] = useState<string | null>(null);
  const [overVendor, setOverVendor] = useState<string | null>(null);
  const [pageDrop, setPageDrop] = useState(false);
  const [last, setLast] = useState<Placed | null>(null);
  const [error, setError] = useState('');
  lastRef.current = last;
  const fileInput = useRef<HTMLInputElement>(null);
  // The tray's previews stay alive while the faces wait in it; each is revoked when its face is placed or removed.

  const [reading, setReading] = useState(0);
  const addFiles = useCallback(async (files: FileList | File[] | null | undefined) => {
    const photos = Array.from(files ?? []).filter(looksLikePhoto);
    if (photos.length === 0) return;
    setError('');
    setReading(n => n + photos.length);
    const unreadable: string[] = [];
    for (const photo of photos) {
      try {
        const file = await prepareFacePhoto(photo);
        const added = { key: `face-${++faceKeySeq}`, file, preview: URL.createObjectURL(file) };
        if (galleryMounted && accountRef.current === trayAccount) setLoose(prev => [...prev, added]);
        else if (trayAccount === accountRef.current) trayFaces = [...trayFaces, added];
        else URL.revokeObjectURL(added.preview);
      } catch {
        unreadable.push(photo.name);
      } finally {
        setReading(n => n - 1);
      }
    }
    if (unreadable.length) setError(`Couldn't open ${unreadable.join(', ')}. Try saving it as a JPEG and dropping it again.`);
  }, []);

  // Paste (Cmd+V / Ctrl+V) a copied photo straight into the tray (Adrian,
  // 2026-11-27). Typing in the search box still pastes text as usual.
  useEffect(() => {
    const onPaste = (event: ClipboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest('input, textarea, [contenteditable="true"]')) return;
      const files = pastedPhotos(event.clipboardData);
      if (files.length === 0) return;
      event.preventDefault();
      void addFiles(files);
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [addFiles]);

  const removeLoose = (key: string) => {
    setLoose(prev => {
      const face = prev.find(f => f.key === key);
      if (face) URL.revokeObjectURL(face.preview);
      return prev.filter(f => f.key !== key);
    });
    if (held === key) setHeld(null);
  };

  const heldFace = loose.find(f => f.key === held);
  const hint = heldFace ? suggestVendorForFile(heldFace.file.name, vendors) : undefined;

  const place = async (faceKey: string, vendor: FaceVendor) => {
    const face = loose.find(f => f.key === faceKey);
    if (!face || !vendor.id || savingOn) return;
    setSavingOn(vendor.id);
    setError('');
    try {
      await saveVendorFace(vendor.id, face.file);
      // The tray keeps the preview alive until the undo window has passed.
      if (last?.face) URL.revokeObjectURL(last.face.preview);
      setLast({ vendorId: vendor.id, vendorName: vendor.name, previous: vendor.hasFace ? vendor.photo ?? null : null, previousOriginal: vendor.original ?? null, face });
      setLoose(prev => prev.filter(f => f.key !== faceKey));
      setHeld(null);
      refresh(vendor.id);
    } catch {
      setError(`That face didn't save on ${vendor.name}. Check the connection and try again; the photo is still in the tray.`);
    } finally {
      setSavingOn(null);
    }
  };

  const undo = async () => {
    if (!last || savingOn) return;
    setSavingOn(last.vendorId);
    setError('');
    try {
      await restoreVendorFace(last.vendorId, last.previous, undefined, last.previousOriginal);
      const back = last.face;
      if (back) setLoose(prev => [back, ...prev]);
      setLast(null);
      refresh(last.vendorId);
    } catch {
      setError(last.face ? `The undo didn't save. ${last.vendorName} still has the new face.` : `The undo didn't save. ${last.vendorName}'s face is still off.`);
    } finally {
      setSavingOn(null);
    }
  };

  // Take a face off (Adrian, 2026-11-27: "how do we remove a image if we
  // don't like it?"). Undo puts it back, original included.
  const removeFace = async (vendor: FaceVendor) => {
    if (!vendor.id || !vendor.hasFace || savingOn) return;
    setSavingOn(vendor.id);
    setError('');
    try {
      await removeVendorFace(vendor.id);
      if (last?.face) URL.revokeObjectURL(last.face.preview);
      setLast({ vendorId: vendor.id, vendorName: vendor.name, previous: vendor.photo ?? null, previousOriginal: vendor.original ?? null });
      refresh(vendor.id);
    } catch {
      setError(`${vendor.name}'s face didn't come off. Check the connection and try again.`);
    } finally {
      setSavingOn(null);
    }
  };

  const isFileDrag = (e: React.DragEvent) => Array.from(e.dataTransfer.types).includes('Files');
  const isFaceDrag = (e: React.DragEvent) => Array.from(e.dataTransfer.types).includes(FACE_DRAG_TYPE);

  if (vendors.length === 0) {
    return <p className="px-4 py-8 text-center text-ui-13 text-tea-text-sec">No vendors match.</p>;
  }

  const placing = loose.length > 0;

  const tileBody = (v: FaceVendor) => (
    <>
      <span className="relative block">
        <VendorFace
          name={v.name}
          photo={v.photo}
          shape="tile"
          className={overVendor === v.id || hint?.id === v.id ? 'border-tea-gold ring-2 ring-tea-gold/60' : 'group-hover:border-tea-gold'}
        />
        {savingOn === v.id && (
          <span className="absolute inset-0 flex items-center justify-center rounded-xl bg-tea-bg/60">
            <Loader2 size={22} className="animate-spin text-tea-gold" aria-label="Saving" />
          </span>
        )}
      </span>
      <span className="mt-1.5 flex items-baseline gap-1.5 text-ui-14 text-tea-text">
        {v.code && <span className="shrink-0 text-ui-16 font-medium tabular-nums text-tea-gold">{v.code}</span>}
        <span className="min-w-0 truncate">{v.name}</span>
      </span>
      <span className="block truncate text-ui-12 text-tea-text-sec">{faceVendorLine(v) || 'Vendor'}</span>
    </>
  );

  const tile = (v: FaceVendor) => (
    <li
      key={v.id ?? v.name}
      className="relative"
      data-testid={v.id ? `face-tile-${v.id}` : undefined}
      onDragOver={v.id ? e => { if (isFaceDrag(e)) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; setOverVendor(v.id!); } } : undefined}
      onDragLeave={v.id ? () => setOverVendor(cur => (cur === v.id ? null : cur)) : undefined}
      onDrop={v.id ? e => {
        const key = e.dataTransfer.getData(FACE_DRAG_TYPE);
        if (!key) return;
        e.preventDefault();
        e.stopPropagation();
        setOverVendor(null);
        void place(key, v);
      } : undefined}
    >
      {v.id && heldFace ? (
        <Button
          variant="plain"
          type="button"
          onClick={() => void place(heldFace.key, v)}
          className="group block w-full text-left rounded-xl p-1.5 transition-colors hover:bg-tea-accent-sub focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tea-gold/50"
          aria-label={`Make this ${v.name}'s face`}
        >
          {tileBody(v)}
        </Button>
      ) : v.id ? (
        <Link to={`/admin/vendors/${v.id}`} className="group block rounded-xl p-1.5 transition-colors hover:bg-tea-accent-sub focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tea-gold/50">
          {tileBody(v)}
        </Link>
      ) : (
        <div className="p-1.5">{tileBody(v)}</div>
      )}
      {v.id && !heldFace && (
        <span className="absolute top-3 right-3 flex gap-1.5">
          {v.photo && <VendorFaceAdjustButton vendorId={v.id} vendorName={v.name} photo={v.photo} original={v.original} look="badge" />}
          <VendorFacePhotoButton vendorId={v.id} vendorName={v.name} hasFace={v.hasFace} look="badge" />
          {v.hasFace && (
            <Button
              type="button"
              variant="icon"
              onClick={() => void removeFace(v)}
              disabled={!!savingOn}
              aria-label={`Remove face photo: ${v.name}`}
              title="Remove face photo"
              className="rounded-full bg-tea-surface border-tea-border hover:border-tea-gold"
              icon={<Trash2 size={15} strokeWidth={1.5} />}
            />
          )}
        </span>
      )}
    </li>
  );

  const grid = 'grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6 gap-2';
  return (
    <div
      className={`px-3 md:px-2 py-4 space-y-5 pb-nav-gap md:pb-6 ${pageDrop ? 'outline-dashed outline-2 outline-tea-gold rounded-xl' : ''}`}
      data-testid="vendor-face-gallery"
      onDragOver={e => { if (isFileDrag(e)) { e.preventDefault(); setPageDrop(true); } }}
      onDragLeave={e => { if (e.currentTarget === e.target) setPageDrop(false); }}
      onDrop={e => { if (isFileDrag(e)) { e.preventDefault(); setPageDrop(false); void addFiles(e.dataTransfer.files); } }}
    >
      <input
        ref={fileInput}
        type="file"
        accept="image/*,.heic,.heif"
        multiple
        className="hidden"
        aria-hidden="true"
        tabIndex={-1}
        onChange={e => { const picked = Array.from(e.target.files ?? []); e.target.value = ''; void addFiles(picked); }}
      />

      <section
        className={`space-y-2 ${placing ? 'sticky top-0 z-10 -mx-3 md:-mx-2 px-3 md:px-2 py-3 bg-tea-bg border-b border-tea-border' : ''}`}
        aria-label="Faces to place"
        data-testid="face-tray"
      >
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-1.5">
          {placing ? (
            <p className="text-ui-13 text-tea-text-sec flex-1 min-w-0">
              {loose.length === 1 ? 'One face' : `${loose.length} faces`} to place. Drag a face onto its vendor, or tap the face and then the vendor.
            </p>
          ) : (
            <p className="text-ui-13 text-tea-text-sec flex-1 min-w-0">
              {missingFaces > 0
                ? `${missingFaces === 1 ? 'One vendor has' : `${missingFaces} vendors have`} no face photo yet. Drop or paste a batch of photos here to place them, or tap the camera on a tile to add one.`
                : 'Drop or paste a batch of photos here to place them on vendors.'}
            </p>
          )}
          <Button type="button" variant="secondary" size="sm" icon={<ImagePlus size={14} strokeWidth={1.5} />} onClick={() => fileInput.current?.click()}>
            Add photos to place
          </Button>
        </div>

        {!placing && (
          <Button
            variant="plain"
            type="button"
            onClick={() => fileInput.current?.click()}
            className="mx-1.5 flex w-[calc(100%-0.75rem)] flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-tea-border px-4 py-8 text-center text-tea-text-sec transition-colors hover:border-tea-gold hover:text-tea-text"
            data-testid="face-drop-zone"
          >
            <ImagePlus size={28} strokeWidth={1.25} aria-hidden="true" />
            <span className="text-ui-14 text-tea-text">Drop or paste face photos here, or tap to choose them</span>
            <span className="text-ui-12">They wait here, then you drag each one onto its vendor below.</span>
          </Button>
        )}

        {placing && (
          <ul className="flex flex-wrap gap-3 px-1.5 pt-2 pr-3 max-h-64 overflow-y-auto">
            {loose.map(face => (
              <li key={face.key} className="relative">
                <Button
                  variant="plain"
                  type="button"
                  draggable
                  onDragStart={e => { e.dataTransfer.setData(FACE_DRAG_TYPE, face.key); e.dataTransfer.effectAllowed = 'copy'; setHeld(face.key); }}
                  onDragEnd={() => setOverVendor(null)}
                  onClick={() => setHeld(cur => (cur === face.key ? null : face.key))}
                  aria-pressed={held === face.key}
                  aria-label={`Face from ${face.file.name}`}
                  title={face.file.name}
                  className={`block w-24 h-24 rounded-xl overflow-hidden border cursor-grab active:cursor-grabbing focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tea-gold/50 ${held === face.key ? 'border-tea-gold ring-2 ring-tea-gold/60' : 'border-tea-border hover:border-tea-gold'}`}
                >
                  <img src={face.preview} alt="" className="w-full h-full object-cover pointer-events-none" />
                </Button>
                <Button
                  type="button"
                  variant="icon"
                  onClick={() => removeLoose(face.key)}
                  aria-label={`Take ${face.file.name} out of the tray`}
                  className="tap-target absolute -top-2 -right-2 rounded-full bg-tea-surface border-tea-border hover:border-tea-gold"
                  icon={<X size={12} strokeWidth={1.75} />}
                />
              </li>
            ))}
          </ul>
        )}

        {reading > 0 && (
          <p className="text-ui-13 text-tea-text-sec px-1.5 flex items-center gap-2" role="status">
            <Loader2 size={14} className="animate-spin" aria-hidden="true" />
            Opening {reading === 1 ? 'one photo' : `${reading} photos`}…
          </p>
        )}
        {heldFace && (
          <p className="text-ui-13 text-tea-text px-1.5">
            {hint ? `The file name says ${hint.name}; it is ringed below. ` : ''}Tap the vendor this face belongs to.
          </p>
        )}
        {last && (
          <p className="text-ui-13 text-tea-text-sec px-1.5 flex flex-wrap items-center gap-x-2">
            <span>{last.face ? `Saved as ${last.vendorName}'s face.` : `Removed ${last.vendorName}'s face.`}</span>
            <Button type="button" variant="quiet" size="sm" onClick={() => void undo()} disabled={!!savingOn}>Undo</Button>
          </p>
        )}
        {error && <p role="alert" className="text-ui-13 text-tea-text px-1.5">{error}</p>}
      </section>

      {/* The people still needing a face come first, right under the tray,
          so a batch of photos lands next to who it is for (Adrian, 2026-12-06). */}
      {withoutPhoto.length > 0 && (
        <section className="space-y-2" data-testid="faces-needed">
          {withPhoto.length > 0 && <h3 className="type-label text-tea-text-sec px-1.5">No photo yet</h3>}
          <ul className={grid}>{withoutPhoto.map(tile)}</ul>
        </section>
      )}
      {withPhoto.length > 0 && (
        <section className="space-y-2" data-testid="faces-placed">
          {withoutPhoto.length > 0 && <h3 className="type-label text-tea-text-sec px-1.5">With a face</h3>}
          <ul className={grid}>{withPhoto.map(tile)}</ul>
        </section>
      )}
    </div>
  );
};
