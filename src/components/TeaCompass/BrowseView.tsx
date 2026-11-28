import { CapturePhotoImage } from '../curate/CapturePhotoImage';
import React, { useCallback, useMemo, useState } from 'react';
import { Search, X, Trash2, ListChecks, SlidersHorizontal, ArrowDownWideNarrow, ChevronDown } from 'lucide-react';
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
import { rateToUsd } from '../../lib/currency';
import { useLibraryPurchases } from '../../lib/libraryPurchaseState';
import { readLibraryPricePreference, libraryEntryTransferred, type LibraryPricePreference } from './libraryPriceDisplay';
import { CompassIcon } from './CompassIcon';
import { BottomSheet, SheetOption } from '../shared/BottomSheet';
import { isUntriaged, entryDisplayTitle, entryIsSample, entryHasBeenTasted, entryNeedsTasting } from './types';
import type { TeaCompassEntry, BrowseFilter, BrowseSort } from './types';
import { LibraryFilterSheet } from './LibraryFilterSheet';
import { libraryWaiting } from '../curate/libraryWaiting';
import { StockOnlyWaitingRow } from '../curate/StockOnlyWaitingRow';
import { useAgentLists } from '../curate/AgentInbox';
import { useDriveBroken, WaitingAgentFailed, WaitingDrive, WaitingFinds, WaitingScrollToGroup, WaitingSuppliers, WaitingTodos } from '../curate/WaitingFromOthers';
import { suppliersToReach } from '../../../shared/needsYou/suppliersToReach';
import { matchesShortCode, parseShortCode, teaShortCode } from '../../lib/shortCodes';
import { useWisdomEntryIds } from '../curate/useWisdomEntryIds';
import { mapAdminProduct } from '../../admin/productAdapter';
import { ActiveFilterSummary, activeLibraryFilterCount } from './ActiveFilterSummary';
import { api } from '../../lib/api';
import type { CurateJourney, CurateVisit } from './types';
import { useAppStore } from '../../lib/store';
import { buildEntryPossessionMap } from './libraryPossession';
import { hydrateCompassEntries } from '../../lib/teaCompassSync';
import { Link, useNavigate } from 'react-router-dom';
import { useStepParam } from '../../hooks/useStepParam';
import { LoadFailed } from '../shared/LoadFailed';
import { VendorFace } from '../vendors/VendorFace';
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
  /**
   * Desktop: when true, cards lay out as a responsive multi-column grid that
   * fills the full width instead of a single stacked column. Used in Library
   * before an entry is selected, so the list fills the pane rather than
   * cramming into a narrow rail beside an empty detail panel.
   */
  gridMode?: boolean;
}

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

