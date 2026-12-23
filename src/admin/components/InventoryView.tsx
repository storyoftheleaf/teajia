import { inventoryTeaType } from '../../wisdom/vocabulary';
import { STOCK_RECORD_PARTS, type StockRecordPart } from '../../lib/sharedTeaRecord';
import { StockHeadingStudy } from './inventory/stock/StockHeadingStudy';
import type { InventoryFacetFilter } from './inventory/domain';
import { renderedRowIds, shiftRangeIds } from './inventory/selectionRange';
import { preparationHeadings, preparationHeadingText, summaryStatusOnRefetch } from './inventory/domain';
import { StockBrowseBar, type StockBrowseProps } from './inventory/stock/StockBrowseBar';
import { useSampleSteps } from './inventory/stock/StockSampleSteps';
import { useOnTheWay, WAY_COLUMNS } from './inventory/stock/OnTheWay';
import { StockTeaYours } from './inventory/stock/StockTeaYours';
import { PhoneTeaTools, phoneCardStudy } from './inventory/stock/PhoneTeaTools';
import { SupplierActionsMenu } from './inventory/stock/SupplierActionsMenu';
import { useStockLayout, useStockGroupFolds, useStockNextStep } from './inventory/stock/StockCardSections';
import { StockCardGrid } from './inventory/stock/StockCardGrid';
import { StockDeskTop } from './inventory/stock/StockDeskTop';
import { StockDraftsRow, StockListChips } from './inventory/stock/StockDraftsRow';
import { StockSampleSheet } from './inventory/stock/StockSampleRail';
import { notInStockHoldingsQuery } from './inventory/sampleHoldings';
import { AssignSupplierButton, StockGroupFlags, StockGroupSwitch, StockPlaceSwitch, readStockPlace, useStockRowEditing, ROOMS_MIN_WIDTH, colsBesideRail, yearUnderName, photoBesideName, useStockRooms, RoomShelfTools } from './inventory/stock/StockRowEditing';
import { StockViewOptions } from './inventory/stock/StockViewOptions';
import { UnknownSupplierSheet } from './inventory/stock/UnknownSupplierSheet';
import { formPricingPreview } from './inventory/stock/formPricingModel';
import type { FormPricingChanges } from './inventory/stock/FormPricingSheet';
import { CurateSamplesView } from './CurateSamplesView';
import React, { useState, useMemo, useEffect, useLayoutEffect, useRef, useCallback } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { COMMERCE_CHANGED_EVENT, refreshCommerceQueries, type CommerceChange } from '../../lib/refreshCommerce';
import { CapturePhotoImage } from '../../components/curate/CapturePhotoImage';
import { AnchoredMenu } from '../../components/shared/AnchoredMenu';
import { BottomSheet } from '../../components/shared/BottomSheet';
import { useSearchParams, useNavigate, useLocation, Link, Navigate } from 'react-router-dom';
import {
  Loader2, FileSpreadsheet, Plus, Download,
  AlertTriangle, Mic, Archive, ArrowUpDown, ArrowUp, ArrowDown, Layers, MoreHorizontal, Check, X as XIcon, Star, Sparkles, RefreshCw, ChevronDown, ChevronRight, Search, Leaf, Image as ImageIcon, History, SlidersHorizontal,
  Receipt, BookOpen, Trash2,
} from 'lucide-react';
import { AdminHistoryArrows } from './AdminHistoryBar';
import { SourceSuggestions } from './inventory/stock/SourceSuggestions';
import { motion, AnimatePresence } from 'framer-motion';
import Papa from 'papaparse';
import { api } from '../../lib/api';
import { useQuery } from '@tanstack/react-query';
import { curateHoldingAsProduct, curateIdOfRow, isCurateRow, isSampleRow, linkedEntryId } from './inventory/sampleRows';
import { SampleFoldRow } from './inventory/SampleFoldRow';
import { updateCurateTea } from './inventory/phone/sampleDecisions';
import type { SampleHolding } from './inventory/phone/PhoneSamplesList';
import { calculatePricing } from '../utils';
import { enteredNumber } from '../productUpdatePayload';
import { Product } from '../types';
import { shopRateInCurrency } from '../../lib/shippingRate';
import { rateToUsd } from '../../lib/currency';
import { QrCodeModal } from './QrCodeModal';
import { useRates, useShopFreightDefault, teaFallbackFreightUsd } from '../hooks/useAdminData';
import { useSupplierCards } from './inventory/useSupplierCards';
import { useStockShown } from './inventory/useWritingList';
import { supplierSuggestions } from '../../components/vendors/supplierKinds';
import { useToast } from './Toast';
import { useAppStore } from '../store';
import { useAppStore as useCustomerAppStore } from '../../lib/store';
import { useShallow } from 'zustand/react/shallow';
import { fmtNum } from '../../utils/formatNumber';
import { getThemeColor } from '../themeUtils';
import { TastingEditorModal } from './TastingEditorModal';
import { StockLedgerPanel } from './StockLedgerPanel';
import { useTeaCompassStore } from '../../lib/teaCompassStore';
import { RejectedSamplesToggle, StockLayoutChoice, SupplierCode, SupplierFace, supplierCodeOf, supplierPhotoOf, moveTeaToSupplier, teaDropTarget } from './inventory/stock/StockHeadParts';
import { useStockKeys, useStockUndo } from './inventory/stock/stockKeys';
import { commandKey, isTyping, useShortcuts } from '../../lib/shortcuts';
import { teaShortCodeOf, useSupplierCodes } from '../hooks/useTeaShortCode';
import { TeaDetailsModal } from './TeaDetailsModal';
import { ContentLinksEditor } from './ContentLinksEditor';
import { useSampleStore } from '../../samples/sampleStore';
import { createEmptySampleSet, createEmptySample } from '../../samples/types';
import type { TeaType } from '../../components/TeaCompass/types';
import {
  flattenTastingNotes,
  resolveTermLabel,
  resolveTermIcon,
  LIQUOR_COLORS,
  TERM_MAP,
  TASTING_CATEGORY_ORDER,
  SECTION_ICONS,
  type TastingCategoryId,
} from '../../data/tastingTaxonomy';
import { AutocompleteInput } from '../../components/TeaCompass/AutocompleteInput';
import { buildVarietyDataMap, getTeaVarietySuggestions } from '../../data/teaVarieties';
import { CollectionShareSheet } from './collections/CollectionShareSheet';
import { AddToCollectionModal } from './collections/AddToCollectionModal';
import { QuickInvoiceModal } from './QuickInvoiceModal';
import {
  BULK_EDIT_FIELDS,
  DEFAULT_TEA_VIEWS,
  DEFAULT_TEAWARE_VIEWS,
  GROUPBY_OPTIONS,
  MOBILE_TEA_ALL_ORDER,
  TEA_COLUMN_DEFS,
  VIEW_FILTER_LABELS,
  VIEW_ICON_MAP,
} from './inventory/config';
import { PageOutline } from '../../components/shared/SectionSkeleton';
import type { InventoryCategory, ColDef } from './inventory/types';
import { isFeaturedButHidden, readInventoryFold, withInventoryFold, withParam } from './inventory/helpers';
import { usePanelInAddress } from './inventory/usePanelInAddress';
import { InventoryRow } from './inventory/InventoryRow';
import { inventoryExportRows } from './inventory/exportRows';
import { MOBILE_COL_PX } from './inventory/mobileColumnWidths';
import { QuickEditInlineRow } from './inventory/QuickEditInlineRow';
import { InventoryActionRail, INVENTORY_ACTION_RAIL_WIDTH } from './inventory/InventoryActionRail';
import { PhoneStockList, PhoneGroupSwitch, readPhoneGroupBy, writePhoneGroupBy, type PhoneSortKey } from './inventory/phone/PhoneStockList';
import type { TeaAction } from './inventory/phone/PhoneTeaHeader';
import { PHONE_GROUP_LABELS, groupStock, type PhoneGroupBy } from './inventory/phone/groupStock';
import { INVENTORY_WISDOM_PARAM } from './wisdom/config';
import { readWisdomScope } from './wisdom/usage';
import { useInventoryProducts } from './inventory/useInventoryProducts';
import { InventoryConfirmations } from './inventory/InventoryConfirmations';
import { InventoryBulkToolbar } from './inventory/InventoryBulkToolbar';
import { IncomingReceiptsPanel } from './inventory/IncomingReceiptsPanel';
import { StockMovementPanel } from './inventory/StockMovementPanel';
import { InventorySourcePanel } from './inventory/InventorySourcePanel';
import { SupplierSheet } from '../../components/shared/SupplierSheet';
import { TeaChestStockSwitch } from '../../components/AccountPanel/TeaChestStockLinks';
import { TastingSession } from '../../components/tasting/TastingSession';
import { adaptInventorySummaryRows, inventoryMatchesFacetFilter, buildPersonalJournalHref, getPersonalTastingAction, inventorySummaryStatusMessage, isInventoryDraftReady, inventoryPublicationProblem, isInventorySelectionPublishable } from './inventory/domain';
import type { IncomingInventorySummary, InventorySummaryRow, InventorySummaryStatus, InventoryWritingSummary, PersonalTastingSummary } from './inventory/domain';

interface InventoryViewProps {
  products: Product[];
  isLoading: boolean;
  isError?: boolean;
  error?: Error | null;
  onImportClick: () => void;
  onAddClick: () => void;
  onRefresh: () => void;
  onProductsChanged?: (ids: readonly string[]) => void;
  onProductDeleted?: (id: string) => void;
  /** Category controlled from parent top bar */
  externalCategory?: 'tea' | 'teaware';
  /** Search query controlled from parent top bar */
  externalSearchQuery?: string;
  onSearchQueryChange?: (query: string) => void;
  onCategoryChange?: (category: 'tea' | 'teaware') => void;
  activeAccountName?: string;
  canReviewDrafts?: boolean;
  /** Options menu controlled from parent top bar */
  externalShowOptions?: boolean;
  onOptionsToggle?: (open: boolean) => void;
  /** Batched enrichment. Local product and journal data are compatibility fallbacks. */
  inventorySummary?: {
    incomingByProductId?: Readonly<Record<string, IncomingInventorySummary>>;
    personalTastingByProductId?: Readonly<Record<string, PersonalTastingSummary>>;
    writingByProductId?: Readonly<Record<string, InventoryWritingSummary>>;
  };
}

type InventoryToastOptions = { action?: { label: string; onClick: () => void }; duration?: number };

function isInventoryToastType(type: string): type is 'success' | 'error' | 'info' {
  return type === 'success' || type === 'error' || type === 'info';
}

// Shared inline-edit components + ProductEditPanel (extracted for reuse)
import { GhostInput, GhostTextarea, GhostAutocompleteInput, GhostSelect, VendorPicker, ImageManager, ProductEditPanel, CollapsibleSection, buildProductUpdatePayload } from './ProductEditPanel';

