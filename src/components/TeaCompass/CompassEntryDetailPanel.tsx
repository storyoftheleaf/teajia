import '../../styles/manage-rooms.css';
import { useQueryClient } from '@tanstack/react-query';
import { TeaCup } from '../TeaCupIcon';
import { useProducts } from '../../admin/hooks/useAdminData';
import { useSupplierCodes } from '../../admin/hooks/useTeaShortCode';
import { teaShortCode } from '../../lib/shortCodes';
import { sharedStockRecordId, sharedStockRecordHref } from '../../lib/sharedTeaRecord';
import { CurateRecordTools } from '../curate/CurateRecordTools';
import { syncCompassEntries, hydrateCompassEntries } from '../../lib/teaCompassSync';
import { libraryCardAmounts } from './libraryCardWorkflow';
import { BottomSheet } from '../shared/BottomSheet';
import { StructuredTeaFields } from './StructuredTeaFields';
import { useTeaSupplier } from '../curate/TeaSourcingConnections';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { TeaRecordFields, RecordVoice } from './TeaRecordFields';
import { TeaRecordAssistant } from './TeaRecordAssistant';
import { LibraryInlineValue } from './LibraryInlineValue';
import { PhotoCapture } from './PhotoCapture';
import { TYPOGRAPHY_CLASSES as T } from '../../designTokens';
import { useNavigate } from 'react-router-dom';
import { CollectionPill } from '../../admin/components/collections/CollectionPill';
import { Share2, Sparkles, Star, Tag, Trash2, X } from 'lucide-react';
import { TAG_LIST_HREF, useTeaTagList } from '../curate/teaTagList';
import { useTeaCompassStore } from '../../lib/teaCompassStore';
import { selectHasBundle, selectIsOwnerTier, useAppStore } from '../../lib/store';
import { useNotesStore } from '../../lib/notesStore';
import { syncNotes } from '../../lib/notesSync';
import { AddToSampleButton } from '../samples/AddToSampleButton';
import { CreateInventoryRecordAction } from './CreateInventoryRecordAction';
import { useLedgerStore } from '../../lib/ledgerStore';
import { useLibraryPurchases, purchaseStateLabel } from '../../lib/libraryPurchaseState';
import { LibraryReceiptActions } from './LibraryReceiptActions';
import { recordRequested } from '../curate/recordOnOpen';
import { StockFromQuote } from '../curate/StockFromQuote';
import { LeafUsedAfterTasting } from '../curate/LeafUsedAfterTasting';
import { useArrivalStep } from '../curate/ArrivalReview';
import { TeaPathLine, type TeaPathActions } from '../curate/TeaPathLine';
import { useWisdomWriteup, wisdomWriteupHint } from '../curate/useWisdomWriteup';
import { TeaLadders } from '../curate/TeaLadders';
import { PLANT_NAME_WORDS, teaLadders } from '../../wisdom/reference/ladders';
import { PLANT_KIND_WORDS } from '../../lib/curateStructuredFields';
import { useTeaPath } from '../curate/useTeaPath';
import { TastingSession } from '../tasting/TastingSession';
import { curateTastingUpdate } from '../../lib/curateTastingSave';
import type { TastingData } from '../../types';
import type { TeaCompassEntry } from './types';
import { entryIsRejected, restoreRejectedPatch } from './types';
import { useCurateRedesign } from '../curate/curateRedesign';
import { DecisionPair, pairAnswerOf, pairPatch, rejectReasonNotes } from '../curate/DecisionControl';
import { RejectReasonSheet } from '../curate/RejectReasonSheet';
import { SampleChoice } from '../curate/SampleChoice';
import { TastingEndQuestion } from '../curate/TastingEndQuestion';
import { useStepParam } from '../../hooks/useStepParam';
import { TeaRecordTop } from '../curate/TeaRecordTop';
import { usePlaceLabel, useTeaPick } from '../curate/TeaPickSheets';
import { requestRecordOnOpen } from '../curate/recordOnOpen';
import { useCommitAndPromote } from './useCommitAndPromote';
import { useSampleCartStore } from '../../samples/sampleCartStore';
import { Button } from '../shared/Button';
import { TabList, panelElementId, useTabsIds } from '../shared/Tabs';