export const BrowseView: React.FC<BrowseViewProps> = ({ onEditEntry, onNewCapture, externalSearchQuery, onSelectEntry, selectedEntryId, gridMode, onAcquireEntry, onOpenDetail, displayPreference }) => {
  const { data: rates = [] } = useRates();
  const purchases = useLibraryPurchases();
  const { data: suppliers = [] } = useCustomers();
  // Which Library tab is showing lives in the address (?show=), so Waiting can
  // be linked to and browser back leaves it (CLAUDE.md, "Back and forward").
  const [showStep, setShowStep] = useStepParam('show', 'all');
  const showRejected = showStep === 'rejected';
  const browseFilter: BrowseFilter = (['all', 'to_taste', 'selected', 'waiting'] as string[]).includes(showStep) ? showStep as BrowseFilter : 'all';
  const [activeTastingId, setActiveTastingId] = useState<string | null>(null);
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
    api.curateContext.listJourneys()
      .then((data) => { if (current()) setJourneys(data.journeys); })
      .catch(() => { if (current()) setContextErrors((errors) => ({ ...errors, journeys: true })); });
    api.curateContext.listVisits()
      .then((data) => { if (current()) setVisits(data.visits); })
      .catch(() => { if (current()) setContextErrors((errors) => ({ ...errors, visits: true })); });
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
  const supplierCodes = useMemo(() => new Map(suppliers.filter(supplier => supplier.vendorCode).map(supplier => [supplier.id, supplier.vendorCode!])), [suppliers]);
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
  const waitingIds = useMemo(() => new Set(waitingGroups.flatMap(group => group.entries.map(entry => entry.id))), [waitingGroups]);
  const waitingStockOnly = useMemo(() => waitingGroups.reduce((sum, group) => sum + group.stockOnly.length, 0), [waitingGroups]);
  // What agents left (finds, to-dos) and suppliers with no way to reach
  // them, in the same Waiting (the Curate and Waiting plan, slice 4).
  const agentLists = useAgentLists();
  const driveBroken = useDriveBroken();
  const reach = useMemo(() => suppliersToReach(suppliers, entries.map(entry => ({
    supplierId: entry.linkedCustomerId || entry.vendorId || null,
    rejected: libraryEntryRejected(entry) || entry.status === 'pass',
  }))), [suppliers, entries]);
  const waitingOthers = agentLists.groups.length + agentLists.todos.length + reach.length + (driveBroken ? 1 : 0);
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
      const coded = entries.filter(entry => matchesShortCode(code, entryVendorCode(entry), entry.vendorTeaNumber)
        || matchesShortCode(code, supplierShortCodes.get(entry.linkedCustomerId || entry.vendorId || ''), entry.vendorTeaNumber));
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
              <BrowseCard
                entry={entry}
                stockProductId={sharedStockRecordId(entry, inventoryProducts)}
                onEdit={onEditEntry}
                onOpenTasting={setActiveTastingId}
                tasteQueueActive={opts?.tasteQueueActive}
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
                shortCode={teaShortCode(entryVendorCode(entry), entry.vendorTeaNumber)}
              />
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
        : showTransferred ? 'No transferred records match this view.' : 'No active encounters match this view.';
      return <p className="py-8 text-center text-ui-12 text-tea-text-sec">{message}</p>;
    }
    if (!showRejected && browseFilter === 'waiting') {
      // Under the step each tea needs, in the path's order, not by supplier.
      const shown = new Set(result.map(entry => entry.id));
      // What someone left and housekeeping are not found by a tea search.
      const others = !searchQuery.trim() && !showTransferred;
      const teaGroup = (group: (typeof waitingGroups)[number], index: number) => {
        const list = sortEntries(group.entries.filter(entry => shown.has(entry.id)));
        // Stock teas with no Library card have nothing for a search to
        // match here, so they show only when nothing is being searched.
        const stockOnly = searchQuery.trim() || showTransferred ? [] : group.stockOnly;
        const total = list.length + stockOnly.length;
        if (total === 0) return null;
        return (
          <section key={group.id} aria-label={group.title} className="library-supplier-group" data-tone={index % 2} data-waiting-group={group.id} data-testid={`library-waiting-${group.id}`}>
            <div className="library-supplier-header">
              <span className="library-supplier-heading">
                <span className="library-supplier-name">{group.title}</span>
                <span className="library-supplier-count">{total} {total === 1 ? 'tea' : 'teas'}</span>
              </span>
            </div>
            <div className="library-supplier-content">
              {list.length > 0 && renderEntries(list)}
              {stockOnly.map(product => <StockOnlyWaitingRow key={product.id} product={product} />)}
            </div>
          </section>
        );
      };
      return (
        <div className="library-supplier-groups" data-testid="library-waiting">
          <WaitingScrollToGroup />
          {waitingOpen && result.length === 0 && waitingStockOnly === 0 && waitingOthers === 0 && !agentLists.failed && !agentLists.todosLoading
            && <p className="py-8 text-center text-ui-12 text-tea-text-sec">Nothing is waiting on you.</p>}
          {agentLists.failed && <WaitingAgentFailed onRetry={agentLists.retry} />}
          {waitingGroups.filter(group => group.id === 'arrival').map(teaGroup)}
          {others && <WaitingFinds groups={agentLists.groups} />}
          {others && !agentLists.todosLoading && <WaitingTodos todos={agentLists.todos} onOpenTea={onOpenDetail ?? onSelectEntry} />}
          {waitingGroups.filter(group => group.id !== 'arrival').map((group, index) => teaGroup(group, index + 1))}
          {others && <WaitingSuppliers suppliers={reach} />}
          {others && <WaitingDrive broken={driveBroken} />}
        </div>
      );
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
              <div className="library-supplier-header">
              {supplierId(group) ? (
                <Link to={`/admin/vendors/${encodeURIComponent(supplierId(group)!)}`} className="tap-target library-supplier-face shrink-0 rounded-full"
                  aria-label={`Open ${group.label}'s page`} title={`Open ${group.label}'s page`} data-testid="library-supplier-face">
                  <VendorFace name={group.label} photo={supplierPhotos.get(supplierId(group)!)} size={36} />
                </Link>
              ) : null}
              <button type="button" className="library-supplier-heading" aria-expanded={!collapsed} aria-controls={contentId}
                onClick={() => setCollapsedSuppliers(current => {
                  const next = new Set(current);
                  if (next.has(group.key)) next.delete(group.key); else next.add(group.key);
                  return next;
                })}>
                <span className="library-supplier-name">{group.label}</span>
                <span className="library-supplier-count">{supplierId(group) && supplierCodes.get(supplierId(group)!) ? <span className="text-ui-10" data-testid="library-supplier-code">{supplierCodes.get(supplierId(group)!)} · </span> : null}{group.entries.length} {group.entries.length === 1 ? 'tea' : 'teas'}</span>
              </button>
              {group.key && <LibrarySupplierActions supplierId={supplierId(group)} supplierName={group.label} />}
              </div>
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
    let result = showRejected ? rejectedEntries : visibleScopeEntries;
    if (searchResults !== null) result = result.filter((e) => searchResults.has(e.id));
    const f = libraryFilters;
    result = result.filter((e) => {
      if (!showRejected && f.decision && (f.decision === 'none' ? e.decision != null : e.decision !== f.decision)) return false;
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
  }, [visibleScopeEntries, rejectedEntries, showRejected, searchResults, libraryFilters, entryPossession, possessionLoading, possessionError]);

  const filteredForView = useMemo(() => {
    if (showRejected) return baseEntries;
    switch (browseFilter) {
      case 'to_taste':
        return baseEntries.filter(entryNeedsTasting);
      case 'selected':
        return baseEntries.filter(isChosen);
      case 'waiting':
        return baseEntries.filter(entry => waitingIds.has(entry.id));
      default:
        return baseEntries;
    }
  }, [baseEntries, browseFilter, showRejected, isChosen, waitingIds]);

  // ─── Empty state ──────────────────────────────────────────────────────────

  if (entries.length === 0 && hydrationStatus === 'loading') {
    return (
      <div role="status" aria-label="Loading Library" className="space-y-2 py-3">
        {[0, 1, 2].map((item) => <div key={item} className="h-24 animate-pulse rounded-md border border-tea-border bg-tea-surface" />)}
      </div>
    );
  }

  if (entries.length === 0 && hydrationStatus === 'error') {
    return (
      <div role="alert" className="flex flex-col items-center justify-center py-16 text-center">
        <h3 className="text-ui-16 font-serif text-tea-text">Library could not refresh</h3>
        <p className="mt-2 max-w-[32rem] text-ui-12 text-tea-text-sec">Your local Library is empty. Check the connection and try again before assuming there are no saved encounters.</p>
        <button type="button" onClick={() => void hydrateCompassEntries(activeAccountId ?? undefined)} className="tap-target mt-4 min-h-tap text-ui-12 text-tea-gold hover:text-tea-gold-lt" aria-label="Retry Library sync">Retry</button>
      </div>
    );
  }

  if (entries.length === 0) {
    return (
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
      </div>
    );
  }

  // ─── Render ───────────────────────────────────────────────────────────────

  return (
    <div className="library-workspace space-y-2 animate-[fadeIn_0.3s_ease-out]">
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

      {/* Controls, two groups, separated by a hairline:
            1. status filters (which subset of the library)
            2. view controls (how to view it: sort + photo grid)
          "New" was removed here, it duplicated the header "+ NEW" and the
          empty-pane "+ New Entry". Text-only labels per the chrome rule. */}
      <div data-testid="library-controls" className="library-controls">
        <div className="library-segments">
        {/* Group 1: status filters */}
        {filterOptions.map((opt) => (
          <button
            key={opt.value}
            type="button"
            onClick={() => setShowStep(opt.value === 'all' ? null : opt.value)}
            aria-pressed={!showRejected && browseFilter === opt.value}
            aria-label={`${opt.label} ${opt.count}`}
            className={`tap-target inline-flex min-h-tap items-center gap-2 rounded-md border px-3 py-2 text-ui-12 transition-colors ${
              !showRejected && browseFilter === opt.value
                ? 'border-tea-gold/30 bg-tea-accent-sub text-tea-text'
                : 'border-tea-border bg-tea-bg text-tea-text-sec hover:bg-tea-accent-sub hover:text-tea-text'
            }`}
          >
            {/* No numbers on the tabs (Adrian, 2026-11-27: "just a little
                dot"). Waiting shows a dot when something waits; the count
                stays in the name a screen reader hears. */}
            <span>{opt.label}</span>
            <span className="sr-only"> {opt.count}</span>
            {opt.value === 'waiting' && opt.count > 0 && <span aria-hidden="true" data-testid="library-waiting-dot" className="library-segment-dot" />}
          </button>
        ))}

        <button type="button" onClick={() => setShowStep(showRejected ? null : 'rejected')} aria-pressed={showRejected} aria-label={`Rejected ${rejectedEntries.length}`}
          className={`tap-target inline-flex min-h-tap items-center gap-2 rounded-md border px-3 py-2 text-ui-12 ${showRejected ? 'border-tea-gold bg-tea-accent-sub text-tea-text' : 'border-tea-border bg-tea-bg text-tea-text-sec'}`}>
          <span>Rejected</span><span className="sr-only"> {rejectedEntries.length}</span>
        </button>

        </div>
        <div className="library-tools">
        <button
          type="button"
          onClick={() => setFilterSheetOpen(true)}
          className={`tap-target inline-flex min-h-tap items-center rounded-md border px-3 text-ui-12 transition-colors ${activeLibraryFilterCount(libraryFilters) ? 'border-tea-gold bg-tea-accent-sub text-tea-text' : 'border-tea-border bg-tea-bg text-tea-text-sec hover:bg-tea-accent-sub'}`}
          aria-label={activeLibraryFilterCount(libraryFilters) ? `${activeLibraryFilterCount(libraryFilters)} filters` : 'Filters'}
        >
          <SlidersHorizontal size={14} aria-hidden="true" />
          {activeLibraryFilterCount(libraryFilters) ? `${activeLibraryFilterCount(libraryFilters)} filter${activeLibraryFilterCount(libraryFilters) === 1 ? '' : 's'}` : 'Filters'}
        </button>

        {/* Group 2: view controls */}
        {/* Sort, opens a sheet of the four orderings. Active when not the
            default recency sort, so the user can see they've reordered. */}
        <button
          type="button"
          onClick={() => setSortSheetOpen(true)}
          className={`tap-target inline-flex min-h-tap items-center gap-2 rounded-md border px-3 py-2 text-ui-12 transition-colors ${
            browseSort !== 'recent'
              ? 'border-tea-gold/30 bg-tea-accent-sub text-tea-text'
              : 'border-tea-border bg-tea-bg text-tea-text-sec hover:bg-tea-accent-sub hover:text-tea-text'
          }`}
          title="Sort within each supplier"
        >
          <ArrowDownWideNarrow size={14} aria-hidden="true" /><span>{browseSort === 'recent' ? 'Recent' : SORT_LABELS[browseSort]}</span><ChevronDown size={12} aria-hidden="true" />
        </button>
        {untriaged.length >= 2 && <button type="button" className="tap-target library-review-action text-ui-12 text-tea-text-sec" onClick={() => setReviewOpen(true)} aria-label={`Review ${untriaged.length} tasted teas`}>Review {untriaged.length}</button>}
        {!displayPreference && <LibraryCurrencyPicker preference={pricePreference} onChange={setLocalPreference} />}
        </div>
      </div>
      {showRejected && <p className="text-ui-12 text-tea-text-sec">Rejected teas stay here with their notes. Search to find one, then restore it.</p>}
      {showTransferred && <p className="text-ui-12 text-tea-text-sec">Transferred to Inventory. Open a record to revisit its sourcing and tastings.</p>}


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

      {/* Sort options sheet */}
      <BottomSheet
        open={sortSheetOpen}
        onOpenChange={setSortSheetOpen}
        title="View & sort"
        description="Order the library"
      >
        <div className="flex flex-wrap gap-3 px-1">
          <button type="button" className="tap-target text-ui-12 text-tea-text-sec" aria-pressed={showTransferred} onClick={() => { setShowTransferred(value => !value); setSortSheetOpen(false); }}>{showTransferred ? 'Back to all Library' : `Transferred · ${entries.filter(entry => libraryEntryTransferred(entry, entryPossession)).length}`}</button>
          <button type="button" className="tap-target text-ui-12 text-tea-text-sec" aria-pressed={browseLayout === 'photos'} onClick={() => { setBrowseLayout(browseLayout === 'photos' ? 'list' : 'photos'); setSortSheetOpen(false); }}>{browseLayout === 'photos' ? 'List' : 'Photos'}</button>
        </div>
        <div className="flex flex-col gap-0.5 px-1">
          {(Object.keys(SORT_LABELS) as BrowseSort[]).map((value) => (
            <SheetOption
              key={value}
              label={SORT_LABELS[value]}
              selected={browseSort === value}
              onSelect={() => { setBrowseSort(value); setSortSheetOpen(false); }}
            />
          ))}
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
        onAfterSave={(data, verdict, _wouldBuy, record) => saveCurateTasting(activeTasting.id, data, verdict, { record })}
      />}
      {/* Batch tasting review, full-screen triage of untriaged tastings */}
      {reviewOpen && (
        <SessionReview
          entries={untriaged}
          onClose={() => setReviewOpen(false)}
        />
      )}
    </div>
  );
};
