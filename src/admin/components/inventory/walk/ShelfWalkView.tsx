import React, { useCallback, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Camera, ChevronLeft } from 'lucide-react';
import { Button } from '../../../../components/shared/Button';
import { CapsTabs } from '../../../../components/shared/CapsTabs';
import { RecordNoteButton } from '../../../../components/shared/RecordNoteButton';
import { ThumbImage } from '../../../../components/shared/ThumbImage';
import { usePhotoEditor } from '../../../../components/shared/usePhotoEditor';
import { useStepParam } from '../../../../hooks/useStepParam';
import { useVoiceRecorder } from '../../../../hooks/useVoiceRecorder';
import { api } from '../../../../lib/api';
import { mediaUrl } from '../../../../lib/mediaUrl';
import { saveRecordedProductNote } from '../../../../lib/recordedTeaNote';
import { stockPlacesKey, type StockPlacesSplit } from '../../../../lib/stockPlacesApi';
import { findTeas } from '../../../../components/shared/teaPick';
import { useAppStore } from '../../../../lib/store';
import { useTeaCompassStore } from '../../../../lib/teaCompassStore';
import { readSpokenCount } from '../../../../../shared/spokenCount';
import { TYPOGRAPHY_CLASSES as T } from '../../../../designTokens';
import type { Product } from '../../../types';
import { useAdminBack } from '../../../hooks/useAdminBack';
import { useProducts } from '../../../hooks/useAdminData';
import { teaShortCodeOf, useSupplierCodes } from '../../../hooks/useTeaShortCode';
import { GroupHead } from '../../IndexRow';
import { stockPickTea } from '../../stockPickTeas';
import { useSupplierCards } from '../useSupplierCards';
import { groupStock, isTeaware, onHand, supplierLabel } from '../phone/groupStock';
import { hasNoAmount, hasNoPhoto, planCount, walkPart, type WalkPart } from './shelfWalk';
import { useWalkSaves, type WalkPhoto } from './useWalkSaves';

const PARTS: ReadonlyArray<{ id: WalkPart; label: string }> = [
  { id: 'teas', label: 'Teas' }, { id: 'wares', label: 'Wares' }, { id: 'chest', label: 'Tea chest' }, { id: 'photos', label: 'Photos' },
];
const nameOf = (product: Product) => product.givenName || product.productName;

function asks(product: Product): string {
  const books = isTeaware(product) ? `${onHand(product)} on the books` : `${onHand(product)} g on the books`;
  return [hasNoAmount(product) ? 'no amount yet' : books, hasNoPhoto(product) ? 'no photo' : ''].filter(Boolean).join(' · ');
}

/**
 * The shelf walk, for a phone in one hand: pick up a tea, say how much there
 * is, take its photo, next. The tea in hand is a step in the address, so Back
 * returns to the one before and a phone that reloads the page stays on it.
 */
