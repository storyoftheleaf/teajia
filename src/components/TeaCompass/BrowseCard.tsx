import '../../styles/manage-rooms.css';
import { useFillFromLabel } from '../curate/useFillFromLabel';
import { moneyMark } from '../../lib/currency';
import { CapturePhotoImage, CapturePhotoThumbnail } from '../curate/CapturePhotoImage';
import { Button } from '../shared/Button';
import { TeaCodeButton } from '../shared/TeaCodeButton';
import React, { useRef, useState } from 'react';
import { AnimatePresence } from 'framer-motion';
import { LoaderCircle, Camera } from 'lucide-react';
import { TalkTool } from '../tea/TeaNotes';
import { useWaitingNotes } from '../../lib/teaNotes';
import { requestRecordOnOpen } from '../curate/recordOnOpen';
import { useToast } from '../../admin/components/Toast';
import { TYPOGRAPHY_CLASSES } from '../../designTokens';
import { useTeaCompassStore } from '../../lib/teaCompassStore';
import { saveCompassEntry } from '../curate/saveCompassEntry';
import { TEA_TYPES } from '../../wisdom';
import { BottomSheet } from '../shared/BottomSheet';
import { TeaCup } from '../TeaCupIcon';
import { TeaWideCard } from '../tea/TeaWideCard';
import { TeaCard, TeaCardGuide, TeaCardMetric, type TeaCardGuideStep } from '../tea/TeaCard';
import { PhotoCapture } from './PhotoCapture';
import { layoutFromAddress } from '../curate/captureFormLayout';
import { LibraryQuoteWeight } from './LibraryQuoteWeight';
import { LibraryGivenName } from './LibraryGivenName';
import { LibraryInlineValue } from './LibraryInlineValue';
import { libraryCardAmounts, libraryChosen, libraryIdentity, libraryWanted, libraryInlinePatch, type LibraryInlineField } from './libraryCardWorkflow';
import { TastingSession } from '../tasting/TastingSession';
import { saveCurateTasting } from '../../lib/curateTastingSave';
import type { TastingData } from '../../types';
import type { TeaCompassEntry } from './types';
import { entryHasBeenTasted, entryIsRejected, restoreRejectedPatch } from './types';
import { DEFAULT_LIBRARY_PRICE, type LibraryPricePreference } from './libraryPriceDisplay';
import type { RateRow } from '../../lib/currency';
import { type LibraryPurchaseState } from '../../lib/libraryPurchaseState';
import { useCurateRedesign } from '../curate/curateRedesign';
import { DecisionPair, pairAnswerOf, pairPatch, rejectReasonNotes } from '../curate/DecisionControl';
import { RejectReasonSheet } from '../curate/RejectReasonSheet';

export interface BrowseCardProps {
  entry: TeaCompassEntry;
  stockProductId?: string;
  readOnly?: boolean;
  tastingRecorded?: boolean;
  onEdit: (id: string) => void;
  onOpenTasting?: (id: string) => void;
  tasteQueueActive?: boolean;
  onSelect?: (id: string) => void;
  onOpenDetail?: (id: string) => void;
  isSelected?: boolean;
  onAcquire?: (id: string) => void;
  pricePreference?: LibraryPricePreference;
  rates?: readonly RateRow[];
  purchaseState?: LibraryPurchaseState;
  purchaseStatusUnknown?: string;
  /** Name of the sample batch this tea was requested in, when it has one. */
  sampleBatch?: string;
  onOpenSampleBatch?: (setId: string) => void;
  /** The tea's short code, e.g. V1T12 (Adrian, 2026-11-27), when it has one. */
  shortCode?: string | null;
  /** Optional: one guide line on top of the card naming its next step and one
   *  action (Waiting). `lead` lights the card's own pair or cup as that action. */
  guide?: TeaCardGuideStep;
  /** Drawn as the horizontal card with its photo on the left (Stock's Cards). Everything on it saves the same way. */
  wide?: boolean;
}