interface CompassEntryDetailPanelProps {
  entryId: string;
  previewEntry?: TeaCompassEntry;
  embedded?: boolean;
  onEdit?: (id: string) => void;
  onOpenInventory?: (productId: string) => void;
  onClose: () => void;
  onShare?: (id: string) => void;
  onAcquire?: (id: string) => void;
}
const actionClass = 'tap-target min-h-tap px-2 text-ui-12 text-tea-text-sec hover:text-tea-text';
function RecordGroup({ title, children, active }: { title: string; children: React.ReactNode; active: boolean }) {
  if (!active) return null;
  return <section className="space-y-3 py-3" aria-label={title}>{children}</section>;
}
export const CompassEntryDetailPanel: React.FC<CompassEntryDetailPanelProps> = ({ entryId, previewEntry, embedded = false, onEdit, onOpenInventory, onClose, onShare, onAcquire }) => {
  const navigate = useNavigate();
  const storedEntry = useTeaCompassStore(s => s.pendingEntries.find(e => e.id === entryId) ?? s.entries.find(e => e.id === entryId));
  const entry = previewEntry ?? storedEntry;
  const linkedSupplier = useTeaSupplier(previewEntry ? undefined : entry);
  const syncError = useTeaCompassStore(s => s.syncError);
  const accountScopeId = useTeaCompassStore(s => s.accountScopeId);
  const accountScopeRevision = useTeaCompassStore(s => s.accountScopeRevision);
  const userId = useAppStore(s => s.activeUserId);
  const canTrackOrder = useAppStore(s => selectIsOwnerTier(s) || selectHasBundle(s, 'stock'));
  const tagAccount = useAppStore(s => s.activeAccountId) || 'guest';
  const tagCount = useTeaTagList(s => s.lists[tagAccount]?.find(row => row.id === entryId)?.count ?? 0);
  // Tea tags (Adrian, 2026-12-03): add this tea to the tags to print; once on the list, open it.
  const onTags = () => tagCount ? navigate(TAG_LIST_HREF) : useTeaTagList.getState().add(tagAccount, [entryId]);
  const tagWords = tagCount ? `On tags to print · ${tagCount}` : 'Add to tags';
  // Collections sit behind Publish, like their own room (/admin/collections).
  const canCollect = useAppStore(s => selectIsOwnerTier(s) || selectHasBundle(s, 'publish'));
  const updateEntry = (id: string, patch: Parameters<ReturnType<typeof useTeaCompassStore.getState>['updateEntry']>[1]) => {
    const store = useTeaCompassStore.getState();
    if (store.accountScopeId !== accountScopeId || store.accountScopeRevision !== accountScopeRevision) return;
    store.updateEntry(id, patch);
  };
  const removeEntry = useTeaCompassStore(s => s.removeEntry);
  const allNotes = useNotesStore(s => s.notes);
  const purchases = useLibraryPurchases();
  const stockProducts = useProducts({ enabled: !previewEntry });
  const supplierCodes = useSupplierCodes();
  const arrival = useArrivalStep();
  const [tastingOpen, setTastingOpen] = useState(false);
  const [askLeafUsed, setAskLeafUsed] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [activeSection, setActiveSection] = useState('tea');
  const [moreFieldsOpen, setMoreFieldsOpen] = useState(false);
  const [quoteOpen, setQuoteOpen] = useState(false);
  const materialRef = useRef<HTMLElement>(null);
  const [newNote, setNewNote] = useState('');
  const [typing, setTyping] = useState(false);
  const [integrateSignal, setIntegrateSignal] = useState(0);
  const [noteMessage, setNoteMessage] = useState('');
  useEffect(() => { setConfirmDelete(false); setNewNote(''); setNoteMessage(''); setTyping(false); setActiveSection(recordRequested(entryId) ? 'notes' : 'tea'); setAskLeafUsed(false); setMoreFieldsOpen(false); setQuoteOpen(false); }, [entryId, accountScopeRevision]);
  // The write-up step reads the Wisdom Base check for this tea (wisdomNeeds).
  const wisdom = useWisdomWriteup({
    id: entry?.id, type: entry?.type ?? null, form: entry?.form ?? null, product_name: entry?.name ?? null,
    given_name: entry?.givenName ?? null, chinese_name: entry?.chineseName ?? null,
    origin_region: entry?.originRegion ?? null, origin_country: entry?.originCountry ?? null, year: entry?.year ?? null,
  }, !!entry && entry.category === 'tea' && !previewEntry);
  // The ladders the tea stands on, its own plant, mountain and year among them (TEA_LADDERS.md).
  const mountainLabel = usePlaceLabel(entry?.placeMountain);
  const ladders = useMemo(() => wisdom && entry ? teaLadders(wisdom.needs, {
    plant: entry.plantKind ? { label: PLANT_KIND_WORDS[entry.plantKind], source: entry.plantKindSource ?? 'seller' } : null,
    plantWords: entry.plantKind ? PLANT_NAME_WORDS[entry.plantKind] : [],
    plantAgeYears: entry.plantAgeYears, plantAgeSource: entry.plantAgeSource ?? 'seller',
    mountain: entry.placeMountain ? { label: mountainLabel ?? entry.placeMountain, pageId: wisdom.hrefs[entry.placeMountain] ? entry.placeMountain : undefined, source: entry.placeMountainSource ?? 'seller' } : null,
    year: entry.year,
  }) : null, [wisdom, entry, mountainLabel]);
  const stockProductId = entry ? sharedStockRecordId(entry, stockProducts.data || []) : undefined;
  const stockProduct = stockProducts.data?.find(product => product.id === stockProductId);
  const teaPathResult = useTeaPath(entry, stockProduct, !previewEntry);
  const queryClient = useQueryClient();
  // The redesign's tea panel (todo/ux-upgrade/curate-redesign.md, Tea panel):
  // one page laid out like Source, with a jump row in place of the tabs.
  const redesign = useCurateRedesign();
  const onePage = !!redesign?.onePagePanel;
  // history: refine (which section the jump row scrolled to)
  const [jumpAt, setJumpAt] = useStepParam('at', 'tea');
  const jumpIds = useTabsIds();
  const pickPhotos = useRef<(() => void) | null>(null);
  const teaPick = useTeaPick();
  const [talkKey, setTalkKey] = useState(0);
  const [panelOpen, setPanelOpen] = useState<'sample' | null>(null);
  const [reasonOpen, setReasonOpen] = useState(false);
  const promote = useCommitAndPromote();
  const onSampleList = useSampleCartStore(s => s.items.some(item => item.id === entryId));
  const keepNoteOnClose = useRef<(() => void) | null>(null);
  useEffect(() => () => { keepNoteOnClose.current?.(); keepNoteOnClose.current = null; }, [entryId]);
  if (!entry || !teaPathResult) return null;
  const { path, purchase } = teaPathResult;
  const workingStock = stockProduct && (stockProduct.inventoryPurpose != null
    ? stockProduct.inventoryPurpose === 'working' : !stockProduct.isSample && !stockProduct.isPersonal);
  const countedWorkingStock = workingStock && (stockProduct.stockKnownAt != null
    || stockProduct.isPublic || stockProduct.shownInShop);
  const validPhotos = (entry.photos || []).filter(Boolean);
  const notes = allNotes.filter(note => !note.deleted && note.accountId === accountScopeId && (note.compassEntryId === entry.id || (!!entry.teaKey && note.teaKey === entry.teaKey)));
  const purchaseLabel = purchase.status === 'chosen' ? '' : purchaseStateLabel(purchase);
  const matchingOrders = purchases.orders.filter(order => !['cancelled', 'received', 'draft'].includes(order.status)
    && order.items.some(item => item.compassEntryId === entry.id || (!!stockProductId && item.productId === stockProductId)));
  const trackOrder = canTrackOrder ? matchingOrders.reduce<typeof matchingOrders[number] | undefined>(
    (latest, order) => !latest || order.updatedAt > latest.updatedAt ? order : latest, undefined) : undefined;
  const purchaseHref = trackOrder ? `/admin/purchase-orders?purchaseId=${encodeURIComponent(trackOrder.id)}` : undefined;
  const sampleReceipts = (purchases.receiptProposals ?? []).filter(receipt => receipt.compass_entry_id === entry.id
    && receipt.purpose === 'sample' && receipt.status === 'accepted');
  const openLedger = () => {
    if (purchase.draftTransactionId) useLedgerStore.getState().setActiveTransaction(purchase.draftTransactionId);
    navigate('/admin/compass?tab=ledger', { state: { reviewDraftId: purchase.draftTransactionId } });
  };
  const openStock = () => {
    if (stockProductId) {
      if (onOpenInventory) onOpenInventory(stockProductId);
      else navigate(sharedStockRecordHref(stockProductId));
    }
  };
  const orderLabel = entry.category === 'teaware' ? 'Order this piece' : 'Order shop stock';
  const nextAction = previewEntry ? null : purchase.draftTransactionId ? { label: 'Review supplier order', run: openLedger }
    : countedWorkingStock && stockProduct?.status !== 'Archived'
      ? { label: stockProduct?.isPublic && stockProduct?.shownInShop ? 'View in Stock' : 'Review Shop listing', run: openStock }
      : purchaseHref ? { label: 'Open supplier order', run: () => navigate(purchaseHref) }
        : onAcquire && !purchases.isLoading && !purchases.isError ? { label: orderLabel, run: () => onAcquire(entry.id) } : null;
  const storyHref = stockProductId ? `/admin/products/${encodeURIComponent(stockProductId)}/story` : undefined;
  // The one arrival sheet, opened over this page (the Curate and Waiting plan, slice 10).
  const pathActions: TeaPathActions = {
    arrival: { label: 'Review arrival', run: () => arrival.open({ kind: 'tea', entryId: entry.id }) },
    taste: { label: 'Taste', run: () => setTastingOpen(true) },
    decide: { label: '' },
    stock: { label: '', hint: 'Add to Stock, below' },
    amount: stockProductId ? { label: '', hint: 'Fill it in below' } : undefined,
    cost: stockProductId ? { label: '', hint: 'Fill it in below' } : undefined,
    // Pages still missing: the Stock panel's Wisdom Base fold lists them.
    writeup: !storyHref ? undefined : wisdom && wisdom.open > 0
      ? { label: 'See what’s needed', run: openStock, hint: wisdomWriteupHint(wisdom) }
      : { label: 'Write it up', to: storyHref, hint: wisdomWriteupHint(wisdom) },
    priced: stockProductId ? { label: 'Open in Stock', run: openStock } : undefined,
    photo: stockProductId ? { label: 'Open in Stock', run: openStock } : undefined,
    public: stockProductId ? { label: 'Open in Stock', run: openStock } : undefined,
    // The entry is composed by the Tea Wisdom chain from the Wisdom Base
    // pages; from here Adrian can only see what those pages still need.
    entry: wisdom && wisdom.open > 0 && stockProductId
      ? { label: 'See what’s needed', run: openStock, hint: wisdomWriteupHint(wisdom) }
      : { label: '', hint: wisdom ? 'Pages ready for the Tea Wisdom chain' : undefined },
  };
  const orderCheck = purchases.isError ? 'Couldn’t check orders' : purchases.isLoading ? 'Checking orders…' : '';
  const showPurchaseSummary = sampleReceipts.length > 0 || !!purchaseLabel || !previewEntry;
  const purchaseSummary = showPurchaseSummary && <div className="flex min-h-tap flex-wrap items-center justify-between gap-x-3 gap-y-1" aria-label="Next step for this tea" role="group">
    <div className="space-y-1 text-ui-12 text-tea-text-sec">
      {sampleReceipts.map(receipt => <div key={receipt.id}>Private sample received · {receipt.quantity.toLocaleString()} {receipt.unit === 'g' ? 'g' : 'pcs'}</div>)}
      {purchaseLabel ? <div>{purchaseLabel}</div> : !sampleReceipts.length && <div>{orderCheck || 'No supplier order yet'}</div>}
    </div>
    {nextAction ? <button type="button" onClick={nextAction.run} className="btn-primary tap-target">{nextAction.label}</button> : sampleReceipts.length > 0 && orderCheck && <span className="text-ui-12 text-tea-text-sec" role="status">{orderCheck}</span>}
  </div>;
  const addNote = () => {
    const text = newNote.trim();
    if (!text || !accountScopeId || !userId || (useAppStore.getState().activeAccountId !== accountScopeId || useAppStore.getState().activeUserId !== userId)) return;
    useNotesStore.getState().addNote({ accountId: accountScopeId, compassEntryId: entry.id, teaKey: entry.teaKey, text, sourceType: 'manual', authorId: userId, authorName: 'You', visibility: 'private' });
    void syncNotes().catch(() => {});
    setNewNote(''); setNoteMessage('Note added to this tea.');
  };
  const editNote = (id: string, text: string) => {
    if ((useAppStore.getState().activeAccountId !== accountScopeId || useAppStore.getState().activeUserId !== userId)) return;
    useNotesStore.getState().updateNote(id, text);
    void syncNotes().catch(() => {});
  };
  const openMaterial = () => { setActiveSection('tea'); requestAnimationFrame(() => materialRef.current?.scrollIntoView({ block: 'start', behavior: 'smooth' })); };
  const rejected = entryIsRejected(entry);
  const shortCode = teaShortCode(supplierCodes.get(entry.linkedCustomerId || entry.vendorId || '') ?? null, entry.vendorTeaNumber, entry.category);
  const amounts = libraryCardAmounts(entry, 'source');
  const savePatch = async (patch: Partial<typeof entry>) => {
    if (!accountScopeId) throw new Error('Sign in to save changes.');
    updateEntry(entry.id, patch);
    await syncCompassEntries(accountScopeId);
    const current = useTeaCompassStore.getState();
    if (current.accountScopeId !== accountScopeId || current.accountScopeRevision !== accountScopeRevision || !current.getEntry(entry.id)?.synced) throw new Error('Saved on this device; sync is pending. Retry.');
  };
  const saveGivenName = (value: string) => savePatch({ givenName: value.trim() || null, shopName: null });
  const chosenName = (entry.givenName ?? entry.shopName)?.trim();
  const hasChosenName = !!chosenName && chosenName !== entry.name.trim();
  if (onePage) {
    const jumpTo = (id: string) => {
      setJumpAt(id === 'tea' ? null : id, { refine: true });
      document.getElementById(panelElementId(jumpIds, id))?.scrollIntoView({ block: 'start', behavior: 'smooth' });
    };
    const sectionHead = (label: string) => <h3 className={`${T.label} mb-2 text-tea-gold`}>{label}</h3>;
    const tasted = entry.tasting?.quality ?? entry.tasting?.rating;
    // The Stock record this tea is linked to, as the shared Add to Stock action
    // reads it: the one Stock lists, else the link the promotion just made.
    const linkedStockId = stockProductId ?? entry.draftProductId ?? promote.lastResult?.productId;
    // Closing the panel keeps typed text as a note (the effect above writes it).
    keepNoteOnClose.current = newNote.trim() ? addNote : null;
    const actionButton = (label: React.ReactNode, onClick: () => void, extra: Record<string, unknown> = {}) =>
      <Button variant="secondary" type="button" className="min-w-0" onClick={onClick} {...extra}>{label}</Button>;
    // The pair, under the path line.
    const pairRow = <div className="tea-panel-pair-row py-2">
      <DecisionPair full look={redesign!.pairLook} value={pairAnswerOf(entry)} label="Want, reject or have this tea" testId="tea-panel-pair"
        have={entry.category === 'tea' || entry.category === 'teaware' ? {
          lit: !!stockProductId && stockProduct?.status !== 'Archived',
          busy: promote.busy,
          onOpen: () => {
            if (linkedStockId) { if (onOpenInventory) onOpenInventory(linkedStockId); else navigate(sharedStockRecordHref(linkedStockId)); }
            else if (!previewEntry) void promote.createInventoryRecord(entry.id);
          },
        } : undefined}
        onAddReason={() => setReasonOpen(true)}
        onChange={next => { if (next === 'reject' && !redesign!.rejectAtOnce) { setReasonOpen(true); return; } return savePatch(pairPatch(entry, next)); }} />
    </div>;
    return <div className="tea-record-panel tea-panel-one-page flex h-full min-w-0 flex-col" data-testid="library-entry-detail" data-arrangement="one-page">
    <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-nav-gap" data-testid="tea-record-scroll">
      <div className="pt-1">
        <TeaRecordTop entry={entry} savePatch={savePatch} saveGivenName={saveGivenName} code={shortCode}
          vendor={linkedSupplier.name || entry.vendorName ? { id: linkedSupplier.id ?? entry.vendorId, name: linkedSupplier.name || entry.vendorName || 'Supplier' } : null}
          aside={<>
            {!previewEntry && <Button variant="icon" type="button" className={`tap-target shrink-0${tagCount ? ' text-tea-gold' : ''}`} aria-label={tagWords} title={tagWords} onClick={onTags}><Tag size={16} aria-hidden="true" /></Button>}
            {onShare && <Button variant="icon" type="button" className="tap-target shrink-0" aria-label="Share" onClick={() => onShare(entryId)}><Share2 size={16} /></Button>}
          </>} />
      </div>
      {!previewEntry && !purchases.isLoading ? <TeaPathLine lead path={path} actions={pathActions} /> : null}
      {pairRow}
      <div className={`tea-record-figures tea-panel-figures${entry.category === 'tea' ? ' tea-panel-figures--four' : ''}`} aria-label="Supplier quote figures">
        <button type="button" className="tap-target" onClick={() => setQuoteOpen(true)} aria-label={entry.priceAmount != null ? `Supplier quote ${amounts.currency} ${amounts.quote}, edit` : 'Add supplier quote'}>
          <strong className={entry.priceAmount != null ? undefined : 'text-tea-gold-lt'}>{entry.priceAmount != null ? <>{amounts.quote}<sup className="tea-record-figures__unit">{amounts.currency}</sup></> : 'Add'}</strong><span>{entry.category === 'teaware' ? 'Quote / piece' : 'Quote'}</span>
        </button>
        {entry.category === 'tea' && <button type="button" className="tap-target" onClick={() => setQuoteOpen(true)} aria-label={entry.pricePerUnitGrams != null ? `Quoted weight ${entry.pricePerUnitGrams} g, edit` : 'Add quoted weight'}>
          <strong className={entry.pricePerUnitGrams != null ? undefined : 'text-tea-gold-lt'}>{entry.pricePerUnitGrams != null ? `${entry.pricePerUnitGrams.toLocaleString()} g` : 'Add'}</strong><span>Weight</span>
        </button>}
        {/* Form beside the quote: it decides what the quoted weight buys (Adrian, 2026-12-15). */}
        {entry.category === 'tea' && <button type="button" className="tap-target" onClick={() => teaPick.open('form')} aria-haspopup="dialog" aria-label={entry.form ? `Form: ${entry.form}. Change` : 'Choose the form'} data-testid="tea-panel-form">
          <strong className={entry.form ? undefined : 'text-tea-gold-lt'}>{entry.form ?? 'Add'}</strong><span>Form</span>
        </button>}
        {entry.category === 'tea' && <div><strong>{amounts.perGram}</strong><span>Per gram</span></div>}
      </div>
      {/* Source's rhythm: Taste, Photo, Talk; Sample, Order, Stock. */}
      <div className="tea-panel-actions grid grid-cols-3 gap-2 py-2" role="group" aria-label="Do something with this tea" data-testid="tea-panel-actions">
        {entry.category !== 'teaware' ? actionButton(entry.tasting ? (tasted != null ? `Tasted ${tasted}/10` : 'Tasted') : 'Taste', () => setTastingOpen(true), { 'data-testid': 'tea-panel-taste' }) : <span />}
        {actionButton('Photo', () => pickPhotos.current?.())}
        {actionButton('Talk', () => { requestRecordOnOpen(entry.id); setTalkKey(k => k + 1); jumpTo('notes'); })}
        {entry.category !== 'teaware' ? actionButton(onSampleList ? 'On Sample list' : 'Sample', () => setPanelOpen(panelOpen === 'sample' ? null : 'sample'), { 'aria-expanded': panelOpen === 'sample' }) : <span />}
        {actionButton('Order', () => onAcquire?.(entry.id), { disabled: !onAcquire || previewEntry != null })}
        {linkedStockId
          ? actionButton('In Stock ›', () => onOpenInventory ? onOpenInventory(linkedStockId) : navigate(sharedStockRecordHref(linkedStockId)))
          : actionButton(promote.busy ? 'Adding…' : 'Stock', () => void promote.createInventoryRecord(entry.id), { disabled: promote.busy || previewEntry != null })}
      </div>
      {promote.lastResult?.promotionError && <p role="status" className="text-ui-12 text-tea-text-sec">{promote.lastResult.retryQueued ? 'Queued until the connection returns' : `Could not add to Stock: ${promote.lastResult.promotionError}`}</p>}
      {stockProductId && canCollect && !previewEntry && <div className="flex flex-wrap items-center gap-2 pb-2"><CollectionPill productId={stockProductId} /></div>}
      {panelOpen === 'sample' && entry.category !== 'teaware' && <div className="pb-2">
        <SampleChoice item={{ id: entry.id, name: entry.name, chineseName: entry.chineseName, type: entry.type, vendorName: entry.vendorName, compassEntryId: entry.id }}
          inHand={entry.sampleState === 'received' || entry.sampleState === 'tasted'}
          onItIsHere={() => void savePatch({ sampleState: 'received', isSample: true }).catch(() => undefined)} />
      </div>}
      {askLeafUsed && !tastingOpen && stockProduct && workingStock && Number(stockProduct.stockGrams ?? 0) > 0 && <LeafUsedAfterTasting stock={stockProduct} entryId={entry.id} onDone={() => setAskLeafUsed(false)} />}
      {!previewEntry && stockProduct && (['amount', 'cost'] as const).some(id => path.steps.find(step => step.id === id)?.done === false) && <StockFromQuote key={stockProduct.id} entry={entry} stock={stockProduct}
        needsAmount={path.steps.find(step => step.id === 'amount')?.done === false} needsCost={path.steps.find(step => step.id === 'cost')?.done === false} />}
      <div className="tea-panel-jump">
        <TabList ariaLabel="Jump to" baseId={jumpIds} activeId={jumpAt} onChange={jumpTo} className="tea-record-tabs"
          tabs={[{ id: 'tea', label: 'Tea' }, { id: 'notes', label: 'Notes' }, { id: 'orders', label: 'Orders' }, { id: 'files', label: 'Files' }]} />
      </div>
      <section id={panelElementId(jumpIds, 'tea')} aria-label="Tea" className="tea-panel-section">
        {sectionHead('Tea')}
        <div ref={materialRef as React.RefObject<HTMLDivElement>}>
          <PhotoCapture entryId={entry.id} allowShopReview={!!stockProductId && !previewEntry} photos={validPhotos}
            onPhotoTaken={url => { const current = useTeaCompassStore.getState().getEntry(entry.id); if (current) updateEntry(entry.id, { photos: [...current.photos, url] }); }}
            onPhotoReplaced={(oldUrl, newUrl) => { const current = useTeaCompassStore.getState().getEntry(entry.id); if (current) updateEntry(entry.id, { photos: current.photos.map(url => url === oldUrl ? newUrl : url) }); }}
            onRemovePhoto={index => updateEntry(entry.id, { photos: validPhotos.filter((_, i) => i !== index) })}
            onExtracted={data => { const current = useTeaCompassStore.getState().getEntry(entry.id); if (current) updateEntry(entry.id, {
              ...(!current.name && data.name ? { name: data.name } : {}), ...(!current.chineseName && data.chineseName ? { chineseName: data.chineseName } : {}),
              ...(!current.originRegion && data.region ? { originRegion: data.region } : {}), ...(!current.year && data.year ? { year: data.year } : {}),
              ...(data.extraNotes ? { notes: [current.notes, data.extraNotes].filter(Boolean).join('\n\n') } : {}),
            }); }} />
        </div>
        <TeaRecordFields key={`${entry.id}:origin`} entry={entry} section="origin" onChange={patch => updateEntry(entry.id, patch)} />
        {entry.category === 'tea' && <StructuredTeaFields flat gradePicked entry={{ ...entry, draftProductId: stockProductId ?? entry.draftProductId }} onChange={patch => updateEntry(entry.id, patch)} />}
        {ladders && <div className="pt-3">
          <h4 className={`${T.label} mb-2 text-tea-text-sec`}>What it stands on</h4>
          <TeaLadders ladders={ladders} hrefs={wisdom!.hrefs} />
        </div>}
      </section>
      <section id={panelElementId(jumpIds, 'notes')} aria-label="Notes" className="tea-panel-section">
        {sectionHead('Notes')}
        {/* One talk line (Adrian, 2026-12-15): what he says is kept exactly as said,
            his own words on the tea. Integrate into description is the second,
            separate step: AI reworks the description from his words and the
            sources, and he reviews it before anything is saved. */}
        <div className="flex items-center gap-2">
          <div className="min-w-0 flex-1"><RecordVoice key={`${entry.id}:${talkKey}`} entryId={entry.id} line /></div>
          <button type="button" className={actionClass} aria-expanded={typing} onClick={() => setTyping(open => !open)}>Type</button>
        </div>
        {(typing || newNote.trim()) && <div className="space-y-1 pt-2">
          <label className="block"><span className="sr-only">Add a note</span>
            <textarea aria-label="Add a note" rows={2} autoFocus value={newNote} onChange={event => { setNewNote(event.target.value); setNoteMessage(''); }} placeholder="Your words about this tea…" className="input-field w-full min-w-0 resize-y px-3 py-2 text-ui-16" />
          </label>
          {newNote.trim() && <button type="button" onClick={() => { addNote(); setTyping(false); }} className={actionClass}>Keep these words</button>}
        </div>}
        {noteMessage && <p role="status" className="text-ui-12 text-tea-text-sec">{noteMessage}</p>}
        {notes.length > 0 && <ul className="tea-words space-y-3 pt-3" aria-label="Your words on this tea">
          {notes.map(note => <li key={note.id} className="tea-words__note">
            <LibraryInlineValue multiline value={note.text} display={note.text} label={`Edit this ${note.sourceType === 'voice' ? 'voice note' : 'note'}`}
              className="tea-words__text" onSave={async text => { if (text.trim() && text !== note.text) editNote(note.id, text); }} />
            <span className="tea-words__meta">{note.sourceType === 'voice' ? 'Said' : note.sourceType === 'tasting' ? 'Tasting' : note.sourceType === 'vendor' ? 'Supplier' : 'Written'} · {note.authorName} · {new Date(note.createdAt).toLocaleDateString()}</span>
          </li>)}
        </ul>}
        {notes.length > 0 && !previewEntry && <button type="button" className="tea-integrate tap-target" onClick={() => setIntegrateSignal(count => count + 1)}>
          <Sparkles size={14} aria-hidden="true" />Integrate into description
        </button>}
        <TeaRecordAssistant entry={entry} openSignal={integrateSignal} hideButton />
        <div className="tea-reading pt-3">
          <span className={`${T.label} text-tea-text-sec`}>Description</span>
          <LibraryInlineValue multiline value={entry.description ?? ''} display={entry.description?.trim() || 'Add the lot’s words'} label="Edit the description"
            className={`tea-reading__text${entry.description?.trim() ? '' : ' text-tea-gold-lt'}`}
            onSave={async description => { updateEntry(entry.id, { description: description.trim() || undefined }); }} />
        </div>
        <div className="space-y-4 pb-2 pt-3">
          {entry.notes?.trim() && <TeaRecordFields key={`${entry.id}:notes`} entry={entry} section="notes" onChange={patch => updateEntry(entry.id, patch)} />}
          <TeaRecordFields key={`${entry.id}:provenance`} entry={entry} section="provenance" flat onChange={patch => updateEntry(entry.id, patch)} />
        </div>
      </section>
      <section id={panelElementId(jumpIds, 'orders')} aria-label="Orders" className="tea-panel-section space-y-2">
        {sectionHead('Orders')}
        {purchaseSummary}
        <div className="space-y-2 text-ui-12 text-tea-text-sec">
          {purchases.isError && <p>Purchase history could not refresh. Try again shortly.</p>}
          {purchase.quantities.map(q => <div key={q.unit} className="library-order-metrics">{([['Ordered', q.ordered], ['Received', q.received], ['Incoming', q.due]] as const).map(([label, value]) => <div key={label}><span className="text-ui-12 text-tea-text-dim">{label}</span><strong className="text-ui-16 text-tea-text">{value == null ? 'Unknown' : `${value.toLocaleString()} ${q.unit}`}</strong></div>)}</div>)}
          {purchaseHref && nextAction?.label !== 'Open supplier order' && <button type="button" className={actionClass} onClick={() => navigate(purchaseHref)}>Open supplier order</button>}
          {/* An arrival waiting for a yes opens the one arrival sheet (nothing is approved unseen); with none, the order's own receipt actions record it. */}
          {purchase.quantities.some(q => (q.due ?? 0) > 0) && ((purchases.receiptProposals ?? []).some(receipt => receipt.compass_entry_id === entry.id && receipt.status === 'pending')
            ? <button type="button" className={actionClass} onClick={() => arrival.open({ kind: 'tea', entryId: entry.id })}>Receive</button>
            : <LibraryReceiptActions key={`${entry.id}:${accountScopeRevision}`} productId={stockProductId ?? entry.draftProductId} receipts={purchases.receipts ?? []} />)}
          {onAcquire && !previewEntry && !purchases.isLoading && !purchases.isError && !purchase.draftTransactionId && nextAction?.label !== orderLabel && <button type="button" onClick={() => onAcquire(entry.id)} className={actionClass}>Reorder {entry.category === 'teaware' ? 'this piece' : 'shop stock'}</button>}
        </div>
      </section>
      <section id={panelElementId(jumpIds, 'files')} aria-label="Files" className="tea-panel-section">
        {sectionHead('Files')}
        <CurateRecordTools flat entityType="tea" entityId={entry.id} onChanged={() => { const account = useTeaCompassStore.getState().accountScopeId; if (account) void hydrateCompassEntries(account); }} />
        <div className="border-t border-tea-border pt-3">
          {/* Confirmed in place: a dialog over the Tea details sheet could not be tapped. */}
          {confirmDelete
            ? <Button variant="quiet" type="button" className="btn-danger" onClick={() => { setConfirmDelete(false); removeEntry(entry.id); onClose(); }} aria-label="Confirm delete entry"><Trash2 size={14} className="mr-1.5 inline" />Confirm delete</Button>
            : <Button variant="quiet" type="button" className="btn-danger" onClick={() => setConfirmDelete(true)} aria-label="Delete entry"><Trash2 size={14} className="mr-1.5 inline" />Delete</Button>}
        </div>
      </section>
    </div>
    <RejectReasonSheet open={reasonOpen} onOpenChange={setReasonOpen} submitLabel={redesign!.rejectAtOnce ? 'Save reason' : 'Reject'}
      onSubmit={reason => {
        setReasonOpen(false);
        const patch = { ...(redesign!.rejectAtOnce ? {} : { decision: 'passed_on' as const }), ...(reason.trim() ? { notes: rejectReasonNotes(entry.notes, reason) } : {}) };
        if (Object.keys(patch).length) void savePatch(patch).catch(() => undefined);
      }} />
    {!previewEntry && <PhotoCapture entryId={entry.id} variant="picker" pickerRef={pickPhotos} allowShopReview={!!stockProductId} photos={validPhotos}
      onPhotoTaken={url => { const current = useTeaCompassStore.getState().getEntry(entry.id); if (current) updateEntry(entry.id, { photos: [...current.photos, url] }); }}
      onPhotoReplaced={(oldUrl, newUrl) => { const current = useTeaCompassStore.getState().getEntry(entry.id); if (current) updateEntry(entry.id, { photos: current.photos.map(url => url === oldUrl ? newUrl : url) }); }}
      onExtracted={data => { const current = useTeaCompassStore.getState().getEntry(entry.id); if (current) updateEntry(entry.id, { ...(!current.originRegion && data.region ? { originRegion: data.region } : {}), ...(!current.year && data.year ? { year: data.year } : {}) }); }} />}
    <BottomSheet open={quoteOpen} onOpenChange={setQuoteOpen} title="Supplier quote">
      <div className="px-3"><TeaRecordFields key={`${entry.id}:quote`} entry={entry} section="quote" flat onChange={patch => updateEntry(entry.id, patch)} /></div>
    </BottomSheet>
    {tastingOpen && <TastingSession initialData={entry.tasting ?? entry.tastingHistory?.at(-1)?.data} item={{ id: entry.id, name: entry.name, type: entry.type, image: validPhotos[0], sourceType: 'compass', compassEntryId: entry.id }}
      onClose={() => setTastingOpen(false)}
      onAfterSave={(data: TastingData, verdict, _wouldBuy, record) => { setAskLeafUsed(true); return updateEntry(entry.id, curateTastingUpdate(useTeaCompassStore.getState().getEntry(entry.id) ?? entry, data, verdict, { record })); }}
      endQuestion={({ wantToPurchase }) => <TastingEndQuestion look={redesign!.pairLook} wantToPurchase={wantToPurchase} current={pairAnswerOf(entry)} onNotYet={() => setTastingOpen(false)}
        onAnswer={async answer => { await savePatch(pairPatch(useTeaCompassStore.getState().getEntry(entry.id) ?? entry, answer)); setTastingOpen(false); }} />} />}
  </div>;
  }
  return <div className="tea-record-panel flex h-full min-w-0 flex-col" data-testid="library-entry-detail">
    {!embedded && <header className="shrink-0 flex min-h-tap items-center gap-2 border-b border-tea-border px-2" data-testid="tea-record-header">
      <button type="button" onClick={onClose} aria-label="Close detail panel" className="tap-target min-h-tap min-w-tap flex items-center justify-center text-tea-text-sec"><X size={18} /></button>
      <h2 className={`${T.h3} min-w-0 flex-1 truncate text-tea-text`}>Tea record</h2>
      <span role="status" className="shrink-0 text-ui-11 text-tea-text-sec">{syncError ? 'Saved locally' : entry.synced ? 'Saved' : 'Saving…'}</span>
    </header>}
    <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-nav-gap" data-testid="tea-record-scroll">
      <div className="pt-1">
        <TeaRecordTop entry={entry} savePatch={savePatch} saveGivenName={saveGivenName} code={shortCode}
          vendor={linkedSupplier.name || entry.vendorName ? { id: linkedSupplier.id ?? entry.vendorId, name: linkedSupplier.name || entry.vendorName || 'Supplier' } : null} />
      </div>
      {/* The next step is the record's one primary button; the whole path
          folds beneath it (Adrian, 2026-11-29). */}
      {/* One row: the next step, Choose and Reject (the Library card's words;
          neither pressed is considering), then the one compact gold action. */}
      {(() => { const decision = <div className="tea-record-choose" role="group" aria-label="Decision">
        <button type="button" aria-pressed={entry.decision === 'selected'} onClick={() => updateEntry(entry.id, { decision: entry.decision === 'selected' ? 'considering' : 'selected' })}>{entry.decision === 'selected' ? 'Chosen' : 'Choose'}</button>
        <button type="button" aria-pressed={rejected} onClick={() => updateEntry(entry.id, rejected ? restoreRejectedPatch(entry) : { decision: 'passed_on' })}>{rejected ? 'Restore' : 'Reject'}</button>
      </div>;
        return !previewEntry && !purchases.isLoading ? <TeaPathLine lead path={path} actions={pathActions}>{decision}</TeaPathLine> : <div className="tea-path-lead">{decision}</div>; })()}
      <div className="tea-record-figures" aria-label="Supplier quote figures">
        <button type="button" className="tap-target" onClick={() => setQuoteOpen(true)} aria-label={entry.priceAmount != null ? `Supplier quote ${amounts.currency} ${amounts.quote}, edit` : 'Add supplier quote'}>
          <strong className={entry.priceAmount != null ? undefined : 'text-tea-gold-lt'}>{entry.priceAmount != null ? <>{amounts.quote}<sup className="tea-record-figures__unit">{amounts.currency}</sup></> : 'Add'}</strong><span>{entry.category === 'teaware' ? 'Quote / piece' : 'Quote'}</span>
        </button>
        {entry.category === 'tea' && <button type="button" className="tap-target" onClick={() => setQuoteOpen(true)} aria-label={entry.pricePerUnitGrams != null ? `Quoted weight ${entry.pricePerUnitGrams} g, edit` : 'Add quoted weight'}>
          <strong className={entry.pricePerUnitGrams != null ? undefined : 'text-tea-gold-lt'}>{entry.pricePerUnitGrams != null ? `${entry.pricePerUnitGrams.toLocaleString()} g` : 'Add'}</strong><span>Weight</span>
        </button>}
        {entry.category === 'tea' && <div><strong>{amounts.perGram}</strong><span>Per gram</span></div>}
        {entry.category !== 'teaware' && <button type="button" className="tap-target" onClick={() => setTastingOpen(true)} aria-label={entry.tasting ? 'Tasting recorded, open it' : 'Taste'}>
          <strong><TeaCup size={18} strokeWidth={1.5} aria-hidden="true" className={entry.tasting ? undefined : 'text-tea-text-sec'} /></strong><span>{entry.tasting ? 'Tasted' : 'Tasting'}</span>
        </button>}
      </div>
      {askLeafUsed && !tastingOpen && stockProduct && workingStock && Number(stockProduct.stockGrams ?? 0) > 0 && <LeafUsedAfterTasting stock={stockProduct} entryId={entry.id} onDone={() => setAskLeafUsed(false)} />}
      {!previewEntry && stockProduct && (['amount', 'cost'] as const).some(id => path.steps.find(step => step.id === id)?.done === false) && <StockFromQuote key={stockProduct.id} entry={entry} stock={stockProduct}
        needsAmount={path.steps.find(step => step.id === 'amount')?.done === false} needsCost={path.steps.find(step => step.id === 'cost')?.done === false} />}
      <div role="tablist" aria-label="Tea workspace" className="tea-record-tabs">
        {([['tea', 'Tea'], ['notes', 'Notes'], ['orders', 'Orders'], ['files', 'Files']] as const).map(([key, label]) => <button key={key} role="tab" type="button" aria-selected={activeSection === key} aria-controls={`record-panel-${entry.id}`} className="tap-target min-h-tap text-ui-13" onClick={() => setActiveSection(key)}>{label}</button>)}
      </div>
      <div role="tabpanel" id={`record-panel-${entry.id}`} aria-label={activeSection}>
      {activeSection === 'notes' && <>
      <section aria-label="Add to this tea" className="py-2 space-y-1">
        <label className="block"><span className="sr-only">What did you learn?</span>
          <textarea aria-label="Add a note" rows={1} value={newNote} onChange={event => { setNewNote(event.target.value); setNoteMessage(''); }} placeholder="Add a note about this tea…" className="input-field w-full min-w-0 resize-y px-3 py-2 text-ui-16" />
        </label>
        <div className="flex flex-wrap items-center gap-x-2">
          {newNote.trim() && <button type="button" onClick={addNote} className={actionClass}>Add note</button>}
          <RecordVoice key={entry.id} entryId={entry.id} compact />
          <button type="button" onClick={openMaterial} className={actionClass}>Photo / scan</button>
        </div>
        {noteMessage && <p role="status" className="text-ui-12 text-tea-text-sec">{noteMessage}</p>}
      </section>
      <TeaRecordAssistant entry={entry} compact />
      </>}
      {activeSection === 'tea' && <section ref={materialRef} aria-label="Tea photos" className="pt-3">
        <h3 className="mb-1 text-ui-12 text-tea-text-sec">Photos{validPhotos.length ? ` · ${validPhotos.length}` : ''}</h3>
        <PhotoCapture entryId={entry.id} allowShopReview={!!stockProductId && !previewEntry} photos={validPhotos}
            onPhotoTaken={url => { const current = useTeaCompassStore.getState().getEntry(entry.id); if (current) updateEntry(entry.id, { photos: [...current.photos, url] }); }}
            onPhotoReplaced={(oldUrl, newUrl) => { const current = useTeaCompassStore.getState().getEntry(entry.id); if (current) updateEntry(entry.id, { photos: current.photos.map(url => url === oldUrl ? newUrl : url) }); }}
            onRemovePhoto={index => updateEntry(entry.id, { photos: validPhotos.filter((_, i) => i !== index) })}
            onExtracted={data => { const current = useTeaCompassStore.getState().getEntry(entry.id); if (current) updateEntry(entry.id, {
              ...(!current.name && data.name ? { name: data.name } : {}), ...(!current.chineseName && data.chineseName ? { chineseName: data.chineseName } : {}),
              ...(!current.originRegion && data.region ? { originRegion: data.region } : {}), ...(!current.year && data.year ? { year: data.year } : {}),
              ...(data.extraNotes ? { notes: [current.notes, data.extraNotes].filter(Boolean).join('\n\n') } : {}),
            }); }} />
      </section>}
      <RecordGroup title="About this tea" active={activeSection === 'tea'}>
        <TeaRecordFields key={`${entry.id}:identity`} entry={entry} section="attributes" flat onChange={patch => updateEntry(entry.id, patch)}
          givenName={{ value: hasChosenName ? chosenName ?? '' : '', onCommit: value => { void saveGivenName(value).then(() => queryClient.invalidateQueries({ queryKey: ['products'] })).catch(() => undefined); } }} />
        {entry.category === 'tea' && <button type="button" className={actionClass} onClick={() => setMoreFieldsOpen(true)}>More fields</button>}
      </RecordGroup>
      <RecordGroup title="Story & description" active={activeSection === 'notes'}>
        <TeaRecordFields key={`${entry.id}:description`} entry={entry} section="description" onChange={patch => updateEntry(entry.id, patch)} />
      </RecordGroup>
      {activeSection === 'notes' && <section aria-label="Source material" className="py-2">
        <h3 className="text-ui-14 font-medium mb-2">Source material</h3>
        <div className="space-y-4 pb-4 pt-1">
          <TeaRecordFields key={`${entry.id}:notes`} entry={entry} section="notes" onChange={patch => updateEntry(entry.id, patch)} />
          {notes.map(note => <label key={note.id} className="block space-y-1"><span className="text-ui-12 text-tea-text-sec">{note.sourceType === 'voice' ? 'Voice note' : note.sourceType === 'tasting' ? 'Tasting note' : note.sourceType === 'vendor' ? 'Supplier note' : 'Note'} · {note.authorName} · {new Date(note.createdAt).toLocaleDateString()}</span><textarea aria-label={`${note.sourceType === 'voice' ? 'Voice note' : 'Note'} from ${note.authorName}`} rows={3} className="input-field w-full text-ui-16 px-3 py-2" defaultValue={note.text} onBlur={event => { if (event.target.value !== note.text) editNote(note.id, event.target.value); }} /></label>)}
          <TeaRecordFields key={`${entry.id}:provenance`} entry={entry} section="provenance" flat onChange={patch => updateEntry(entry.id, patch)} />
        </div>
      </section>}
      <RecordGroup title="Purchasing" active={activeSection === 'orders'}>
        {purchaseSummary}
        <section aria-label="Purchase facts" className="space-y-2 text-ui-12 text-tea-text-sec">
          {purchases.isError && <p>Purchase history could not refresh. Try again shortly.</p>}
          {purchase.quantities.map(q => <div key={q.unit} className="library-order-metrics">{([['Ordered', q.ordered], ['Received', q.received], ['Incoming', q.due]] as const).map(([label, value]) => <div key={label}><span className="text-ui-12 text-tea-text-dim">{label}</span><strong className="text-ui-16 text-tea-text">{value == null ? 'Unknown' : `${value.toLocaleString()} ${q.unit}`}</strong></div>)}</div>)}
          {purchaseHref && nextAction?.label !== 'Open supplier order' && <button type="button" className={actionClass} onClick={() => navigate(purchaseHref)}>Open supplier order</button>}
          <LibraryReceiptActions key={`${entry.id}:${accountScopeRevision}`} productId={stockProductId ?? entry.draftProductId} receipts={purchases.receipts ?? []} />
          {onAcquire && !previewEntry && !purchases.isLoading && !purchases.isError && !purchase.draftTransactionId && nextAction?.label !== orderLabel && <button type="button" onClick={() => onAcquire(entry.id)} className={actionClass}>Reorder {entry.category === 'teaware' ? 'this piece' : 'shop stock'}</button>}
        </section>
      </RecordGroup>
      <RecordGroup title="Files & history" active={activeSection === 'files'}>
        <div className="flex flex-wrap items-center gap-x-1 border-t border-tea-border pt-3" aria-label="Record actions">
        {onEdit && <button
          type="button"
          onClick={() => onEdit(entryId)}
          className="tap-target min-h-tap rounded-md px-3 text-ui-12 font-medium text-tea-text-sec hover:bg-tea-accent-sub hover:text-tea-text"
          aria-label="Edit entry"
        >
          Full capture editor
        </button>}

        <button
          type="button"
          onClick={() => updateEntry(entry.id, { tasteOrder: entry.tasteOrder ? undefined : Date.now() })}
          className="tap-target min-h-tap rounded-md px-3 text-ui-12 font-medium text-tea-text-sec hover:bg-tea-accent-sub hover:text-tea-text"
          aria-label={entry.tasteOrder ? 'Remove from queue' : 'Queue'}
        >
          <Star size={14} className="inline mr-1.5" fill={entry.tasteOrder ? 'currentColor' : 'none'} />{entry.tasteOrder ? 'Queued' : 'Queue'}
        </button>

        {entry.category !== 'teaware' && (
          <AddToSampleButton
            item={{
              id: entry.id,
              name: entry.name,
              chineseName: entry.chineseName,
              type: entry.type,
              vendorName: entry.vendorName,
              compassEntryId: entry.id,
            }}
            variant="labeled"
            className="tap-target min-h-tap rounded-md bg-transparent px-3 text-ui-12 text-tea-text-sec hover:bg-tea-accent-sub hover:text-tea-text"
          />
        )}

        <Button variant="plain" type="button" onClick={onTags}
          className="tap-target min-h-tap rounded-md px-3 text-ui-12 font-medium text-tea-text-sec hover:bg-tea-accent-sub hover:text-tea-text">
          <Tag size={14} className="inline mr-1.5" aria-hidden="true" />{tagWords}
        </Button>
        {onShare && <button type="button" onClick={() => onShare(entryId)} className="tap-target min-h-tap rounded-md px-3 text-ui-12 font-medium text-tea-text-sec hover:bg-tea-accent-sub hover:text-tea-text" aria-label="Share"><Share2 size={14} className="inline mr-1.5" />Share</button>}
        {confirmDelete ? (
          <button
            type="button"
            onClick={() => { removeEntry(entry.id); onClose(); }}
            className="tap-target min-h-tap rounded-md px-3 text-ui-12 font-medium text-tea-error hover:bg-tea-accent-sub"
            aria-label="Confirm delete entry"
          >
            <Trash2 size={14} className="inline mr-1.5" />Confirm delete
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setConfirmDelete(true)}
            className="tap-target min-h-tap rounded-md px-3 text-ui-12 font-medium text-tea-text-sec hover:bg-tea-accent-sub hover:text-tea-error"
            aria-label="Delete entry"
          >
            <Trash2 size={14} className="inline mr-1.5" />Delete
          </button>
        )}
        </div>
        <CurateRecordTools flat entityType="tea" entityId={entry.id} onChanged={() => { const account = useTeaCompassStore.getState().accountScopeId; if (account) void hydrateCompassEntries(account); }} />
      </RecordGroup>
      </div>
      {stockProductId && !previewEntry && <section aria-label="Write up and share" data-testid="library-stock-next" className="border-t border-tea-border py-2 flex flex-wrap items-center gap-2">
        {/* Once a tea is in Stock its write-up and its collections are one tap
            from here, so sending a priced link never means a trip round through
            Stock (Adrian, 2026-11-27: "a lot of parts but they're not fluidly
            all connected"). Each is a link or the shared pill, so back works. */}
        {canCollect && <CollectionPill productId={stockProductId} />}
      </section>}
      {<section aria-label="Inventory handoff" className="border-t border-tea-border py-2 flex flex-wrap items-center justify-between gap-2">
        <span className="text-ui-12 text-tea-text-sec">{entry.draftProductId ? 'Stock & listing' : 'Add it to Stock, private until you list it'}</span>
        <>{stockProductId ? <button type="button" className="tap-target min-h-tap text-ui-12 text-tea-text" onClick={openStock}>View in Stock</button> : <CreateInventoryRecordAction entryId={entry.id} compact productId={entry.draftProductId} onOpenInventory={onOpenInventory ?? (productId => navigate(sharedStockRecordHref(productId)))} />}</>
      </section>}
    </div>
    <BottomSheet open={quoteOpen} onOpenChange={setQuoteOpen} title="Supplier quote">
      <div className="px-3"><TeaRecordFields key={`${entry.id}:quote`} entry={entry} section="quote" flat onChange={patch => updateEntry(entry.id, patch)} /></div>
    </BottomSheet>
    <BottomSheet open={moreFieldsOpen} onOpenChange={setMoreFieldsOpen} title="Tea details"><StructuredTeaFields flat entry={{ ...entry, draftProductId: stockProductId ?? entry.draftProductId }} onChange={patch => updateEntry(entry.id, patch)} /></BottomSheet>
    {tastingOpen && <TastingSession initialData={entry.tasting ?? entry.tastingHistory?.at(-1)?.data} item={{ id: entry.id, name: entry.name, type: entry.type, image: validPhotos[0], sourceType: 'compass', compassEntryId: entry.id }} onClose={() => setTastingOpen(false)} onAfterSave={(data: TastingData, verdict, _wouldBuy, record) => { setAskLeafUsed(true); return updateEntry(entry.id, curateTastingUpdate(useTeaCompassStore.getState().getEntry(entry.id) ?? entry, data, verdict, { record })); }} />}
  </div>;
};
