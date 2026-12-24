import '../../styles/manage-rooms.css';
import { CapturePhotoImage } from '../curate/CapturePhotoImage';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Search, X, Trash2 } from 'lucide-react';
import { ListControls } from '../shared/ListControls';
import { SupplierLine } from '../shared/SupplierLine';
import { SessionReview } from './SessionReview';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import Fuse from 'fuse.js';
import { entryHasDeliberateInput, useTeaCompassStore } from '../../lib/teaCompassStore';
import { LibraryCurrencyPicker } from './LibraryCurrencyPicker';
import { sharedStockRecordId } from '../../lib/sharedTeaRecord';
import { BrowseCard } from './BrowseCard';
import { TastingSession } from '../tasting/TastingSession';
import { saveCurateTasting } from '../../lib/curateTastingSave';
import { LibrarySupplierActions } from './LibrarySupplierActions';
import { librarySupplierGroups, libraryEntryChosen, libraryEntryRejected } from './librarySupplierGroups';
import { useRates, useCustomers } from '../../admin/hooks/useAdminData';
import { useSupplierCodes } from '../../admin/hooks/useTeaShortCode';
import { rateToUsd } from '../../lib/currency';
import { useLibraryPurchases } from '../../lib/libraryPurchaseState';
import { readLibraryPricePreference, libraryEntryTransferred, type LibraryPricePreference } from './libraryPriceDisplay';
import { CompassIcon } from './CompassIcon';
import { BottomSheet, SheetRow } from '../shared/BottomSheet';
import { isUntriaged, entryDisplayTitle, entryIsSample, entryHasBeenTasted, entryNeedsTasting } from './types';
import type { TeaCompassEntry, BrowseFilter, BrowseSort } from './types';
import { LibraryFilterSheet } from './LibraryFilterSheet';
import { libraryWaiting } from '../curate/libraryWaiting';
import { useAgentLists } from '../curate/AgentInbox';
import { useDriveBroken } from '../curate/WaitingFromOthers';
import { LibraryWaiting, type WaitingIntake } from '../curate/LibraryWaiting.tsx';
import type { TeaCardGuideStep } from '../tea/TeaCard';
import { nextOrderFacts } from '../curate/nextOrder';
import { useLedgerStore } from '../../lib/ledgerStore';
import { usePurchaseLogistics } from '../../admin/hooks/usePurchaseLogistics';
import { suppliersToReach } from '../../../shared/needsYou/suppliersToReach';
import { matchesShortCode, parseShortCode, teaShortCode } from '../../lib/shortCodes';
import { useWisdomEntryIds } from '../curate/useWisdomEntryIds';
import { mapAdminProduct } from '../../admin/productAdapter';
import type { Product } from '../../admin/types';
import { Button } from '../shared/Button';
import { ActiveFilterSummary, activeLibraryFilterCount } from './ActiveFilterSummary';
import { api, ApiError } from '../../lib/api';
import type { CurateJourney, CurateVisit } from './types';
import { useAppStore } from '../../lib/store';
import { buildEntryPossessionMap } from './libraryPossession';
import { hydrateCompassEntries } from '../../lib/teaCompassSync';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAdminBack } from '../../admin/hooks/useAdminBack';
import { useCurateRedesign } from '../curate/curateRedesign';
import { pairAnswerOf, pairPatch } from '../curate/DecisionControl';
import { TastingEndQuestion } from '../curate/TastingEndQuestion';
import { saveCompassEntry } from '../curate/saveCompassEntry';
import { useStepParam } from '../../hooks/useStepParam';
import { LoadFailed } from '../shared/LoadFailed';
import { vendorFacePhoto } from '../vendors/vendorFaces';
import { useSampleStore } from '../../samples/sampleStore';

const SORT_LABELS: Record<BrowseSort, string> = {
  recent: 'Most recent',
  score: 'Highest score',
  price: 'Price · low to high',
  name: 'Name · A–Z',
};

function scoreOf(e: TeaCompassEntry): number {
  return e.tasting?.quality ?? e.tasting?.rating ?? -1;
}

function pricePerGram(e: TeaCompassEntry, rates: readonly { currency: string; rateToUSD: number }[]): number {
  if (e.category === 'teaware' || e.priceAmount == null || !e.pricePerUnitGrams) return Number.POSITIVE_INFINITY;
  const rate = e.priceCurrency === 'USD' ? 1 : rateToUsd(rates, e.priceCurrency);
  return rate == null ? Number.POSITIVE_INFINITY : e.priceAmount / e.pricePerUnitGrams / rate;
}

interface BrowseViewProps {
  onEditEntry: (id: string) => void;
  onNewCapture: () => void;
  /** External search query, when provided, overrides and hides the internal search input */
  externalSearchQuery?: string;
  displayPreference?: LibraryPricePreference;
  /** Desktop: fires when a card is tapped, shows detail panel in right column */
  onSelectEntry?: (id: string) => void;
  /** Desktop: which entry is currently shown in the right detail panel */
  selectedEntryId?: string | null;
  onAcquireEntry?: (id: string) => void;
  onOpenDetail?: (id: string) => void;
  /** Shares and imports, shown in Waiting. */
  waitingIntake?: WaitingIntake;
  /**
   * Desktop: when true, cards lay out as a responsive multi-column grid that
   * fills the full width instead of a single stacked column. Used in Library
   * before an entry is selected, so the list fills the pane rather than
   * cramming into a narrow rail beside an empty detail panel.
   */
  gridMode?: boolean;
  /** Phone: the search field lives in the controls row behind an icon. */
  onSearchChange?: (query: string) => void;
  /** Phone: the + that opens Bring in, at the end of the controls row. */
  onBringIn?: (trigger: HTMLElement) => void;
  /** Where a price-currency choice made in the View sheet goes, when the parent owns it. */
  onDisplayPreferenceChange?: (next: LibraryPricePreference) => void;
  /** Optional: the open tasting held by the parent (a step in the address, `?taste=`). */
  tastingStep?: { id: string | null; onChange: (id: string | null, how: 'open' | 'move' | 'close') => void };
  /** Optional: the tasting gets the teas in view as its `sequence` ("Tea 2 of 5"). */
  sequenceInView?: boolean;
  /** Optional: "Review tasted teas" sorts only the teas the search and filters show. */
  reviewInView?: boolean;
  /** Optional: a Waiting group of chosen teas running low in Stock, each with Reorder (onAcquireEntry). */
  runningLow?: { title: string; isLow: (product: Product) => boolean };
}

const sheetChip = (on: boolean) => `btn-chip tap-target${on ? ' is-active' : ''}`;

// ─── Photo tile, the bag-shot view of an entry ──────────────────────────────
// Image-led card for the Photos layout: capture photo (the bag), title or
// vendor + date fallback, and a small inline note that saves on blur.