export function formatRelativeDate(dateStr: string): string {
  const date = new Date(dateStr);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffHours = diffMs / (1000 * 60 * 60);
  const diffDays = diffMs / (1000 * 60 * 60 * 24);
  if (diffHours < 1) return 'Just now';
  if (diffHours < 24) return `${Math.floor(diffHours)}h ago`;
  if (diffDays < 2) return 'Yesterday';
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export function getDateGroup(dateStr: string): string {
  const date = new Date(dateStr);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const entryDate = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const diffDays = (today.getTime() - entryDate.getTime()) / (1000 * 60 * 60 * 24);
  if (diffDays < 1) return 'Today';
  if (diffDays < 2) return 'Yesterday';
  return date.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
}

/** What the tasting said, in a few words: his own note first, else the flavours he marked. */
function tastingWords(tasting: TastingData | undefined): string {
  const note = tasting?.notes?.map(item => (typeof item === 'string' ? item : item.text)).find(text => text?.trim());
  return note?.trim() || [...new Set([...(tasting?.flavor ?? []), ...(tasting?.aroma ?? []), ...(tasting?.finish ?? [])])].slice(0, 4).join(', ');
}

export const BrowseCard: React.FC<BrowseCardProps> = ({ entry, stockProductId, readOnly = false, tastingRecorded, onOpenTasting, onEdit, onSelect, onOpenDetail, isSelected, onAcquire, pricePreference = DEFAULT_LIBRARY_PRICE, rates, purchaseState, purchaseStatusUnknown, sampleBatch, onOpenSampleBatch, shortCode, guide, wide = false }) => {
  const { showToast } = useToast();
  const fillFromLabel = useFillFromLabel(entry.id);
  const redesign = useCurateRedesign();
  const pairOn = !!redesign?.pair && !readOnly;
  const waitingNotes = useWaitingNotes();
  const plain = !!redesign;
  const priceWord = plain ? 'Price' : 'Quote';
  const [typeOpen, setTypeOpen] = useState(false);
  const [typeBusy, setTypeBusy] = useState(false);
  const [typeError, setTypeError] = useState('');
  const [photosOpen, setPhotosOpen] = useState(false);
  const pickPhotos = useRef<(() => void) | null>(null);
  // 'flow': a tea with a photo opens the photo viewer (with Add) instead of the sheet.
  const [viewerOpen, setViewerOpen] = useState(false);
  const [tastingOpen, setTastingOpen] = useState(false);
  const [rejectOpen, setRejectOpen] = useState(false);
  const [actionError, setActionError] = useState('');
  const [actionBusy, setActionBusy] = useState(false);
  const validPhotos = (entry.photos || []).filter(Boolean);
  const opensViewer = validPhotos.length > 0 && layoutFromAddress() === 'flow';
  // The horizontal card already shows the photo, so its tool stays the camera.
  const showPhotoThumb = opensViewer && !wide;
  const identity = libraryIdentity(entry);
  const title = identity.name || entry.chineseName || 'Name this tea';
  const openDetail = () => (onOpenDetail || onSelect || onEdit)(entry.id);
  const amounts = libraryCardAmounts(entry, pricePreference.currency, rates);
  const knownWeight = entry.pricePerUnitGrams != null && entry.pricePerUnitGrams > 0;
  const savePatch = async (patch: Partial<TeaCompassEntry>) => {
    if (readOnly) throw new Error('This preview is read-only.');
    await saveCompassEntry(entry.id, patch);
  };
  const saveField = (field: LibraryInlineField) => async (value: string) => savePatch(libraryInlinePatch(useTeaCompassStore.getState().getEntry(entry.id) || entry, field, value));
  const rejected = entryIsRejected(entry);
  const chosen = libraryChosen(entry, purchaseState);
  const acquired = libraryChosen({ ...entry, decision: 'considering' }, purchaseState);
  const rating = entry.tasting?.quality ?? entry.tasting?.rating;
  const runAction = async (patch: Partial<TeaCompassEntry>, message = 'Updated', allowUndo = false) => {
    const before = useTeaCompassStore.getState();
    const account = before.accountScopeId, revision = before.accountScopeRevision;
    const previous = before.getEntry(entry.id) || entry;
    const undo = async () => {
      const current = useTeaCompassStore.getState();
      if (current.accountScopeId !== account || current.accountScopeRevision !== revision) {
        showToast('Return to the original shop to restore this tea.', 'error'); return;
      }
      try { await savePatch({ decision: previous.decision || 'considering', status: previous.status }); showToast('Restored', 'success'); }
      catch (error) { showToast(error instanceof Error ? error.message : 'Restore not yet synced.', 'error'); }
    };
    setActionBusy(true); setActionError('');
    try {
      await savePatch(patch); setRejectOpen(false);
      showToast(message, 'success', allowUndo ? { duration: 9000, action: { label: 'Undo', onClick: () => void undo() } } : undefined);
    } catch (error) {
      const text = error instanceof Error ? error.message : 'Could not save.';
      setActionError(text);
      showToast(text, 'error', allowUndo ? { duration: 12000, action: { label: 'Undo', onClick: () => void undo() } } : { duration: 12000 });
    } finally { setActionBusy(false); }
  };
  const openOrder = () => openDetail();
  const tasted = tastingRecorded ?? entryHasBeenTasted(entry);
  const sampleStatus = entry.sampleState === 'requested' ? 'Sample requested'
    : entry.sampleState === 'received' ? 'Sample ready' : entry.isSample ? 'Sample' : null;
  // New Curate: a sample that has arrived and is not yet tasted shows as a gold cup, not a line under the pair.
  const sampleReadyCup = pairOn && entry.sampleState === 'received' && !tasted;
  const description = [entry.originRegion || entry.originCountry, entry.type || (entry.category === 'teaware' ? 'Teaware' : null)].filter(Boolean).join(' · ');

  // Tapping the code opens the tea's details (Adrian, 2026-11-28); the rest of the row stays plain text.
  const code = shortCode && <TeaCodeButton code={shortCode} name={title} onOpen={() => openDetail()} stacked={Boolean(redesign)} testId="library-card-code" />;
  // New Curate (Adrian, 2026-11-29): the code stacked V1 over T7 in the card's top right corner, and the mic with the photo and the cup, one row of tools.
  const mic = !readOnly && <TalkTool className="tap-target library-more-action" size={16} name={title} waiting={waitingNotes.get(entry.id) ?? 0} onTalk={() => { requestRecordOnOpen(entry.id); openDetail(); }} />;


  // Each part of the card once, so the upright card and the horizontal one say and save the same thing.
  const nameLine = <LibraryInlineValue multiline className={`${TYPOGRAPHY_CLASSES.h3} library-card-name text-tea-text`} value={identity.name} display={title} label={`Edit tea name: ${title}`} readOnly={readOnly} onSave={saveField('name')} />;
  const givenLine = <LibraryGivenName entry={entry} readOnly={readOnly} onSave={value => savePatch({ givenName: value.trim() || null, shopName: null })} />;
  const typeLine = entry.category !== 'teaware' && (readOnly ? <span className="library-card-type">{entry.type || 'Type not set'}</span> : <Button variant="plain" type="button" className="tap-target library-card-type" aria-label={`Choose tea type for ${title}`} aria-haspopup="dialog" onClick={() => { setTypeError(''); setTypeOpen(true); }}>{entry.type || 'Choose type'}</Button>);
  const yearLine = <LibraryInlineValue className="library-card-year text-ui-13 text-tea-text-sec" value={identity.year} display={identity.year || 'Add year'} label={`Edit year for ${title}`} readOnly={readOnly} onSave={saveField('year')} />;
  const tools = <div className="library-quick-actions">
            <button type="button" className="tap-target" aria-label={`Photos for ${title}`} title={opensViewer && !readOnly ? 'View photos or add another' : 'Take photo or open photo library'} onClick={() => (readOnly ? setPhotosOpen(true) : opensViewer ? setViewerOpen(true) : pickPhotos.current?.())}>
              {/* The tea's own photo stands where the camera is (not with
                  `?form=classic`): same footprint, the count inside it past one. */}
              {showPhotoThumb ? (
                <span className="relative inline-block align-middle" data-testid="library-photo-thumb">
                  <CapturePhotoThumbnail src={validPhotos[0]} alt="" small />
                  {validPhotos.length > 1 && (
                    <span className="absolute bottom-0.5 right-0.5 rounded-md bg-tea-bg px-1 text-ui-10 tabular-nums leading-tight text-tea-text">{validPhotos.length}</span>
                  )}
                </span>
              ) : <Camera size={17} />}
            </button>
          {entry.category !== 'teaware' && <Button variant="plain" type="button" onClick={() => onOpenTasting ? onOpenTasting(entry.id) : readOnly ? openDetail() : setTastingOpen(true)} className={`tap-target library-tea-primary text-ui-12 ${tasted ? 'is-tasted' : ''}${sampleReadyCup ? ' is-sample-ready' : ''}`} aria-label={sampleReadyCup ? `Taste ${title}, sample ready` : `Taste ${title}`} title={sampleReadyCup ? 'Sample ready' : readOnly && !onOpenTasting ? 'View tasting status (read-only)' : tasted ? 'Edit tasting' : 'Begin tasting'}><TeaCup size={19} strokeWidth={1.5} aria-hidden="true" /><span className="sr-only">Taste</span></Button>}
          {redesign && mic}
          </div>;
  // The horizontal card has no column head to name the currency, so its mark stands with the amount.
  const mark = moneyMark(pricePreference.currency === 'source' ? entry.priceCurrency : pricePreference.currency);
  const perGram = Number(amounts.perGram.replace(/,/g, ''));
  const displayQuote = !wide ? amounts.quote : entry.priceAmount == null ? 'Add price'
    : amounts.quote === '—' ? '—' : `${mark}${amounts.quote.replace(/\.00$/, '')}`;
  const priceValue = <LibraryInlineValue className="text-ui-16 font-semibold text-tea-text" value={entry.priceAmount == null ? '' : String(entry.priceAmount)} display={displayQuote} label={`Edit quote in ${amounts.sourceCurrency} for ${title}`} hint={`Original ${amounts.sourceCurrency}`} numeric readOnly={readOnly} onSave={saveField('priceAmount')} />;
  const weightValue = entry.category === 'teaware' ? '1 piece' : <LibraryQuoteWeight title={title} weight={entry.pricePerUnitGrams} packWeight={entry.packSizeGrams} form={entry.form} readOnly={readOnly} onSave={(value, form) => savePatch({ ...libraryInlinePatch(entry, 'pricePerUnitGrams', value), ...(form ? { form } : {}) })} />;
  const pair = redesign && <DecisionPair full look={redesign!.pairLook} value={pairAnswerOf(entry) ?? (libraryWanted(entry, purchaseState) ? 'want' : null)} note={entry.sampleState === 'requested' ? sampleStatus : null} disabled={actionBusy}
            label={`Want or reject ${title}`} testId="library-card-pair"
            onAddReason={() => setRejectOpen(true)}
            onChange={next => {
              // Already ordered: the order's own details say what to change, as Choose did.
              if (acquired && next !== 'want') { openOrder(); return; }
              if (next === 'reject' && !redesign!.rejectAtOnce) { setRejectOpen(true); return; }
              return savePatch(pairPatch(useTeaCompassStore.getState().getEntry(entry.id) || entry, next));
            }} />;
  const below = <>
        {sampleBatch && entry.sampleSetId && onOpenSampleBatch && <Button variant="plain" type="button" className="tap-target library-sample-batch text-ui-11 text-tea-text-sec" title="Open batch in Samples" onClick={() => onOpenSampleBatch(entry.sampleSetId!)}>
          Batch · <span className="text-tea-text">{sampleBatch}</span>
        </Button>}
        {purchaseStatusUnknown && <p role="status" className="text-ui-11 text-tea-text-dim py-1">{purchaseStatusUnknown}</p>}
        {actionError && <p role="alert" className="text-ui-11 text-tea-text-sec">{actionError}</p>}
  </>;
  const picker = !readOnly && <PhotoCapture entryId={entry.id} variant="picker" pickerRef={pickPhotos} allowShopReview={!!stockProductId} photos={validPhotos}
          onPhotoTaken={url => { const current = useTeaCompassStore.getState().getEntry(entry.id) || entry; void savePatch({ photos: [...current.photos, url] }).catch(error => showToast(String(error.message), 'error')); }}
          onPhotoReplaced={(oldUrl, newUrl) => { const current = useTeaCompassStore.getState().getEntry(entry.id) || entry; void savePatch({ photos: current.photos.map(url => url === oldUrl ? newUrl : url) }).catch(error => showToast(String(error.message), 'error')); }}
          onExtracted={fillFromLabel} />;
  const words = wide ? tastingWords(entry.tasting) : '';

  return (
    <>
      {wide ? <TeaWideCard testId={`library-entry-${entry.id}`} glideId={`curate:${entry.id}`} label={title} teaType={entry.type} onOpen={openDetail} selected={isSelected} quiet={rejected}
        photo={validPhotos[0] ? <CapturePhotoImage src={validPhotos[0]} alt="" loading="lazy" /> : undefined} chineseName={entry.chineseName}
        kind={typeLine} year={yearLine} name={nameLine} place={[entry.givenName?.trim() || entry.shopName?.trim(), entry.originRegion || entry.originCountry].filter(Boolean).join(' · ')} note={words}
        figures={<><span className="tea-wide-price">{priceValue}</span>{entry.priceAmount != null && <span>{entry.category === 'teaware' ? 'a piece' : <>for {weightValue}{knownWeight ? ' g' : ''}</>}</span>}
          {knownWeight && entry.category !== 'teaware' && amounts.perGram !== '—' && <span className="tea-wide-end">{mark}{perGram.toLocaleString('en-US', { maximumFractionDigits: 2 })} a gram</span>}</>}
        invite={!readOnly && !validPhotos[0] && !entry.chineseName && !entry.type ? { label: 'Photograph the package', onTap: () => pickPhotos.current?.() } : undefined} status={picker}
        foot={<>{tools}{pairOn && pair}</>}>{below}</TeaWideCard> : <TeaCard
        testId={`library-entry-${entry.id}`}
        className={[isSelected && 'library-tea-card-selected', guide && 'library-guided-card', guide?.lead && `library-guide-lead-${guide.lead}`].filter(Boolean).join(' ') || undefined}
        guide={guide && <TeaCardGuide {...guide} />}
        teaType={entry.type}
        title={nameLine}
        trailing={redesign ? code : <>{code}{mic}</>}
        meta={<>
          {givenLine}
          {typeLine}
          {rating != null && Number.isFinite(rating) && <span className="text-ui-11 text-tea-text-dim whitespace-nowrap" aria-label={`Rating ${rating} out of 10`}>{rating}/10</span>}
          {yearLine}
        </>}
        metricsLeading={tools}
        metricsLabel={`Prices in ${amounts.currency}`}
        metrics={<>
          <TeaCardMetric label={entry.category === 'teaware' ? 'Price / piece' : 'Per gram'}>
            <strong className="text-ui-16 text-tea-text" aria-label={entry.category === 'tea' && !knownWeight ? 'Per gram unknown, add weight' : undefined}>{entry.category === 'tea' && !knownWeight ? '—' : amounts.perGram}</strong>
          </TeaCardMetric>
          <TeaCardMetric label={plain && amounts.quote !== '—' ? <span className="uppercase">{amounts.currency}</span>
            : pricePreference.currency === 'source' ? `${priceWord} · ${amounts.currency}` : priceWord}>
            {priceValue}
          </TeaCardMetric>
          <TeaCardMetric label={entry.category === 'teaware' ? 'Quoted quantity' : plain ? 'g' : 'Weight (g)'}>
            {weightValue}
          </TeaCardMetric>
        </>}
        actions={pairOn ? <>
          {guide?.answer}
          {/* The pair at the left, "Add information" at the right; a tea already on an order, or on a draft one, is wanted, as Chosen said. Sample requested stays in the quiet line; a sample that is ready lights the cup in gold instead, so the card keeps its height (Adrian, 2026-11-29). */}
          {!guide?.answer && pair}
          <button type="button" className="tap-target library-add-information text-ui-12 text-tea-text-sec" aria-label={`Add information for ${title}`} title={description || undefined} onClick={openDetail}>Add information</button>
        </> : <>
          {readOnly || rejected ? <span className="library-ribbon-sample text-ui-11 text-tea-text-sec" title={sampleStatus || undefined}>
            {rejected ? 'Rejected' : chosen ? 'Chosen' : sampleStatus || 'Considering'}
          </span> : <button type="button" className={`tap-target library-choose library-ribbon-sample inline-flex items-center gap-1.5 text-ui-12 transition-colors ${chosen ? 'text-tea-text font-semibold' : 'text-tea-text-sec'}`} disabled={actionBusy} aria-pressed={chosen} aria-busy={actionBusy}
            title={[sampleStatus, acquired ? 'Already ordered. Open order details to change acquisition.' : chosen ? 'Remove from chosen' : 'Choose this tea'].filter(Boolean).join(' · ')}
            onClick={() => acquired ? openOrder() : void runAction({ decision: chosen ? 'considering' : 'selected' }, chosen ? 'Removed from chosen' : 'Chosen')}>
            {actionBusy && <LoaderCircle size={14} className="shrink-0 animate-spin text-tea-gold" aria-hidden="true" />}
            {actionBusy ? 'Saving…' : chosen ? 'Chosen' : 'Choose'}
          </button>}
          {!readOnly && <button type="button" disabled={actionBusy} className="tap-target library-tea-reject text-ui-12 text-tea-text-sec" onClick={() => rejected ? void runAction(restoreRejectedPatch(entry), 'Restored') : setRejectOpen(true)}>{rejected ? 'Restore' : 'Reject'}</button>}
          <button type="button" className="tap-target library-add-information text-ui-12 text-tea-text-sec" aria-label={`Add information for ${title}`} title={description || undefined} onClick={openDetail}>Add information</button>
        </>}
      >
        {below}
      </TeaCard>}
      <BottomSheet open={typeOpen} onOpenChange={open => { if (!typeBusy) setTypeOpen(open); }} title="Tea type" description={title}>
        <div className="library-type-options" aria-busy={typeBusy}>
          {TEA_TYPES.map(type => <button type="button" key={type} disabled={typeBusy} aria-pressed={entry.type === type} onClick={async () => {
            setTypeBusy(true); setTypeError('');
            try { await savePatch({ type }); setTypeOpen(false); }
            catch (error) { setTypeError(error instanceof Error ? error.message : 'Could not save. Try again.'); }
            finally { setTypeBusy(false); }
          }}>{type}</button>)}
        </div>
        {typeBusy && <p role="status" className="text-ui-12 text-tea-text-sec">Saving…</p>}
        {typeError && <p role="alert" className="text-ui-12 text-tea-text-sec">{typeError}</p>}
      </BottomSheet>
      {viewerOpen && <PhotoCapture entryId={entry.id} allowShopReview={!!stockProductId && !readOnly} variant="viewer" photos={validPhotos} onViewerClose={() => setViewerOpen(false)}
        onPhotoTaken={url => { const current = useTeaCompassStore.getState().getEntry(entry.id) || entry; void savePatch({ photos: [...current.photos, url] }).catch(error => showToast(String(error.message), 'error')); }}
        onPhotoReplaced={readOnly ? undefined : (oldUrl, newUrl) => { const current = useTeaCompassStore.getState().getEntry(entry.id) || entry; void savePatch({ photos: current.photos.map(url => url === oldUrl ? newUrl : url) }).catch(error => showToast(String(error.message), 'error')); }}
        onExtracted={fillFromLabel} />}
      {/* The photo button opens the phone's own photo screen at once (library,
          camera or scan, several at a time); Adrian, 2026-11-29. */}
      {!wide && picker}
      {readOnly && <BottomSheet open={photosOpen} onOpenChange={setPhotosOpen} title="Tea photos" description={title}>
        <p className="text-ui-12 text-tea-text-sec">Open the tea details to view source material.</p>
      </BottomSheet>}
      {!readOnly && <RejectReasonSheet open={rejectOpen} onOpenChange={setRejectOpen} busy={actionBusy} error={actionError}
        submitLabel={pairOn ? 'Save reason' : 'Reject'}
        onSubmit={reason => {
          const notes = useTeaCompassStore.getState().getEntry(entry.id)?.notes || '';
          // With the pair the tea is already rejected: the sheet only keeps the reason.
          if (pairOn) { if (reason.trim()) void runAction({ notes: rejectReasonNotes(notes, reason) }, 'Reason kept in the notes'); else setRejectOpen(false); return; }
          void runAction({ decision: 'passed_on', ...(reason.trim() ? { notes: rejectReasonNotes(notes, reason) } : {}) }, 'Moved to Rejected', true);
        }} />}
      {/* ── Tasting session ── */}
      <AnimatePresence>
        {tastingOpen && !readOnly && (
          <TastingSession
            item={{
              id: entry.id,
              name: entry.name,
              type: entry.type,
              image: validPhotos[0],
              sourceType: 'compass',
              compassEntryId: entry.id,
            }}
            initialData={entry.tasting ?? entry.tastingHistory?.at(-1)?.data}
            onClose={() => setTastingOpen(false)}
            onAfterSave={(data: TastingData, sessionVerdict, _wouldBuy, record) => {
              saveCurateTasting(entry.id, data, sessionVerdict, { record });
            }}
          />
        )}
      </AnimatePresence>

    </>
  );
};

export default BrowseCard;