export function ShelfWalkView() {
  const { data: products = [], isLoading, isError, refetch } = useProducts();
  const codes = useSupplierCodes();
  const entries = useTeaCompassStore(state => state.entries);
  const [teaId, setTea] = useStepParam('tea');
  const [partParam, setPart] = useStepParam('part', 'teas');
  const [here, setHere] = useStepParam('at');
  const [search, setSearch] = useStepParam('q');
  const leave = useAdminBack('/admin/stock');
  const part = PARTS.find(one => one.id === partParam)?.id ?? 'teas';
  const saves = useWalkSaves();
  // A counted tea keeps its place in the walk, with what was counted, until the page is left.
  const [counted, setCounted] = useState<ReadonlyMap<string, { part: WalkPart | null; says: string }>>(new Map());

  // So does a tea just photographed: its new picture must not take it off the walk under him.
  const [pictured, setPictured] = useState<ReadonlyMap<string, WalkPart | null>>(new Map());

  const parts = useMemo(() => {
    const out: Record<WalkPart, Product[]> = { teas: [], wares: [], chest: [], photos: [] };
    for (const product of products) {
      const held = counted.get(product.id);
      const at = held ? held.part : pictured.has(product.id) ? pictured.get(product.id)! : walkPart(product);
      if (at) out[at].push(product);
    }
    return out;
  }, [products, counted, pictured]);
  const groups = useMemo(() => groupStock(parts[part], 'vendor'), [parts, part]);
  const order = useMemo(() => groups.flatMap(group => group.products.map(product => product.id)), [groups]);
  const left = (id: WalkPart) => parts[id].filter(product => !counted.has(product.id) && !(id === 'photos' && saves.photos.get(product.id)?.state === 'saved')).length;
  const codeOf = useCallback((product: Product) => teaShortCodeOf(product, entries, codes), [entries, codes]);
  const words = search.trim();
  const supplierCard = useSupplierCards();
  const pickable = useMemo(() => products.filter(product => product.status !== 'Archived' && !product.personalOfferSourceId)
    .map(product => ({ ...stockPickTea(product, supplierCard), code: codeOf(product) })), [products, supplierCard, codeOf]);
  const found = useMemo(() => {
    if (!words) return [];
    const byId = new Map<string, Product>(products.map(product => [product.id, product]));
    return findTeas(pickable, words).slice(0, 40).map(pick => byId.get(pick.id)!);
  }, [products, pickable, words]);

  const tea = products.find(product => product.id === teaId);
  const at = order.indexOf(teaId);
  const next = () => {
    const ahead = order.slice(at + 1).find(id => !counted.has(id));
    setTea(at >= 0 && ahead ? ahead : null, { drop: ['q'] });
  };

  const failed = [...saves.photos].filter(([, photo]) => photo.state === 'failed');
  return (
    <div className="h-full overflow-y-auto pb-nav" data-testid="shelf-walk">
      <div className="mx-auto max-w-xl px-4">
        <header className="flex min-h-tap items-center justify-between gap-3 pt-2">
          <Button variant="quiet" size="sm" className="-ml-3" icon={<ChevronLeft size={16} aria-hidden />} onClick={() => (tea ? setTea(null) : leave())}>{tea ? 'The shelf' : 'Back'}</Button>
          {tea && at >= 0 && <span className="num text-ui-12 tabular-nums text-tea-text-sec">{at + 1} of {order.length}</span>}
        </header>
        {failed.map(([id, photo]) => (
          <p key={id} role="alert" className="flex flex-wrap items-center justify-between gap-2 py-2 text-ui-13 text-tea-text">
            <span>The photo of {photo.name} did not save. {photo.why}</span>
            <span className="flex gap-2">
              <Button variant="secondary" size="sm" onClick={() => saves.retryPhoto(id)}>Try again</Button>
              <Button variant="quiet" size="sm" onClick={() => saves.discardPhoto(id)}>Discard</Button>
            </span>
          </p>
        ))}
        {tea ? (
          <TeaInHand key={tea.id} tea={tea} code={codeOf(tea)} here={here} setHere={id => setHere(id, { refine: true })} photo={saves.photos.get(tea.id)}
            onPhoto={file => { setPictured(now => (now.has(tea.id) ? now : new Map(now).set(tea.id, walkPart(tea)))); saves.addPhoto(tea, file); }} onNext={next}
            placesBefore={saves.placesBefore(tea.id)}
            onSave={async (plan, onBooks, places) => {
              await saves.saveCount(tea, plan, onBooks, places);
              setCounted(now => new Map(now).set(tea.id, { part: walkPart(tea), says: plan.says }));
              next();
            }} />
        ) : (
          <>
            <h1 className={`${T.h2} pb-3`}>The shelf</h1>
            <input type="search" value={search} onChange={event => setSearch(event.target.value, { refine: true })} aria-label="Find the tea in your hand" placeholder="Find the tea in your hand"
              className="admin-input w-full px-3 py-2.5 text-ui-16" />
            {isLoading && <p role="status" className="py-6 text-ui-14 text-tea-text-sec">Loading…</p>}
            {isError && <p role="alert" className="flex items-center justify-between py-6 text-ui-14 text-tea-text">The shelf could not load. <Button variant="secondary" size="sm" onClick={() => void refetch()}>Try again</Button></p>}
            {words ? (
              <ul className="pt-2" data-testid="walk-found">
                {found.map(product => <WalkRow key={product.id} product={product} code={codeOf(product)} photo={saves.photos.get(product.id)} says={counted.get(product.id)?.says} onOpen={() => setTea(product.id)} />)}
                {!isLoading && found.length === 0 && <li className="flex flex-wrap items-center justify-between gap-2 py-4 text-ui-14 text-tea-text-sec">
                  Not in Stock yet. <Link to="/admin/compass?tab=library&bring=1" className="btn-secondary btn-sm">Bring it in</Link></li>}
              </ul>
            ) : !isLoading && !isError && (
              <>
                <div className="flex flex-wrap items-center justify-between gap-x-4 border-b border-tea-border pt-1">
                  <CapsTabs ariaLabel="What to walk" active={part} onChange={id => setPart(id)} tabs={PARTS.map(one => ({ ...one, count: left(one.id) }))} />
                </div>
                {left(part) > 0 && <Button fullWidth className="my-4 btn-words" data-testid="walk-start" onClick={() => setTea(order.find(id => !counted.has(id)) ?? null)}>{counted.size ? 'Carry on' : 'Start'}</Button>}
                {left(part) === 0 && <p className="py-6 text-ui-14 text-tea-text-sec">{part === 'photos' ? 'Every counted tea has its photo.' : 'All counted.'}</p>}
                <ul data-testid="walk-list">
                  {groups.map(group => (
                    <React.Fragment key={group.key}>
                      <GroupHead label={group.label} count={group.count} />
                      {group.products.map(product => <WalkRow key={product.id} product={product} code={codeOf(product)} photo={saves.photos.get(product.id)} says={counted.get(product.id)?.says} onOpen={() => setTea(product.id)} />)}
                    </React.Fragment>
                  ))}
                </ul>
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
}

function WalkRow({ product, code, photo, says, onOpen }: { product: Product; code: string | null; photo?: WalkPhoto; says?: string; onOpen: () => void }) {
  return (
    <li className="border-b border-tea-border">
      <Button variant="plain" type="button" onClick={onOpen} data-testid={`walk-row-${product.id}`} className={`flex w-full items-center gap-3 py-2 text-left ${says ? 'opacity-60' : ''}`}>
        <span className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-[var(--radius-control)] bg-tea-surface text-tea-text-dim">
          {photo ? <img src={photo.url} alt="" className="h-full w-full object-cover" />
            : product.imageUrl ? <ThumbImage src={mediaUrl(product.imageUrl)} size={96} alt="" className="h-full w-full object-cover" /> : <Camera size={16} aria-hidden />}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-display text-ui-17 leading-tight text-tea-text">{nameOf(product)}</span>
          <span className="block text-ui-12 text-tea-text-sec">{[product.chineseName, says ?? asks(product), code].filter(Boolean).join(' · ')}</span>
        </span>
      </Button>
    </li>
  );
}

function TeaInHand({ tea, code, here, setHere, photo, placesBefore, onPhoto, onSave, onNext }: {
  tea: Product; code: string | null; here: string; setHere: (id: string) => void; photo?: WalkPhoto;
  placesBefore?: StockPlacesSplit['places'];
  onPhoto: (file: File) => void; onSave: (plan: ReturnType<typeof planCount>, onBooks: number, places: StockPlacesSplit['places']) => Promise<void>; onNext: () => void;
}) {
  const accountId = useAppStore(state => state.activeAccountId) ?? 'guest';
  const userId = useAppStore(state => state.activeUserId) ?? 'guest';
  const unit = isTeaware(tea) ? 'unit' : 'g';
  const [said, setSaid] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const camera = useRef<HTMLInputElement>(null);
  const { editPhoto, photoEditor } = usePhotoEditor({ title: 'Product photo' });
  // Read afresh each time the tea is picked up: a count is worked out from where it is now.
  const splitQuery = useQuery({ queryKey: stockPlacesKey(tea.id), queryFn: () => api.stockPlaces.forProduct(tea.id), staleTime: 0 });
  const split = splitQuery.data?.stock_places;
  const places = split?.places ?? [];
  const hereId = places.some(place => place.id === here) ? here : places[0]?.id ?? null;

  const context = `count:${userId}:${accountId}:${tea.id}`;
  const voice = useVoiceRecorder(async (text, heardFor, recording) => {
    if (heardFor !== context) return false;
    setSaid(text.trim()); setError('');
    // More than the count was said: the words stay with the tea as a private note.
    // Until the note is saved the recording is kept (a throw, or false, keeps it).
    return readSpokenCount(text, unit).talk ? saveRecordedProductNote(tea.id, recording) : true;
  }, context, userId);

  const read = said.trim() ? readSpokenCount(said, unit, places) : null;
  const plan = read?.ok && split ? planCount({ places: placesBefore ?? split.places }, read.amounts, hereId, unit) : null;
  const busy = voice.state === 'recording' || voice.state === 'transcribing';

  const pick = async (file?: File) => {
    if (camera.current) camera.current.value = '';
    const framed = await editPhoto(file);
    if (framed) onPhoto(framed);
  };
  const save = async () => {
    if (!plan || !split || saving || splitQuery.isFetching) return;
    setSaving(true); setError('');
    try { await onSave(plan, split.total, split.places); }
    catch (reason) { setError(reason instanceof Error ? reason.message : 'The count did not save. Save again.'); setSaving(false); }
  };
  const picture = photo?.url || (tea.imageUrl ? mediaUrl(tea.imageUrl) : '');

  return (
    <section className="flex flex-col gap-4 pb-4" data-testid="walk-tea" aria-label={nameOf(tea)}>
      {photoEditor}
      <input ref={camera} type="file" accept="image/*" capture="environment" className="hidden" aria-label="Take its photo" onChange={event => void pick(event.target.files?.[0])} />
      <div className="flex items-stretch gap-4">
        <Button variant="plain" type="button" onClick={() => camera.current?.click()} data-testid="walk-photo"
          className="relative flex aspect-square w-2/5 shrink-0 flex-col items-center justify-center gap-2 overflow-hidden rounded-[var(--radius-control)] border border-tea-border bg-tea-surface text-ui-13 text-tea-text">
          {picture && <img src={picture} alt="" className="absolute inset-0 h-full w-full object-cover" />}
          {!picture && <><Camera size={22} aria-hidden className="text-tea-gold-lt" /><span>Take its photo</span></>}
          {picture && <span className="absolute inset-x-0 bottom-0 flex items-center justify-center gap-1.5 bg-tea-bg/75 py-1.5 text-ui-12"><Camera size={14} aria-hidden />
            {photo?.state === 'saving' ? 'Saving…' : photo?.state === 'saved' ? 'Saved' : 'Add one'}</span>}
        </Button>
        <div className="min-w-0 flex-1 self-center">
          <h1 className="font-display text-ui-22 leading-tight text-tea-text">{nameOf(tea)}</h1>
          {tea.chineseName && <p className="text-ui-16 text-tea-text-sec">{tea.chineseName}</p>}
          <p className="pt-1 text-ui-13 text-tea-text-sec">{[supplierLabel(tea.vendor), tea.type, tea.year].filter(Boolean).join(' · ')}</p>
          <p className="text-ui-13 text-tea-text-sec">{[code, asks(tea)].filter(Boolean).join(' · ')}</p>
        </div>
      </div>

      {places.length > 1 && <div role="group" aria-label="Where you are" className="flex flex-wrap items-center gap-2">
        {places.map(place => <Button key={place.id} variant="chip" aria-pressed={place.id === hereId} onClick={() => setHere(place.id)}>{place.name}</Button>)}
      </div>}

      <div className="flex"><RecordNoteButton wide label={unit === 'g' ? 'Say how much' : 'Say how many'} state={voice.state} onPress={voice.handlePress} disabled={saving || !!voice.pendingRecording} /></div>
      {voice.errorMessage && <p role="alert" className="flex flex-wrap items-center gap-x-3 text-ui-13 text-tea-text">{voice.errorMessage}
        {voice.pendingRecording && <><Button variant="quiet" size="sm" onClick={() => void voice.retryPending()}>Try again</Button><Button variant="quiet" size="sm" onClick={() => void voice.discardPending()}>Discard</Button></>}</p>}
      <textarea rows={said.length > 60 ? 3 : 1} value={said} disabled={saving} onChange={event => { setSaid(event.target.value); setError(''); }} aria-label={unit === 'g' ? 'Grams here' : 'Pieces here'}
        placeholder={unit === 'g' ? 'Or type the grams' : 'Or type how many'} className="admin-input w-full resize-none px-3 py-2.5 text-ui-16" />

      <p role="status" data-testid="walk-says" className={`min-h-8 ${plan ? 'font-serif text-ui-20 lining-nums text-tea-text' : 'text-ui-14 text-tea-text-sec'}`}>
        {plan ? plan.says : read && !read.ok ? read.reason : read && splitQuery.isLoading ? 'One moment…' : ''}</p>
      {splitQuery.isError && <p role="alert" className="flex items-center justify-between gap-3 text-ui-13 text-tea-text">Where this is kept could not load. <Button variant="secondary" size="sm" onClick={() => void splitQuery.refetch()}>Try again</Button></p>}
      {error && <p role="alert" className="text-ui-13 text-tea-text">{error}</p>}
      <div className="flex items-center justify-between gap-3">
        <Button variant="secondary" disabled={saving || busy} onClick={onNext}>{photo && !said ? 'Next' : 'Skip'}</Button>
        <Button className="btn-words" disabled={!plan || busy || splitQuery.isFetching} loading={saving} onClick={() => void save()} data-testid="walk-save">Save and next</Button>
      </div>
    </section>
  );
}