const PhotoTile: React.FC<{
  entry: TeaCompassEntry;
  onOpen: (id: string) => void;
  isSelected?: boolean;
}> = ({ entry, onOpen, isSelected }) => {
  const updateEntry = useTeaCompassStore((s) => s.updateEntry);
  const [note, setNote] = useState(entry.notes);
  // Follow edits made elsewhere (detail panel, capture) into the local draft
  React.useEffect(() => { setNote(entry.notes); }, [entry.notes]);

  const photo = entry.photos.find(Boolean);
  const dateLabel = new Date(entry.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  const title = entryDisplayTitle(entry);

  return (
    <div className={`rounded-xl bg-tea-surface/60 overflow-hidden ${isSelected ? 'ring-1 ring-tea-gold/40' : ''}`}>
      <button type="button" onClick={() => onOpen(entry.id)} className="relative block w-full aspect-square">
        {photo ? (
          <CapturePhotoImage src={photo} alt={title} loading="lazy" className="w-full h-full object-cover" />
        ) : (
          <span className="w-full h-full flex items-center justify-center bg-tea-elevated px-3">
            <span className="font-serif text-ui-16 text-tea-text-sec text-center leading-snug">{title}</span>
          </span>
        )}
        {entryIsSample(entry) && (
          <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded-full bg-tea-bg/80 text-tea-gold text-ui-12">
            Sample
          </span>
        )}
      </button>
      <div className="px-2.5 pt-2 pb-2.5 space-y-1">
        <button type="button" onClick={() => onOpen(entry.id)} className="tap-target flex min-h-tap w-full items-center text-left">
          <span className="block text-ui-16 text-tea-text font-medium truncate">{title}</span>
        </button>
        <span className="block text-ui-12 text-tea-text-dim truncate">
          {[entry.vendorName, dateLabel].filter(Boolean).join(' · ')}
        </span>
        <input
          type="text"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          onBlur={() => { if (note !== entry.notes) updateEntry(entry.id, { notes: note }); }}
          placeholder="Add a note"
          aria-label={`Note for ${title}`}
          className="min-h-tap w-full bg-transparent text-ui-16 text-tea-text-sec placeholder:text-tea-text-dim outline-none
                     focus:text-tea-text border-b border-transparent focus:border-tea-border pb-0.5 transition-colors"
        />
      </div>
    </div>
  );
};

// ─── Main component ───────────────────────────────────────────────────────────

export const BrowseView: React.FC<BrowseViewProps> = ({ onEditEntry, onNewCapture, externalSearchQuery, onSelectEntry, selectedEntryId, gridMode, onAcquireEntry, onOpenDetail, displayPreference, waitingIntake, onSearchChange, onBringIn, onDisplayPreferenceChange, tastingStep, sequenceInView, reviewInView, runningLow }) => {
  const { data: rates = [] } = useRates();
  const purchases = useLibraryPurchases();
  const { data: suppliers = [] } = useCustomers();
  // Which Library tab is showing lives in the address (?show=), so Waiting can
  // be linked to and browser back leaves it (CLAUDE.md, "Back and forward").
  const [showStep, setShowStep] = useStepParam('show', 'all');
  const showRejected = showStep === 'rejected';
  const browseFilter: BrowseFilter = (['all', 'to_taste', 'selected', 'waiting'] as string[]).includes(showStep) ? showStep as BrowseFilter : 'all';
  const [ownTastingId, setOwnTastingId] = useState<string | null>(null);
  // The redesign: the tasting is a step in the address (?taste=), so Back
  // leaves it, and asks to save first when there are changes.
  const redesign = useCurateRedesign();
  const location = useLocation();
  const addressTaste = !!redesign && !tastingStep;
  const [tasteParam, setTasteParam] = useStepParam('taste');
  const [heldTaste, setHeldTaste] = useState<string | null>(null);
  const [tasteCloseAsk, setTasteCloseAsk] = useState(0);
  // A Back that left the tasting holds it open in the same render, so the
  // session is never remounted, and asks it to close (saving first when
  // changed). Its own Close leaves the step without holding it.
  const closingTaste = React.useRef(false);
  const [lastTasteParam, setLastTasteParam] = useState(tasteParam);
  if (lastTasteParam !== tasteParam) {
    setLastTasteParam(tasteParam);
    if (addressTaste && lastTasteParam && !tasteParam && !closingTaste.current) { setHeldTaste(lastTasteParam); setTasteCloseAsk(n => n + 1); }
    if (!tasteParam) closingTaste.current = false;
  }
  const leaveTasteStep = useAdminBack(`${location.pathname}${(() => { const q = new URLSearchParams(location.search); q.delete('taste'); const t = q.toString(); return t ? `?${t}` : ''; })()}`);
  // Curate draws the Library twice (phone and desk layouts, one hidden by CSS),
  // and both read the address: only the one on screen opens the tasting.
  const workspaceRef = React.useRef<HTMLDivElement>(null);
  const [onScreen, setOnScreen] = useState(true);
  useEffect(() => {
    if (!addressTaste) return;
    const check = () => setOnScreen(workspaceRef.current ? workspaceRef.current.getClientRects().length > 0 : true);
    check();
    window.addEventListener('resize', check);
    return () => window.removeEventListener('resize', check);
  }, [addressTaste]);
  const activeTastingId = tastingStep ? tastingStep.id : addressTaste ? (onScreen ? tasteParam || heldTaste : null) : ownTastingId;
  const setActiveTastingId = useCallback((id: string | null) => {
    if (tastingStep) tastingStep.onChange(id, id ? 'open' : 'close');
    else if (addressTaste) { if (id) { setHeldTaste(null); setTasteParam(id); } else if (tasteParam) { closingTaste.current = true; leaveTasteStep(); } else setHeldTaste(null); }
    else setOwnTastingId(id);
  }, [tastingStep, addressTaste, tasteParam, setTasteParam, leaveTasteStep]);
  const [collapsedSuppliers, setCollapsedSuppliers] = useState<Set<string>>(() => new Set());
  const [localPreference, setLocalPreference] = useState(readLibraryPricePreference);
  const pricePreference = displayPreference ?? localPreference;
  const [showTransferred, setShowTransferred] = useState(false);
  const prefersReducedMotion = useReducedMotion();
  // A sample's card links back to the batch it was requested in. The URL is
  // the same one Curate's Sample list uses, so Back closes the workspace.
  const navigate = useNavigate();
  const sampleSets = useSampleStore((s) => s.sampleSets);
  const sampleSetNames = useMemo(() => new Map(sampleSets.map((set) => [set.id, set.name || 'Untitled batch'])), [sampleSets]);
  const openSampleBatch = (setId: string) => navigate(`/admin/compass?tab=library&sampleOrder=manage&set=${encodeURIComponent(setId)}`);
  const { entries, browseSort, setBrowseSort, browseLayout, setBrowseLayout, libraryFilters, setLibraryFilters, removeEntry, hydrationStatus } = useTeaCompassStore();
  const [cleanupDismissed, setCleanupDismissed] = useState(false);
  const [sortSheetOpen, setSortSheetOpen] = useState(false);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [filterSheetOpen, setFilterSheetOpen] = useState(false);
  const [journeys, setJourneys] = useState<CurateJourney[]>([]);
  const [visits, setVisits] = useState<CurateVisit[]>([]);
  const [contextErrors, setContextErrors] = useState<{ journeys?: boolean; visits?: boolean }>({});
  const [contextRetry, setContextRetry] = useState(0);
  const [inventoryProducts, setInventoryProducts] = useState<any[]>([]);
  const [possessionError, setPossessionError] = useState(false);
  const [possessionLoading, setPossessionLoading] = useState(true);
  const [possessionRetry, setPossessionRetry] = useState(0);
  const contextRequestRef = React.useRef(0);
  const contextAccountRef = React.useRef<string | null>(null);
  const activeAccountId = useAppStore((state) => state.activeAccountId);

  React.useEffect(() => {
    const request = ++contextRequestRef.current;
    const account = activeAccountId;
    if (contextAccountRef.current !== account) {
      contextAccountRef.current = account;
      setJourneys([]);
      setVisits([]);
    }
    setContextErrors({});
    const current = () => contextRequestRef.current === request && useAppStore.getState().activeAccountId === account;
    // Trips open to the people who source tea. For anyone else there is nothing
    // to retry, so nothing is said.
    const notTheirs = (error: unknown) => error instanceof ApiError && error.status === 403;
    api.curateContext.listJourneys()
      .then((data) => { if (current()) setJourneys(data.journeys); })
      .catch((error) => { if (current() && !notTheirs(error)) setContextErrors((errors) => ({ ...errors, journeys: true })); });
    api.curateContext.listVisits()
      .then((data) => { if (current()) setVisits(data.visits); })
      .catch((error) => { if (current() && !notTheirs(error)) setContextErrors((errors) => ({ ...errors, visits: true })); });
  }, [activeAccountId, contextRetry]);

  React.useEffect(() => {
    let cancelled = false;
    setInventoryProducts([]);
    setPossessionError(false);
    setPossessionLoading(true);
    api.products.list()
      .then((data) => {
        if (!cancelled && useAppStore.getState().activeAccountId === activeAccountId) {
          setInventoryProducts(Array.isArray(data) ? data : (data?.products ?? []));
          setPossessionLoading(false);
        }
      })
      .catch(() => { if (!cancelled && useAppStore.getState().activeAccountId === activeAccountId) { setPossessionError(true); setPossessionLoading(false); } });
    return () => { cancelled = true; };
  }, [activeAccountId, possessionRetry]);

  const waitingProducts = useMemo(() => inventoryProducts.map(mapAdminProduct), [inventoryProducts]);
  const entryPossession = useMemo(
    () => buildEntryPossessionMap(entries, inventoryProducts),
    [entries, inventoryProducts],
  );

  // The face Adrian knows each supplier by, beside their name (Adrian,
  // 2026-11-27: "I'm here in the library and I don't see the thumbnail of
  // the person"). Face, else storefront, else business card, else initials.
  const supplierPhotos = useMemo(() => new Map(suppliers.map(supplier => [supplier.id, vendorFacePhoto(supplier)])), [suppliers]);
  // Short codes (Adrian, 2026-11-27): V1 by the vendor, V1T12 on the tea.
  const supplierCodes = useSupplierCodes();
  const entryVendorCode = useCallback((entry: TeaCompassEntry) => supplierCodes.get(entry.linkedCustomerId || entry.vendorId || '') ?? null, [supplierCodes]);
  const supplierShortCodes = useMemo(() => new Map(suppliers.filter(supplier => supplier.vendorShortCode).map(supplier => [supplier.id, supplier.vendorShortCode!])), [suppliers]);
  const resolvedEntries = useMemo(() => {
    const names = new Map(suppliers.map(supplier => [supplier.id, supplier.name]));
    return entries.map(entry => {
      const name = names.get(entry.linkedCustomerId || entry.vendorId || '');
      return name ? { ...entry, vendorName: name } : entry;
    });
  }, [entries, suppliers]);
  const activeTasting = entries.find(entry => entry.id === activeTastingId);
  const scopedEntries = useMemo(() => resolvedEntries.filter(entry => !showTransferred || libraryEntryTransferred(entry, entryPossession)), [resolvedEntries, entryPossession, showTransferred]);
  const visibleScopeEntries = useMemo(() => scopedEntries.filter(entry => !libraryEntryRejected(entry)), [scopedEntries]);
  // A tea rejected with one tap stays where it is until the view changes, so
  // its card can still say "Rejected. Undo. Add a reason" (the redesign's Q2).
  const listedHere = React.useRef({ view: '', ids: new Set<string>() });
  const listView = `${showStep}|${showTransferred}`;
  if (listedHere.current.view !== listView) listedHere.current = { view: listView, ids: new Set() };
  const listScopeEntries = useMemo(() => {
    if (!redesign?.rejectAtOnce) return visibleScopeEntries;
    const here = listedHere.current.ids;
    const list = scopedEntries.filter(entry => !libraryEntryRejected(entry) || here.has(entry.id));
    for (const entry of list) here.add(entry.id);
    return list;
  // eslint-disable-next-line react-hooks/exhaustive-deps -- listView resets what stays
  }, [scopedEntries, visibleScopeEntries, redesign?.rejectAtOnce, listView]);
  // Waiting for you (Adrian, 2026-11-27): the teas whose next step is his,
  // each once under that step. A Library tab like the others, never a list
  // above them. Until Stock has been read, nothing is counted as waiting.
  const wisdomEntryIds = useWisdomEntryIds();
  const waitingGroups = useMemo(() => possessionLoading || possessionError ? [] : libraryWaiting({
    entries: visibleScopeEntries,
    allEntries: entries,
    products: waitingProducts,
    proposals: purchases.receiptProposals ?? [],
    purchaseStatusFor: (entry, productId) => purchases.stateFor({ entryId: entry.id, productId: productId ?? entry.draftProductId, chosen: entry.decision === 'selected' }).status,
    wisdomEntryIds: wisdomEntryIds ?? undefined,
  }), [visibleScopeEntries, entries, waitingProducts, purchases, possessionLoading, possessionError, wisdomEntryIds]);
  // Chosen teas whose Stock is running low, when the parent asks for that group.
  const lowEntries = useMemo(() => {
    if (!runningLow || possessionLoading || possessionError) return [];
    return visibleScopeEntries.filter(entry => {
      const productId = sharedStockRecordId(entry, inventoryProducts);
      const product = productId ? waitingProducts.find(item => item.id === productId) : undefined;
      return !!product && product.status !== 'Archived' && runningLow.isLow(product);
    });
  }, [runningLow, possessionLoading, possessionError, visibleScopeEntries, inventoryProducts, waitingProducts]);
  const waitingIds = useMemo(() => new Set([...waitingGroups.flatMap(group => group.entries.map(entry => entry.id)), ...lowEntries.map(entry => entry.id)]), [waitingGroups, lowEntries]);
  // The redesign: a chosen tea goes by way of its supplier's next order (Adrian,
  // 2026-11-30), so Waiting also shows the ones ordered and not here yet.
  const ledgerTransactions = useLedgerStore(s => s.transactions);
  // The shop's own legs (supplier to forwarder, forwarder to here), so an ordered card says where the tea is.
  const { data: logistics } = usePurchaseLogistics(!!redesign);
  const nextOrder = useMemo(() => {
    if (!!!redesign || possessionLoading || possessionError) return undefined;
    const statusOf = (entry: TeaCompassEntry) => purchases.stateFor({ entryId: entry.id, productId: entry.draftProductId, chosen: entry.decision === 'selected' }).status;
    return {
      factsFor: (entry: TeaCompassEntry) => nextOrderFacts(entry, statusOf(entry), ledgerTransactions, logistics),
      onTheWay: visibleScopeEntries.filter(entry => !waitingIds.has(entry.id) && entry.status !== 'in_stock' && !sharedStockRecordId(entry, inventoryProducts)
        && ['ordered', 'partially_received'].includes(statusOf(entry))),
    };
  }, [redesign, possessionLoading, possessionError, purchases, ledgerTransactions, logistics, visibleScopeEntries, waitingIds, inventoryProducts]);
  const waitingStockOnly = useMemo(() => waitingGroups.reduce((sum, group) => sum + group.stockOnly.length, 0), [waitingGroups]);
  // What agents left (finds, to-dos) and suppliers with no way to reach
  // them, in the same Waiting (the Curate and Waiting plan, slice 4).
  const agentLists = useAgentLists();
  const driveBroken = useDriveBroken();
  const reach = useMemo(() => suppliersToReach(suppliers, entries.map(entry => ({
    supplierId: entry.linkedCustomerId || entry.vendorId || null,
    rejected: libraryEntryRejected(entry) || entry.status === 'pass',
  }))), [suppliers, entries]);
  const waitingOthers = agentLists.groups.length + agentLists.todos.length + reach.length + (driveBroken ? 1 : 0)
    + (waitingIntake?.shares.length ?? 0) + (waitingIntake?.imports.length ?? 0);
  const rejectedEntries = useMemo(() => scopedEntries.filter(libraryEntryRejected), [scopedEntries]);
  const isChosen = React.useCallback((entry: TeaCompassEntry) => libraryEntryChosen(entry, purchases.stateFor({ entryId: entry.id, productId: entry.draftProductId, chosen: entry.decision === 'selected' }).status), [purchases]);

  const journeyMap = useMemo(() => new Map(journeys.map((journey) => [journey.id, journey])), [journeys]);
  const visitMap = useMemo(() => new Map(visits.map((visit) => [visit.id, visit])), [visits]);
  const contextText = React.useCallback((entry: TeaCompassEntry) => {
    const journey = entry.journeyId ? journeyMap.get(entry.journeyId) : undefined;
    const visit = entry.visitId ? visitMap.get(entry.visitId) : undefined;
    return [journey?.name, journey?.season, journey?.year, visit?.place, visit?.vendor_name, visit?.notes].filter(Boolean).join(' ');
  }, [journeyMap, visitMap]);

  // Reusable sort applied within each supplier section.
  const sortEntries = React.useCallback((list: TeaCompassEntry[]): TeaCompassEntry[] => {
    const arr = [...list];
    const byDateDesc = (a: TeaCompassEntry, b: TeaCompassEntry) =>
      new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    switch (browseSort) {
      case 'score':
        return arr.sort((a, b) => scoreOf(b) - scoreOf(a) || byDateDesc(a, b));
      case 'price':
        return arr.sort((a, b) => pricePerGram(a, rates) - pricePerGram(b, rates) || byDateDesc(a, b));
      case 'name':
        return arr.sort((a, b) => (a.givenName || a.name || '￿').localeCompare(b.givenName || b.name || '￿'));
      default:
        return arr.sort(byDateDesc);
    }
  }, [browseSort, rates]);

  const [internalSearchQuery, setInternalSearchQuery] = useState('');
  // When an external query is provided (from the tab-level search bar), use it; otherwise use internal
  const searchQuery = externalSearchQuery !== undefined ? externalSearchQuery : internalSearchQuery;

  const fuseInstance = useMemo(() => new Fuse(resolvedEntries, {
    keys: [
      { name: 'name', weight: 2 },
      { name: 'givenName', weight: 2 },
      { name: 'chineseName', weight: 1.5 },
      { name: 'vendorName', weight: 1 },
      { name: 'journeyId', weight: 1 },
      { name: 'visitId', weight: 1 },
      { name: 'originRegion', weight: 1 },
      { name: 'type', weight: 1 },
      { name: 'notes', weight: 0.5 },
    ],
    threshold: 0.35,
    includeScore: true,
  }), [resolvedEntries]);

  const searchResults = useMemo(() => {
    if (!searchQuery.trim()) return null;
    // "V1T12" finds that one tea, "V1" all of that vendor's teas.
    const code = parseShortCode(searchQuery);
    if (code) {
      const coded = entries.filter(entry => matchesShortCode(code, entryVendorCode(entry), entry.vendorTeaNumber, entry.category)
        || matchesShortCode(code, supplierShortCodes.get(entry.linkedCustomerId || entry.vendorId || ''), entry.vendorTeaNumber, entry.category));
      if (coded.length) return new Set(coded.map(entry => entry.id));
    }
    const query = searchQuery.trim().toLowerCase();
    const ids = new Set(fuseInstance.search(searchQuery.trim()).map((r) => r.item.id));
    entries.forEach((entry) => { if (contextText(entry).toLowerCase().includes(query)) ids.add(entry.id); });
    return ids;
  }, [searchQuery, fuseInstance, entries, contextText, entryVendorCode, supplierShortCodes]);

  // ─── Counts (for filter pills) ────────────────────────────────────────────

  const counts = useMemo(() => {
    const toTasteCount = visibleScopeEntries.filter(entryNeedsTasting).length;

    return {
      all:   visibleScopeEntries.length,
      to_taste: toTasteCount,
      selected: visibleScopeEntries.filter(isChosen).length,
      waiting: waitingIds.size + waitingStockOnly + waitingOthers,
    };
  }, [visibleScopeEntries, isChosen, waitingIds, waitingStockOnly, waitingOthers]);

  // Tasted teas still waiting for a verdict, the batch-review working set.
  const untriaged = useMemo(() => visibleScopeEntries.filter(isUntriaged), [visibleScopeEntries]);
  // The View icon turns gold when the list is not the plain default.
  const viewChanged = browseSort !== 'recent' || showRejected || showTransferred || activeLibraryFilterCount(libraryFilters) > 0;

  // Entries with no deliberate field fragment, safe to bulk-delete.
  const emptyEntries = useMemo(() =>
    entries.filter((e) => !entryHasDeliberateInput(e)),
    [entries]
  );

  const handleCleanup = () => {
    if (!window.confirm(`Delete ${emptyEntries.length} entries with no name, notes, or tasting data?`)) return;
    emptyEntries.forEach((e) => removeEntry(e.id));
    setCleanupDismissed(true);
  };

  const filterOptions: { value: BrowseFilter; label: string; count: number }[] = [
    { value: 'all',   label: 'All',   count: counts.all },
    { value: 'to_taste', label: 'To taste', count: counts.to_taste },
    { value: 'selected', label: 'Chosen', count: counts.selected },
    { value: 'waiting', label: 'Waiting', count: counts.waiting },
  ];

  // ─── Render helpers ───────────────────────────────────────────────────────

  // One tea's Library card, the same wherever the Library draws it; Waiting adds a guide line.
  const libraryCard = (entry: TeaCompassEntry, tasteQueueActive?: boolean, guide?: TeaCardGuideStep) => (
              <BrowseCard
                entry={entry}
                stockProductId={sharedStockRecordId(entry, inventoryProducts)}
                onEdit={onEditEntry}
                onOpenTasting={setActiveTastingId}
                tasteQueueActive={tasteQueueActive}
                onSelect={onSelectEntry}
                onOpenDetail={onOpenDetail}
                sampleBatch={entry.sampleSetId ? sampleSetNames.get(entry.sampleSetId) : undefined}
                onOpenSampleBatch={openSampleBatch}
                pricePreference={pricePreference}
                rates={rates}
                purchaseStatusUnknown={purchases.isError ? 'Purchase status unavailable' : purchases.isLoading ? 'Checking orders…' : undefined}
                purchaseState={purchases.stateFor({ entryId: entry.id, productId: entry.draftProductId, chosen: entry.decision === 'selected' })}
                isSelected={selectedEntryId === entry.id}
                onAcquire={onAcquireEntry}
                shortCode={teaShortCode(entryVendorCode(entry), entry.vendorTeaNumber, entry.category)}
                guide={guide}
              />
  );

const renderEntries = (list: TeaCompassEntry[], opts?: {
    dimPassed?: boolean;
    dimTasted?: boolean;
    tasteQueueActive?: boolean;
  }) => (
    <div className="library-card-layout">
      <div className="library-card-grid">
      <AnimatePresence initial={false}>
        {list.map((entry) => {
          const dim = (opts?.dimPassed && entry.status === 'pass') ||
                      (opts?.dimTasted && entryHasBeenTasted(entry));
          return (
            <motion.div
              key={entry.id}
              initial={prefersReducedMotion ? false : { opacity: 0, height: 0 }}
              animate={{ opacity: dim ? 0.55 : 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: prefersReducedMotion ? 0 : 0.18 }}
            >
              {libraryCard(entry, opts?.tasteQueueActive)}
            </motion.div>
          );
        })}
      </AnimatePresence>
      </div>
    </div>
  );

  // Supplier sections stay stable as the selected sort changes inside each group.
  const renderSuppliers = (result: TeaCompassEntry[]) => {
    // Waiting is only true once Stock has been read: never "nothing is
    // waiting" while it is still loading or when the read failed.
    if (!showRejected && browseFilter === 'waiting' && possessionLoading) {
      return <p role="status" className="py-8 text-center text-ui-12 text-tea-text-sec" data-testid="library-waiting-loading">Reading Stock…</p>;
    }
    if (!showRejected && browseFilter === 'waiting' && possessionError) {
      return <LoadFailed className="justify-center py-8" sentence="Stock could not be read, so Waiting can't say what needs you." onRetry={() => { setPossessionError(false); setPossessionLoading(true); setPossessionRetry(n => n + 1); }} />;
    }
    // The Waiting tab keeps one tree even when it empties, so a to-do just
    // ticked keeps its row and Undo while the list refreshes behind it.
    const waitingOpen = !showRejected && !showTransferred && browseFilter === 'waiting' && !searchQuery.trim();
    if (result.length === 0 && !waitingOpen) {
      const message = showRejected ? 'No rejected teas match this view.' : browseFilter === 'selected' ? 'Nothing chosen yet.'
        : browseFilter === 'to_taste' ? 'No teas waiting to be tasted.'
        : browseFilter === 'waiting' ? 'Nothing is waiting on you.'
        : showTransferred ? 'No transferred records match this view.' : redesign ? 'No teas match this view.' : 'No active encounters match this view.';
      return <p className="py-8 text-center text-ui-12 text-tea-text-sec">{message}</p>;
    }
    if (!showRejected && browseFilter === 'waiting') {
      // Under the step each tea needs, in the path's order, one line a tea.
      return <LibraryWaiting groups={waitingGroups} entries={resolvedEntries} matches={new Set(result.map(entry => entry.id))}
        searching={!!searchQuery.trim() || showTransferred} agentLists={agentLists} reach={reach} driveBroken={driveBroken}
        waitingOthers={waitingOthers} intake={waitingIntake} sortEntries={sortEntries} onOpenTodoTea={onOpenDetail ?? onSelectEntry ?? onEditEntry}
        contextFor={entry => {
          const stockProductId = sharedStockRecordId(entry, inventoryProducts);
          return { supplier: entry.vendorName, shortCode: teaShortCode(entryVendorCode(entry), entry.vendorTeaNumber, entry.category),
            stockProductId, stockCost: stockProductId ? waitingProducts.find(product => product.id === stockProductId)?.costAmount ?? null : undefined };
        }}
        handlers={{ onOpen: entry => (onOpenDetail ?? onSelectEntry ?? onEditEntry)(entry.id), onTaste: setActiveTastingId }}
        extraGroup={runningLow && lowEntries.length ? {
          id: 'low', title: runningLow.title, after: 'stock', entries: lowEntries,
          fact: entry => {
            const productId = sharedStockRecordId(entry, inventoryProducts);
            const grams = productId ? waitingProducts.find(product => product.id === productId)?.stockGrams : undefined;
            return grams == null ? 'Running low' : `${grams.toLocaleString('en-US')} g left`;
          },
          action: entry => onAcquireEntry ? <Button variant="secondary" size="sm" type="button" className="tap-target" onClick={() => onAcquireEntry(entry.id)}>Reorder</Button> : null,
          act: entry => onAcquireEntry ? { word: 'Reorder', run: () => onAcquireEntry(entry.id) } : null,
        } : undefined}
        renderCard={(entry, guide) => libraryCard(entry, false, guide)}
        nextOrder={nextOrder}
        supplierFace={id => ({ photo: supplierPhotos.get(id), code: supplierCodes.get(id) })} />;
    }
    const groups = librarySupplierGroups(sortEntries(result));
    const supplierId = (group: (typeof groups)[number]) => group.entries[0].linkedCustomerId || group.entries[0].vendorId || null;
    return (
      <div className="library-supplier-groups">
        {groups.map((group, index) => {
          const collapsed = !searchQuery.trim() && collapsedSuppliers.has(group.key);
          const contentId = `supplier-${encodeURIComponent(group.key || 'unknown')}`;
          return (
            <section key={group.key} aria-label={group.label} className="library-supplier-group" data-tone={index % 2}>
              <SupplierLine
                className="library-supplier-header"
                name={group.label}
                code={supplierId(group) ? supplierCodes.get(supplierId(group)!) : null}
                photo={supplierId(group) ? supplierPhotos.get(supplierId(group)!) : undefined}
                href={supplierId(group) ? `/admin/vendors/${encodeURIComponent(supplierId(group)!)}` : null}
                controls={contentId}
                expanded={!collapsed}
                onToggle={() => setCollapsedSuppliers(current => {
                  const next = new Set(current);
                  if (next.has(group.key)) next.delete(group.key); else next.add(group.key);
                  return next;
                })}
                // A supplier with a page is edited there; one without keeps the pencil.
                actions={group.key && !supplierId(group) ? <LibrarySupplierActions supplierId={null} supplierName={group.label} /> : null}
              />
              <div id={contentId} className="library-supplier-content" hidden={collapsed}>
                {renderEntries(group.entries, { tasteQueueActive: !showRejected && browseFilter === 'to_taste' })}
              </div>
            </section>
          );
        })}
      </div>
    );
  };

  // ─── Photos layout, grid of capture photos (bag shots) ──────────────────

  const renderPhotos = (result: TeaCompassEntry[]) => {
    if (result.length === 0) {
      return (
        <div className="py-10 text-center">
          <p className="text-ui-16 text-tea-text-dim font-serif">Nothing here yet.</p>
        </div>
      );
    }
    return (
      <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-2.5">
        {sortEntries(result).map((entry) => (
          <PhotoTile
            key={entry.id}
            entry={entry}
            onOpen={(id) => (onOpenDetail ?? onSelectEntry ?? onEditEntry)(id)}
            isSelected={selectedEntryId === entry.id}
          />
        ))}
      </div>
    );
  };

  // ─── Apply search + filter ────────────────────────────────────────────────

  const baseEntries = useMemo(() => {
    let result = showRejected ? rejectedEntries : listScopeEntries;
    if (searchResults !== null) result = result.filter((e) => searchResults.has(e.id));
    const f = libraryFilters;
    result = result.filter((e) => {
      if (!showRejected && f.decision && (f.decision === 'none' ? (redesign?.pair ? e.decision === 'selected' || e.decision === 'passed_on' : e.decision != null) : e.decision !== f.decision)) return false;
      if (f.verdict && (e.verdict ?? e.sampleVerdict) !== f.verdict) return false;
      if (f.possession) {
        if (possessionLoading || possessionError) return false;
        const purpose = entryPossession.get(e.id);
        if (f.possession === 'none' && purpose != null) return false;
        if (f.possession !== 'none' && purpose !== f.possession) return false;
      }
      if (f.journey && e.journeyId !== f.journey) return false;
      if (f.vendor && !`${e.vendorName ?? ''} ${e.vendorId ?? ''}`.toLowerCase().includes(f.vendor.toLowerCase())) return false;
      if (f.place && e.visitId !== f.place) return false;
      if (f.date) {
        const created = new Date(e.createdAt);
        const now = new Date();
        const days = (now.getTime() - created.getTime()) / 86_400_000;
        if (f.date === 'today' && created.toDateString() !== now.toDateString()) return false;
        if (f.date === '7_days' && days > 7) return false;
        if (f.date === '30_days' && days > 30) return false;
        if (f.date === 'this_year' && created.getFullYear() !== now.getFullYear()) return false;
      }
      if (f.category && e.category !== f.category) return false;
      if (f.type && !`${e.type ?? ''} ${e.teawareCategory ?? ''}`.toLowerCase().includes(f.type.toLowerCase())) return false;
      if (f.origin && !(e.originRegion ?? '').toLowerCase().includes(f.origin.toLowerCase())) return false;
      if (f.year && String(e.year ?? '') !== f.year) return false;
      if (f.price && (f.price === 'known' ? e.priceAmount == null : e.priceAmount != null)) return false;
      if (f.sampleState) {
        if (e.sampleState !== f.sampleState) return false;
      }
      if (f.photos && (f.photos === 'with' ? !e.photos.some(Boolean) : e.photos.some(Boolean))) return false;
      if (f.missing) {
        const missing = f.missing === 'name' ? !e.name.trim()
          : f.missing === 'price' ? e.priceAmount == null
          : f.missing === 'type' ? !e.type && !e.teawareCategory
          : f.missing === 'origin' ? !e.originRegion?.trim()
          : !e.notes.trim();
        if (!missing) return false;
      }
      return true;
    });
    return result;
  }, [listScopeEntries, rejectedEntries, showRejected, searchResults, libraryFilters, entryPossession, possessionLoading, possessionError]);

  const filteredForView = useMemo(() => {
    if (showRejected) return baseEntries;
    switch (browseFilter) {
      case 'to_taste':
        return baseEntries.filter(entryNeedsTasting);
      case 'selected':
        return baseEntries.filter(isChosen);
      case 'waiting':
        return baseEntries.filter(entry => waitingIds.has(entry.id) || !!nextOrder?.onTheWay.some(item => item.id === entry.id));
      default:
        return baseEntries;
    }
  }, [baseEntries, browseFilter, showRejected, isChosen, waitingIds, nextOrder]);

  // What "Review tasted teas" sorts: the whole Library, or the teas the search and filters show.
  const reviewEntries = useMemo(() => reviewInView ? baseEntries.filter(isUntriaged) : untriaged, [reviewInView, baseEntries, untriaged]);

  // The teas in view, in the order shown, kept from when the tasting opened so
  // a tea that leaves To taste on save keeps its place in "Tea 2 of 5".
  const tastingRun = React.useRef<string[] | null>(null);
  if (!(sequenceInView || redesign) || !activeTastingId) tastingRun.current = null;
  else if (!tastingRun.current?.includes(activeTastingId)) {
    const shown = !showRejected && browseFilter === 'waiting'
      ? (waitingGroups.find(group => group.entries.some(entry => entry.id === activeTastingId))?.entries ?? []).filter(entry => filteredForView.some(item => item.id === entry.id))
      : librarySupplierGroups(sortEntries(filteredForView)).flatMap(group => group.entries);
    tastingRun.current = shown.some(entry => entry.id === activeTastingId) ? shown.map(entry => entry.id) : null;
  }
  const run = tastingRun.current;
  const tastingSequence = run && activeTastingId && run.length > 1 ? {
    index: run.indexOf(activeTastingId),
    count: run.length,
    // history: refine (the same tasting step, now on another tea)
    onSelect: (index: number) => { const id = run[index]; if (id) { if (tastingStep) tastingStep.onChange(id, 'move'); else if (addressTaste) setTasteParam(id, { refine: true }); else setOwnTastingId(id); } },
  } : undefined;

  // ─── Empty state ──────────────────────────────────────────────────────────

  // With nothing to list yet the phone still keeps its + (Bring in and the
  // unfinished imports live behind it).
  const addOnly = onBringIn ? <ListControls className="justify-end" onAdd={onBringIn} addLabel="Add to Library">{null}</ListControls> : null;

  if (entries.length === 0 && hydrationStatus === 'loading') {
    return (<>{addOnly}
      <div role="status" aria-label="Loading Library" className="space-y-2 py-3">
        {[0, 1, 2].map((item) => <div key={item} className="h-24 animate-pulse rounded-md border border-tea-border bg-tea-surface" />)}
      </div></>
    );
  }

  if (entries.length === 0 && hydrationStatus === 'error') {
    return (<>{addOnly}
      <div role="alert" className="flex flex-col items-center justify-center py-16 text-center">
        <h3 className="text-ui-16 font-serif text-tea-text">Library could not refresh</h3>
        <p className="mt-2 max-w-[32rem] text-ui-12 text-tea-text-sec">Your local Library is empty. Check the connection and try again before assuming there are no saved encounters.</p>
        <button type="button" onClick={() => void hydrateCompassEntries(activeAccountId ?? undefined)} className="tap-target mt-4 min-h-tap text-ui-12 text-tea-gold hover:text-tea-gold-lt" aria-label="Retry Library sync">Retry</button>
      </div></>
    );
  }

  // A shop with no Library cards yet still sees what waits on it (a share,
  // an import, a Stock tea), so the empty page shows only when nothing does.
  if (entries.length === 0 && waitingOthers === 0 && waitingStockOnly === 0) {
    return (<>{addOnly}
      <div className="flex flex-col items-center justify-center py-20 animate-[fadeIn_0.4s_ease-out]">
        <div className="w-20 h-20 rounded-full bg-tea-gold/8 flex items-center justify-center mb-5 shadow-[0_0_30px_var(--tea-accent-sub)]">
          <CompassIcon className="w-9 h-9 text-tea-gold/30" />
        </div>
        <h3 className="font-serif text-ui-16 text-tea-text mb-1.5 tracking-wide">No tea encounters yet</h3>
        <p className="text-ui-12 text-tea-text-sec text-center max-w-[240px] leading-relaxed mb-8 font-serif">
          Every tea has a story. Start capturing the ones you taste, want, and buy.
        </p>
        <button
          onClick={onNewCapture}
          className="btn-primary btn-primary-lg tap-target"
        >
          Begin
        </button>
      </div></>
    );
  }

  // ─── Render ───────────────────────────────────────────────────────────────

  return (
    <div ref={workspaceRef} className="library-workspace space-y-2 animate-[fadeIn_0.3s_ease-out]">
      {import.meta.env.DEV && import.meta.env.VITE_LIBRARY_LOCAL_PREVIEW === '1' && <p role="status" className="text-ui-12 text-tea-gold">Local test copy · Changes stay here</p>}
      {/* Search, hidden when parent provides externalSearchQuery */}
      {externalSearchQuery === undefined && (
        <div className="relative">
          <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-tea-text-dim pointer-events-none" />
          <input
            type="text"
            value={internalSearchQuery}
            onChange={(e) => setInternalSearchQuery(e.target.value)}
            placeholder="Search by name, region, vendor…"
            className="w-full min-h-tap bg-tea-surface text-tea-text text-ui-16 rounded-md border border-tea-border pl-9 pr-10 py-2
                       outline-none placeholder:text-tea-text-sec/70 focus:ring-1 focus:ring-tea-gold/40"
          />
          {internalSearchQuery && (
            <button
              type="button"
              onClick={() => setInternalSearchQuery('')}
              className="tap-target absolute right-2.5 top-1/2 -translate-y-1/2 text-tea-text-sec hover:text-tea-text transition-colors"
              aria-label="Clear Library search"
            >
              <X size={13} />
            </button>
          )}
        </div>
      )}

      {/* One row of controls (Adrian, 2026-11-29: four rows before a tea was
          too many). The four tabs on the left; on the phone, search, view and
          Bring in as three icons on the right. Search opens in place of the
          tabs. Rejected, Transferred, sort, layout, price currency and the
          long filter list all live in the one View sheet. */}
      <ListControls
        testId="library-controls"
        className="library-controls"
        search={onSearchChange ? { value: externalSearchQuery ?? '', onChange: onSearchChange, label: 'Search Library' } : undefined}
        onView={() => setSortSheetOpen(true)}
        viewChanged={viewChanged}
        onAdd={onBringIn}
        addLabel="Add to Library"
      >
        <div className="library-segments">
        {filterOptions.map((opt) => (
          <button
            key={opt.value}
            type="button"
            onClick={() => setShowStep(opt.value === 'all' ? null : opt.value)}
            aria-pressed={!showRejected && browseFilter === opt.value}
            aria-label={`${opt.label} ${opt.count}`}
            className="tap-target library-segment"
          >
            {/* No numbers on the tabs (Adrian, 2026-11-27: "just a little
                dot"). Waiting shows a dot when something waits; the count
                stays in the name a screen reader hears. */}
            <span>{opt.label}</span>
            <span className="sr-only"> {opt.count}</span>
            {opt.value === 'waiting' && opt.count > 0 && <span aria-hidden="true" data-testid="library-waiting-dot" className="library-segment-dot" />}
          </button>
        ))}
        </div>
      </ListControls>
      {(showRejected || showTransferred) && (
        <div className="flex min-h-tap flex-wrap items-center gap-x-3 border-y border-tea-border py-1.5">
          <span className="text-ui-12 text-tea-text-dim">Showing</span>
          {showRejected && <button type="button" className="tap-target inline-flex min-h-tap items-center gap-1.5 text-ui-12 text-tea-text-sec hover:text-tea-text"
            onClick={() => setShowStep(null)} aria-label="Stop showing rejected teas">
            <span>Rejected</span><X size={12} aria-hidden="true" />
          </button>}
          {showTransferred && <button type="button" className="tap-target inline-flex min-h-tap items-center gap-1.5 text-ui-12 text-tea-text-sec hover:text-tea-text"
            onClick={() => setShowTransferred(false)} aria-label="Stop showing transferred teas">
            <span>Transferred</span><X size={12} aria-hidden="true" />
          </button>}
        </div>
      )}


      <ActiveFilterSummary
        filters={libraryFilters}
        onClear={() => setLibraryFilters({})}
        onRemove={(key) => setLibraryFilters({ ...libraryFilters, [key]: undefined })}
        valueLabels={{
          journey: libraryFilters.journey ? journeyMap.get(libraryFilters.journey)?.name ?? undefined : undefined,
          place: libraryFilters.place ? visitMap.get(libraryFilters.place)?.place ?? undefined : undefined,
        }}
      />
      {hydrationStatus === 'error' && (
        <div role="alert" className="flex min-h-tap flex-wrap items-center justify-between gap-3 border-y border-tea-border py-2 text-ui-12 text-tea-text-sec">
          <span>{entries.length ? 'Showing local Library data. The server copy could not refresh.' : 'Library could not refresh. No server entries are available.'}</span>
          <button
            type="button"
            className="tap-target min-h-tap text-tea-gold hover:text-tea-gold-lt"
            aria-label="Retry Library sync"
            onClick={() => void hydrateCompassEntries(activeAccountId ?? undefined)}
          >
            Retry
          </button>
        </div>
      )}
      {(contextErrors.journeys || contextErrors.visits) && (
        <div role="status" className="flex min-h-tap items-center justify-between gap-3 rounded-md border border-tea-border bg-tea-surface px-3 text-ui-12 text-tea-text-sec">
          <span>{[contextErrors.journeys && 'journeys', contextErrors.visits && 'visits'].filter(Boolean).join(' and ')} unavailable</span>
          <button type="button" className="tap-target min-h-tap text-tea-gold hover:text-tea-gold-lt" onClick={() => setContextRetry((value) => value + 1)}>Retry</button>
        </div>
      )}
      {possessionError && libraryFilters.possession && (
        <div role="alert" className="flex min-h-tap items-center justify-between gap-3 rounded-md border border-tea-border bg-tea-surface px-3 text-ui-12 text-tea-text-sec">
          <span>Inventory unavailable. Possession results are hidden to avoid misclassifying entries.</span>
          <button type="button" className="tap-target min-h-tap text-tea-gold hover:text-tea-gold-lt" onClick={() => setPossessionRetry((value) => value + 1)}>Retry</button>
        </div>
      )}
      {possessionLoading && libraryFilters.possession && (
        <div role="status" className="min-h-tap rounded-md border border-tea-border bg-tea-surface px-3 py-3 text-ui-12 text-tea-text-sec">Loading Inventory possession…</div>
      )}

      {/* Cleanup banner, shown when empty test entries exist */}
      <AnimatePresence>
        {!cleanupDismissed && emptyEntries.length >= 3 && (
          <motion.div
            initial={prefersReducedMotion ? false : { opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: prefersReducedMotion ? 0 : 0.2 }}
            className="overflow-hidden"
          >
            <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-tea-surface text-ui-12">
              <Trash2 size={12} className="text-tea-text-dim shrink-0" />
              <span className="flex-1 text-tea-text-sec">
                {emptyEntries.length} entries have no name, notes, or tasting data
              </span>
              <button
                type="button"
                onClick={handleCleanup}
                className="tap-target min-h-tap text-tea-error hover:text-tea-error font-medium transition-colors shrink-0"
              >
                Clean up
              </button>
              <button
                type="button"
                onClick={() => setCleanupDismissed(true)}
                className="tap-target flex min-h-tap min-w-tap shrink-0 items-center justify-center text-tea-text-sec hover:text-tea-text transition-colors ml-1"
                aria-label="Dismiss cleanup"
              >
                <X size={12} />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Search empty state */}
      {searchQuery && filteredForView.length === 0 && (
        <div className="py-10 text-center">
          <p className="text-ui-12 text-tea-text-dim">Nothing matched, try different words.</p>
        </div>
      )}

      {/* View */}
      {!searchQuery || filteredForView.length > 0 ? (
        browseLayout === 'photos' ? renderPhotos(filteredForView) : (
          renderSuppliers(filteredForView)
        )
      ) : null}

      {/* The one View sheet: sort, what shows, price currency, the long
          filter list and sample batches. */}
      <BottomSheet
        open={sortSheetOpen}
        onOpenChange={setSortSheetOpen}
        title="View"
      >
        <div className="flex flex-col gap-4 px-1 pb-4">
          <div>
            <h3 className="mb-2 text-ui-12 text-tea-text-dim">Sort</h3>
            <div className="flex flex-wrap gap-2">
              {(Object.keys(SORT_LABELS) as BrowseSort[]).map((value) => (
                <button key={value} type="button" aria-pressed={browseSort === value} className={sheetChip(browseSort === value)}
                  onClick={() => { setBrowseSort(value); setSortSheetOpen(false); }}>{SORT_LABELS[value]}</button>
              ))}
            </div>
          </div>
          <div>
            <h3 className="mb-2 text-ui-12 text-tea-text-dim">Show</h3>
            <div className="flex flex-wrap gap-2">
              <button type="button" aria-pressed={browseLayout === 'photos'} className={sheetChip(browseLayout === 'photos')} onClick={() => { setBrowseLayout('photos'); setSortSheetOpen(false); }}>Photos</button>
              <button type="button" aria-pressed={browseLayout !== 'photos'} className={sheetChip(browseLayout !== 'photos')} onClick={() => { setBrowseLayout('list'); setSortSheetOpen(false); }}>List</button>
              <button type="button" aria-pressed={showRejected} aria-label={`Rejected ${rejectedEntries.length}`} className={sheetChip(showRejected)} onClick={() => { setShowStep(showRejected ? null : 'rejected'); setSortSheetOpen(false); }}>Rejected</button>
              <button type="button" aria-pressed={showTransferred} className={sheetChip(showTransferred)} onClick={() => { setShowTransferred(value => !value); setSortSheetOpen(false); }}>Transferred</button>
            </div>
          </div>
          <div className="flex flex-col border-t border-tea-border">
            <LibraryCurrencyPicker row preference={pricePreference} onChange={onDisplayPreferenceChange ?? setLocalPreference} />
            <SheetRow label="More filters" value={activeLibraryFilterCount(libraryFilters) ? `${activeLibraryFilterCount(libraryFilters)} on` : undefined}
              onSelect={() => { setSortSheetOpen(false); setFilterSheetOpen(true); }} />
            {reviewEntries.length >= 2 && !redesign?.sortIntoWaiting && <SheetRow label={`Review ${reviewEntries.length} tasted teas`} onSelect={() => { setSortSheetOpen(false); setReviewOpen(true); }} />}
            {!redesign?.oneDoor && <SheetRow label="Sample batches" onSelect={() => { setSortSheetOpen(false); navigate('/admin/compass?tab=library&sampleOrder=manage'); }} />}
          </div>
        </div>
      </BottomSheet>

      <LibraryFilterSheet
        open={filterSheetOpen}
        filters={libraryFilters}
        onOpenChange={setFilterSheetOpen}
        onApply={setLibraryFilters}
        contextOptions={{
          journey: journeys.map((journey) => ({ value: journey.id, label: [journey.name, journey.season, journey.year].filter(Boolean).join(', ') })),
          vendor: Array.from(new Set([...entries.map((entry) => entry.vendorName), ...visits.map((visit) => visit.vendor_name)].filter((value): value is string => !!value))).map((value) => ({ value, label: value })),
          place: visits.map((visit) => ({ value: visit.id, label: [visit.place, visit.vendor_name].filter(Boolean).join(' · ') })),
        }}
      />

      {/* The active tasting survives a saved tea leaving the To taste filter. */}
      {activeTasting && <TastingSession key={activeTasting.id}
        item={{ id: activeTasting.id, name: activeTasting.name, type: activeTasting.type, image: activeTasting.photos?.[0], sourceType: 'compass', compassEntryId: activeTasting.id }}
        initialData={activeTasting.tasting ?? activeTasting.tastingHistory?.at(-1)?.data}
        onClose={() => setActiveTastingId(null)}
        sequence={tastingSequence}
        onAfterSave={(data, verdict, _wouldBuy, record) => saveCurateTasting(activeTasting.id, data, verdict, { record })}
        closeRequest={addressTaste ? tasteCloseAsk : undefined}
        endQuestion={redesign?.pair ? ({ wantToPurchase }) => {
          // One tap answers, then back to where he came from or on to the next tea.
          const leave = () => {
            const next = tastingSequence && tastingSequence.index < tastingSequence.count - 1 ? tastingSequence.index + 1 : -1;
            if (next >= 0) tastingSequence!.onSelect(next); else setActiveTastingId(null);
          };
          return <TastingEndQuestion look={redesign.pairLook} wantToPurchase={wantToPurchase} current={pairAnswerOf(activeTasting)} onNotYet={leave}
            onAnswer={async answer => { await saveCompassEntry(activeTasting.id, pairPatch(useTeaCompassStore.getState().getEntry(activeTasting.id) ?? activeTasting, answer)); leave(); }} />;
        } : undefined}
      />}
      {/* Batch tasting review, full-screen triage of untriaged tastings */}
      {reviewOpen && (
        <SessionReview
          entries={reviewEntries}
          onClose={() => setReviewOpen(false)}
        />
      )}
    </div>
  );
};