export const InventoryView: React.FC<InventoryViewProps> = ({
  products, isLoading, isError, error, onImportClick, onAddClick, onRefresh, onProductsChanged, onProductDeleted,
  externalCategory = 'tea', externalSearchQuery = '',
  externalShowOptions, onOptionsToggle, onSearchQueryChange, onCategoryChange,
  activeAccountName = '', canReviewDrafts = false,
  inventorySummary,
}) => {
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const showInventoryToast = useCallback((message: string, type: string, options?: InventoryToastOptions) => {
    showToast(message, isInventoryToastType(type) ? type : 'info', options);
  }, [showToast]);

  // --- STORE ---
  // useShallow selector: component only re-renders when these specific fields change,
  // not on every unrelated store update (cart, account, etc.)
  const {
    inventoryColumns, toggleInventoryColumn, setInventoryColumns,
    inventoryMobileColWidths, setInventoryMobileColWidth,
    savedViews, activeViewId, saveView, deleteView, setActiveView,
    inventoryGroupBy, setInventoryGroupBy,
    inventorySortConfig, setInventorySortConfig,
    priceMode, setPriceMode,
    aiPromptTemplate,
    currency, setCurrency,
    addToCart, setIsCartOpen,
  } = useAppStore(useShallow(s => ({
    inventoryColumns: s.inventoryColumns,
    toggleInventoryColumn: s.toggleInventoryColumn,
    setInventoryColumns: s.setInventoryColumns,
    inventoryMobileColWidths: s.inventoryMobileColWidths,
    setInventoryMobileColWidth: s.setInventoryMobileColWidth,
    savedViews: s.savedViews,
    activeViewId: s.activeViewId,
    saveView: s.saveView,
    deleteView: s.deleteView,
    setActiveView: s.setActiveView,
    inventoryGroupBy: s.inventoryGroupBy,
    setInventoryGroupBy: s.setInventoryGroupBy,
    inventorySortConfig: s.inventorySortConfig,
    setInventorySortConfig: s.setInventorySortConfig,
    priceMode: s.inventoryPriceMode,
    setPriceMode: s.setInventoryPriceMode,
    aiPromptTemplate: s.aiPromptTemplate,
    currency: s.currency,
    setCurrency: s.setCurrency,
    addToCart: s.addToCart,
    setIsCartOpen: s.setIsCartOpen,
  })));

  // "Carry from network" moved to the sidebar (gated there by the Catalog
  // bundle). The toolbar no longer renders it.

  const { addSampleSet, addSample, setActiveSet } = useSampleStore();

  // --- STATE ---
  const [searchParams, setSearchParams] = useSearchParams();
  const { state: navigationState } = useLocation();
  const vendorFilter = searchParams.get('vendor') || '';
  const teaTypeFilter = inventoryTeaType(searchParams.get('teaType') || '');
  const tastingValue = searchParams.get('tasting') || '';
  const tastingFilter: InventoryFacetFilter | '' = ['Untasted', 'Tasted', 'HasProductTasting', 'NeedsProductTasting'].includes(tastingValue) ? tastingValue as InventoryFacetFilter : '';
  const batchFilter = searchParams.get('batch') || '';
  const panelParam = searchParams.get('panel') || '';
  const listingFromLink = searchParams.get('listing') === '1' ? panelParam : '';
  const partParam = searchParams.get('part');
  const partFromLink = (STOCK_RECORD_PARTS as readonly string[]).includes(partParam ?? '') ? partParam as StockRecordPart : null;
  const teaDecisionReturn = typeof navigationState?.teaDecisionReturn === 'string' &&
    /^\/admin\/catalog-review\/teas(?:\/[a-z0-9-]+)?(?:\?|$)/.test(navigationState.teaDecisionReturn)
    ? navigationState.teaDecisionReturn as string : undefined;
  const draftMode = canReviewDrafts && searchParams.get('view') === 'drafts';
  const requestedTriage = searchParams.get('triage');
  const draftTriage = draftMode && (requestedTriage === 'ready' || requestedTriage === 'review') ? requestedTriage : '';
  // A wisdom entry as a filter, in the same shape as vendor and batch: the
  // address names it, the list narrows to it, one chip clears it. Wisdom's
  // blast radius writes this link so "sixty products resolve through this
  // cultivar" arrives here as sixty rows instead of sixty chips in a panel.
  const wisdomFilter = searchParams.get(INVENTORY_WISDOM_PARAM) || '';
  const navigate = useNavigate();
  const compassEntries = useTeaCompassStore((s) => s.entries); const supplierCodes = useSupplierCodes(); // codes for the phone rows
  const startNewCapture = useTeaCompassStore((s) => s.startNewCapture);
  const updateCompassEntry = useTeaCompassStore((s) => s.updateEntry);
  const { tastingJournal, tastingAccountId } = useCustomerAppStore(useShallow((s) => ({
    tastingJournal: s.tastingJournal,
    tastingAccountId: s.activeAccountId,
  })));
  const personalTastingByProductId = useMemo(() => {
    const summary: Record<string, { count: number; latestEntryId: string | null }> = {};
    for (const entry of tastingJournal) {
      if (entry.archived || (entry.accountId && tastingAccountId && entry.accountId !== tastingAccountId)) continue;
      const count = Math.max(1, entry.tastings?.length ?? 0);
      const current = summary[entry.productId];
      summary[entry.productId] = {
        count: (current?.count ?? 0) + count,
        latestEntryId: current?.latestEntryId ?? entry.id,
      };
    }
    return summary;
  }, [tastingJournal, tastingAccountId]);
  // Use external category/search from parent top bar
  const inventoryCategory: InventoryCategory = externalCategory;
  const searchQuery = externalSearchQuery;
  const supplierCard = useSupplierCards();
  // The remembered view decides the filter on arrival. Starting at 'All' while
  // the menu kept saying "Samples" showed every tea under a Samples heading.
  const [selectedFilterType, setFilterType] = useState<string>(() =>
    [...savedViews, ...DEFAULT_TEA_VIEWS, ...DEFAULT_TEAWARE_VIEWS].find(view => view.id === activeViewId)?.filterType ?? 'All');
  const filterType = draftMode ? 'Drafts' : searchParams.get('view') === 'way' && selectedFilterType !== 'Pending' ? 'Way' : searchParams.get('view') === 'samples' && selectedFilterType !== 'Pending' ? 'Samples' : selectedFilterType; // Samples is a step
  // Only this side's suppliers: Tea, Wares, or the cabinet's people in the Private view.
  const vendorSuggestions = useMemo(() => supplierSuggestions(products, inventoryCategory === 'teaware' ? 'teaware' : filterType === 'Personal' ? 'cabinet' : 'tea'), [products, inventoryCategory, filterType]);
  const matchingVendorSuggestions = useMemo(() => {
    if (searchQuery.length < 2) return [];
    const query = searchQuery.toLowerCase();
    return vendorSuggestions.filter(vendor => vendor.name.toLowerCase().includes(query)).slice(0, 5);
  }, [searchQuery, vendorSuggestions]);
  const [showOptionsInternal, setShowOptionsInternal] = useState(false);
  const showOptions = externalShowOptions ?? showOptionsInternal;
  const setShowOptions = (v: boolean) => { setShowOptionsInternal(v); onOptionsToggle?.(v); };
  useEffect(() => { if (externalShowOptions !== undefined) setShowOptionsInternal(externalShowOptions); }, [externalShowOptions]);
  const [showAdjust, setShowAdjust] = useState(false);
  const [glossaryMode, setGlossaryMode] = useState(false);
  const [stockLayout, chooseStockLayout] = useStockLayout();
  const [listingReviewProductId, setListingReviewProductId] = useState<string | null>(null);
  const [mobileSearchExpanded, setMobileSearchExpanded] = useState(false);
  const mobileSearchInputRef = useRef<HTMLInputElement>(null);
  const mobileSearchTriggerRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (mobileSearchExpanded) mobileSearchInputRef.current?.focus();
  }, [mobileSearchExpanded]);
  const [isMobile, setIsMobile] = useState(() => window.matchMedia('(max-width: 767px)').matches);
  // Viewport width, tracked so the action rail can tuck against the left edge of
  // the ProductEditPanel (whose width is responsive: md 360, lg 420, xl 440).
  const [winWidth, setWinWidth] = useState(() => window.innerWidth);
  useEffect(() => {
    const onResize = () => setWinWidth(window.innerWidth);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Reset glossary mode when switching categories
  useEffect(() => { setGlossaryMode(false); setGlossaryLimit(48); }, [externalCategory]);
  useEffect(() => { setPendingLimit(20); }, [filterType]);

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 767px)');
    const handler = (e: MediaQueryListEvent) => setIsMobile(e.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  // Escape key closes options dropdown
  useEffect(() => {
    if (!showOptions) return;
    const handler = (e: KeyboardEvent) => { if (e.key === 'Escape') { setShowOptions(false); e.preventDefault(); } };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [showOptions]);

  const refreshChangedProducts = useCallback((ids: readonly string[]) => {
    if (onProductsChanged) onProductsChanged(ids);
    else onRefresh();
  }, [onProductsChanged, onRefresh]);

  // EDIT MODE STATE
  const [isEditMode, setIsEditMode] = useState(false);
  const [localProducts, setLocalProducts] = useState<Product[]>([]);
  const [inventorySummaryRows, setInventorySummaryRows] = useState<InventorySummaryRow[]>([]);
  const [inventorySummaryStatus, setInventorySummaryStatus] = useState<InventorySummaryStatus>('loading');
  const [inventorySummaryRefreshKey, setInventorySummaryRefreshKey] = useState(0);
  const inventorySummaryAccountRef = useRef<string | null>(null);
  const inventorySummaryRowsRef = useRef(inventorySummaryRows);
  inventorySummaryRowsRef.current = inventorySummaryRows;
  useEffect(() => {
    const refresh = (event: Event) => {
      const changed = (event as CustomEvent<CommerceChange>).detail;
      if (changed?.kind === 'tracking') return;
      if (!changed?.accountId || changed.accountId === tastingAccountId) setInventorySummaryRefreshKey(key => key + 1);
    };
    window.addEventListener(COMMERCE_CHANGED_EVENT, refresh);
    return () => window.removeEventListener(COMMERCE_CHANGED_EVENT, refresh);
  }, [tastingAccountId]);
  useEffect(() => {
    let cancelled = false;
    const accountChanged = inventorySummaryAccountRef.current !== tastingAccountId;
    inventorySummaryAccountRef.current = tastingAccountId;
    if (accountChanged) { setInventorySummaryRows([]); inventorySummaryRowsRef.current = []; }
    setInventorySummaryStatus(current => summaryStatusOnRefetch(current, inventorySummaryRowsRef.current.length > 0, accountChanged));
    api.inventorySummaries.list()
      .then(result => {
        if (cancelled) return;
        setInventorySummaryRows(result.summaries ?? []);
        setInventorySummaryStatus('ready');
      })
      .catch(() => {
        if (cancelled) return;
        setInventorySummaryRows(current => {
          setInventorySummaryStatus(!accountChanged && current.length > 0 ? 'stale' : 'error');
          return current;
        });
      });
    return () => { cancelled = true; };
  }, [tastingAccountId, inventorySummaryRefreshKey]);
  const endpointInventorySummary = useMemo(
    () => adaptInventorySummaryRows(inventorySummaryRows, localProducts),
    [inventorySummaryRows, localProducts],
  );
  const effectivePersonalTastingByProductId = useMemo(() => ({
    ...personalTastingByProductId,
    ...endpointInventorySummary.personalTastingByProductId,
    ...(inventorySummary?.personalTastingByProductId ?? {}),
  }), [personalTastingByProductId, endpointInventorySummary.personalTastingByProductId, inventorySummary?.personalTastingByProductId]);
  const effectiveIncomingByProductId = useMemo(() => ({
    ...endpointInventorySummary.incomingByProductId,
    ...(inventorySummary?.incomingByProductId ?? {}),
  }), [endpointInventorySummary.incomingByProductId, inventorySummary?.incomingByProductId]);

  // Intake batches: list (for the filter banner label) + the product-id set of
  // the active batch (for "show everything in this shipment").
  const [batches, setBatches] = useState<{ id: string; label: string; intake_date: string | null; item_count?: number }[]>([]);
  const [batchProductIds, setBatchProductIds] = useState<Set<string> | null>(null);

  useEffect(() => {
    let cancelled = false;
    api.batches.list().then(r => { if (!cancelled) setBatches(r.batches || []); }).catch(() => {});
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (!batchFilter) { setBatchProductIds(null); return; }
    let cancelled = false;
    setBatchProductIds(new Set()); // empty while loading → grid shows nothing rather than everything
    api.batches.products(batchFilter)
      .then(r => { if (!cancelled) setBatchProductIds(new Set(r.product_ids || [])); })
      .catch(() => { if (!cancelled) setBatchProductIds(new Set()); });
    return () => { cancelled = true; };
  }, [batchFilter]);

  const activeBatch = batches.find(b => b.id === batchFilter) || null;

  // Which products resolve through the named wisdom entry, answered by the same
  // resolveTea pass the wisdom screen counts with, and cached against the
  // product list itself, so this costs nothing when no wisdom link was followed.
  const wisdomScope = useMemo(() => readWisdomScope(wisdomFilter, products), [wisdomFilter, products]);

  /**
   * Setting ONE filter sets that filter. Clearing one clears that one.
   *
   * The chip used to reset the whole address, which is three other contexts it
   * never named: the open product panel, the incoming shipment view and the
   * receipt being read all live in these same params, and all three were dropped
   * by a control whose label was a vendor name. The setters had the identical
   * bug: choosing a vendor wrote a new address with one key in it, dropping the
   * panel, the receipt and the wisdom filter the operator had crossed from.
   * Both go through `withParam` now, which is the whole rule in one place.
   */
  const clearFilter = useCallback(
    (key: string) => setSearchParams(prev => withParam(prev, key, null), { replace: true }),
    [setSearchParams],
  );

  const setFilter = useCallback(
    (key: string, value: string) => setSearchParams(prev => withParam(prev, key, value), { replace: true }),
    [setSearchParams],
  );

  /**
   * The active filters, each one saying WHAT KIND of filter it is.
   *
   * A vendor, a batch and a wisdom entry reached the header as one truncating
   * gold label, so a cultivar named the same as a supplier was indistinguishable
   * from it and there was no way to tell which of the three a press would clear.
   * The kind is a word from the thing itself: the vendor column's own header,
   * the batch, or the wisdom holding's panel eyebrow.
   *
   * A wisdom chip also carries the way back. The crossing was built one way
   * only: the panel could hand the inventory a filter and the inventory could
   * not return to the entry that had filtered it.
   */
  const contextChips = useMemo(() => {
    const chips: Array<{ key: string; kind: string; label: string; back?: string }> = [];
    if (batchFilter) chips.push({ key: 'batch', kind: 'Batch', label: activeBatch?.label || 'Batch' });
    if (wisdomFilter) {
      chips.push({
        key: INVENTORY_WISDOM_PARAM,
        kind: wisdomScope?.kind || 'Wisdom',
        label: wisdomScope?.label || wisdomFilter,
        back: wisdomScope?.href,
      });
    }
    return chips;
  }, [vendorFilter, batchFilter, activeBatch, wisdomFilter, wisdomScope]);

  // Initialize/Sync Local Products for Optimistic Updates
  // Vendor filter narrows to one source; batch filter narrows to one shipment;
  // wisdom filter narrows to one entry in the base.
  useEffect(() => {
    let list = products;
    if (vendorFilter) {
      const vendorLower = vendorFilter.toLowerCase();
      list = list.filter(p => p.vendor && p.vendor.toLowerCase() === vendorLower);
    }
    if (batchFilter && batchProductIds) {
      list = list.filter(p => batchProductIds.has(p.id));
    }
    if (wisdomScope) {
      list = list.filter(p => wisdomScope.ids.has(p.id));
    }
    setLocalProducts(list);
  }, [products, vendorFilter, batchFilter, batchProductIds, wisdomScope]);

  // Feature 2: Column Show/Hide popover

  // Feature 3: Row Grouping collapsed state. Lifecycle folds belong to the
  // inventory address so reload, back, and shared working views retain shape.

  // Feature 4: Saved Views, initialize defaults + sync names/icons/sortConfig from defaults
  useEffect(() => {
    // Migration: remove retired default-drafts view
    if (savedViews.some(v => v.id === 'default-drafts')) {
      deleteView('default-drafts');
      if (activeViewId === 'default-drafts') setActiveView('default-all');
    }
    if (savedViews.length === 0) {
      DEFAULT_TEA_VIEWS.forEach(v => saveView(v));
      DEFAULT_TEAWARE_VIEWS.forEach(v => saveView(v));
      setActiveView('default-all');
    } else {
      // Default ids are schema-owned: migrate their complete semantics. Custom
      // views remain operator-owned and are never rewritten here.
      [...DEFAULT_TEA_VIEWS, ...DEFAULT_TEAWARE_VIEWS].forEach(def => {
        const existing = savedViews.find(v => v.id === def.id);
        if (!existing) {
          saveView(def);
        } else if (JSON.stringify(existing) !== JSON.stringify(def)) {
          saveView(def);
        }
      });
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Switch columns when category changes (skip initial mount to avoid redundant store writes)
  const prevCategoryRef = useRef(inventoryCategory);
  useEffect(() => {
    if (prevCategoryRef.current === inventoryCategory) return;
    prevCategoryRef.current = inventoryCategory;
    const defaultView = inventoryCategory === 'teaware' ? DEFAULT_TEAWARE_VIEWS[0] : DEFAULT_TEA_VIEWS[0];
    setInventoryColumns(defaultView.columns);
    setInventorySortConfig(defaultView.sortConfig);
    setFilterType('All');
    setActiveView(defaultView.id);
    setScrollTop(0);
    if (scrollContainerRef.current) scrollContainerRef.current.scrollTop = 0;
  }, [inventoryCategory]); // eslint-disable-line react-hooks/exhaustive-deps

  // Reset scroll position when filter or search changes so the virtual window starts at the top
  const prevFilterRef = useRef(filterType);
  const prevSearchRef = useRef(searchQuery);
  useEffect(() => {
    if (prevFilterRef.current === filterType && prevSearchRef.current === searchQuery) return;
    prevFilterRef.current = filterType;
    prevSearchRef.current = searchQuery;
    setScrollTop(0);
    if (scrollContainerRef.current) scrollContainerRef.current.scrollTop = 0;
  }, [filterType, searchQuery]);

  // Desktop view-tab row: only these filters stay inline; the rest fold into a "More" menu
  // so the row never overflows horizontally. Custom saved views always stay inline.
  const [moreViewsOpen, setMoreViewsOpen] = useState(false);

  // Feature 5: Record Panel
  //
  // `panelProduct` is the SELECTION (which record is open). It is a snapshot of
  // the row as it was when the panel opened, so it must never be what the panel
  // renders: every edit made inside the panel lands optimistically in
  // `localProducts`, and a snapshot cannot see that. Reading the row back out of
  // `localProducts` by id is what makes the panel's own toggles (purpose,
  // In Shop, Shown, Starred, Curated, Sample size, Restockable, status) light up
  // when you click them, and what keeps the derived Readiness and Publication
  // lines honest. Use `livePanelProduct` for rendering, `panelProduct` for
  // identity and lifecycle.
  // The open record lives in the address: back closes it, forward reopens it.
  const { panelProduct, setPanelProduct, setSelectedPanelProduct } = usePanelInAddress(products);
  const [sourcePanelProduct, setSourcePanelProduct] = useState<Product | null>(null);
  // The supplier sheet: tapping a supplier's name anywhere in Stock opens it, to
  // rename him everywhere, edit his contact, and see how he ships. It carries the
  // product it was opened from so "Stock from …" can open the supplier page.
  const [supplierSheetProduct, setSupplierSheetProduct] = useState<Product | null>(null);
  const [unknownSupplierProducts, setUnknownSupplierProducts] = useState<Product[] | null>(null);
  const [supplierSheetMode, setSupplierSheetMode] = useState<'details' | 'rename'>('details');
  // Inline quick-edit, opened by a long-press on a row. Holds the id of the one
  // row that is currently expanded; the panel slides down directly under it.
  const [expandedRowId, setExpandedRowId] = useState<string | null>(null);
  const [panelDirty, setPanelDirty] = useState(false);
  const [rowDropdownId, setRowDropdownId] = useState<string | null>(null);
  const [panelBreakdownOpen, setPanelBreakdownOpen] = useState(false);
  const [panelHistoryOpen, setPanelHistoryOpen] = useState(false);
  const [showContentLinks, setShowContentLinks] = useState(false);
  useEffect(() => { setPanelDirty(false); }, [panelProduct?.id]);

  // Feature: Product Events & Tasting Aggregation
  const [productEvents, setProductEvents] = useState<any[]>([]);
  const [productEventsLoading, setProductEventsLoading] = useState(false);
  // Guests' words only: a guest's score or pick is their own, never averaged or counted.
  const [productTastingAgg, setProductTastingAgg] = useState<{
    totalNotes: number;
    impressions: string[];
  } | null>(null);

  const loadProductTastings = async (events: Array<{ id: string }>, productName: string) => {
    try {
      interface TastingNoteRow {
        teaName?: string;
        rating?: number;
        isFavorite?: boolean;
        is_favorite?: boolean;
        impression?: string;
      }
      const allNotes: TastingNoteRow[] = [];
      for (const event of events.slice(0, 5)) {
        try {
          const notes = await api.events.getTastingNotes(event.id);
          const rawList = Array.isArray(notes) ? notes : (notes as { tasting_notes?: TastingNoteRow[] }).tasting_notes ?? [];
          const eventNotes = rawList as TastingNoteRow[];
          const productNotes = eventNotes.filter((n) =>
            n.teaName && n.teaName.toLowerCase().includes(productName.toLowerCase())
          );
          allNotes.push(...productNotes);
        } catch { /* skip failed event */ }
      }
      if (allNotes.length > 0) {
        setProductTastingAgg({
          totalNotes: allNotes.length,
          impressions: allNotes
            .filter((n) => n.impression)
            .map((n) => n.impression as string)
            .slice(0, 5),
        });
      }
    } catch { /* silently fail */ }
  };

  useEffect(() => {
    if (!panelProduct || isCurateRow(panelProduct.id)) {
      setProductEvents([]);
      setProductTastingAgg(null);
      return;
    }
    let cancelled = false;
    const load = async () => {
      setProductEventsLoading(true);
      setProductTastingAgg(null);
      try {
        const data = await api.products.getEvents(panelProduct.id);
        const events = Array.isArray(data) ? data : ((data as { events?: Array<{ id: string }> }).events ?? []);
        if (!cancelled) {
          setProductEvents(events);
          if (events.length > 0) {
            loadProductTastings(events, panelProduct.givenName || panelProduct.productName || '');
          }
        }
      } catch {
        if (!cancelled) setProductEvents([]);
      } finally {
        if (!cancelled) setProductEventsLoading(false);
      }
    };
    load();
    return () => { cancelled = true; };
  }, [panelProduct?.id]);

  // Close row dropdown on outside click
  useEffect(() => {
    if (!rowDropdownId) return;
    const handler = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (!target.closest('[data-row-dropdown]')) setRowDropdownId(null);
    };
    document.addEventListener('click', handler, true);
    return () => document.removeEventListener('click', handler, true);
  }, [rowDropdownId]);

  // Tasting Editor Modal
  const [tastingEditorProduct, setTastingEditorProduct] = useState<Product | null>(null);
  const [personalTastingProduct, setPersonalTastingProduct] = useState<Product | null>(null);

  // Feature 6: Keyboard Navigation
  const [focusedCell, setFocusedCell] = useState<{ row: number; col: number } | null>(null);

  // Feature 7: Bulk Edit
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [shareToNetworkOpen, setShareToNetworkOpen] = useState(false);
  const [invoiceFromInventoryOpen, setInvoiceFromInventoryOpen] = useState(false);
  const [saleTeaId, setSaleTeaId] = useState<string | null>(null); // one tea's quick sale (right-click or S)
  const stockUndo = useStockUndo();
  const [addToCollectionOpen, setAddToCollectionOpen] = useState(false);
  const [bulkField, setBulkField] = useState<string>('status');
  const [bulkValue, setBulkValue] = useState<string>('');
  const [isBulkApplying, setIsBulkApplying] = useState(false);
  const lastSelectedIdxRef = useRef<number | null>(null);

  // Virtualization State
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const [scrollTop, setScrollTop] = useState(0);
  const scrollRAFRef = useRef<number | null>(null);
  const [containerHeight, setContainerHeight] = useState(600);

  // The desktop table wrapper, kept for layout queries (the old floating drawer
  // anchored to it; the action rail replaced the drawer but the ref is harmless).
  const tableWrapperRef = useRef<HTMLDivElement>(null);

  // Mobile column-resize drag state. We track the active drag in a ref (no
  // re-render per pointer move) and write the new width straight to the store,
  // which is the single source `mobileColPxWidth` reads from. On release the
  // width is already persisted (the store is `partialize`d), so it survives
  // reload. Only the header cells carry a handle (see SortHeader); body rows
  // never resize.
  const colResizeRef = useRef<{ key: string; startX: number; startWidth: number; pointerId: number } | null>(null);

  // Modals
  const [qrProduct, setQrProduct] = useState<Product | null>(null);
  const [expandedCardId, setExpandedCardId] = useState<string | null>(null);
  const [detailsProduct, setDetailsProduct] = useState<Product | null>(null);
  const [showResetConfirm, setShowResetConfirm] = useState(false);
  const [resetInput, setResetInput] = useState('');
  const [isResetting, setIsResetting] = useState(false);
  const [showMaintenanceModal, setShowMaintenanceModal] = useState(false);
  const [showEnrichConfirm, setShowEnrichConfirm] = useState(false);
  const [showVerificationResetConfirm, setShowVerificationResetConfirm] = useState(false);
  const [stockHistoryProduct, setStockHistoryProduct] = useState<{ id: string; name: string } | null>(null);
  const [stockMovement, setStockMovement] = useState<{ product: Product; trigger: HTMLElement | null; initialType?: 'recount' } | null>(null);

  // Permanent single-product delete (mistyped/junk row). deleteTarget holds the
  // product being confirmed; deleteInput must equal "delete" before it fires.
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; name: string } | null>(null);
  const [deleteInput, setDeleteInput] = useState('');
  const [isDeleting, setIsDeleting] = useState(false);

  // Track recently saved cells for visual feedback
  const [recentlySavedCells, setRecentlySavedCells] = useState<Set<string>>(new Set());
  const timeoutRefsMap = useRef<Map<string, NodeJS.Timeout>>(new Map());

  // Edit-mode save status: drives the persistent "Saving… / All changes saved"
  // indicator in the edit toolbar so inline auto-save is visible at all times
  // (the old per-cell pill alone was too easy to miss). `savingCount` tracks
  // in-flight writes; `lastSavedAt` flips the idle state to "saved" once one
  // has succeeded this session.
  const [savingCount, setSavingCount] = useState(0);
  const [lastSavedAt, setLastSavedAt] = useState<number | null>(null);

  const { data: rates = [] } = useRates();
  const shopFreight = useShopFreightDefault();

  // Sampling is a state of a tea, not a second kind of record (Adrian,
  // 2026-10-11). On the table, a Curate tea with only a portion in a bag joins
  // the shelf products bought to sample as one more row of the same list, so
  // grouping, sorting and search treat them alike; a shelf product already
  // linked to its Curate record is one row, never two. Rejected samples stay
  // out unless asked for.
  const sampleAccountId = useAppStore((st) => st.activeAccountId);
  const samplesOnTable = filterType === 'Samples' && !(isMobile && !isEditMode && !glossaryMode && stockLayout !== 'cards');
  const curateSampleHoldings = useQuery<SampleHolding[]>({
    ...notInStockHoldingsQuery(sampleAccountId),
    enabled: (filterType === 'Samples' || filterType === 'Way') && !!sampleAccountId,
  });
  const [showRejectedSamples, setShowRejectedSamples] = useState(false);
  // The one sample row open on the table; closed rows read like any Stock row.
  const [openSampleId, setOpenSampleId] = useState<string | null>(null);
  const stockPlace = readStockPlace(searchParams);
  const archivedStep = searchParams.get('step') === 'archived'; // Samples' Archived step brings the passed-on teas back
  const { tableProducts, rejectedSampleCount } = useMemo(() => {
    if (!samplesOnTable) return { tableProducts: localProducts, rejectedSampleCount: 0 };
    const holdings = curateSampleHoldings.data ?? [];
    const serverDecision = new Map(holdings.map((h) => [String(h.entry.id), h.entry.decision as string | null]));
    const decisionOf = (id: string | null) => (id ? compassEntries.find((e) => e.id === id)?.decision ?? serverDecision.get(id) ?? null : null);
    const linked = new Set(localProducts.map((p) => linkedEntryId(p, compassEntries)).filter(Boolean) as string[]);
    const productIds = new Set(localProducts.map((p) => p.id));
    const curateRows = holdings
      .filter((h) => (h.entry.category === 'teaware') === (inventoryCategory === 'teaware') && (!vendorFilter || String(h.entry.vendor_name ?? '').trim().toLowerCase() === vendorFilter.trim().toLowerCase()) && !linked.has(String(h.entry.id)) && !(h.entry.draft_product_id && productIds.has(String(h.entry.draft_product_id))))
      .map((h) => {
        const p = curateHoldingAsProduct(h, compassEntries.find((e) => e.id === h.entry.id) ?? null);
        // rateToUsd is units of that money per dollar, so dollars = amount / rate.
        const perUsd = p.costCurrency ? rateToUsd(rates, String(p.costCurrency)) : null;
        if (p.costPerGramUSD !== null && perUsd && p.costAmount != null && p.quantityPurchased) p.costPerGramUSD = p.costAmount / perUsd / p.quantityPurchased;
        return p;
      });
    let rejected = 0;
    const kept = [...localProducts, ...curateRows].filter((p) => {
      if (!isSampleRow(p)) return true;
      if (decisionOf(linkedEntryId(p, compassEntries)) !== 'passed_on') return true;
      rejected += 1;
      return showRejectedSamples || archivedStep;
    });
    return { tableProducts: kept, rejectedSampleCount: rejected };
  }, [samplesOnTable, localProducts, curateSampleHoldings.data, compassEntries, rates, showRejectedSamples, vendorFilter, inventoryCategory, archivedStep]);
  // Private · Shop · Published narrows the list to one place (?place=); samples narrow to one step (?step=).
  const sampleSteps = useSampleSteps(tableProducts, compassEntries, curateSampleHoldings.data, filterType === 'Samples' && !isMobile);
  const way = useOnTheWay({ view: filterType === 'Way' ? 'way' : filterType === 'Samples' ? 'samples' : null, accountId: sampleAccountId, products: localProducts, entries: compassEntries, holdings: curateSampleHoldings.data, teaware: inventoryCategory === 'teaware', phone: isMobile, onOpenTea: p => setPanelProduct(p), say: (message, type) => showToast(message, type) });
  const { placeProducts, writing, toWrite, writeMode } = useStockShown(way.on ? way.products : sampleSteps.shown, localProducts, stockPlace, inventoryCategory === 'tea' && searchParams.get('view') === 'write', canReviewDrafts && !isMobile);

  const {
    activeColumnDefs,
    activeDefaultViews,
    processedProducts,
    visibleCols: allVisibleCols,
    productIndexMap,
    groupedProducts,
    pendingCount,
    verificationStats,
  } = useInventoryProducts({
    localProducts: placeProducts,
    inventoryCategory,
    searchQuery,
    filterType: way.on ? 'All' : filterType,
    draftTriage,
    teaTypeFilter: inventoryCategory === 'tea' ? teaTypeFilter : '',
    tastingFilter: inventoryCategory === 'tea' ? tastingFilter : '',
    inventorySortConfig,
    inventoryColumns,
    inventoryGroupBy,
    priceMode,
    isEditMode,
    personalTastingByProductId: effectivePersonalTastingByProductId,
    writingSummaryByProductId: {
      ...endpointInventorySummary.writingByProductId,
      ...(inventorySummary?.writingByProductId ?? {}),
    },
    incomingByProductId: {
      ...effectiveIncomingByProductId,
    },
    summaryStatus: inventorySummary ? 'ready' : inventorySummaryStatus,
  });

  // The mobile ledger exposes every purposeful column through horizontal
  // movement; no column is removed merely to fit the viewport.
  const visibleCols = allVisibleCols;

  // Initialize review drafts when switching to Pending filter or when pending products change
  useEffect(() => {
    if (filterType !== 'Pending') return;
    const pending = localProducts.filter(p => p.lore && !p.showWisdom);
    setReviewDrafts(prev => {
      const next = { ...prev };
      pending.forEach(p => {
        if (!next[p.id]) {
          next[p.id] = {
            lore: p.lore || '',
            terroir: p.terroir || '',
            processingNotes: p.processingNotes || '',
            mood: p.mood || '',
            experience: p.experience || '',
            tastingNotes: p.tastingNotes || [],
            chineseName: p.chineseName || '',
            originRegion: p.originRegion || '',
          };
        }
      });
      return next;
    });
  }, [filterType, localProducts]);

  // --- VIRTUALIZATION LOGIC (TABLE BASED) ---
  // Keep row density stable when a side panel opens. Split view may reduce the
  // visible columns, but it must not change typography, padding, or row height.
  const ROW_HEIGHT = 38;
  const BUFFER_ROWS = 5;
  // Wide: details open over the list, which never resizes (Adrian, 2026-12-18).
  const splitView = !!panelProduct && isMobile;
  const effectiveRowHeight = ROW_HEIGHT;
  const mobileHScroll = false;
  // The phone's stock list (todo/plans/stock-phone-by-supplier.md). Edit mode,
  // the glossary cards and the Pending AI feed keep their own layouts.
  const phoneList = isMobile && !isEditMode && !glossaryMode && filterType !== 'Pending' && !draftMode && !phoneCardStudy();
  const cardLayout = stockLayout === 'cards' && !isEditMode && !draftMode && filterType !== 'Pending' && !glossaryMode;
  const [phoneGroupBy, setPhoneGroupByState] = useState<PhoneGroupBy>(readPhoneGroupBy);
  const rooms = useStockRooms(!isMobile && winWidth >= ROOMS_MIN_WIDTH && !isEditMode && !glossaryMode && filterType !== 'Pending', groupedProducts, processedProducts.length, inventoryCategory === 'teaware' ? 'All wares' : 'All teas', inventoryGroupBy || 'vendor', setInventoryGroupBy, { rename: p => renameSupplier(p), details: p => stableOpenSupplier(p), assign: items => setUnknownSupplierProducts(items), open: p => stableOpenPanel(p), recount: (p, from) => stableStockRecount(p, from), photo: p => rowEditing.editorExtras(p).onPhoto(p), taste: p => rowEditing.editorExtras(p).onTaste(p), writing: canReviewDrafts ? writing : undefined, counted: (id, after, unit) => handleMovementRecorded(id, after, unit), moveTea: (id, key) => { void moveTea(id, key); }, tea: panelProduct && (localProducts.find(p => p.id === panelProduct.id) ?? panelProduct), closeTea: () => setPanelProduct(null), share: () => setShareToNetworkOpen(true), write: (id, field, value) => handleProductUpdate(id, field, value, { throwOnError: true }), supplierCode: g => supplierCodeOf(g.label, g.items, supplierCard), supplierPhoto: g => supplierPhotoOf(g.label, g.items, supplierCard), dropSupplier: async (g, withTeas) => { try { if (withTeas) { for (const p of g.items) await api.products.delete(p.id); setLocalProducts(prev => prev.filter(p => !g.items.some(item => item.id === p.id))); } const card = supplierCard(g.label, g.items.find(p => p.vendorId)?.vendorId); if (card) await api.customers.delete(card.id); showToast(`${g.label} deleted`, 'success'); } catch (err: any) { showToast(`Delete failed: ${err.message}`, 'error'); } }, remove: p => { setDeleteTarget({ id: p.id, name: p.givenName || p.productName }); setDeleteInput(''); }, sale: p => { setSaleTeaId(p.id); setInvoiceFromInventoryOpen(true); }, corpus: onCategoryChange ? { value: inventoryCategory === 'teaware' ? 'teaware' : 'tea', onChange: onCategoryChange } : undefined, way: way.on ? way : null });
  // A laptop's Stock opens with every supplier folded to one line (useStockGroupFolds).
  const [collapsedGroups, toggleCollapsedGroup, setFolds] = useStockGroupFolds(searchParams, setSearchParams, {
    foldsByDefault: !isMobile && (inventoryGroupBy || 'vendor') === 'vendor', searching: !!searchQuery?.trim() || writeMode, groups: groupedProducts,
  });
  // Curate samples shown in the Samples view, so its count includes them.
  const [curateSampleCount, setCurateSampleCount] = useState(0);
  const setPhoneGroupBy = (by: PhoneGroupBy) => { setPhoneGroupByState(by); writePhoneGroupBy(by); };

  const splitViewCols = useMemo(() => {
    const narrow = winWidth < 1280;
    const essential = inventoryCategory === 'teaware'
      ? new Set(narrow ? ['productName', 'quantityUnits', 'pricePerGramUSD'] : ['productName', 'quantityUnits', 'pricePerGramUSD', 'costAmount'])
      : new Set(narrow ? ['productName', 'stockGrams', 'pricePerGramUSD'] : ['productName', 'stockGrams', 'pricePerGramUSD', 'costPerGramUSD', 'costAmount']);
    return visibleCols.filter(col => essential.has(col.key));
  }, [visibleCols, inventoryCategory, winWidth]);

  // The inventory table now reads the SAME on phone and desktop: same column
  // order, same left-alignment, same tight spacing, same font size, same
  // fixed-px column widths that hug the data to the left. Desktop keeps only its
  // extra card buffer (gutter + border + rounded corners) and the page-level
  // vertical scroll; it does NOT get the mobile bounded-height scroll box or the
  // pinned first column (those exist only because a phone is narrow). So:
  //   unifiedLayout  → shared look (order, alignment, tightness, font)
  const unifiedLayout = !splitView;

  // Per-column pixel widths for the swipeable mobile table. Product is the
  // pinned anchor; numeric columns stay tight; text columns get a little more.
  // Tight by default: every column is sized to hug its content so the data
  // nests hard to the left and reads as a dense block, not a spread. Long text
  // columns (origin, vendor) are allowed to truncate a little rather than
  // reserve width for the longest possible value. The user can drag any column
  // wider; these are just the snug starting widths.
  // A drag-resized width (persisted in the store) wins over the default; absent
  // keys fall back to MOBILE_COL_PX. Never below MIN so a column can't vanish.
  const MIN_MOBILE_COL_PX = 44;
  const mobileColPxWidth = (key: string) => {
    const stored = inventoryMobileColWidths[key];
    const base = typeof stored === 'number' ? stored : (MOBILE_COL_PX[key] ?? 90);
    return Math.max(MIN_MOBILE_COL_PX, base);
  };

  const renderCols = useMemo<ColDef[]>(() => {
    if (way.on) return WAY_COLUMNS.filter(c => winWidth >= 1280 || (c.key !== 'wayCostPerGram' && c.key !== 'type')) as unknown as ColDef[];
    if (isMobile && splitView) return splitViewCols;
    if (isMobile && unifiedLayout && inventoryCategory === 'tea' && filterType === 'All') {
      const byKey = new Map<string, ColDef>(visibleCols.map(c => [c.key, c]));
      // Source (vendor) and Leaf (form) aren't in the desktop All view's columns,
      // so pull their ColDefs from TEA_COLUMN_DEFS to show them on the mobile swipe.
      for (const key of ['vendor', 'form']) {
        const def = TEA_COLUMN_DEFS.find(c => c.key === key);
        if (def) byKey.set(key, def);
      }
      const ordered: ColDef[] = [];
      // Listed keys first, in the requested order (skip any the price-mode
      // toggle has hidden, e.g. Cost when in retail mode).
      for (const key of MOBILE_TEA_ALL_ORDER) {
        const col = byKey.get(key);
        if (col) { ordered.push(col); byKey.delete(key); }
      }
      // Any remaining visible columns keep their natural order after these.
      for (const col of visibleCols) {
        if (byKey.has(col.key)) ordered.push(col);
      }
      return ordered;
    }
    // A sample's Stock column holds its quote, and its Retail column what a gram costs.
    if (filterType === 'Samples') {
      return visibleCols.map((c) => c.key === 'stockGrams' ? { ...c, label: 'Quote' } : c.key === 'pricePerGramUSD' ? { ...c, label: 'Cost/g' } : c);
    }
    // Private teas are never sold, so a Retail column says nothing there (Adrian, 2026-12-18).
    const placeCols = stockPlace === 'private' ? visibleCols.filter(c => c.key !== 'pricePerGramUSD') : visibleCols;
    return photoBesideName(yearUnderName(rooms.rail ? colsBesideRail(placeCols, winWidth, (inventoryGroupBy || 'vendor') === 'vendor') : placeCols, isEditMode), !isMobile && !isEditMode);
  }, [way.on, isMobile, splitView, splitViewCols, visibleCols, unifiedLayout, inventoryCategory, filterType, rooms.rail !== null, winWidth, inventoryGroupBy, isEditMode, stockPlace]);
  const renderSplitCols = useMemo(() => filterType === 'Samples'
    ? splitViewCols.map(col => col.key === 'stockGrams' ? { ...col, label: 'Quote' }
      : col.key === 'pricePerGramUSD' ? { ...col, label: 'Cost/g' } : col)
    : splitViewCols, [filterType, splitViewCols]);

  // Total width the swipeable table needs so it overflows the viewport. Driving
  // both the table's minWidth and the colgroup off the same map keeps the three
  // table render paths (grouped header, grouped body, flat) in lockstep.
  const mobileTableMinWidth = useMemo(
    () => renderCols.reduce((sum, c) => sum + mobileColPxWidth(c.key), 0),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [renderCols, inventoryMobileColWidths],
  );
  const mobileTableStyle = isMobile && unifiedLayout ? { minWidth: mobileTableMinWidth } : undefined;

  // A lifecycle heading ("Published", "Ready, private", …) is a label for the
  // section beneath it, not a row of data, so it must read the same at every
  // horizontal scroll position. Two parts make that true: the bar itself is as
  // wide as the ledger (so it never ends mid-row leaving a torn edge), and its
  // contents are pinned to the ledger's left edge with position:sticky. Sticky
  // needs a real pixel width, and the ledger is narrower than the viewport
  // whenever the action rail is open, so the width is measured rather than
  // assumed to be 100vw.
  const [hScrollClientWidth, setHScrollClientWidth] = useState(0);
  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!mobileHScroll || !el || typeof ResizeObserver === 'undefined') {
      setHScrollClientWidth(0);
      return;
    }
    const measure = () => setHScrollClientWidth(el.clientWidth);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [mobileHScroll]);

  const renderColEl = (col: ColDef) =>
    isMobile && unifiedLayout
      ? <col key={col.key} style={{ width: mobileColPxWidth(col.key) }} />
      : <col key={col.key} className={col.defaultWidth} />;

  const splitColWidth = (key: string): string => {
    if (key === 'productName') return '';
    // Stock must always show its full gram value (e.g. 12,345), never clip, the
    // cell also carries the history + recount-flag buttons, so it needs real room.
    if (key === 'stockGrams') return 'w-[88px]';
    if (key === 'quantityUnits') return 'w-[60px]';
    return 'w-[78px]';
  };

  // Autocomplete data for the panel's product name field
  const panelNameSuggestions = useMemo(() => {
    const varieties = panelProduct ? getTeaVarietySuggestions(panelProduct.type as any) : [];
    const otherNames = products
      .filter(p => p.id !== panelProduct?.id && p.productName)
      .map(p => p.productName);
    return [...new Set([...varieties, ...otherNames])];
  }, [panelProduct?.id, panelProduct?.type, products]);

  const panelNameItemData = useMemo(() => {
    const varietyMap = panelProduct ? buildVarietyDataMap(panelProduct.type as any) : {};
    const productMap: Record<string, any> = {};
    for (const p of products) {
      if (p.productName && !productMap[p.productName]) productMap[p.productName] = p;
    }
    // product-specific data (has year) overwrites variety defaults where names overlap
    return { ...varietyMap, ...productMap };
  }, [panelProduct?.id, panelProduct?.type, products]);

  useEffect(() => {
      const el = scrollContainerRef.current;
      if (!el) return;
      setContainerHeight(el.clientHeight);

      // Dev-only guard: the scroll container relies on a chain of ancestor heights
      // (h-full / flex-1 / min-h-0) up through AdminPage, the routes wrapper,
      // <main>, AdminContent root, and App.tsx's outer h-screen container. If any
      // of those lose their height contract (a wrapper inserted without h-full,
      // a flex parent missing min-h-0, etc.) this element collapses to 0 and the
      // page silently stops scrolling. Warn loudly the moment that happens.
      const warnIfCollapsed = () => {
          if (!import.meta.env.DEV) return;
          if (!el.isConnected) return;
          if (el.clientHeight < 100) {
              console.error(
                  '[InventoryView] Scroll container collapsed to ' + el.clientHeight + 'px. ' +
                  'The h-full / flex-1 / min-h-0 chain from App.tsx down to InventoryView is broken. ' +
                  'See CLAUDE.md > "InventoryView height chain".',
                  el
              );
          }
      };
      // Check after layout settles
      const t = setTimeout(warnIfCollapsed, 500);

      const ro = new ResizeObserver((entries) => {
          for (const entry of entries) {
              setContainerHeight(entry.contentRect.height);
          }
          warnIfCollapsed();
      });
      ro.observe(el);
      return () => { clearTimeout(t); ro.disconnect(); };
  }, []);

  // Action rail derived state, the rail replaces the old floating selection
  // drawer + the per-row action cluster. It slides in whenever rows are selected.
  // Exactly one selected unlocks the Edit door to the full ProductEditPanel.
  const railOpen = selectedIds.size > 0 && !isEditMode;
  const railSingle = selectedIds.size === 1;
  const effectiveInventorySummaryStatus: InventorySummaryStatus = inventorySummary ? 'ready' : inventorySummaryStatus;
  const canPublishInventoryProduct = useCallback((product: Product) => isInventorySelectionPublishable(
    [product],
    effectiveIncomingByProductId,
    effectiveInventorySummaryStatus,
  ), [effectiveIncomingByProductId, effectiveInventorySummaryStatus]);
  /** The open record as it stands right now, not as it stood when opened. */
  const livePanelProduct = useMemo(
    () => (panelProduct && !isCurateRow(panelProduct.id)
      ? localProducts.find(product => product.id === panelProduct.id) ?? panelProduct
      : null),
    [panelProduct, localProducts],
  );
  const railCanPublish = useMemo(() => isInventorySelectionPublishable(
    localProducts.filter(product => selectedIds.has(product.id)),
    effectiveIncomingByProductId,
    effectiveInventorySummaryStatus,
  ), [effectiveIncomingByProductId, effectiveInventorySummaryStatus, localProducts, selectedIds]);
  // The rail always rides the far right edge of the viewport (rightOffset 0). When
  // the edit panel is open on desktop, the PANEL sits to the LEFT of the rail,
  // offset inward by the rail width, so the order reads spreadsheet -> edit panel
  // -> rail. On mobile the panel is a full-screen overlay (it covers the rail),
  // so the offset is unused there.
  const railRightOffset = 0;
  const panelRightOffset = !isMobile && railOpen ? INVENTORY_ACTION_RAIL_WIDTH : 0;

  // --- HANDLERS ---
  const handleSort = (key: keyof Product) => {
      const existing = inventorySortConfig.find(s => s.key === key);
      if (existing) {
        if (existing.direction === 'asc') {
          // Flip to descending
          setInventorySortConfig(inventorySortConfig.map(s => s.key === key ? { ...s, direction: 'desc' as const } : s));
        } else {
          // Remove from sort
          setInventorySortConfig(inventorySortConfig.filter(s => s.key !== key));
        }
      } else {
        // Add as ascending
        setInventorySortConfig([...inventorySortConfig, { key, direction: 'asc' }]);
      }
  };

  // ── STABLE HANDLER INFRASTRUCTURE ──────────────────────────────────────────
  // Refs keep reactive values accessible in useCallback without listing them as
  // deps, so the callback reference stays stable across renders.
  const selectedIdsRef = useRef(selectedIds);
  const processedProductsRef = useRef(processedProducts);
  const productIndexMapRef = useRef(productIndexMap);
  const ratesRef = useRef(rates);
  const shopFreightRef = useRef(shopFreight.perKgUsd);
  /* Units of a tea's cost currency per USD, for the freight column, which is
     labelled in dollars and must not print a yuan figure under that label.
     Null when the shop has no rate for the tea's currency, never 1: a rate of
     1 is what printed a yuan cost as dollars on every 'CNY' tea in the list. */
  const costRateToUsd = useCallback(
    (p: Product) => rateToUsd(rates, p.costCurrency || 'USD'),
    [rates],
  );
  const isEditModeRef = useRef(isEditMode);
  const panelProductRef = useRef(panelProduct);
  useLayoutEffect(() => { selectedIdsRef.current = selectedIds; }, [selectedIds]);
  useLayoutEffect(() => { processedProductsRef.current = processedProducts; }, [processedProducts]);
  const groupedProductsRef = useRef(groupedProducts);
  const collapsedGroupsRef = useRef(collapsedGroups);
  useLayoutEffect(() => { groupedProductsRef.current = groupedProducts; collapsedGroupsRef.current = rooms.active ? new Set(groupedProducts?.map(g => g.key).filter(key => key !== rooms.active)) : collapsedGroups; }, [groupedProducts, collapsedGroups, rooms.active]); // a chosen room draws only its rows, unfolded
  useLayoutEffect(() => { shopFreightRef.current = shopFreight.perKgUsd; }, [shopFreight.perKgUsd]);
  useLayoutEffect(() => { productIndexMapRef.current = productIndexMap; }, [productIndexMap]);
  useLayoutEffect(() => { ratesRef.current = rates; }, [rates]);
  useLayoutEffect(() => { isEditModeRef.current = isEditMode; }, [isEditMode]);
  useLayoutEffect(() => { panelProductRef.current = panelProduct; }, [panelProduct]);

  // Stable open-panel, row passes the product object directly.
  // stableRowClick and stableLongPressSelect are declared after toggleSelectId below.
  const stableOpenPanel = useCallback((product: Product) => {
    setSourcePanelProduct(null);
    setPanelProduct(product);
  }, [setPanelProduct]);

  const stableOpenSource = useCallback((product: Product) => {
    setPanelProduct(null);
    setSourcePanelProduct(product);
  }, [setPanelProduct]);

  const renameSupplier = useCallback((product: Product) => { setSupplierSheetMode('rename'); setSupplierSheetProduct(product); }, []);
  const stableOpenSupplier = useCallback((product: Product) => {
    if (!product.vendor) return;
    setSupplierSheetMode('details');
    setSupplierSheetProduct(product);
  }, []);

  // A rename has already landed on every record, and the sheet refetches every
  // cached read that holds a supplier's name. Rename the rows in place too, so
  // the list does not show the old name while that refetch is in flight.
  const handleSupplierRenamed = useCallback((newName: string, change?: { vendorId: string; oldName: string }) => {
    const opened = supplierSheetProduct;
    if (!opened?.vendor) return;
    const oldName = (change?.oldName ?? opened.vendor).trim().toLowerCase();
    const vendorId = change?.vendorId ?? opened.vendorId;
    const sameSupplier = (p: Product) => (vendorId && p.vendorId === vendorId)
      || (!p.vendorId && (p.vendor ?? '').trim().toLowerCase() === oldName);
    setLocalProducts(prev => prev.map(p => (sameSupplier(p) ? { ...p, vendor: newName } : p)));
    setSupplierSheetProduct({ ...opened, vendor: newName, vendorId });
    setSupplierSheetMode('details');
    setSearchParams(params => {
      const folds = readInventoryFold(params);
      if (folds.has(opened.vendor!)) { folds.delete(opened.vendor!); folds.add(newName); }
      const next = withInventoryFold(params, folds);
      const selectedVendor = (next.get('vendor') || '').trim().toLowerCase();
      if (selectedVendor === oldName || selectedVendor === opened.vendor!.trim().toLowerCase()) next.set('vendor', newName);
      return next;
    }, { replace: true });
  }, [supplierSheetProduct, setSearchParams]);

  // Stable dropdown toggle.
  const stableToggleDropdown = useCallback((productId: string | null) => {
    setRowDropdownId(productId);
  }, []);

  // Stable stock history, row has id + name.
  const stableStockHistory = useCallback((id: string, name: string) => {
    setStockHistoryProduct({ id, name });
  }, []);

  const stableStockMovement = useCallback((product: Product, trigger: HTMLElement) => {
    setStockHistoryProduct(null);
    setStockMovement({ product, trigger });
  }, []);

  const stableStockRecount = useCallback((product: Product, trigger: HTMLElement) => {
    setStockHistoryProduct(null);
    setStockMovement({ product, trigger, initialType: 'recount' });
  }, []);

  const handleMovementRecorded = useCallback((productId: string, afterBalance: number, unit: 'g' | 'unit', destination?: { id: string; afterBalance: number }, settled = true) => {
    const updatedStock = unit === 'unit' ? { quantityUnits: afterBalance } : { stockGrams: afterBalance };
    setLocalProducts(prev => prev.map(product => {
      if (product.id === productId) return { ...product, ...updatedStock, stockKnownAt: new Date().toISOString() };
      if (product.id === destination?.id) return { ...product, ...(unit === 'unit' ? { quantityUnits: destination.afterBalance } : { stockGrams: destination.afterBalance }), stockKnownAt: new Date().toISOString() };
      return product;
    }));
    setSelectedPanelProduct(prev => prev?.id === productId ? { ...prev, ...updatedStock, stockKnownAt: new Date().toISOString() } : prev);
    setStockMovement(prev => prev?.product.id === productId ? { ...prev, product: { ...prev.product, ...updatedStock, stockKnownAt: new Date().toISOString() } } : prev);
    if (settled) refreshChangedProducts(destination ? [productId, destination.id] : [productId]);
  }, [refreshChangedProducts, setLocalProducts]);

  // GENERIC UPDATE HANDLER (Optimistic + DB)
  // Restock: create a pre-filled Tea Compass entry from a product and navigate
  const handleRestock = useCallback((product: Product) => {
    if (product.sourceCompassEntryId) {
      navigate(`/admin/compass?tab=sourcing&entry=${encodeURIComponent(product.sourceCompassEntryId)}`);
      setRowDropdownId(null);
      return;
    }
    const category = product.type === 'Teaware' ? 'teaware' : 'tea';
    const newId = startNewCapture(category);
    const updates: Record<string, any> = {
      name: product.givenName || product.productName,
      chineseName: product.chineseName || undefined,
      type: product.type,
      status: 'want',
      notes: `Restock from inventory: ${product.productName}`,
      draftProductId: product.id,
    };
    if (product.vendor) updates.vendorName = product.vendor;
    if (product.costCurrency) updates.priceCurrency = product.costCurrency;
    if (product.costAmount != null && product.quantityPurchased > 0) {
      updates.priceAmount = product.costAmount;
      updates.pricePerUnitGrams = product.type === 'Teaware' ? undefined : product.quantityPurchased;
    }
    if (product.originRegion) updates.originRegion = product.originRegion;
    if (product.form) updates.form = product.form;
    if (product.year) updates.year = product.year;
    updateCompassEntry(newId, updates);
    setRowDropdownId(null);
    navigate(`/admin/compass?tab=sourcing`);
  }, [startNewCapture, updateCompassEntry, navigate]);

  // Piece/pack size and the purchase-cost basis are saved without stock writes.
  const handleFormPricingUpdate = async (id: string, changes: FormPricingChanges, options?: { noUndo?: boolean }) => {
    if (!options?.noUndo) stockUndo.pricing(localProducts.find(product => product.id === id), changes);
    const payload = Object.assign({}, ...Object.entries(changes).map(([field, value]) => buildProductUpdatePayload(field as keyof Product, value)));
    setSavingCount(count => count + 1);
    try {
      await api.products.updateByDomain(id, payload);
      setLocalProducts(previous => previous.map(product => {
        if (product.id !== id) return product;
        const { pieceWeightG, ...otherChanges } = changes;
        const updated = { ...product, ...otherChanges, ...('pieceWeightG' in changes ? { pieceWeightG: pieceWeightG ?? undefined } : {}) };
        const pricing = formPricingPreview(updated, ratesRef.current, teaFallbackFreightUsd(updated, shopFreightRef.current));
        return pricing.calculatedPerGram === null ? updated : { ...updated, pricePerGramUSD: pricing.calculatedPerGram };
      }));
      setLastSavedAt(Date.now());
      refreshChangedProducts([id]);
    } catch (error) {
      refreshChangedProducts([id]);
      throw error;
    } finally { setSavingCount(count => Math.max(0, count - 1)); }
  };

  const handleProductUpdate = useCallback(async (id: string, field: keyof Product, value: any, options?: { throwOnError?: boolean; noUndo?: boolean }) => {
    // A Curate-only sample row is edited in Curate, never written as a product.
    if (isCurateRow(id)) {
      const patch = field === 'productName' ? { name: String(value ?? '') }
        : field === 'givenName' ? { shopName: value ? String(value) : null }
        : field === 'costAmount' ? { priceAmount: value == null ? undefined : Number(value) }
        : field === 'quantityPurchased' ? { pricePerUnitGrams: value == null ? undefined : Number(value) }
        : null;
      if (patch) {
        try { await updateCurateTea(curateIdOfRow(id), patch); }
        catch (e) { showInventoryToast(e instanceof Error ? e.message : 'Could not save.', 'error'); if (options?.throwOnError) throw e; }
      }
      return;
    }
    const currentProduct = localProducts.find(product => product.id === id);
    const enablingVisibility = (field === 'isPublic' || field === 'shownInShop') && value === true;
    const publicationProblem = currentProduct
      ? inventoryPublicationProblem(currentProduct, field, value, effectiveIncomingByProductId, effectiveInventorySummaryStatus)
      : enablingVisibility ? 'Product not found' : null;
    if (publicationProblem) {
      if (options?.throwOnError) throw new Error(publicationProblem);
      showToast(publicationProblem, 'error');
      return;
    }
    if (!options?.noUndo) stockUndo.field(currentProduct, field, value); // ⌘Z puts it back

    // 1. Optimistic Update, single setState call handles both the field change and any
    //    derived retail recalculation to avoid a double re-render.
    const pricingFieldsSet = new Set<keyof Product>(['costAmount', 'quantityPurchased', 'shippingRatePerKg', 'costCurrency']);
    const needsRetailCalc = pricingFieldsSet.has(field);
    setLocalProducts(prev => prev.map(p => {
      if (p.id !== id) return p;
      const updated = { ...p, [field]: value };
      if (needsRetailCalc) {
        const isTeaware = updated.type === 'Teaware';
        const nextCurrency = String(field === 'costCurrency' ? value : p.costCurrency) || 'USD';
        const freight = isTeaware ? 0
          : (field === 'shippingRatePerKg' ? enteredNumber(value) : p.shippingRatePerKg)
            ?? shopRateInCurrency(teaFallbackFreightUsd(updated, shopFreightRef.current), rateToUsd(ratesRef.current, nextCurrency));
        if (freight === null) return updated;
        const calc = calculatePricing(
          field === 'costAmount' ? enteredNumber(value) : p.costAmount,
          /* `??`, not `||`. The shop rate applies when nobody entered one, and
             that is what NULL means; a typed 0 is Adrian saying this tea ships
             free and has to survive to the preview, or the number he sees while
             editing is not the number he just entered. */
          freight,
          Number(field === 'quantityPurchased' ? value : p.quantityPurchased) || 0,
          nextCurrency,
          ratesRef.current,
          isTeaware
        );
        if (calc.rateUsed > 0 && calc.suggestedRetailUSD >= 0) {
          updated.pricePerGramUSD = parseFloat(calc.suggestedRetailUSD.toFixed(4));
        }
      }
      return updated;
    }));
    setPanelDirty(true);

    // 2. Route special collection-backed fields, then use the shared field → DB mapper.
    if (field === 'isFeatured') {
      // Route through the Featured collection endpoint instead of writing the
      // legacy is_featured column. Optimistic local state is already updated above.
      // Refetch on success so the derived value (computed from active shop
      // collections) lands consistently in local state.
      setSavingCount(c => c + 1);
      try {
        await api.products.setFeatured(id, Boolean(value));
        setLastSavedAt(Date.now());
        void refreshCommerceQueries(queryClient, tastingAccountId);
        refreshChangedProducts([id]);
      } catch (err: any) {
        showToast(`Update failed: ${err.message}`, 'error');
        refreshChangedProducts([id]);
        if (options?.throwOnError) throw err;
      } finally {
        setSavingCount(c => Math.max(0, c - 1));
      }
      return;
    }

    if (field === 'shownInShop') {
      // Stock spine step 2: the location-owner curation gate has its own
      // owner-tier-gated endpoint, separate from the per-domain product update.
      // Optimistic local state is already applied above.
      setSavingCount(c => c + 1);
      try {
        await api.products.updateShown(id, Boolean(value));
        setLastSavedAt(Date.now());
        void refreshCommerceQueries(queryClient, tastingAccountId, { changedProductIds: [id] });
      } catch (err: any) {
        showToast(`Update failed: ${err.message}`, 'error');
        refreshChangedProducts([id]);
        if (options?.throwOnError) throw err;
      } finally {
        setSavingCount(c => Math.max(0, c - 1));
      }
      return;
    }

    const dbPayload = buildProductUpdatePayload(field, value);
    if (!dbPayload) return; // Unsupported field for quick edit

    // 3. Fire & Forget (with Error Revert)
    setSavingCount(c => c + 1);
    try {
      await api.products.updateByDomain(id, dbPayload);
      setLastSavedAt(Date.now());
      void refreshCommerceQueries(queryClient, tastingAccountId, { changedProductIds: [id] });
      // Show saved pill feedback for this cell
      const cellId = `${id}-${String(field)}`;
      setRecentlySavedCells(prev => new Set([...prev, cellId]));

      // Clear any existing timeout for this cell
      if (timeoutRefsMap.current.has(cellId)) {
        clearTimeout(timeoutRefsMap.current.get(cellId)!);
      }

      // Schedule removal after 1500ms
      const timeout = setTimeout(() => {
        setRecentlySavedCells(prev => {
          const next = new Set(prev);
          next.delete(cellId);
          return next;
        });
        timeoutRefsMap.current.delete(cellId);
      }, 1500);

      timeoutRefsMap.current.set(cellId, timeout);
    } catch (err: any) {
      showToast(`Update failed: ${err.message}`, 'error');
      refreshChangedProducts([id]);
      if (options?.throwOnError) throw err;
    } finally {
      setSavingCount(c => Math.max(0, c - 1));
    }
  }, [effectiveIncomingByProductId, effectiveInventorySummaryStatus, localProducts, setLocalProducts, setPanelDirty, showToast, refreshChangedProducts]);
  stockUndo.saves.current = { field: handleProductUpdate, pricing: handleFormPricingUpdate };
  useStockKeys(!phoneList && !isEditMode && !glossaryMode, !!panelProduct, { search: () => setMobileSearchExpanded(true), add: onAddClick, sale: id => { setSaleTeaId(id); setInvoiceFromInventoryOpen(true); },
    remove: id => { const tea = localProducts.find(product => product.id === id); if (tea) { setDeleteTarget({ id, name: tea.givenName || tea.productName }); setDeleteInput(''); } } });

  const moveTea = useCallback((productId: string, groupKey: string) => moveTeaToSupplier({ productId, groupKey, groups: groupedProductsRef.current, teas: localProducts,
    save: (id, field, value) => handleProductUpdate(id, field, value, { throwOnError: true, noUndo: true }),
    done: message => { showToast(message, 'success'); stockUndo.move(localProducts.find(product => product.id === productId)); } }).catch(() => undefined), [handleProductUpdate, localProducts, showToast, stockUndo]);

  // Permanent delete, after its Keep it / Delete confirmation; it leaves the shared query cache too.
  const handleConfirmDelete = useCallback(async () => {
    if (!deleteTarget) return;
    const { id, name } = deleteTarget;
    setIsDeleting(true);
    try {
      await api.products.delete(id);
      setLocalProducts(prev => prev.filter(p => p.id !== id));
      showToast(`${name} deleted`, 'success');
      setDeleteTarget(null);
      setDeleteInput('');
      if (onProductDeleted) onProductDeleted(id);
      else onRefresh();
    } catch (err: any) {
      showToast(`Delete failed: ${err.message}`, 'error');
    } finally {
      setIsDeleting(false);
    }
  }, [deleteTarget, setLocalProducts, showToast, onProductDeleted, onRefresh]);

  /*
   * The export is the only way to see the whole shelf at once, so it carries
   * what a pricing question actually needs rather than a readable summary.
   *
   * It used to be seven columns: type, both names, stock, cost, retail, origin.
   * Every one of them true and none of them enough. A cost of 1200 says nothing
   * without its currency, and the difference between 1200 USD and 1200 CNY is
   * seven times the money. A retail price cannot be checked without the batch
   * it was divided by. And nothing showed whether a tea carried its own freight
   * rate or was following the shop's, which is the difference between a price
   * that moves when the rate is renegotiated and one that does not.
   *
   * The id is first because it is what makes a row actionable: with it, a
   * correction can be made against the exact record rather than a name that
   * might match two teas.
   */
  const handleExport = () => {
    const csv = Papa.unparse(inventoryExportRows(processedProducts));
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    link.setAttribute('href', url);
    link.setAttribute('download', 'inventory_export.csv');
    link.click();
    showToast("Export generated", 'success');
  };

  const [isEnriching, setIsEnriching] = useState(false);
  const [enrichProgress, setEnrichProgress] = useState<{ current: number; total: number; currentName: string } | null>(null);

  // REVIEW FEED STATE
  const [reviewDrafts, setReviewDrafts] = useState<Record<string, any>>({});
  const [approvingIds, setApprovingIds] = useState<Set<string>>(new Set());
  const [regeneratingId, setRegeneratingId] = useState<string | null>(null);
  const [pendingLimit, setPendingLimit] = useState(20);
  const [glossaryLimit, setGlossaryLimit] = useState(48);

  const handleBulkEnrich = async () => {
    const teasToEnrich = localProducts.filter(p => !p.lore && p.type !== 'Teaware' && p.type !== 'Misc');
    
    if (teasToEnrich.length === 0) {
        showToast("All teas already have wisdom.", "success");
        return;
    }

    setIsEnriching(true);
    setEnrichProgress({ current: 0, total: teasToEnrich.length, currentName: '' });
    let successCount = 0;
    let failCount = 0;

    const delay = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

    try {
        for (let i = 0; i < teasToEnrich.length; i++) {
            const tea = teasToEnrich[i];
            setEnrichProgress({ current: i + 1, total: teasToEnrich.length, currentName: tea.productName });
            try {
                const prompt = aiPromptTemplate
                    .replace('{{productName}}', tea.productName)
                    .replace('{{type}}', tea.type);

                const data = await api.generateWisdom(prompt);

                await api.products.updateByDomain(tea.id, {
                    lore: data.lore,
                    tasting_notes: data.tastingNotes,
                    chinese_name: tea.chineseName || data.chineseName || '',
                    origin_region: tea.originRegion || data.originRegion || '',
                    processing_notes: data.processingNotes || '',
                    terroir: data.terroir || '',
                    mood: data.mood || '',
                    experience: data.experience || '',
                    is_custom_wisdom: false,
                    show_wisdom: false,
                });

                successCount++;
                await delay(500);
            } catch (err) {
                console.error(`Failed to enrich ${tea.productName}:`, err);
                failCount++;
            }
        }
    } catch (error: any) {
        console.error("Bulk enrich error:", error);
        showToast("Bulk enrichment failed.", "error");
    } finally {
        setIsEnriching(false);
        setEnrichProgress(null);
        onRefresh();
        showToast(`Enrichment complete. ${successCount} succeeded, ${failCount} failed.`, successCount > 0 ? 'success' : 'error');
    }
  };

  const handleResetDatabase = async () => {
    if (resetInput !== 'delete') return;
    setIsResetting(true);
    try {
        await api.rpc.truncateAll();
        showToast("Database wiped.", 'success');
        setShowResetConfirm(false);
        onRefresh();
    } catch (error: any) {
        setShowResetConfirm(false);
        setShowMaintenanceModal(true);
        showToast("Wipe failed. Permissions error.", 'error');
    } finally {
        setIsResetting(false);
    }
  };

  const handleResetStockVerification = async () => {
    try {
      await api.rpc.resetStockVerification();
      setLocalProducts(prev => prev.map(p => ({ ...p, stockVerifiedAt: null })));
      setShowVerificationResetConfirm(false);
      onRefresh();
      showToast('Verification reset, ready for a new stock check', 'success');
    } catch (err: any) {
      showToast(`Reset failed: ${err.message}`, 'error');
    }
  };

  // --- REVIEW FEED HANDLERS ---

  const handleApproveOne = async (product: Product) => {
    setApprovingIds(prev => new Set([...prev, product.id]));
    const draft = reviewDrafts[product.id] || {};
    const wasEdited = (
      (draft.lore || '') !== (product.lore || '') ||
      (draft.terroir || '') !== (product.terroir || '') ||
      (draft.processingNotes || '') !== (product.processingNotes || '') ||
      (draft.mood || '') !== (product.mood || '') ||
      (draft.experience || '') !== (product.experience || '')
    );
    try {
      await api.products.updateByDomain(product.id, {
        lore: draft.lore || product.lore,
        terroir: draft.terroir || '',
        processing_notes: draft.processingNotes || '',
        mood: draft.mood || '',
        experience: draft.experience || '',
        tasting_notes: Array.isArray(draft.tastingNotes) ? draft.tastingNotes : product.tastingNotes,
        show_wisdom: true,
        is_custom_wisdom: wasEdited,
      });
      setLocalProducts(prev => prev.map(p => p.id === product.id ? { ...p, showWisdom: true, isCustomWisdom: wasEdited } : p));
      setReviewDrafts(prev => { const n = { ...prev }; delete n[product.id]; return n; });
    } catch (err: any) {
      showToast(`Approve failed: ${err.message}`, 'error');
    } finally {
      setApprovingIds(prev => { const n = new Set(prev); n.delete(product.id); return n; });
    }
  };

  const handleApproveAll = async () => {
    const pending = processedProducts;
    try {
      await Promise.all(pending.map(p => {
        const draft = reviewDrafts[p.id] || {};
        const wasEdited = (
          (draft.lore || '') !== (p.lore || '') ||
          (draft.terroir || '') !== (p.terroir || '') ||
          (draft.processingNotes || '') !== (p.processingNotes || '') ||
          (draft.mood || '') !== (p.mood || '') ||
          (draft.experience || '') !== (p.experience || '')
        );
        return api.products.updateByDomain(p.id, {
          lore: draft.lore || p.lore,
          terroir: draft.terroir || '',
          processing_notes: draft.processingNotes || '',
          mood: draft.mood || '',
          experience: draft.experience || '',
          tasting_notes: Array.isArray(draft.tastingNotes) ? draft.tastingNotes : p.tastingNotes,
          show_wisdom: true,
          is_custom_wisdom: wasEdited,
        });
      }));
      showToast(`${pending.length} teas approved`, 'success');
      onRefresh();
    } catch (err: any) {
      showToast(`Approve all failed: ${err.message}`, 'error');
      onRefresh();
    }
  };

  const handleDiscardOne = async (productId: string) => {
    try {
      await api.products.updateByDomain(productId, { lore: '', show_wisdom: false });
      setLocalProducts(prev => prev.map(p => p.id === productId ? { ...p, lore: '', showWisdom: false } : p));
      setReviewDrafts(prev => { const n = { ...prev }; delete n[productId]; return n; });
    } catch (err: any) {
      showToast(`Discard failed: ${err.message}`, 'error');
    }
  };

  const handleDiscardAll = async () => {
    const pending = processedProducts;
    try {
      await Promise.all(pending.map(p => api.products.updateByDomain(p.id, { lore: '', show_wisdom: false })));
      showToast(`${pending.length} teas discarded`, 'info');
      onRefresh();
    } catch (err: any) {
      showToast(`Discard all failed: ${err.message}`, 'error');
      onRefresh();
    }
  };

  const handleRegenerateOne = async (product: Product) => {
    setRegeneratingId(product.id);
    try {
      const prompt = aiPromptTemplate
        .replace('{{productName}}', product.productName)
        .replace('{{type}}', product.type);
      const data = await api.generateWisdom(prompt);
      setReviewDrafts(prev => ({
        ...prev,
        [product.id]: {
          lore: data.lore || '',
          terroir: data.terroir || '',
          processingNotes: data.processingNotes || '',
          mood: data.mood || '',
          experience: data.experience || '',
          tastingNotes: data.tastingNotes || [],
          chineseName: data.chineseName || product.chineseName || '',
          originRegion: data.originRegion || product.originRegion || '',
        }
      }));
      showToast("Regenerated, review the new content", 'success');
    } catch (err: any) {
      showToast(`Regeneration failed: ${err.message}`, 'error');
    } finally {
      setRegeneratingId(null);
    }
  };

  // --- COMPONENTS ---
  // Canonical column header, font-serif text-ui-11 uppercase tracking-display text-tea-text-sec.
  // Numeric columns (grams, retail/g, cost, capacity, units) right-align; everything else left.
  const RIGHT_ALIGN_KEYS = new Set(['wayAmount', 'wayCost', 'wayCostPerGram',
    'stockGrams', 'pricePerGramUSD', 'costAmount', 'costPerGramUSD', 'shippingRatePerKg', 'capacityMl', 'quantityUnits',
  ]);
  const SortHeader = ({ colKey, label, align: alignProp, sticky, forceLeft, resizable }: { colKey: keyof Product, label: string, align?: 'left' | 'right' | 'center', sticky?: boolean, forceLeft?: boolean, resizable?: boolean }) => {
      // On the mobile swipe table every column reads left-aligned (Adrian's call:
      // numbers sit under their header, not flush-right across a gap). forceLeft
      // overrides the numeric right-align that desktop still uses.
      if (colKey === ('photo' as keyof Product)) return <th aria-label="Photo" className="border-b border-tea-border" />;
      const align: 'left' | 'right' | 'center' = forceLeft ? 'left' : (alignProp ?? (RIGHT_ALIGN_KEYS.has(colKey as string) ? 'right' : 'left'));
      const sortIndex = inventorySortConfig.findIndex(s => s.key === colKey);
      const sortEntry = sortIndex >= 0 ? inventorySortConfig[sortIndex] : null;
      const showBadge = inventorySortConfig.length > 1 && sortEntry;
      const ariaSort = sortEntry ? (sortEntry.direction === 'asc' ? 'ascending' : 'descending') : 'none';
      // The pinned Product header sits at the cross of the two sticky axes
      // (top from the sticky thead, left from this), so it needs a solid bg and
      // a z above its sibling header cells. Background matches the surface card
      // (not tea-bg); no divider or shadow so the pinned column blends instead
      // of reading as a separate slab.
      const stickyCls = sticky
        ? 'sticky left-0 z-[21] bg-tea-surface'
        : '';
      return (
        // A header label wider than its fixed column used to spill past the
        // table's own edge, making the header row measurably wider than the rows
        // beneath it. Clipping keeps every horizontal band exactly one ledger wide.
        <th
          aria-sort={ariaSort}
          className={`relative overflow-hidden font-sans ${isMobile ? 'text-ui-11 tracking-caps' : 'text-ui-10 tracking-[0.12em]'} uppercase text-tea-text-dim font-medium px-3 py-1 border-b border-tea-border ${align === 'right' ? 'text-right' : align === 'center' ? 'text-center' : 'text-left'} ${stickyCls}`}
        >
          <button
            type="button"
            onClick={() => handleSort(colKey)}
            className={`group inline-flex items-center gap-1 hover:text-tea-text transition-colors select-none min-h-[24px] ${align === 'right' ? 'justify-end' : align === 'center' ? 'justify-center' : 'justify-start'}`}
            aria-label={`Sort by ${label}${sortEntry ? `, currently ${sortEntry.direction === 'asc' ? 'ascending' : 'descending'}` : ''}`}
          >
             {label}
             <span className="flex-shrink-0 inline-flex items-center">
              {sortEntry ? (
                <>
                  {sortEntry.direction === 'asc' ? <ArrowUp size={10} className="ml-1 text-tea-readgold" /> : <ArrowDown size={10} className="ml-1 text-tea-readgold" />}
                  {showBadge && (
                    <span
                      className="ml-1 inline-flex items-center justify-center min-w-[14px] h-[14px] px-1 rounded-full bg-tea-readgold/15 text-ui-9 text-tea-readgold font-bold leading-none tabular-nums"
                      title={`Sort priority ${sortIndex + 1} of ${inventorySortConfig.length}`}
                      aria-label={`sort priority ${sortIndex + 1}`}
                    >
                      {sortIndex + 1}
                    </span>
                  )}
                </>
              ) : <ArrowUpDown size={10} className="opacity-0 group-hover:opacity-100 text-tea-text-dim ml-1 transition-opacity" />}
             </span>
          </button>
          {/* Mobile-only drag-to-resize handle on the column's right edge. Pointer
              events cover touch and mouse; stopPropagation keeps a drag off the
              sort button so tapping the label still sorts. The live width is
              written to the store (which mobileColPxWidth reads) and is already
              persisted on release. */}
          {resizable && (
            <span
              role="separator"
              aria-orientation="vertical"
              aria-label={`Resize ${label} column`}
              className="absolute top-0 right-0 h-full w-4 cursor-col-resize touch-none select-none flex items-center justify-center group/resize"
              onClick={(e) => { e.stopPropagation(); }}
              onPointerDown={(e) => {
                e.stopPropagation();
                e.preventDefault();
                colResizeRef.current = {
                  key: colKey as string,
                  startX: e.clientX,
                  startWidth: mobileColPxWidth(colKey as string),
                  pointerId: e.pointerId,
                };
                (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
              }}
              onPointerMove={(e) => {
                const drag = colResizeRef.current;
                if (!drag || drag.pointerId !== e.pointerId) return;
                e.stopPropagation();
                const next = Math.max(MIN_MOBILE_COL_PX, drag.startWidth + (e.clientX - drag.startX));
                setInventoryMobileColWidth(drag.key, next);
              }}
              onPointerUp={(e) => {
                if (!colResizeRef.current || colResizeRef.current.pointerId !== e.pointerId) return;
                e.stopPropagation();
                try { (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId); } catch { /* no-op */ }
                colResizeRef.current = null;
              }}
              onPointerCancel={() => { colResizeRef.current = null; }}
            >
              {/* Thin visible grip line, brighter on hover/drag. */}
              <span className="block h-4 w-px bg-tea-border group-hover/resize:bg-tea-gold/50" />
            </span>
          )}
        </th>
      );
  };

  // --- FEATURE 5: Panel keyboard shortcuts ---
  useEffect(() => {
    if (!panelProduct) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { setPanelProduct(null); e.preventDefault(); return; }
      // Never steal arrow keys while the user is typing in a field, they need
      // them to move the text cursor (e.g. editing a stock value in the panel).
      if (isTyping(e.target)) return;
      const goTo = (next: Product | undefined) => {
        if (!next) return;
        setPanelProduct(next);
        document.querySelector(`[data-product-id="${next.id}"]`)
          ?.scrollIntoView({ block: 'nearest' });
        e.preventDefault();
      };
      if (e.key === 'ArrowUp') {
        const idx = productIndexMap.get(panelProduct.id) ?? -1;
        if (idx > 0) goTo(processedProducts[idx - 1]);
      } else if (e.key === 'ArrowDown') {
        const idx = productIndexMap.get(panelProduct.id) ?? -1;
        if (idx < processedProducts.length - 1) goTo(processedProducts[idx + 1]);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [panelProduct, processedProducts, setPanelProduct]);

  // Selection keys: ⌘A every tea on screen, Escape lets go of them.
  useShortcuts('Stock', [{ keys: ['⌘', 'A'], label: 'Choose every tea', match: commandKey('a'), run: () => { if (!isEditMode) setSelectedIds(new Set(processedProducts.map(p => p.id))); } },
    { keys: ['Esc'], label: 'Let go of the chosen teas', match: event => event.key === 'Escape' && selectedIds.size > 0, run: () => { setSelectedIds(new Set()); lastSelectedIdxRef.current = null; } }], !panelProduct);

  // Long-press timers now live inside InventoryRow instances and clean up on unmount.

  // --- FEATURE 6: KEYBOARD NAVIGATION ---
  useEffect(() => {
    if (!isEditMode || panelProduct) { setFocusedCell(null); return; }
    const handler = (e: KeyboardEvent) => {
      if (!focusedCell) {
        if (e.key === 'ArrowDown') { setFocusedCell({ row: 0, col: 0 }); e.preventDefault(); }
        return;
      }
      const maxRow = processedProducts.length - 1;
      const maxCol = visibleCols.length - 1;
      if (e.key === 'ArrowDown') { setFocusedCell(prev => prev ? { ...prev, row: Math.min(prev.row + 1, maxRow) } : null); e.preventDefault(); }
      else if (e.key === 'ArrowUp') { setFocusedCell(prev => prev ? { ...prev, row: Math.max(prev.row - 1, 0) } : null); e.preventDefault(); }
      else if (e.key === 'ArrowRight' || e.key === 'Tab') { setFocusedCell(prev => prev ? { ...prev, col: Math.min(prev.col + 1, maxCol) } : null); if (e.key === 'Tab') e.preventDefault(); }
      else if (e.key === 'ArrowLeft') { setFocusedCell(prev => prev ? { ...prev, col: Math.max(prev.col - 1, 0) } : null); e.preventDefault(); }
      else if (e.key === 'Enter' && focusedCell) {
        const cellId = `ghost-${focusedCell.row}-${focusedCell.col}`;
        const el = document.getElementById(cellId);
        if (el) (el as HTMLInputElement).focus();
        e.preventDefault();
      }
      else if (e.key === 'Escape') { setFocusedCell(null); e.preventDefault(); }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [isEditMode, focusedCell, processedProducts.length, visibleCols.length]);

  // Auto-scroll focused cell into view
  useEffect(() => {
    if (focusedCell) {
      const cellId = `cell-${focusedCell.row}-${focusedCell.col}`;
      document.getElementById(cellId)?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
  }, [focusedCell]);

  // --- FEATURE 7: BULK EDIT HANDLERS ---
  const toggleSelectId = (id: string, idx: number, shiftKey = false) => {
    if (shiftKey && lastSelectedIdxRef.current !== null) {
      // Memoised rows can hold an older copy of this function, so read the
      // latest lists from refs, and walk the order the rows are drawn in.
      const anchorId = processedProductsRef.current[lastSelectedIdxRef.current]?.id ?? null;
      const rendered = renderedRowIds(groupedProductsRef.current, collapsedGroupsRef.current, processedProductsRef.current);
      const rangeIds = shiftRangeIds(rendered, anchorId, id);
      const adding = !selectedIdsRef.current.has(id);
      setSelectedIds(prev => {
        const next = new Set(prev);
        rangeIds.forEach(rid => adding ? next.add(rid) : next.delete(rid));
        return next;
      });
    } else {
      setSelectedIds(prev => {
        const next = new Set(prev);
        if (next.has(id)) next.delete(id); else next.add(id);
        return next;
      });
    }
    lastSelectedIdxRef.current = idx;
  };

  const toggleSelectAll = () => {
    if (selectedIds.size === processedProducts.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(processedProducts.map(p => p.id)));
    }
  };

  const rowEditing = useStockRowEditing({ groupBy: inventoryGroupBy, category: inventoryCategory, products: processedProducts, allProducts: localProducts,
    incoming: effectiveIncomingByProductId, isMobile, setExpandedRowId, openRecord: stableOpenPanel, openSupplier: stableOpenSupplier,
    openListingReview: setListingReviewProductId, startTasting: setPersonalTastingProduct, onUpdate: handleProductUpdate, onMovementRecorded: handleMovementRecorded });
  const { openTea } = rowEditing;
  // Declared after toggleSelectId so useCallback deps resolve correctly.
  // The row body SELECTS, it never opens the edit panel (that door is the rail's
  // Edit button now). Plain click = single-select, replacing any prior selection;
  // clicking the already-single-selected row deselects it. Cmd/Ctrl-click and
  // shift-click ADD to the selection (toggle / range). Long-press on mobile adds
  // too (stableLongPressSelect).
  //
  // WHILE THE PANEL IS OPEN the row body means something different: it moves the
  // panel to that tea, the same motion as the panel's own prev/next arrows. The
  // panel is a lens on one record, so clicking down the list should walk the lens
  // along; closing it on every click made the list unbrowsable once open, and
  // there was nothing to gain from it because panel edits write per field as you
  // leave them rather than waiting on a save.
  const stableRowClick = useCallback((productId: string, globalIdx: number, e: React.MouseEvent) => {
    if (isEditModeRef.current) return;
    // A sample row opens its sampling beneath it, one at a time (canvas option A,
    // 2026-10-11). Cmd or Ctrl still selects a bought sample for bulk actions.
    const clicked = processedProductsRef.current.find(product => product.id === productId);
    if (clicked && isSampleRow(clicked) && !(e.metaKey || e.ctrlKey || e.shiftKey)) {
      setOpenSampleId(prev => (prev === productId ? null : productId));
      return;
    }
    // A Curate-only sample cannot be selected for bulk product actions.
    if (isCurateRow(productId)) return;
    if (e.metaKey || e.ctrlKey) {
      toggleSelectId(productId, globalIdx, false);
      return;
    }
    if (e.shiftKey) {
      e.preventDefault();
      toggleSelectId(productId, globalIdx, true);
      return;
    }
    const openPanelId = panelProductRef.current?.id ?? null;
    if (openPanelId) {
      // Clicking the tea already in the panel is a no-op: the way out is the
      // panel's own close, not a second tap on the row that is being shown.
      if (openPanelId === productId) return;
      const next = processedProductsRef.current.find(product => product.id === productId);
      if (next) {
        setPanelProduct(next);
        setSelectedIds(new Set([productId]));
        lastSelectedIdxRef.current = globalIdx;
        return;
      }
      // A row we cannot resolve to a record: fall through to the old behavior
      // rather than leaving the panel showing a tea that is no longer listed.
      setPanelProduct(null);
    }
    // A plain click changes the tea where it sits (Adrian, 2026-11-25): on the
    // laptop its editor opens under the row, on a phone its panel rises over the
    // list. Selecting for bulk work stays on Cmd/Ctrl-click, Shift-click and a
    // long press, so a plain click clears any selection.
    if (selectedIdsRef.current.size > 0) {
      setSelectedIds(new Set());
      lastSelectedIdxRef.current = null;
    }
    openTea(productId);
  }, [toggleSelectId, setPanelProduct, openTea]);

  const stableLongPressSelect = useCallback((productId: string, globalIdx: number) => {
    toggleSelectId(productId, globalIdx, false);
  }, [toggleSelectId]);

  // Long-press toggles the inline quick-edit panel for that one row. The panel
  // renders as an extra full-width row directly under the long-pressed row and
  // slides down (the old expand-under-the-tea feel). Long-pressing the same row
  // again collapses it; only one row is ever expanded at a time. The row's tap
  // still selects.
  const stableLongPressQuickEdit = useCallback((productId: string, _globalIdx: number) => {
    if (isCurateRow(productId)) return;
    setExpandedRowId(prev => (prev === productId ? null : productId));
  }, []);

  const handleBulkApply = async () => {
    if (selectedIds.size === 0 || !bulkField) return;
    const fieldDef = BULK_EDIT_FIELDS.find(f => f.key === bulkField);
    const parsedValue = fieldDef?.type === 'boolean' ? bulkValue === 'true' : bulkValue;
    setIsBulkApplying(true);
    try {
      const results = await Promise.allSettled(
        [...selectedIds].map(id => handleProductUpdate(id, bulkField as keyof Product, parsedValue, { throwOnError: true }))
      );
      const succeeded = results.filter(r => r.status === 'fulfilled').length;
      const failed = results.length - succeeded;
      showToast(failed > 0 ? `Updated ${succeeded}, failed ${failed}` : `Updated ${succeeded} items`, failed > 0 ? 'error' : 'success');
      setSelectedIds(new Set());
    } catch (err: any) {
      showToast(`Bulk update failed: ${err.message}`, 'error');
    } finally {
      setIsBulkApplying(false);
    }
  };

  const handleBulkVisibility = async (makePublic: boolean) => {
    setIsBulkApplying(true);
    try {
      const results = await Promise.allSettled(
        [...selectedIds].map(id => handleProductUpdate(id, 'isPublic', makePublic, { throwOnError: true }))
      );
      const failedIds = [...selectedIds].filter((_, index) => results[index].status === 'rejected');
      const succeeded = results.length - failedIds.length;
      const firstFailure = results.find(result => result.status === 'rejected');
      const reason = firstFailure?.reason instanceof Error ? ` ${firstFailure.reason.message}` : '';
      const action = makePublic ? 'Public listing enabled' : 'Public listing disabled';
      showToast(
        failedIds.length > 0 ? `${action} for ${succeeded}. Failed ${failedIds.length}.${reason}` : `${action} for ${succeeded} items.`,
        failedIds.length > 0 ? 'error' : 'success'
      );
      setSelectedIds(new Set(failedIds));
      lastSelectedIdxRef.current = null;
    } catch (err: any) {
      showToast(`Bulk update failed: ${err.message}`, 'error');
    } finally {
      setIsBulkApplying(false);
    }
  };

  // Rail Star action, toggle isFeatured across the selection. Reads the current
  // selection's prevailing state and flips it: if every selected row is already
  // featured, un-feature them all; otherwise feature them all.
  const handleBulkFeature = async () => {
    const ids = [...selectedIds];
    if (ids.length === 0) return;
    const allFeatured = ids.every(id => localProducts.find(p => p.id === id)?.isFeatured);
    const makeFeatured = !allFeatured;
    setIsBulkApplying(true);
    try {
      const results = await Promise.allSettled(
        ids.map(id => handleProductUpdate(id, 'isFeatured', makeFeatured, { throwOnError: true }))
      );
      const succeeded = results.filter(r => r.status === 'fulfilled').length;
      const failed = results.length - succeeded;
      showToast(
        failed > 0 ? `${makeFeatured ? 'Featured' : 'Unfeatured'} ${succeeded}, failed ${failed}` : `${makeFeatured ? 'Featured' : 'Unfeatured'} ${succeeded} item${succeeded !== 1 ? 's' : ''}`,
        failed > 0 ? 'error' : 'success'
      );
      setSelectedIds(new Set());
      lastSelectedIdxRef.current = null;
    } catch (err: any) {
      showToast(`Bulk update failed: ${err.message}`, 'error');
    } finally {
      setIsBulkApplying(false);
    }
  };

  // Rail Archive action, set status to Archived across the selection.
  const handleBulkArchive = async () => {
    const ids = [...selectedIds];
    if (ids.length === 0) return;
    setIsBulkApplying(true);
    try {
      const results = await Promise.allSettled(
        ids.map(id => handleProductUpdate(id, 'status', 'Archived', { throwOnError: true }))
      );
      const succeeded = results.filter(r => r.status === 'fulfilled').length;
      const failed = results.length - succeeded;
      showToast(
        failed > 0 ? `Archived ${succeeded}, failed ${failed}` : `Archived ${succeeded} item${succeeded !== 1 ? 's' : ''}`,
        failed > 0 ? 'error' : 'success'
      );
      setSelectedIds(new Set());
      lastSelectedIdxRef.current = null;
    } catch (err: any) {
      showToast(`Bulk update failed: ${err.message}`, 'error');
    } finally {
      setIsBulkApplying(false);
    }
  };

  // Rail Edit action, open the full ProductEditPanel for the single selected row.
  // Edit toggles the full panel: press once to open, again to close it down.
  const handleRailEdit = () => {
    if (selectedIds.size !== 1) return;
    const id = [...selectedIds][0];
    if (panelProduct && panelProduct.id === id) { setPanelProduct(null); return; }
    const product = processedProducts.find(p => p.id === id) ?? localProducts.find(p => p.id === id);
    if (product) setPanelProduct(product);
  };

  const selectedRailProduct = selectedIds.size === 1
    ? processedProducts.find(product => product.id === [...selectedIds][0])
      ?? localProducts.find(product => product.id === [...selectedIds][0])
      ?? null
    : null;
  const selectedPersonalTasting = selectedRailProduct
    ? effectivePersonalTastingByProductId[selectedRailProduct.id] ?? { count: 0 }
    : { count: 0 };

  // Spreadsheet-style row action: if the clicked product is in the selection, apply to all selected
  const handleSelectionAwareUpdate = useCallback(async (product: Product, field: keyof Product, value: any) => {
    if (selectedIdsRef.current.size > 0 && selectedIdsRef.current.has(product.id)) {
      setIsBulkApplying(true);
      try {
        const results = await Promise.allSettled(
          [...selectedIdsRef.current].map(id => handleProductUpdate(id, field, value, { throwOnError: true }))
        );
        const succeeded = results.filter(r => r.status === 'fulfilled').length;
        const failed = results.length - succeeded;
        showToast(failed > 0 ? `Updated ${succeeded}, failed ${failed}` : `Updated ${succeeded} items`, failed > 0 ? 'error' : 'success');
      } catch (err: any) {
        showToast(`Update failed: ${err.message}`, 'error');
      } finally {
        setIsBulkApplying(false);
      }
    } else {
      handleProductUpdate(product.id, field, value);
    }
  }, [handleProductUpdate, showToast, setIsBulkApplying]);

  // The phone tea page's action row (stage 2, todo/plans/stock-phone-by-supplier.md)
  // runs the selection bar's own handlers on that one tea. They read the
  // selection, so the tea is selected first and the handler runs once the
  // selection has rendered, never against the selection before it.
  const [pendingTeaAction, setPendingTeaAction] = useState<{ action: TeaAction; id: string } | null>(null);
  const handleTeaAction = useCallback((action: TeaAction, product: Product) => {
    setSelectedIds(new Set([product.id]));
    setPendingTeaAction({ action, id: product.id });
  }, []);

  // Send selected products to a new sample set and navigate to /admin/samples
  useEffect(() => {
    if (!pendingTeaAction) return;
    if (selectedIds.size !== 1 || !selectedIds.has(pendingTeaAction.id)) return;
    const { action, id } = pendingTeaAction;
    setPendingTeaAction(null);
    const product = localProducts.find(p => p.id === id);
    switch (action) {
      case 'collect': setAddToCollectionOpen(true); break;
      case 'publish': void handleBulkVisibility(true); break;
      case 'invoice': setInvoiceFromInventoryOpen(true); break;
      case 'star': void handleBulkFeature(); break;
      case 'sample': handleSendToSamples(); break;
      case 'share': setShareToNetworkOpen(true); break;
      case 'archive': void handleBulkArchive(); break;
      case 'journal': {
        const summary = effectivePersonalTastingByProductId[id] ?? { count: 0 };
        if (summary.count > 0) navigate(buildPersonalJournalHref(id, summary));
        else if (product) setPersonalTastingProduct(product);
        break;
      }
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingTeaAction, selectedIds]);

  const handleSendToSamples = () => {
    const selected = localProducts.filter(p => selectedIds.has(p.id));
    if (selected.length === 0) return;
    const newSet = createEmptySampleSet({ purpose: 'sourcing' });
    newSet.name = `Inventory: ${new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}`;
    const newSamples = selected.map(p => ({
      ...createEmptySample(newSet.id),
      name: p.productName || p.givenName,
      chineseName: p.chineseName || undefined,
      type: p.type as TeaType,
      year: p.year,
      originRegion: p.originRegion,
      productId: p.id,
    }));
    newSet.sampleIds = newSamples.map(s => s.id);
    addSampleSet(newSet);
    newSamples.forEach(s => addSample(s));
    setActiveSet(newSet.id);
    setSelectedIds(new Set());
    lastSelectedIdxRef.current = null;
    navigate(`/admin/compass?sampleOrder=manage&set=${encodeURIComponent(newSet.id)}`);
  };

  // Hooks above every early return below (Incoming, loading, error), or React
  // crashes with "Rendered more hooks" when the view switches.
  // On the phone, previous / next on the tea page step through the tea's own
  // group ("1 / 20 from Lidia"), so walking one supplier's shelf stays in it.
  const panelGroup = useMemo(() => {
    if (!phoneList || !panelProduct || phoneGroupBy === 'none') return null;
    return groupStock(processedProducts, phoneGroupBy, effectiveIncomingByProductId).find(g => g.products.some(p => p.id === panelProduct.id)) ?? null;
  }, [phoneList, panelProduct, phoneGroupBy, processedProducts, effectiveIncomingByProductId]);

  const cardNextStep = useStockNextStep(stableOpenPanel, id => { setListingReviewProductId(id); rooms.openFull?.(id); });

  const receiptId = searchParams.get('receipt');

  if (searchParams.get('incoming') === '1' && !receiptId) return <Navigate to="/admin/purchase-orders?view=coming" replace/>;
  if (receiptId) {
    return <div className="h-full flex flex-col overflow-hidden bg-tea-bg"><IncomingReceiptsPanel receiptId={receiptId} onClose={() => { const next = new URLSearchParams(searchParams); next.delete('incoming'); next.delete('receipt'); setSearchParams(next); }} /></div>;
  }

  if (isLoading) {
    return <PageOutline />;
  }

  if (isError) {
    return (
      <div className="flex flex-col items-center text-center max-w-sm mx-auto py-20 px-6" role="alert">
        <AlertTriangle size={28} strokeWidth={1.25} className="text-tea-error mb-3" aria-hidden="true" />
        <div className="font-display text-ui-17 text-tea-text">Failed to load inventory</div>
        <p className="text-ui-12 text-tea-text-sec leading-relaxed mt-2">
          {error?.message || 'Could not connect to the server. Please check your connection and try again.'}
        </p>
        <button
          onClick={onRefresh}
          className="mt-4 inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-tea-border text-tea-text-sec hover:text-tea-text hover:bg-tea-accent-sub transition-colors text-xs"
        >
          <RefreshCw size={13} aria-hidden="true" />
          <span>Try again</span>
        </button>
      </div>
    );
  }

  // Reserve room on the right for the fixed ProductEditPanel and/or the action
  // rail so the spreadsheet never hides under either. On mobile the edit panel
  // is a full-screen overlay (no margin needed for it), but the action rail is a
  // 60px edge strip on EVERY screen size, so the row content must give up that
  // 60px when the rail is open or the stock number and price hide beneath it.
  const contentRightMargin = isMobile
    ? (railOpen && !phoneList ? INVENTORY_ACTION_RAIL_WIDTH : 0)
    : (railOpen ? INVENTORY_ACTION_RAIL_WIDTH : 0);

  // Sort keys shared by the desktop Sort menu and the mobile Adjust fold.
  const SORT_OPTIONS: ReadonlyArray<readonly [keyof Product, string]> = [
    ['type', 'Type'], ['productName', 'Name'], ['stockGrams', 'Stock'],
    ['pricePerGramUSD', 'Price/g'], ['costAmount', 'Cost'], ['costPerGramUSD', 'Cost/g'],
    ['year', 'Year'], ['originRegion', 'Origin'], ['vendor', 'Source'], ['writtenOn', 'Written'],
  ];

  // Desktop chrome buttons are mono micro-labels. Serif is reserved for navigation
  // (corpus + lens); actions never wear the serif.
  const chromeBtn = 'tap-target font-mono text-ui-11 uppercase tracking-[0.08em] text-tea-text-sec hover:text-tea-text';

  // Big, thumb-reachable action row for the mobile bottom sheets.
  const actionRow = 'w-full flex items-center gap-3 px-3 py-3.5 rounded-xl text-left text-base transition-colors disabled:opacity-50';

  const categoryViews = (savedViews.length > 0 ? savedViews : activeDefaultViews).filter(view => inventoryCategory === 'teaware' ? view.id.includes('teaware') : !view.id.includes('teaware'));
  const draftsView = { ...activeDefaultViews[0], id: 'stock-drafts', name: 'Drafts', filterType: 'Drafts' };
  const stockViews = canReviewDrafts ? [categoryViews[0] ?? activeDefaultViews[0], draftsView, ...categoryViews.slice(1)] : categoryViews;
  const selectedStockViewId = draftMode ? draftsView.id : (filterType === 'Samples' && stockViews.find(v => v.filterType === 'Samples')?.id) || activeViewId;
  const categoryDrafts = localProducts.filter(product => product.status === 'Draft' && (product.type === 'Teaware') === (inventoryCategory === 'teaware'));
  const readyDrafts = categoryDrafts.filter(product => isInventoryDraftReady(product, effectiveIncomingByProductId[product.id]));
  const stockViewLabel = (view: typeof stockViews[number]) => view.filterType === 'All' ? (inventoryCategory === 'tea' ? 'All teas' : 'All teaware') : view.filterType === 'Working' ? 'Shop stock' : view.name || VIEW_FILTER_LABELS[view.filterType] || view.filterType;
  const selectStockView = (view: typeof stockViews[number]) => {
    setGlossaryMode(false);
    setSearchParams(current => withParam(withParam(view.filterType === 'Samples' ? withParam(current, 'place', null) : current, 'view', view.id === draftsView.id ? 'drafts' : view.filterType === 'Samples' ? 'samples' : null), 'triage', null));
    if (view.filterType === 'Samples') setFilterType(current => current === 'Pending' ? 'All' : current); else if (view.id !== draftsView.id) {
      setActiveView(view.id);
      setFilterType(view.filterType);
    }
  };
  const customStockView = stockViews.find(view => view.id === activeViewId
    && ![...DEFAULT_TEA_VIEWS, ...DEFAULT_TEAWARE_VIEWS].some(defaultView => defaultView.id === view.id));
  const removeCustomStockView = () => {
    if (!customStockView) return;
    deleteView(customStockView.id);
    selectStockView(activeDefaultViews[0]);
    setShowOptions(false);
  };
  const deleteStockViewAction = customStockView && (
    <button type="button" onClick={removeCustomStockView}
      aria-label={`Delete ${customStockView.name} view`}
      className={isMobile ? `${actionRow} text-tea-text hover:bg-tea-surface` : 'tap-target px-3 py-2 text-left text-ui-12 text-tea-text-sec hover:text-tea-text hover:bg-tea-bg flex items-center gap-2'}>
      <Trash2 size={isMobile ? 18 : 15} aria-hidden="true" />Delete saved view
    </button>
  );
  const currentSort = inventorySortConfig[0] || { key: 'productName' as keyof Product, direction: 'asc' as const };
  const stockBrowse: StockBrowseProps = { tea: inventoryCategory === 'tea', type: teaTypeFilter, tasting: tastingFilter, supplier: vendorFilter,
    types: [...new Set([...products.filter(product => product.type !== 'Teaware').map(product => product.type), ...(filterType === 'Samples' ? (curateSampleHoldings.data ?? []).map(holding => String(holding.entry.type ?? '')) : [])].filter(Boolean).map(inventoryTeaType))].sort((a, b) => a.localeCompare(b)),
    onType: value => setSearchParams(params => withParam(params, 'teaType', value || null), { replace: true }),
    suppliers: [...new Set([...vendorSuggestions.map(supplier => supplier.name), ...(filterType === 'Samples' ? (curateSampleHoldings.data ?? []).map(holding => String(holding.entry.vendor_name ?? '').trim()).filter(Boolean) : []), ...(vendorFilter ? [vendorFilter] : [])])].sort((a, b) => a.localeCompare(b)),
    onSupplier: value => setSearchParams(params => withParam(params, 'vendor', value || null), { replace: true }),
    view: selectedStockViewId || stockViews[0]?.id || '', views: stockViews.map(view => ({ value: view.id, label: stockViewLabel(view), filter: view.filterType })),
    onView: id => { const view = stockViews.find(view => view.id === id); if (view) selectStockView(view); },
    onTasting: value => setSearchParams(params => withParam(params, 'tasting', value || null), { replace: true }),
    onClearAll: () => {
      const everything = stockViews.find(view => view.filterType === 'All');
      if (everything) selectStockView(everything);
      setSearchParams(params => withParam(withParam(withParam(withParam(params, 'view', null), 'teaType', null), 'vendor', null), 'tasting', null), { replace: true }); // history: refine
    } };
  const adjustSheet = <StockViewOptions open={showAdjust} onOpenChange={setShowAdjust}
      groupValue={phoneList ? phoneGroupBy : inventoryGroupBy || 'vendor'}
      groupOptions={phoneList ? Object.entries(PHONE_GROUP_LABELS).map(([value, label]) => ({ value, label })) : GROUPBY_OPTIONS}
      onGroupChange={value => phoneList ? setPhoneGroupBy(value as PhoneGroupBy) : setInventoryGroupBy(value || 'vendor')}
      sortValue={currentSort.key} sortDirection={currentSort.direction} sortOptions={SORT_OPTIONS}
      onSortChange={key => setInventorySortConfig([{ key: key as keyof Product, direction: currentSort.direction }])}
      onSortDirectionChange={direction => setInventorySortConfig([{ key: currentSort.key, direction }])}
      priceMode={priceMode} onPriceModeChange={setPriceMode}

      columns={isMobile ? undefined : activeColumnDefs.map(col => ({ key: col.key, label: col.label, checked: inventoryColumns.includes(col.key), disabled: 'alwaysVisible' in col && col.alwaysVisible }))}
      onColumnChange={toggleInventoryColumn} onEdit={phoneList || isEditMode ? undefined : () => { setIsEditMode(true); setShowAdjust(false); }}
      fold={!phoneList && groupedProducts && groupedProducts.length > 0 ? { folded: groupedProducts.every(group => collapsedGroups.has(group.key)), onToggle: () => setFolds(groupedProducts.every(group => collapsedGroups.has(group.key)) ? new Set() : new Set([...collapsedGroups, ...groupedProducts.map(group => group.key)])) } : undefined}
      filters={phoneList ? <StockBrowseBar {...stockBrowse} sheet layout={{ cards: cardLayout, onChoose: next => { chooseStockLayout(next); setShowAdjust(false); } }} /> : undefined}
      previewCurrency={{ value: currency, options: rates.map(rate => rate.currency).concat(rates.some(rate => rate.currency === currency) ? [] : [currency]), onChange: value => setCurrency(value as typeof currency) }}
    />;
  const adjustMenu = <>
    <button type="button" onClick={() => setShowAdjust(true)} aria-haspopup="dialog" aria-expanded={showAdjust} className="tap-target inline-flex shrink-0 items-center gap-1.5 text-ui-12 text-tea-text-sec hover:text-tea-text" aria-label="View options"><SlidersHorizontal size={phoneList ? 20 : 15} aria-hidden="true" />{!phoneList && 'View options'}</button>
    {adjustSheet}
  </>;

  const corpusBtn = (active: boolean) => `tap-target relative font-display text-ui-20 font-medium leading-none px-0.5 ${active ? 'text-tea-gold after:absolute after:inset-x-0 after:-bottom-1 after:h-0.5 after:bg-tea-gold' : 'text-tea-text-sec hover:text-tea-text'}`;
  const openIncoming = () => {
    navigate('/admin/purchase-orders?view=coming');
    setShowOptions(false);
  };

  const contextChipGroup = (() => {
                      if (contextChips.length === 0) return null;
                      const chipBody = (chip: typeof contextChips[number]) => (
                        <>
                          <span className="shrink-0 font-mono text-ui-10 uppercase tracking-[0.08em] text-tea-text-dim">{chip.kind}</span>
                          <span className="min-w-0 max-w-[104px] truncate font-mono text-ui-11 text-tea-gold group-hover:text-tea-gold-lt">{chip.label}</span>
                        </>
                      );
                      const crowded = contextChips.length > 1;
                      return (
                        <>
                          <div className={`${crowded ? 'hidden lg:flex' : 'flex'} min-w-0 shrink items-center gap-2 md:gap-3`}>
                            {contextChips.map(chip => (
                              <span key={chip.key} data-testid={`inventory-context-${chip.key}`} className="flex min-w-0 shrink items-center gap-1">
                                {chip.back
                                  ? <Link to={chip.back} aria-label={`Back to ${chip.label} in Wisdom`} className="tap-target group flex min-w-0 items-baseline gap-1 hover:underline underline-offset-2">{chipBody(chip)}</Link>
                                  : <span className="flex min-w-0 items-baseline gap-1">{chipBody(chip)}</span>}
                                <button type="button" onClick={() => clearFilter(chip.key)} aria-label={`Clear the ${chip.kind.toLowerCase()} filter ${chip.label}`} className="tap-target shrink-0 justify-center font-mono text-ui-11 text-tea-gold hover:text-tea-gold-lt">×</button>
                              </span>
                            ))}
                          </div>
                          {crowded && (
                            <div className="shrink-0 lg:hidden" data-testid="inventory-context-folded">
                              {/* THE SAME READING AT BOTH WIDTHS. Folded, the
                                  control said "2 FILTERS", which is the one thing
                                  the operator already knew: the list is short.
                                  Naming the KINDS instead got back the word that
                                  says why, and swapped one mismatch for another:
                                  a chip is a kind in dim micro-caps beside a value
                                  in gold, and the fold was kinds in gold and no
                                  value at all, so gold meant the value on one side
                                  of the breakpoint and the kind on the other and
                                  neither control read as the other's shorthand.
                                  It is one chip now, in the chip's own two
                                  treatments, with the rest counted after it. That
                                  is more than the two kinds said and it fits in
                                  the room a single unfolded chip already fits in,
                                  because it IS one, minus the clear. */}
                              <AnchoredMenu
                                align="right"
                                width={248}
                                trigger={(props) => (
                                  <button {...props} className="tap-target group inline-flex min-w-0 items-baseline gap-1" aria-label={`${contextChips.length} filters on this list: ${contextChips.map(chip => `${chip.kind} ${chip.label}`).join(', ')}`}>
                                    {chipBody(contextChips[0])}
                                    <span className="shrink-0 font-mono text-ui-10 uppercase tracking-[0.08em] text-tea-text-dim">+{contextChips.length - 1}</span>
                                  </button>
                                )}
                              >
                                {(close) => contextChips.map(chip => (
                                  <div key={chip.key} className="flex items-center gap-2 px-3 py-2">
                                    <span className="min-w-0 flex-1">
                                      <span className="block font-mono text-ui-10 uppercase tracking-[0.08em] text-tea-text-dim">{chip.kind}</span>
                                      {chip.back
                                        ? <Link role="menuitem" to={chip.back} onClick={close} aria-label={`Back to ${chip.label} in Wisdom`} className="block truncate font-mono text-ui-12 text-tea-gold hover:text-tea-gold-lt">{chip.label}</Link>
                                        : <span className="block truncate font-mono text-ui-12 text-tea-text">{chip.label}</span>}
                                    </span>
                                    <button role="menuitem" type="button" onClick={() => { clearFilter(chip.key); close(); }} aria-label={`Clear the ${chip.kind.toLowerCase()} filter ${chip.label}`} className="tap-target shrink-0 font-mono text-ui-11 text-tea-text-sec hover:text-tea-text">Clear</button>
                                  </div>
                                ))}
                              </AnchoredMenu>
                            </div>
                          )}
                        </>
                      );
  })();
  // With the supplier side bar, the filters are the list's own first row (Adrian, 2026-12-20), and Drafts is a chip at its end.
  const rejectedToggle = <RejectedSamplesToggle count={rejectedSampleCount} shown={showRejectedSamples} onToggle={() => setShowRejectedSamples(v => !v)} />;
  const stockCards = { incomingByProductId: effectiveIncomingByProductId, openId: panelProduct?.id, onOpen: stableOpenPanel, onAction: cardNextStep,
    onPhoto: (p: Product) => rowEditing.editorExtras(p).onPhoto(p), onTaste: (p: Product) => rowEditing.editorExtras(p).onTaste(p) };
  const deskBrowseBar = <StockBrowseBar {...stockBrowse} placeSwitch steps={way.bar ?? sampleSteps.bar}>
    <StockGroupSwitch placement="bar" value={inventoryGroupBy || 'vendor'} onChange={setInventoryGroupBy} />
    {rooms.rail && canReviewDrafts && <StockListChips open={writeMode ? 'write' : draftMode ? 'drafts' : null} toWrite={inventoryCategory === 'tea' ? toWrite.length : 0} drafts={categoryDrafts.length} />}
    {!isEditMode && !draftMode && filterType !== 'Pending' && !glossaryMode && <StockLayoutChoice cards={cardLayout} onChoose={chooseStockLayout} />}
    {adjustSheet}
  </StockBrowseBar>;
  const deskMoreItems = <>
          {rooms.rail && <div className="px-3 py-2"><TeaChestStockSwitch shopName={activeAccountName} /></div>}
          {rooms.rail && <button type="button" onClick={() => { setShowOptions(false); setShowAdjust(true); }} className="px-3 py-2 text-left text-ui-12 text-tea-text-sec hover:bg-tea-bg flex items-center gap-2"><SlidersHorizontal size={15} aria-hidden="true" />View options</button>}
          {deleteStockViewAction}
          <button type="button" onClick={openIncoming} className="px-3 py-2 text-left text-ui-12 text-tea-text-sec hover:bg-tea-bg flex items-center gap-2"><Layers size={15} aria-hidden="true" />Incoming</button>
          <button type="button" onClick={() => { setShowOptions(false); navigate('/account/journal'); }} className="px-3 py-2 text-left text-ui-12 text-tea-text-sec hover:bg-tea-bg flex items-center gap-2"><BookOpen size={15} aria-hidden="true" />Tasting library</button>
          <button onClick={() => { setGlossaryMode(!glossaryMode); setShowOptions(false); }} aria-pressed={glossaryMode} className={`px-3 py-2 text-left text-ui-11 hover:bg-tea-bg flex items-center gap-2 transition-colors ${glossaryMode ? 'text-tea-gold' : 'text-tea-text-sec hover:text-tea-text'}`}>
              <BookOpen size={13} /> Glossary view
          </button>
          <div className="h-px bg-tea-border"></div>
          <button
              onClick={() => { setFilterType(filterType === 'Pending' ? 'All' : 'Pending'); setShowOptions(false); }}
              className={`px-3 py-2 text-left text-ui-11 flex items-center gap-2 hover:bg-tea-bg transition-colors ${filterType === 'Pending' ? 'text-tea-gold' : 'text-tea-text-sec'}`}
          >
              <Sparkles size={13} />
              Pending AI
              {pendingCount > 0 && (
                  <span className="ml-auto bg-tea-gold/20 text-tea-gold text-ui-9 font-bold px-1.5 py-0.5 rounded-full">{pendingCount}</span>
              )}
          </button>
          <div className="h-px bg-tea-border"></div>
          <button onClick={() => { onImportClick(); setShowOptions(false); }} className="px-3 py-2 text-left text-ui-11 text-tea-text-sec hover:text-tea-text hover:bg-tea-bg flex items-center gap-2 transition-colors">
              <FileSpreadsheet size={13} /> Import CSV
          </button>
          <button onClick={() => { navigate('/admin/intake'); setShowOptions(false); }} className="px-3 py-2 text-left text-ui-11 text-tea-text-sec hover:text-tea-text hover:bg-tea-bg flex items-center gap-2 transition-colors">
              <Layers size={13} /> Bulk intake
          </button>
          <button onClick={() => { handleExport(); setShowOptions(false); }} className="px-3 py-2 text-left text-ui-11 text-tea-text-sec hover:text-tea-text hover:bg-tea-bg flex items-center gap-2 transition-colors">
              <Download size={13} /> Export CSV
          </button>
          <button
              onClick={() => { setShowEnrichConfirm(true); setShowOptions(false); }}
              disabled={isEnriching}
              className="px-3 py-2 text-left text-ui-11 text-tea-text-sec hover:text-tea-text hover:bg-tea-bg flex items-center gap-2 transition-colors disabled:opacity-50"
          >
              {isEnriching ? <Loader2 size={13} className="animate-spin" /> : <Sparkles size={13} />}
              Enrich Wisdom
          </button>
          <div className="h-px bg-tea-border"></div>
          <button onClick={() => { setShowMaintenanceModal(true); setShowOptions(false); }} className="px-3 py-2 text-left text-ui-11 text-tea-text-sec hover:text-tea-text hover:bg-tea-bg flex items-center gap-2 transition-colors">
              <AlertTriangle size={13} /> Maintenance
          </button>
  </>;
  const unifiedHeaderRows = (
          <div className="bg-tea-bg">
            {/* Tier 1: corpus, find, scope, actions */}
            {rooms.rail ? <StockDeskTop search={{ value: searchQuery, onChange: value => onSearchQueryChange?.(value), label: inventoryCategory === 'tea' ? 'Search tea or source' : 'Search teaware', inputRef: mobileSearchInputRef, extra: <SourceSuggestions sources={matchingVendorSuggestions} onPick={name => { onSearchQueryChange?.(''); setFilter('vendor', name); }} /> }}
              onAdd={onAddClick} onSale={() => setInvoiceFromInventoryOpen(true)} more={{ open: showOptions, onOpenChange: setShowOptions, items: deskMoreItems }}
              tabs={<StockPlaceSwitch placement="tabs" products={tableProducts} allLabel={inventoryCategory === 'teaware' ? 'All wares' : 'All teas'} samples={{ on: filterType === 'Samples', count: curateSampleCount + processedProducts.length, leave: () => { if (selectedFilterType === 'Samples') { setActiveView(stockViews[0].id); setFilterType('All'); } } }} way={{ on: way.on, count: processedProducts.length, arrived: way.arrived }} />} trail={contextChipGroup} /> : <div
              data-testid="inventory-primary-row"
              data-inventory-header-row
              className={`static flex ${phoneList ? 'h-11' : 'h-[52px]'} w-full max-w-full items-center gap-1 md:gap-4 px-3 md:px-4 whitespace-nowrap overflow-visible`}
            >
              {/* Back and Forward sit on this row (2026-11-29), so adminHistory.ts keeps the shell's row off Stock. */}
              <AdminHistoryArrows size={phoneList ? 22 : 18} />
              {!phoneList && <StockPlaceSwitch placement="path" />}
              {!rooms.rail && <div className="flex items-end gap-2 md:gap-4 shrink-0">
                <button type="button" aria-pressed={inventoryCategory === 'tea'} onClick={() => onCategoryChange?.('tea')} className={corpusBtn(inventoryCategory === 'tea')}>Tea</button>
                <button type="button" aria-pressed={inventoryCategory === 'teaware'} onClick={() => onCategoryChange?.('teaware')} className={corpusBtn(inventoryCategory === 'teaware')}>Wares</button>
              </div>}
              {mobileSearchExpanded && !phoneList ? (
                <div className="relative flex flex-1 min-w-0 items-center gap-2">
                  <Search size={15} className="shrink-0 text-tea-text-sec" aria-hidden="true" />
                  {/* iOS zooms the page in when a focused field is under 16px
                      and never zooms back out, so the field is 16px on a phone
                      and returns to the header's 12px mono from md up. */}
                  <input
                    ref={mobileSearchInputRef}
                    value={searchQuery}
                    onChange={(event) => onSearchQueryChange?.(event.target.value)}
                    onKeyDown={(event) => { if (event.key === 'Escape' || event.key === 'Enter') { setMobileSearchExpanded(false); requestAnimationFrame(() => mobileSearchTriggerRef.current?.focus()); } }}
                    aria-label={inventoryCategory === 'tea' ? 'Search tea or source' : 'Search teaware'}
                    placeholder={inventoryCategory === 'tea' ? 'Search tea or source…' : 'Search teaware…'}
                    className="min-w-0 flex-1 bg-transparent font-mono text-ui-16 md:text-ui-12 not-italic text-tea-text outline-none placeholder:text-tea-text-dim"
                  />
                  <button type="button" onClick={() => { setMobileSearchExpanded(false); requestAnimationFrame(() => mobileSearchTriggerRef.current?.focus()); }} aria-label="Close inventory search" className="tap-target text-tea-text-sec hover:text-tea-text"><XIcon size={15} /></button>
                  <SourceSuggestions sources={matchingVendorSuggestions} onPick={name => { onSearchQueryChange?.(''); setMobileSearchExpanded(false); setFilter('vendor', name); }} />
                </div>
              ) : (
                <>
                  {/* desktop persistent search field ( !hidden beats .tap-target's display ) */}
                  <button ref={isMobile ? undefined : mobileSearchTriggerRef} type="button" onClick={() => setMobileSearchExpanded(true)} aria-label="Search inventory" className="tap-target !hidden md:!flex flex-1 min-w-0 items-center gap-2 border-b border-tea-border py-1.5 text-tea-text-dim hover:text-tea-text-sec"><Search size={15} className="shrink-0" /><span className="font-mono text-ui-12">Search…</span></button>

                  <div className="ml-auto flex items-center gap-1 md:gap-3">
                    <TeaChestStockSwitch shopName={activeAccountName} />
                    <span className="hidden text-tea-border md:inline" aria-hidden="true">·</span>
                    {/* One chip per filter, each naming its kind and clearing
                        only itself. A wisdom chip is also the way back to the
                        entry that filtered the list. The whole group shrinks
                        before the row does, so the labels truncate rather than
                        pushing the actions off a 390px screen.

                        A chip has a floor it cannot shrink past: its kind, which
                        must not truncate or it stops saying what it is, and a
                        44px clear. That floor is about 100px, so three of them
                        is 300px of a 390px header, and the header also carries
                        two corpus words, the account, the currency and three
                        44px actions. Three chips simply cannot be seated on a
                        phone, and until the setters were fixed above, three
                        filters at once was not reachable, so nothing had ever
                        had to seat them.

                        So below lg a second filter folds the group into one
                        control that says how many there are and opens them. Each
                        one still names its kind, still clears only itself, and a
                        wisdom filter still carries its way back. A single filter
                        is never folded: one chip fits, and a chip that names
                        itself beats a chip that says "1 filter". */}
                    {contextChipGroup}


                    {/* find, mobile icon (desktop uses the field above; md:!hidden beats .tap-target) */}
                    {/* On the phone list, search sits with the view choices on the line below. */}
                    {!phoneList && <button ref={isMobile ? mobileSearchTriggerRef : undefined} type="button" onClick={() => setMobileSearchExpanded(true)} aria-label="Search inventory" className="tap-target md:!hidden text-tea-text hover:text-tea-text"><Search size={phoneList ? 22 : 18} /></button>}

                    {/* Glossary, Vendor and Edit left this row for the More menu
                        (2026-09-29, todo/plans/archive/manage-regroup.md): the row holds
                        what you reach for every visit. A vendor is still one
                        search away, since search suggests sources as you type. */}

                    {/* Mobile keeps Add in the action sheet so this row retains
                        six non-overlapping 44px targets at 390px. */}
                    <button type="button" onClick={onAddClick} aria-label="Add new tea" className="tap-target !hidden md:!inline-flex items-center gap-1 text-tea-gold hover:text-tea-gold-lt"><Plus size={18} /><span className="font-mono text-ui-11 uppercase tracking-[0.08em]">Add</span></button>
                    {!isEditMode && <button type="button" data-testid="stock-quick-sale" onClick={() => setInvoiceFromInventoryOpen(true)} className="tap-target !hidden md:!inline-flex items-center gap-1 text-tea-gold hover:text-tea-gold-lt"><Receipt size={15} aria-hidden="true" /><span className="font-mono text-ui-11 uppercase tracking-[0.08em]">Quick sale</span></button>}

                    {!phoneList && <button type="button" onClick={() => setShowAdjust(true)} aria-label="View options" title="Arrange Stock" aria-haspopup="dialog" aria-expanded={showAdjust} className="tap-target inline-flex items-center text-tea-gold hover:text-tea-gold-lt"><span className="font-mono text-ui-11 uppercase tracking-[0.08em]">View</span></button>}
                    {/* overflow */}
                    <button type="button" onClick={() => setShowOptions(!showOptions)} aria-label="Open inventory actions" aria-expanded={showOptions} className="tap-target text-tea-text-sec hover:text-tea-text"><MoreHorizontal size={18} /></button>

                    {/* Editing is an active mode, so its exit is the terminal
                        desktop action after Add and More. */}
                    {isEditMode && <button data-testid="inventory-done" type="button" onClick={() => setIsEditMode(false)} aria-pressed={true} className={`${chromeBtn} !hidden md:!inline-flex`}>Done</button>}
                  </div>
                </>
              )}
            </div>}

            {/* Tier 2, lens rail + shape controls */}
            {(() => {
              const allViews = stockViews;
              const selectView = selectStockView;
              const viewLabel = stockViewLabel;
              const groupLabel = phoneList ? PHONE_GROUP_LABELS[phoneGroupBy] : GROUPBY_OPTIONS.find(option => option.value === (inventoryGroupBy || 'vendor'))?.label;
              const sortLabel = SORT_OPTIONS.find(([key]) => key === currentSort.key)?.[1] || 'Name';
              const headingStudy = import.meta.env.DEV ? Number(searchParams.get('headingStudy')) : 0;
              if (headingStudy >= 1 && headingStudy <= 5) return <><StockHeadingStudy
                variant={headingStudy} views={allViews.map(view => ({ value: view.id, label: viewLabel(view) }))}
                view={selectedStockViewId || ''} onView={id => { const view = allViews.find(v => v.id === id); if (view) selectView(view); }}
                groups={GROUPBY_OPTIONS} group={inventoryGroupBy || 'vendor'} onGroup={value => setInventoryGroupBy(value || 'vendor')}
                orders={SORT_OPTIONS} order={currentSort.key} direction={currentSort.direction}
                onOrder={key => setInventorySortConfig([{ key: key as keyof Product, direction: currentSort.direction }])}
                onDirection={() => setInventorySortConfig([{ key: currentSort.key, direction: currentSort.direction === 'asc' ? 'desc' : 'asc' }])}
                onOptions={() => setShowAdjust(true)}
              /><div className="heading-study-options-host">{adjustMenu}</div></>;
              return (<>
                {phoneList ? <StockBrowseBar {...stockBrowse} phone={{ onView: () => setShowAdjust(true), search: { value: searchQuery, onChange: value => onSearchQueryChange?.(value), label: inventoryCategory === 'tea' ? 'Search stock' : 'Search teaware',
                  extra: <SourceSuggestions sources={matchingVendorSuggestions} onPick={name => { onSearchQueryChange?.(''); setFilter('vendor', name); }} /> } }}><PhoneGroupSwitch value={phoneGroupBy} onChange={setPhoneGroupBy} />{adjustSheet}</StockBrowseBar> : !rooms.rail && deskBrowseBar}
                {!phoneList && <StockPlaceSwitch placement="line" />}
                {!phoneList && <StockGroupSwitch placement="line" value={inventoryGroupBy || 'vendor'} onChange={setInventoryGroupBy} />}</>
              );
            })()}
          </div>
  );


  return (
    <div
      className={`stock-view h-full flex flex-col overflow-hidden bg-tea-bg ${phoneList ? 'stock-phone-tone' : ''}`}
    >
      {/* Inventory options menu shared by the unified header at every width. */}
      <div>
            {showOptions && !isMobile && !rooms.rail && (
              <>
              <div className="fixed inset-0 z-40" onClick={() => setShowOptions(false)} onKeyDown={(e) => { if (e.key === 'Escape') setShowOptions(false); }} />
              <div
                className="fixed right-2 top-[100px] w-48 max-w-[calc(100vw-1rem)] bg-tea-surface border border-tea-border shadow-2xl rounded-xl z-popover py-1 flex flex-col max-h-[calc(100dvh-118px)] overflow-y-auto"
                role="menu"
                onKeyDown={(e) => { if (e.key === 'Escape') setShowOptions(false); }}
                tabIndex={-1}
                ref={(el) => el?.focus()}
              >
                  {deskMoreItems}
              </div>
              </>
            )}
            {isMobile && (
              <BottomSheet open={showOptions} onOpenChange={setShowOptions} title="Inventory actions">
                <div className="px-1">
                  {deleteStockViewAction}
                  <Link to="/admin/stock/words" onClick={() => setShowOptions(false)} className={`${actionRow} text-tea-text hover:bg-tea-surface`}><Mic size={18} aria-hidden="true" />Notes</Link>
                  <button type="button" onClick={openIncoming} className={`${actionRow} text-tea-text hover:bg-tea-surface`}><Layers size={18} aria-hidden="true" />Incoming</button>
                  <button type="button" onClick={() => { setShowOptions(false); navigate('/account/journal'); }} className={`${actionRow} text-tea-text hover:bg-tea-surface`}><BookOpen size={18} aria-hidden="true" />Tasting library</button>
                  <button onClick={() => { onAddClick(); setShowOptions(false); }} className={`${actionRow} text-tea-text hover:bg-tea-gold/[0.06]`}><Plus size={18} className="shrink-0 text-tea-gold" /> Add tea</button>
                  <button onClick={() => { setFilterType(filterType === 'Pending' ? 'All' : 'Pending'); setShowOptions(false); }} className={`${actionRow} ${filterType === 'Pending' ? 'text-tea-gold bg-tea-gold/[0.10]' : 'text-tea-text hover:bg-tea-gold/[0.06]'}`}><Sparkles size={18} className={`shrink-0 ${filterType === 'Pending' ? 'text-tea-gold' : 'text-tea-text-sec'}`} /> <span className="flex-1">Pending AI</span>{pendingCount > 0 && <span className="font-mono text-ui-11 text-tea-gold bg-tea-gold/10 rounded-full px-2 py-0.5">{pendingCount}</span>}</button>
                  <div className="h-px bg-tea-border my-1.5 mx-3" />
                  <button onClick={() => { onImportClick(); setShowOptions(false); }} className={`${actionRow} text-tea-text hover:bg-tea-gold/[0.06]`}><FileSpreadsheet size={18} className="shrink-0 text-tea-text-sec" /> Import CSV</button>
                  <button onClick={() => { navigate('/admin/intake'); setShowOptions(false); }} className={`${actionRow} text-tea-text hover:bg-tea-gold/[0.06]`}><Layers size={18} className="shrink-0 text-tea-text-sec" /> Bulk intake</button>
                  <button onClick={() => { handleExport(); setShowOptions(false); }} className={`${actionRow} text-tea-text hover:bg-tea-gold/[0.06]`}><Download size={18} className="shrink-0 text-tea-text-sec" /> Export CSV</button>
                  <button onClick={() => { setShowEnrichConfirm(true); setShowOptions(false); }} disabled={isEnriching} className={`${actionRow} text-tea-text hover:bg-tea-gold/[0.06]`}>{isEnriching ? <Loader2 size={18} className="shrink-0 animate-spin text-tea-text-sec" /> : <Sparkles size={18} className="shrink-0 text-tea-text-sec" />} Enrich Wisdom</button>
                  <div className="h-px bg-tea-border my-1.5 mx-3" />
                  <button onClick={() => { setShowMaintenanceModal(true); setShowOptions(false); }} className={`${actionRow} text-tea-text hover:bg-tea-gold/[0.06]`}><AlertTriangle size={18} className="shrink-0 text-tea-text-sec" /> Maintenance</button>
                </div>
              </BottomSheet>
            )}
      </div>


      {/* ENRICHMENT PROGRESS BANNER */}
      {enrichProgress && (
        <div className="px-6 py-2 bg-tea-surface/80 border-b border-tea-border flex items-center gap-4">
          <Loader2 size={13} className="animate-spin text-tea-gold flex-shrink-0" />
          <div className="flex-1">
            <div className="text-ui-10 text-tea-text-sec uppercase tracking-[0.2em] mb-1.5">
              Generating &lsquo;{enrichProgress.currentName}&rsquo;, {enrichProgress.current} of {enrichProgress.total}
            </div>
            <div className="h-0.5 bg-tea-border rounded-full overflow-hidden">
              <div
                className="h-full bg-tea-gold transition-all duration-500"
                style={{ width: `${(enrichProgress.current / enrichProgress.total) * 100}%` }}
              />
            </div>
          </div>
        </div>
      )}

      {/* The navigation plane is a sibling of every scroll container. It can
          never inherit the ledger's horizontal movement. */}
      <div className="shrink-0 z-sticky bg-tea-bg">
        {unifiedHeaderRows}
      </div>

      {draftMode && <StockDraftsRow drafts={categoryDrafts} ready={readyDrafts} triage={draftTriage} onActivated={onRefresh}
        onTriage={value => setSearchParams(current => withParam(current, 'triage', value || null), { replace: true })} />} {/* history: refine */}
      {inventorySummaryStatus !== 'ready' && (
        <div data-testid="inventory-summary-status" role={inventorySummaryStatus === 'error' ? 'alert' : 'status'} className="shrink-0 border-b border-tea-border bg-tea-surface px-4 py-2 text-ui-11 text-tea-text-sec">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2">
            <span>{inventorySummaryStatusMessage(inventorySummaryStatus)}</span>
            {(inventorySummaryStatus === 'error' || inventorySummaryStatus === 'stale') && (
              <button type="button" onClick={() => setInventorySummaryRefreshKey(value => value + 1)} className="tap-target text-tea-gold hover:text-tea-gold-lt">Try again</button>
            )}
          </div>
        </div>
      )}

      {/* --- SCROLL CONTAINER ---
          The right margin (room for the action rail / edit panel) lives HERE,
          on the scrolling table only, not on the outer container, so the
          sticky toolbar above keeps its full width and its right-side action
          cluster never slides under the rail when a row is selected.

          `isolate` because the navigation plane above is a flex item with a
          z-index, which makes it a stacking context of its own: anything
          inside it, however high its z-index, is capped at that plane's
          level. The pinned Product cell in the ledger below carries z-21 to
          cover the columns swiping under it, and without this it painted OVER
          the search's source suggestions. Sealing the ledger's z-values inside
          the scroll container keeps them where they belong.

          On a phone the ledger is wider than the screen and this container is
          the one that scrolls it sideways. The column header row is pinned
          with position:sticky, which only holds against the nearest scrolling
          ancestor, so a separate horizontal scroller around the table would
          claim the header and let it scroll away vertically. One scrollport,
          both axes: the header sticks to the top and the Product cell to the
          left. The navigation plane is a sibling, so it never moves sideways. */}
      <div className="stock-rooms flex min-h-0 flex-1" data-room={rooms.active ?? undefined} onContextMenu={rooms.onMenu}>{rooms.rail}{rooms.menu}{rooms.rail && <div className="stock-list-top">{deskBrowseBar}</div>}<div
        ref={scrollContainerRef}
        data-testid="inventory-scroll"
        className={`min-w-0 flex-1 isolate custom-scrollbar bg-tea-bg pt-0 pb-nav-gap ${mobileHScroll ? 'overflow-auto overscroll-x-none hide-scrollbar-always' : 'overflow-y-auto overflow-x-hidden'}`}
        style={{ marginRight: contentRightMargin }}
        onScroll={(e) => {
          if (filterType === 'Pending') return;
          const top = e.currentTarget.scrollTop;
          if (scrollRAFRef.current) cancelAnimationFrame(scrollRAFRef.current);
          scrollRAFRef.current = requestAnimationFrame(() => setScrollTop(top));
        }}
      >
        {/* Active filter label was here, removed; count + label now live inside
            the bordered table card's top strip (canonical §20). */}

        {/* STOCK VERIFICATION BANNER */}
        {filterType === 'Unverified' && (
          <div className="max-w-7xl mx-auto px-4 md:px-0 pt-4 pb-2">
            <div className="bg-tea-surface rounded-xl px-4 py-3">
              <div className="flex items-center justify-between mb-2">
                <span className="text-ui-10 text-tea-text-sec uppercase tracking-[0.15em]">
                  Confirm each tea's stock matches your shelf
                </span>
                <div className="flex items-center gap-3">
                  {verificationStats.remaining === 0 && verificationStats.total > 0 ? (
                    <span className="text-ui-10 text-tea-gold font-medium uppercase tracking-[0.15em]">All verified</span>
                  ) : (
                    <span className="text-ui-10 text-tea-text-dim tabular-nums">
                      {verificationStats.verified} of {verificationStats.total}
                    </span>
                  )}
                  {verificationStats.verified > 0 && (
                    <button
                      onClick={() => setShowVerificationResetConfirm(true)}
                      className="text-ui-10 text-tea-text-dim hover:text-tea-gold transition-colors uppercase tracking-[0.12em]"
                    >
                      Reset
                    </button>
                  )}
                </div>
              </div>
              <div className="w-full bg-tea-bg rounded-full h-1 overflow-hidden">
                <div
                  className="h-full rounded-full transition-transform duration-500 ease-out bg-tea-gold/70 origin-left"
                  style={{ transform: `scaleX(${verificationStats.total > 0 ? verificationStats.verified / verificationStats.total : 0})` }}
                />
              </div>
            </div>
          </div>
        )}

        {/* REVIEW FEED (Pending AI Approval mode) */}
        {filterType === 'Pending' && (
          <div className="max-w-3xl mx-auto py-6 px-4 space-y-4">
            {/* Feed header */}
            <div className="sticky top-0 z-10 bg-tea-bg/95 backdrop-blur py-3 flex items-center justify-between border-b border-tea-border pb-4">
              <span className="text-tea-text-sec text-ui-10 uppercase tracking-[0.2em]">
                {processedProducts.length} pending review
              </span>
              <div className="flex items-center gap-2">
                <button
                  onClick={handleApproveAll}
                  className="btn-primary flex"
                >
                  <Check size={11} /> Approve All
                </button>
                <button
                  onClick={handleDiscardAll}
                  className="text-ui-10 text-tea-text-sec/60 hover:text-tea-gold uppercase tracking-[0.2em] transition-colors px-2 py-1.5"
                >
                  Discard All
                </button>
              </div>
            </div>

            {/* Review cards, limited to pendingLimit to avoid mounting 400+ complex editors at once */}
            {processedProducts.slice(0, pendingLimit).map(product => {
              const draft = reviewDrafts[product.id] || {};
              const isApproving = approvingIds.has(product.id);
              const isRegenerating = regeneratingId === product.id;
              const loreExtras = [draft.terroir, draft.processingNotes].filter(Boolean).join(' ');
              const storyPreview = (draft.lore || '') + (loreExtras ? ' ' + loreExtras : '');
              const fieldClass = "w-full bg-transparent border-b border-tea-border text-xs text-tea-text outline-none focus-visible:ring-2 focus-visible:ring-tea-gold/50 focus-visible:ring-offset-1 focus-visible:ring-offset-tea-bg focus:border-tea-gold transition-colors py-1";

              return (
                <div key={product.id} className="bg-tea-surface border border-tea-border rounded-xl overflow-hidden">
                  {/* Identity */}
                  <div className="px-5 py-3 bg-tea-bg/50 border-b border-tea-border flex items-center justify-between gap-4">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-serif text-tea-text text-sm truncate">{product.productName}</span>
                      {product.chineseName && <span className="text-tea-text-sec text-xs font-serif flex-shrink-0">{product.chineseName}</span>}
                    </div>
                    <span className="text-ui-10 text-tea-text-sec uppercase tracking-[0.2em] flex-shrink-0">
                      {product.type}{product.originRegion ? ` · ${product.originRegion}` : ''}{product.year ? ` · ${product.year}` : ''}
                    </span>
                  </div>

                  <div className="p-5 space-y-4">
                    {/* Story preview */}
                    {storyPreview && (
                      <div className="bg-tea-bg/60 border border-tea-border rounded-xl p-4">
                        <div className="text-ui-10 text-tea-text-sec/60 uppercase tracking-[0.2em] mb-2">Story Preview</div>
                        <p className="text-tea-text/70 text-xs font-serif italic leading-relaxed">{storyPreview}</p>
                      </div>
                    )}

                    {/* Lore */}
                    <div>
                      <label className="text-ui-10 text-tea-text-sec uppercase tracking-[0.2em] block mb-1">Lore</label>
                      <textarea
                        value={draft.lore || ''}
                        onChange={e => setReviewDrafts(prev => ({ ...prev, [product.id]: { ...prev[product.id], lore: e.target.value } }))}
                        rows={3}
                        className="w-full bg-transparent border-b border-tea-border text-sm text-tea-text font-serif outline-none focus-visible:ring-2 focus-visible:ring-tea-gold/50 focus-visible:ring-offset-1 focus-visible:ring-offset-tea-bg focus:border-tea-gold transition-colors resize-none leading-relaxed py-1"
                      />
                    </div>

                    {/* Grid fields */}
                    <div className="grid grid-cols-2 gap-x-6 gap-y-3">
                      <div>
                        <label className="text-ui-10 text-tea-text-sec uppercase tracking-[0.2em] block mb-1">Terroir</label>
                        <input value={draft.terroir || ''} onChange={e => setReviewDrafts(prev => ({ ...prev, [product.id]: { ...prev[product.id], terroir: e.target.value } }))} className={fieldClass} />
                      </div>
                      <div>
                        <label className="text-ui-10 text-tea-text-sec uppercase tracking-[0.2em] block mb-1">Processing</label>
                        <input value={draft.processingNotes || ''} onChange={e => setReviewDrafts(prev => ({ ...prev, [product.id]: { ...prev[product.id], processingNotes: e.target.value } }))} className={fieldClass} />
                      </div>
                      <div>
                        <label className="text-ui-10 text-tea-text-sec uppercase tracking-[0.2em] block mb-1">Mood</label>
                        <input value={draft.mood || ''} onChange={e => setReviewDrafts(prev => ({ ...prev, [product.id]: { ...prev[product.id], mood: e.target.value } }))} className={fieldClass} />
                      </div>
                      <div>
                        <label className="text-ui-10 text-tea-text-sec uppercase tracking-[0.2em] block mb-1">Tasting Notes</label>
                        <input
                          value={Array.isArray(draft.tastingNotes) ? draft.tastingNotes.join(', ') : (draft.tastingNotes || '')}
                          onChange={e => setReviewDrafts(prev => ({ ...prev, [product.id]: { ...prev[product.id], tastingNotes: e.target.value.split(',').map((n: string) => n.trim()).filter(Boolean) } }))}
                          className={fieldClass}
                          placeholder="Honey, Camphor, Wet Stone"
                        />
                      </div>
                    </div>

                    {/* Experience */}
                    <div>
                      <label className="text-ui-10 text-tea-text-sec uppercase tracking-[0.2em] block mb-1">Experience</label>
                      <textarea
                        value={draft.experience || ''}
                        onChange={e => setReviewDrafts(prev => ({ ...prev, [product.id]: { ...prev[product.id], experience: e.target.value } }))}
                        rows={2}
                        className="w-full bg-transparent border-b border-tea-border text-xs text-tea-text outline-none focus-visible:ring-2 focus-visible:ring-tea-gold/50 focus-visible:ring-offset-1 focus-visible:ring-offset-tea-bg focus:border-tea-gold transition-colors resize-none leading-relaxed py-1"
                      />
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="px-5 py-3 border-t border-tea-border flex justify-between items-center bg-tea-bg/30">
                    <button
                      onClick={() => handleRegenerateOne(product)}
                      disabled={!!regeneratingId}
                      className="inline-flex items-center gap-1.5 px-2 py-1 text-xs text-tea-text-sec hover:text-tea-text transition-colors disabled:opacity-40"
                    >
                      {isRegenerating ? <Loader2 size={11} className="animate-spin" /> : <RefreshCw size={11} />}
                      Regenerate
                    </button>
                    <div className="flex items-center gap-3">
                      <button
                        onClick={() => handleDiscardOne(product.id)}
                        className="text-xs text-tea-text-sec hover:text-tea-text transition-colors"
                      >
                        Discard
                      </button>
                      <button
                        onClick={() => handleApproveOne(product)}
                        disabled={isApproving}
                        className="btn-primary"
                      >
                        {isApproving ? <Loader2 size={11} className="animate-spin" /> : <Check size={11} />}
                        Approve
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}

            {processedProducts.length === 0 && (
              <div className="flex flex-col items-center text-center max-w-sm mx-auto py-20 px-6">
                <Sparkles size={28} strokeWidth={1.25} className="text-tea-text-dim mb-3" />
                <div className="font-display text-ui-17 text-tea-text">All caught up</div>
                <p className="text-ui-12 text-tea-text-sec leading-relaxed mt-2">No pending wisdom to review.</p>
              </div>
            )}
            {processedProducts.length > pendingLimit && (
              <button
                onClick={() => setPendingLimit(n => n + 20)}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-md border border-tea-border text-tea-text-sec hover:text-tea-text hover:bg-tea-accent-sub transition-colors text-xs"
              >
                Show more ({processedProducts.length - pendingLimit} remaining)
              </button>
            )}
          </div>
        )}

        {/* GLOSSARY MODE, card grid for browsing */}
        {glossaryMode && filterType !== 'Pending' && (
          <div className="pb-24 px-3 md:px-6 pt-3">
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-x-3 gap-y-5">
              {processedProducts.slice(0, glossaryLimit).map(product => {
                const dotColor = getThemeColor(product.type);
                return (
                  <button
                    key={product.id}
                    onClick={() => setDetailsProduct(product)}
                    className="group text-left bg-tea-surface/50 hover:bg-tea-surface rounded-xl overflow-hidden transition-all duration-200"
                  >
                    {product.imageUrl ? (
                      <div className="aspect-square overflow-hidden">
                        <CapturePhotoImage src={product.imageUrl} stockPreview alt={product.productName} className="w-full h-full object-cover transition-transform duration-300" loading="lazy" />
                      </div>
                    ) : (
                      <div className="aspect-square flex items-center justify-center" style={{ backgroundColor: `${dotColor}15` }}>
                        <Leaf size={32} style={{ color: dotColor }} className="opacity-30" />
                      </div>
                    )}
                    <div className="p-3">
                      <div className="text-sm font-medium text-tea-text truncate">{product.productName}</div>
                      <div className="flex items-center gap-1.5 mt-1">
                        <span className="w-2 h-2 rounded-full flex-shrink-0" style={{ backgroundColor: dotColor }} />
                        <span className="text-ui-11 text-tea-text-sec">{product.type}</span>
                        {product.year && <span className="text-ui-11 text-tea-text-dim">· {product.year}</span>}
                      </div>
                      {product.tastingNotes && product.tastingNotes.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-1">
                          {product.tastingNotes.slice(0, 3).map(note => (
                            <span key={note} className="tag text-ui-9">{note}</span>
                          ))}
                        </div>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
            {processedProducts.length === 0 && (
              <div className="flex flex-col items-center text-center max-w-sm mx-auto py-20 px-6">
                <Leaf size={28} strokeWidth={1.25} className="text-tea-text-dim mb-3" />
                <div className="font-display text-ui-17 text-tea-text">Nothing here yet</div>
              </div>
            )}
            {processedProducts.length > glossaryLimit && (
              <div className="pt-6 pb-8 flex justify-center">
                <button
                  onClick={() => setGlossaryLimit(n => n + 48)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-tea-border text-tea-text-sec hover:text-tea-text hover:bg-tea-accent-sub transition-colors text-xs"
                >
                  Show more ({processedProducts.length - glossaryLimit} remaining)
                </button>
              </div>
            )}
          </div>
        )}

        {/* INVENTORY TABLE, canonical §20 inventory table from /design/system:
            bordered card containing top strip → headers → rows → bottom strip.
            Renders at all widths now; on mobile, long-press a row to select and open
            the right-edge InventoryActionRail (same as desktop). */}
        {/* On a phone this data-heavy table goes edge-to-edge: no side gutter, no
            card border, no rounding (those only chrome a narrow column on a small
            screen and steal width). Desktop keeps the bordered card. */}
        {phoneList && way.on ? way.phoneList(processedProducts, panelProduct?.id, cardLayout) : phoneList ? (<>
          <PhoneStockList
            emptyText={filterType === 'Samples' ? null : undefined}
            // Samples are drawn below as sample rows, bought ones included.
            products={filterType === 'Samples' && !cardLayout ? [] : processedProducts}
            cards={cardLayout ? (teas, open) => <StockCardGrid items={teas} {...stockCards} onOpen={tea => (isCurateRow(tea.id) ? stableOpenPanel(tea) : open(tea))} bySupplier={phoneGroupBy === 'vendor'} /> : undefined}
            samples={filterType === 'Samples'}
            groupBy={phoneGroupBy}
            priceMode={priceMode}
            searchActive={searchQuery.trim().length > 0}
            selectedIds={selectedIds}
            incomingByProductId={effectiveIncomingByProductId}
            onToggleSelect={(id) => toggleSelectId(id, productIndexMap.get(id) ?? 0, false)}
            onOpenEditor={stableOpenPanel}
            onUpdate={handleProductUpdate}
            onMovementRecorded={handleMovementRecorded}
            onOpenSource={stableOpenSupplier}
            supplierCard={supplierCard}
            codeOf={product => teaShortCodeOf(product, compassEntries, supplierCodes)}
            onPhoto={product => rowEditing.editorExtras(product).onPhoto?.(product)}
            groupActions={(label, items) => <SupplierActionsMenu phone label={label} items={items} onRename={renameSupplier} onAssign={setUnknownSupplierProducts} onDetails={stableOpenSupplier} />}
            yours={product => <StockTeaYours key={product.id} tea={product} onTaste={setPersonalTastingProduct} onPhoto={rowEditing.editorExtras(product).onPhoto} />}
            tools={product => <PhoneTeaTools product={product} onSavePricing={changes => handleFormPricingUpdate(product.id, changes)} onSaveChange={async (field, value) => { await handleProductUpdate(product.id, field, value, { throwOnError: true }); }} onTaste={() => setPersonalTastingProduct(product)} onJournal={() => navigate(`/account/journal?tea=${encodeURIComponent(product.id)}`)} onHistory={() => stableStockHistory(product.id, product.productName)} onDelete={() => { setDeleteTarget({ id: product.id, name: product.givenName || product.productName }); setDeleteInput(''); }} onEdit={() => stableOpenPanel(product)} onCount={trigger => stableStockRecount(product, trigger)} costRateToUsd={costRateToUsd} shopFreightPerKgUsd={teaFallbackFreightUsd(product, shopFreight.perKgUsd)} />}
            sortKey={(inventorySortConfig[0]?.key as PhoneSortKey | undefined) ?? null}
            sortDir={inventorySortConfig[0]?.direction ?? 'asc'}
            onSort={(col) => {
              const current = inventorySortConfig[0];
              const same = current?.key === col;
              setInventorySortConfig([{ key: col as keyof Product, direction: same && current.direction === 'asc' ? 'desc' : 'asc' }]);
            }}
          />
          {filterType === 'Samples' && cardLayout && rejectedToggle}
          {filterType === 'Samples' && !cardLayout && (
            <CurateSamplesView
              search={searchQuery}
              groupBy={phoneGroupBy}
              embedded
              rowsOnly
              products={processedProducts}
              allProducts={localProducts}
              matchesHolding={(product, holding) => (!teaTypeFilter || inventoryTeaType(product.type) === teaTypeFilter)
                && (!vendorFilter || product.vendor?.trim().toLowerCase() === vendorFilter.trim().toLowerCase())
                && (!tastingFilter || inventoryMatchesFacetFilter(product, tastingFilter,
                  effectivePersonalTastingByProductId[product.id] ?? { count: tastingJournal.filter(entry => !entry.archived && entry.compassEntryId === holding.entry.id && (!entry.accountId || entry.accountId === tastingAccountId)).reduce((count, entry) => count + Math.max(1, entry.tastings?.length ?? 0), 0) },
                  { description: !!product.description?.trim(), draftArticleCount: 0, publishedArticleCount: 0 }))}
              onOpenProduct={stableOpenPanel}
              onProductUpdate={handleProductUpdate}
              onOpenSupplier={(vendorId, name) => setSupplierSheetProduct({ id: `supplier:${vendorId ?? name}`, vendor: name, vendorId: vendorId ?? undefined } as Product)}
              onCount={setCurateSampleCount}
              sortKey={(inventorySortConfig[0]?.key as string | undefined) ?? null}
              sortDir={inventorySortConfig[0]?.direction ?? 'asc'}
            />
          )}
        </>
        ) : (
        <div ref={tableWrapperRef} className="relative w-full">
          {/* Edge to edge: a tool for organising products, not a card on a page
              (Adrian, 2026-10-11). The header row pins flush to the top. */}
          <div className="bg-tea-surface border-b border-tea-border overflow-visible">

          {/* Horizontal movement belongs to inventory-scroll (see the note on
              it). This wrapper is only the ledger's box. */}
          <div>
        {filterType !== 'Pending' && !glossaryMode && <>
          {/* Top strip, the orienting line: which view + how many (left), with
              stock-history demoted to a quiet trailing link (right) rather than a
              loud leading verb. It lives INSIDE the scroll box (above the table)
              so it scrolls UP and away as the list scrolls, leaving only the
              column header row pinned, this is the single statement of "what am
              I looking at," so the count is not repeated in the controls band. */}
          {processedProducts.length > 0 && (
            <div className="hidden">
              <div className="flex items-baseline gap-2 min-w-0">
                {(() => {
                  const activeView = [...(savedViews.length > 0 ? savedViews : (inventoryCategory === 'teaware' ? DEFAULT_TEAWARE_VIEWS : DEFAULT_TEA_VIEWS))].find(v => v.id === activeViewId);
                  const IconComp = activeView?.icon ? VIEW_ICON_MAP[activeView.icon] : null;
                  const label = VIEW_FILTER_LABELS[filterType] || filterType;
                  return (
                    <span className="inline-flex items-center gap-1.5 label-caps text-tea-text-sec truncate">
                      {IconComp && <IconComp size={12} className="text-tea-text-sec shrink-0" />}
                      <span className="truncate">{label}</span>
                    </span>
                  );
                })()}
                <span className="label-caps text-tea-text-dim tabular-nums shrink-0">
                  · {processedProducts.length} items
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  const target = panelProduct ?? processedProducts[0];
                  if (target) setStockHistoryProduct({ id: target.id, name: target.givenName || target.productName });
                }}
                className="text-ui-10 tracking-caps font-sans text-tea-text-dim hover:text-tea-text-sec transition-colors inline-flex items-center gap-1 shrink-0"
              >
                <History size={11} aria-hidden="true" /> Stock history
              </button>
            </div>
          )}
          {/* --- GROUPED VIEW --- */}
          {groupedProducts ? (
            <div>
              {/* Grouped sections */}
              {groupedProducts.map(({ key: groupKey, label: groupLabel, items, totalStock, totalRetail, lifecycle }) => {
                if ((filterType === 'Samples' && items.length === 0) || (rooms.active && rooms.active !== groupKey)) return null;
                const isCollapsed = !rooms.active && collapsedGroups.has(groupKey);
                const firstOpen = groupedProducts.findIndex(g => !(filterType === 'Samples' && g.items.length === 0) && !(rooms.active && rooms.active !== g.key) && (rooms.active || !collapsedGroups.has(g.key))) === groupedProducts.findIndex(g => g.key === groupKey);
                const needHeadings = lifecycle && groupKey === 'needs_preparation' && inventoryCategory === 'tea' ? preparationHeadings(items) : null;
                const coming = way.head(groupKey);
                const unassigned = inventoryGroupBy === 'vendor' && groupKey === 'Unknown';
                return (
                  <div key={groupKey} data-stock-group={groupLabel} data-collapsed={isCollapsed} data-testid={lifecycle ? `inventory-stage-${groupKey}` : undefined} {...(inventoryGroupBy === 'vendor' && !isEditMode && !way.on ? teaDropTarget(id => { void moveTea(id, groupKey); }) : {})}>
                    <div className="stock-group-head stock-group-menu-head">
                      {inventoryGroupBy === 'vendor' && !unassigned && <SupplierFace label={groupLabel} items={items} cardOf={supplierCard} />}
                      <button type="button" className="stock-group-main-toggle" aria-label={`${isCollapsed ? 'Expand' : 'Collapse'} ${groupLabel}`} aria-expanded={!isCollapsed} onClick={() => toggleCollapsedGroup(groupKey)}>
                        <span className="stock-group-name">{groupLabel}</span>{inventoryGroupBy === 'vendor' && <SupplierCode label={groupLabel} items={items} cardOf={supplierCard} />}
                        {!way.on && <StockGroupFlags items={items} />}
                        <span className="stock-group-summary"><span>{items.length} {inventoryCategory === 'teaware' ? 'items' : items.length === 1 ? 'tea' : 'teas'}</span>{way.on ? coming?.summary.map(text => <span key={text}>{text}</span>) : <><span>{totalStock}{inventoryCategory === 'teaware' ? ' units' : ' g'}</span><span>{totalRetail === null ? '—' : `$${fmtNum(totalRetail)}`}</span></>}</span>
                      </button>
                      <div className="stock-group-actions">
                        {coming?.action}
                        {unassigned && !way.on && <AssignSupplierButton onClick={() => setUnknownSupplierProducts(items)} />}
                        {inventoryGroupBy === 'vendor' ? <SupplierActionsMenu label={groupLabel} items={items} onRename={renameSupplier} onAssign={setUnknownSupplierProducts} onDetails={stableOpenSupplier} /> : <button type="button" className="tap-target" aria-label={`${isCollapsed ? 'Expand' : 'Collapse'} group ${groupLabel}`} onClick={() => toggleCollapsedGroup(groupKey)}>{isCollapsed ? <ChevronRight size={16}/> : <ChevronDown size={16}/>}</button>}
                      </div>
                    </div>
                    {!isCollapsed && (cardLayout && way.on ? way.cards(items, panelProduct?.id) : cardLayout ? <StockCardGrid items={rooms.only ? items.filter(rooms.only) : items} stage={lifecycle ? groupKey as React.ComponentProps<typeof StockCardGrid>['stage'] : undefined} needHeadings={needHeadings} {...stockCards} bySupplier={(inventoryGroupBy || 'vendor') === 'vendor'} /> :
                      <table className="w-full table-fixed border-collapse inv-tight" style={mobileTableStyle}>
                        <colgroup>
                          {splitView ? (
                            renderSplitCols.map(col => <col key={col.key} className={splitColWidth(col.key)} />)
                          ) : (
                            renderCols.map(renderColEl)
                          )}
                        </colgroup>
                        {/* The column words sit inside each group, under its
                            name, so they read as that supplier's columns
                            (Adrian, 2026-12-17). They pin while their group
                            scrolls past. The first open group's row keeps the test
                            hook the browser checks look for. */}
                        <thead className="stock-group-columns" {...(firstOpen ? { 'data-testid': 'inventory-column-row', 'data-inventory-header-row': '' } : {})}>
                          <tr>
                            {(splitView ? renderSplitCols : renderCols).map((col, i) => (
                              <SortHeader key={col.key} colKey={col.key as keyof Product} label={col.label} sticky={mobileHScroll && i === 0} forceLeft={isMobile && unifiedLayout} resizable={mobileHScroll && firstOpen} />
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {(rooms.only ? items.filter(rooms.only) : items).map((product) => {
                            const globalIdx = productIndexMap.get(product.id) ?? 0;
                            const needHeading = needHeadings?.get(product.id);
                            return (
                              <React.Fragment key={product.id}>
                                {needHeading && <tr data-preparation-need={needHeading.need}><td colSpan={(splitView ? renderSplitCols : renderCols).length} className="border-b border-tea-border px-5 pb-2 pt-4 text-ui-12 text-tea-text-sec">{preparationHeadingText(needHeading)}</td></tr>}
                                <InventoryRow onQuickPhoto={rowEditing.editorExtras(product).onPhoto} inSupplier={inventoryGroupBy === 'vendor'} priceMode={priceMode} onSavePricing={handleFormPricingUpdate} onQuickTaste={() => setPersonalTastingProduct(product)} onQuickJournal={() => navigate(`/account/journal?tea=${encodeURIComponent(product.id)}`)}
                                  product={product}
                                  globalIdx={globalIdx}
                                  isSelected={selectedIds.has(product.id)}
                                  focusedCol={focusedCell?.row === globalIdx ? (focusedCell.col ?? null) : null}
                                  isEditMode={isEditMode}
                                  costRateToUsd={costRateToUsd}
                                  shopFreightPerKgUsd={teaFallbackFreightUsd(product, shopFreight.perKgUsd)}
                                  visibleCols={renderCols}
                                  splitViewCols={renderSplitCols}
                                  splitView={splitView}
                                  stickyFirstCol={mobileHScroll}
                                  alignLeft={isMobile}
                                  legacyMobileLayout={false}
                                  rowHeight={effectiveRowHeight}
                                  isPanelOpen={panelProduct?.id === product.id}
                                  needLabel={rowEditing.needLabelById.get(product.id)}
                                  isDropdownOpen={rowDropdownId === product.id}
                                  mark={way.mark(product)} ownCell={way.on ? way.cell : undefined}
                                  onRowClick={way.on ? () => way.openTea(product) : stableRowClick}
                                  onLongPressSelect={stableLongPressSelect}
                                  onLongPressQuickEdit={stableLongPressQuickEdit}
                                  onProductUpdate={handleProductUpdate}
                                  onSaveField={(id, field, value) => handleProductUpdate(id, field, value, { throwOnError: true })}
                                  onSelectionAwareUpdate={handleSelectionAwareUpdate}
                                  onOpenPanel={way.on ? way.openTea : stableOpenPanel}
                                  onToggleDropdown={stableToggleDropdown}
                                  onStockHistory={stableStockHistory}
                                  onStockMovement={stableStockMovement}
                                  onRestock={handleRestock}
                                  onDeleteRequest={(p) => { setDeleteTarget({ id: p.id, name: p.givenName || p.productName }); setDeleteInput(''); }}
                                  showToast={showInventoryToast}
                                  onOpenSource={stableOpenSupplier}
                                  sampleOpen={openSampleId === product.id}
                                />
                                {!way.on && isSampleRow(product) && !splitView && openSampleId === product.id && <SampleFoldRow product={product} colSpan={renderCols.length} />}
                                {expandedRowId === product.id && (
                                  <QuickEditInlineRow
                                    product={product}
                                    expanded
                                    cols={(splitView ? renderSplitCols : renderCols).map(c => ({ key: c.key, width: splitView ? splitColWidth(c.key) : c.defaultWidth }))}
                                    colSpan={(splitView ? renderSplitCols : renderCols).length}
                                    onUpdate={handleProductUpdate}
                                    onTasting={(p) => { setTastingEditorProduct(p); setExpandedRowId(null); }}
                                    onFullEdit={(p) => { setPanelProduct(p); setExpandedRowId(null); }}
                                    rates={rates}
                                    onClose={() => setExpandedRowId(null)}
                                    onStockMovement={stableStockRecount}
                                    canPublish={canPublishInventoryProduct(product)}
                                    {...rowEditing.editorExtras(product)}
                                  />
                                )}
                              </React.Fragment>
                            );
                          })}
                        </tbody>
                      </table>
                    )}
                  </div>
                );
              })}
              {filterType === 'Samples' && rejectedToggle}
            </div>
          ) : (
            /* --- FLAT TABLE (with virtualization) --- */
            cardLayout ? <StockCardGrid items={processedProducts} {...stockCards} /> : <table className="w-full table-fixed border-collapse inv-tight" style={mobileTableStyle}>
                <colgroup>
                    {splitView ? (
                      renderSplitCols.map(col => <col key={col.key} className={splitColWidth(col.key)} />)
                    ) : (
                      renderCols.map(renderColEl)
                    )}
                </colgroup>

                {/* Canonical header, auto-aligned: numerics right, others left.
                    Pinned to the top of the scrollport so the column names
                    stay over the numbers however far the list runs. The
                    bottom rule is a shadow rather than the cell border because
                    collapsed table borders do not travel with a sticky row. */}
                <thead data-testid="inventory-column-row" data-inventory-header-row className="sticky top-0 z-20 bg-tea-surface md:bg-tea-bg shadow-[inset_0_-1px_0_var(--tea-border)]">
                    <tr>
                        {splitView ? (
                          renderSplitCols.map(col => (
                            <SortHeader key={col.key} colKey={col.key as keyof Product} label={col.label} />
                          ))
                        ) : (
                          renderCols.map((col, i) => (
                            <SortHeader key={col.key} colKey={col.key as keyof Product} label={col.label} sticky={mobileHScroll && i === 0} forceLeft={isMobile && unifiedLayout} resizable={mobileHScroll} />
                          ))
                        )}
                    </tr>
                </thead>

                <tbody>
                    {processedProducts.map((product, idx) => {
                        const globalIdx = idx;
                        return (
                          <React.Fragment key={product.id}>
                            <InventoryRow onQuickPhoto={rowEditing.editorExtras(product).onPhoto} priceMode={priceMode} draftIdentity={draftMode} canEditDraftName={canReviewDrafts} onSavePricing={handleFormPricingUpdate} onQuickTaste={() => setPersonalTastingProduct(product)} onQuickJournal={() => navigate(`/account/journal?tea=${encodeURIComponent(product.id)}`)}
                              product={product}
                              globalIdx={globalIdx}
                              isSelected={selectedIds.has(product.id)}
                              focusedCol={focusedCell?.row === globalIdx ? (focusedCell.col ?? null) : null}
                              isEditMode={isEditMode}
                              costRateToUsd={costRateToUsd}
                              shopFreightPerKgUsd={teaFallbackFreightUsd(product, shopFreight.perKgUsd)}
                              visibleCols={renderCols}
                              splitViewCols={renderSplitCols}
                              splitView={splitView}
                              stickyFirstCol={mobileHScroll}
                              alignLeft={isMobile}
                              legacyMobileLayout={false}
                              rowHeight={effectiveRowHeight}
                              isPanelOpen={panelProduct?.id === product.id}
                              needLabel={rowEditing.needLabelById.get(product.id)}
                              isDropdownOpen={rowDropdownId === product.id}
                              onRowClick={stableRowClick}
                              onLongPressSelect={stableLongPressSelect}
                              onLongPressQuickEdit={stableLongPressQuickEdit}
                              onProductUpdate={handleProductUpdate}
                                  onSaveField={(id, field, value) => handleProductUpdate(id, field, value, { throwOnError: true })}
                              onSelectionAwareUpdate={handleSelectionAwareUpdate}
                              onOpenPanel={stableOpenPanel}
                              onToggleDropdown={stableToggleDropdown}
                              onStockHistory={stableStockHistory}
                              onStockMovement={stableStockMovement}
                              onRestock={handleRestock}
                              onDeleteRequest={(p) => { setDeleteTarget({ id: p.id, name: p.givenName || p.productName }); setDeleteInput(''); }}
                              showToast={showInventoryToast}
                              onOpenSource={stableOpenSupplier}
                              sampleOpen={openSampleId === product.id}
                            />
                            {isSampleRow(product) && !splitView && openSampleId === product.id && <SampleFoldRow product={product} colSpan={renderCols.length} />}
                            {expandedRowId === product.id && (
                              <QuickEditInlineRow
                                product={product}
                                expanded
                                cols={(splitView ? renderSplitCols : renderCols).map(c => ({ key: c.key, width: splitView ? splitColWidth(c.key) : c.defaultWidth }))}
                                colSpan={(splitView ? renderSplitCols : renderCols).length}
                                onUpdate={handleProductUpdate}
                                onTasting={(p) => { setTastingEditorProduct(p); setExpandedRowId(null); }}
                                onFullEdit={(p) => { setPanelProduct(p); setExpandedRowId(null); }}
                                rates={rates}
                                onClose={() => setExpandedRowId(null)}
                                onStockMovement={stableStockRecount}
                                canPublish={canPublishInventoryProduct(product)}
                                {...rowEditing.editorExtras(product)}
                              />
                            )}
                          </React.Fragment>
                        );
                    })}
                    {filterType === 'Samples' && rejectedSampleCount > 0 && (
                      <tr><td colSpan={renderCols.length}>{rejectedToggle}</td></tr>
                    )}
                </tbody>
            </table>
          )}

          {/* Canonical bottom strip, counter + (placeholder for) load-more. The data
              source is already virtualized, so we simply restate the total. Lives
              INSIDE the scroll box so it travels with the list. */}
          {processedProducts.length > 0 && (
            <div className="px-5 py-3 border-t border-tea-border flex items-center justify-between bg-tea-surface">
              <span className="font-serif text-ui-13 text-tea-text-dim tabular-nums">
                {processedProducts.length + (filterType === 'Samples' ? curateSampleCount : 0)} of {filterType === 'Samples' ? tableProducts.filter(isSampleRow).length + curateSampleCount : localProducts.length}
              </span>
              {processedProducts.length < localProducts.length && (
                <span className="text-ui-12 text-tea-text-dim">Refine filters to surface more</span>
              )}
            </div>
          )}

          {/* Mobile: the bottom nav floats OVER this box, so add its clearance
              inside the scroller, the last rows scroll out from behind the nav
              instead of being trapped underneath it. Resets to 0 on desktop. */}
          </>}
          </div>

          {filterType !== 'Pending' && !glossaryMode && processedProducts.length === 0 && !(filterType === 'Samples' && curateSampleCount > 0) && (
            <div className="flex flex-col items-center text-center max-w-sm mx-auto py-20 px-6">
              <Leaf size={28} strokeWidth={1.25} className="text-tea-text-dim mb-3" />
              <div className="font-display text-ui-17 text-tea-text">{way.empty ?? 'Nothing here yet'}</div>
              {!way.empty && <p className="text-ui-13 text-tea-text-sec leading-relaxed mt-2">No products match the current filter.</p>}
            </div>
          )}
          </div>
        </div>
        )}

      </div></div>

      {/* --- MODALS --- */}
      {way.over}
      {showContentLinks && (
        <ContentLinksEditor
          products={products}
          onClose={() => setShowContentLinks(false)}
        />
      )}

      <QrCodeModal isOpen={!!qrProduct} onClose={() => setQrProduct(null)} product={qrProduct} />

      <InventoryConfirmations
        showEnrichConfirm={showEnrichConfirm}
        onCloseEnrichConfirm={() => setShowEnrichConfirm(false)}
        onConfirmEnrich={() => { setShowEnrichConfirm(false); void handleBulkEnrich(); }}
        isEnriching={isEnriching}
        showVerificationResetConfirm={showVerificationResetConfirm}
        onCloseVerificationResetConfirm={() => setShowVerificationResetConfirm(false)}
        onConfirmVerificationReset={handleResetStockVerification}
        verificationStats={verificationStats}
        showResetConfirm={showResetConfirm}
        onCloseResetConfirm={() => setShowResetConfirm(false)}
        resetInput={resetInput}
        onResetInputChange={setResetInput}
        isResetting={isResetting}
        onConfirmDatabaseReset={handleResetDatabase}
        showMaintenanceModal={showMaintenanceModal}
        onCloseMaintenanceModal={() => setShowMaintenanceModal(false)}
        onOpenDatabaseReset={() => { setShowMaintenanceModal(false); setShowResetConfirm(true); }}
        deleteTarget={deleteTarget}
        onCloseDeleteConfirm={() => { setDeleteTarget(null); setDeleteInput(''); }}
        deleteInput={deleteInput}
        onDeleteInputChange={setDeleteInput}
        isDeleting={isDeleting}
        onConfirmDelete={handleConfirmDelete}
      />

      {/* --- ACTION RAIL ---
          The one surface for acting on selected rows. Slides in from the right
          edge; tucks against the left edge of the ProductEditPanel on desktop.
          All handlers reuse the existing bulk business logic. */}
      <InventoryActionRail
        open={railOpen}
        selectedCount={selectedIds.size}
        isSingle={railSingle}
        isBusy={isBulkApplying}
        canPublish={railCanPublish}
        rightOffset={railRightOffset}
        onEdit={handleRailEdit}
        personalTastingLabel={getPersonalTastingAction(selectedPersonalTasting)}
        hasPersonalTasting={selectedPersonalTasting.count > 0}
        onPersonalTasting={() => { if (selectedRailProduct) setPersonalTastingProduct(selectedRailProduct); }}
        onViewTasting={() => { if (selectedRailProduct) navigate(buildPersonalJournalHref(selectedRailProduct.id, selectedPersonalTasting)); }}
        onEditProductTasting={() => { if (selectedRailProduct) setTastingEditorProduct(selectedRailProduct); }}
        onContentLinks={() => setShowContentLinks(true)}
        onPublish={() => handleBulkVisibility(true)}
        onStar={handleBulkFeature}
        onSample={handleSendToSamples}
        onShare={() => setShareToNetworkOpen(true)}
        onInvoice={() => setInvoiceFromInventoryOpen(true)}
        onCollect={() => setAddToCollectionOpen(true)}
        onArchive={handleBulkArchive}
        onClear={() => { setSelectedIds(new Set()); lastSelectedIdxRef.current = null; }}
        placement={phoneList ? 'bottom' : 'side'}
        onSelectAll={() => setSelectedIds(new Set(processedProducts.map(p => p.id)))}
        selectAllCount={processedProducts.length}
      />

      {/* --- FEATURE 5: RECORD PANEL (Side Panel) ---
          Renders the shared ProductEditPanel. Admin-specific behavior
          (optimistic local state, derived retail recalc, isFeatured collection
          routing, error revert) is preserved by passing handleProductUpdate
          via onUpdate. */}
      {!rooms.rail && <StockSampleSheet entryId={panelProduct && isCurateRow(panelProduct.id) ? curateIdOfRow(panelProduct.id) : null} onClose={() => setPanelProduct(null)} />}
      <ProductEditPanel
        product={rooms.rail && !rooms.full ? null : livePanelProduct}
        rates={rates}
        onClose={() => { setListingReviewProductId(null); if (rooms.full && rooms.closeFull) rooms.closeFull(); else setPanelProduct(null); }}
        onUpdate={handleProductUpdate}
        onSaveField={(id,field,value)=>handleProductUpdate(id,field,value,{throwOnError:true})}
        products={panelGroup ? panelGroup.products : processedProducts}
        onNavigate={(p) => { setPanelProduct(p); setListingReviewProductId(null); }}
        openListingReview={(listingReviewProductId || listingFromLink) === livePanelProduct?.id}
        openPart={panelParam && panelParam === livePanelProduct?.id ? partFromLink : null}
        listingReturnTo={teaDecisionReturn}
        onListingReviewOpened={() => {
          setListingReviewProductId(null);
          if (listingFromLink) setSearchParams(previous => withParam(previous, 'listing', null), { replace: true, state: navigationState });
        }}
        filterLabel={panelGroup ? `from ${panelGroup.label}` : filterType !== 'All' ? (VIEW_FILTER_LABELS[filterType] || filterType) : undefined}
        onRecount={stableStockRecount}
        onTeaAction={phoneList ? handleTeaAction : undefined}
        incoming={(() => {
          const c = livePanelProduct ? effectiveIncomingByProductId[livePanelProduct.id] : undefined;
          return c?.hasOpenIncoming && c.remainingQuantity > 0 ? { quantity: c.remainingQuantity, eta: livePanelProduct?.inTransitEta ?? null } : null;
        })()}
        onCorrectSupplierName={(p) => { setSupplierSheetMode('rename'); setSupplierSheetProduct(p); }}
        onOpenStockMovement={stableStockMovement}
        canPublish={livePanelProduct ? canPublishInventoryProduct(livePanelProduct) : false}
        canShowWhileCountPending={!!livePanelProduct?.ordersPaused && !inventoryPublicationProblem(
          livePanelProduct, 'shownInShop', true, effectiveIncomingByProductId, effectiveInventorySummaryStatus,
        )}
        publicationProblem={livePanelProduct ? inventoryPublicationProblem(
          livePanelProduct, 'isPublic', true, effectiveIncomingByProductId, effectiveInventorySummaryStatus,
        ) : null}
        rightOffset={panelRightOffset}
        shelfTools={livePanelProduct && <RoomShelfTools product={livePanelProduct} canPublish={canPublishInventoryProduct(livePanelProduct)} onUpdate={handleProductUpdate} onTasting={setTastingEditorProduct} {...rowEditing.editorExtras(livePanelProduct)} />}
      />

      {/* Tea Details Modal (AlcoveCard): the shop preview the panel's "Shop"
          button opens. It sits AFTER ProductEditPanel deliberately: both are
          z-modal (40), per the admin overlay rule, so paint order is DOM order
          and a preview rendered before the panel opens silently behind it. */}
      <TeaDetailsModal
        product={detailsProduct}
        isOpen={!!detailsProduct}
        onClose={() => setDetailsProduct(null)}
        onAdd={(product, quantity) => {
          addToCart(product, quantity);
          setIsCartOpen(true);
          showToast('Added to registry', 'success');
        }}
        currency={currency}
        rates={rates}
        isAdmin={true}
        onEdit={(product) => {
          setDetailsProduct(null);
          setPanelProduct(product);
        }}
        onNext={detailsProduct ? (() => {
          const idx = productIndexMap.get(detailsProduct.id) ?? -1;
          if (idx < processedProducts.length - 1) setDetailsProduct(processedProducts[idx + 1]);
        }) : undefined}
        onPrev={detailsProduct ? (() => {
          const idx = productIndexMap.get(detailsProduct.id) ?? -1;
          if (idx > 0) setDetailsProduct(processedProducts[idx - 1]);
        }) : undefined}
      />

      {rowEditing.sheets}
      {unknownSupplierProducts && <UnknownSupplierSheet products={unknownSupplierProducts} onSave={(id, name) => handleProductUpdate(id, 'vendor', name, { throwOnError: true })} onClose={() => setUnknownSupplierProducts(null)} />}

      {supplierSheetProduct?.vendor && (
        <SupplierSheet
          open
          vendorId={supplierSheetProduct.vendorId ?? null}
          vendorName={supplierSheetProduct.vendor}
          initialMode={supplierSheetMode}
          onClose={() => setSupplierSheetProduct(null)}
          onRenamed={handleSupplierRenamed}
          onShowStock={() => { const p = supplierSheetProduct; setSupplierSheetProduct(null); stableOpenSource(p); }}
        />
      )}

      <AnimatePresence>
        {sourcePanelProduct && (
          <InventorySourcePanel
            product={sourcePanelProduct}
            products={localProducts}
            onClose={() => setSourcePanelProduct(null)}
            onOpenTea={(p) => { setSourcePanelProduct(null); setPanelProduct(p); }}
            onSelectAll={(ids) => setSelectedIds(new Set(ids))}
            onOpenIncoming={openIncoming}
            incomingByProductId={effectiveIncomingByProductId}
            onEditSupplier={sourcePanelProduct.vendor ? () => { const p = sourcePanelProduct; setSourcePanelProduct(null); setSupplierSheetProduct(p); } : undefined}
          />
        )}
      </AnimatePresence>

      {stockMovement && (
        <StockMovementPanel
          product={stockMovement.product}
          products={localProducts}
          trigger={stockMovement.trigger}
          onClose={() => setStockMovement(null)}
          onRecorded={(after, unit, destination) => handleMovementRecorded(stockMovement.product.id, after, unit, destination)}
          onOptimistic={(after, unit, destination) => handleMovementRecorded(stockMovement.product.id, after, unit, destination, false)}
          initialMovementType={stockMovement.initialType}
        />
      )}

      <InventoryBulkToolbar
        selectedCount={selectedIds.size}
        isEditMode={isEditMode}
        splitView={splitView}
        bulkField={bulkField}
        bulkValue={bulkValue}
        isBulkApplying={isBulkApplying}
        canApply={!(bulkField === 'isPublic' && bulkValue === 'true' && !railCanPublish)}
        onBulkFieldChange={(field) => { setBulkField(field); setBulkValue(''); }}
        onBulkValueChange={setBulkValue}
        onApply={handleBulkApply}
        onCancel={() => setSelectedIds(new Set())}
      />

      {/* Tasting Editor Modal */}
      <AnimatePresence>
        {personalTastingProduct && (
          <TastingSession
            item={{
              id: personalTastingProduct.id,
              name: personalTastingProduct.givenName || personalTastingProduct.productName,
              type: personalTastingProduct.type,
              image: personalTastingProduct.imageUrl,
              sourceType: 'product',
              teaKey: personalTastingProduct.teaKey,
            }}
            onClose={() => setPersonalTastingProduct(null)}
          />
        )}
      </AnimatePresence>

      {tastingEditorProduct && (
        <TastingEditorModal
          product={tastingEditorProduct}
          onClose={() => setTastingEditorProduct(null)}
          onSaved={(product, tastingData, derivedMood) => {
            // Update the panel product if it's the same one
            setSelectedPanelProduct(prev => {
              if (!prev || prev.id !== product.id) return prev;
              return {
                ...prev,
                tasting: tastingData,
                mood: derivedMood || prev.mood,
                tastingNotes: tastingData.flavor?.map(id => resolveTermLabel(id)) || prev.tastingNotes,
              };
            });
            // Update local products for optimistic UI
            setLocalProducts(prev =>
              prev.map(p =>
                p.id === product.id
                  ? { ...p, tasting: tastingData, mood: derivedMood || p.mood }
                  : p
              )
            );
          }}
        />
      )}

      {/* Floating Stock History Panel (from table click) */}
      {stockHistoryProduct && !panelProduct && (
        <div className="fixed bottom-nav-gap right-3 left-3 sm:left-auto z-modal sm:w-96 max-h-[50vh] overflow-y-auto custom-scrollbar shadow-2xl rounded-xl">
          <StockLedgerPanel
            productId={stockHistoryProduct.id}
            productName={stockHistoryProduct.name}
            onClose={() => setStockHistoryProduct(null)}
          />
        </div>
      )}

      <CollectionShareSheet
        open={shareToNetworkOpen}
        productIds={selectedIds.size > 0 ? [...selectedIds] : panelProduct ? [panelProduct.id] : []}
        tea={selectedIds.size === 1 ? localProducts.find(p => selectedIds.has(p.id)) ?? null : selectedIds.size === 0 ? panelProduct : null}
        onClose={() => setShareToNetworkOpen(false)}
        onSuccess={() => {
          // The sheet itself shows the success card with copy/WhatsApp/view-collection
          // actions. We only need to close + clear selection when the user finishes.
          setShareToNetworkOpen(false);
          if (selectedIds.size > 0) {
            setSelectedIds(new Set());
            lastSelectedIdxRef.current = null;
          }
        }}
      />

      <AddToCollectionModal
        open={addToCollectionOpen}
        productIds={selectedIds.size > 0 ? [...selectedIds] : panelProduct ? [panelProduct.id] : []}
        onClose={() => setAddToCollectionOpen(false)}
        onSuccess={({ added, skipped, created }) => {
          setAddToCollectionOpen(false);
          setSelectedIds(new Set());
          lastSelectedIdxRef.current = null;
          const base = created ? 'Collection created' : `Added ${added} item${added !== 1 ? 's' : ''}`;
          showToast(skipped > 0 ? `${base} · ${skipped} already in it` : base, 'success');
        }}
      />

      <QuickInvoiceModal
        isOpen={invoiceFromInventoryOpen}
        onClose={() => { setInvoiceFromInventoryOpen(false); setSaleTeaId(null); }}
        onSuccess={() => {
          setSelectedIds(new Set());
          lastSelectedIdxRef.current = null;
        }}
        products={localProducts}
        showToast={showToast}
        prefill={{
          items: (() => {
            const ids = saleTeaId ? [saleTeaId] : selectedIds.size > 0 ? [...selectedIds] : panelProduct ? [panelProduct.id] : [];
            return ids
              .map(id => localProducts.find(p => p.id === id))
              .filter((p): p is Product => !!p)
              .map(p => ({
                name: p.givenName || p.productName,
                productId: p.id,
              }));
          })(),
        }}
      />

    </div>
  );
};
