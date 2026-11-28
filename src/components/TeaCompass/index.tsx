import { useReconcileReceivedSampleDrafts } from '../../lib/libraryPurchaseState';
import { ArrivalReview } from '../curate/ArrivalReview';
import { ArTranscriptHandoff } from './ArTranscriptHandoff';
import { ArCreatePairing } from './ArTeaSources';
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { mediaUrl } from '../../lib/mediaUrl';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { ArrowLeft, Check, ChevronDown, ChevronUp, FlaskConical, Loader2, Mic, Plus, Search, Square, X } from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { entryHasDeliberateInput, useTeaCompassStore } from '../../lib/teaCompassStore';
import { hydrateCompassEntries } from '../../lib/teaCompassSync';
import { saveRecordedTeaNote } from '../../lib/recordedTeaNote';
import type { VoiceRecording } from '../../lib/pendingTranscriptions';
import { LegacyLocalRecovery } from './LegacyLocalRecovery';
import { useLedgerStore } from '../../lib/ledgerStore';
import { syncCompassEntries } from '../../lib/teaCompassSync';
import { BottomSheet } from '../shared/BottomSheet';
import { BringInSheet, usePendingCaptureAction, type BringInKind } from '../curate/BringInSheet';
import { useAppStore } from '../../lib/store';
import { useSampleStore } from '../../samples/sampleStore';
import type { SampleTasting } from '../../samples/types';
import { api, hasToken, type CurateImportDetail, type CurateImportFinalizeResult } from '../../lib/api';
import type { CompassCategory, TeaType } from './types';
import { entryIsSample } from './types';
import { CompassIcon } from './CompassIcon';
import { SessionStack } from './SessionStack';
import { CaptureCard, type CaptureCardActions } from './CaptureCard';
import { layoutFromAddress } from '../curate/captureFormLayout';
import { LibraryCurrencyPicker } from './LibraryCurrencyPicker';
import { readLibraryPricePreference } from './libraryPriceDisplay';
import { BrowseView } from './BrowseView';
import { LedgerView } from './LedgerView';
import { useLibraryRecordSelection } from '../curate/useLibraryRecordSelection';
import { useVoiceRecorder } from '../../hooks/useVoiceRecorder';
import { usePlatformPrivilege } from '../../lib/permissions';
import { CompassShareModal } from './CompassShareModal';
import { BatchCaptureRow } from './BatchCaptureRow';
import { CompassEntryDetailPanel } from './CompassEntryDetailPanel';
import { LedgerOverviewPanel } from './LedgerOverviewPanel';
import { ImportPanel } from './import/ImportPanel';
import { LibraryImportsSection, nextLibraryImportFocusId, type LibraryImportFocusRequest } from './LibraryImportsSection';
import { SampleOrderAction } from './SampleOrderAction';
import { CaptureActionFooter } from './CaptureActionFooter';
import { useModeInAddress } from '../../hooks/useModeInAddress';

export type CompassMode = 'sourcing' | 'library' | 'buying';

interface TeaCompassProps {
  onBack?: () => void;
  /** Start directly on the ledger tab */
  initialMode?: CompassMode;
  /** Open a specific entry by ID */
  initialEntryId?: string;
  /** Inventory record that has no linked encounter yet. Creation is explicit. */
  initialDevelopmentProduct?: { id: string; name: string; type?: string };
  /** In sourcing mode, preselect the capture method. */
  initialCaptureOption?: 'tea' | 'teaware';
  /** Open the Bring in sheet on arrival (Stock's Add tea sends ?bring=1). */
  initialBringIn?: boolean;
  initialSampleOrder?: 'open' | 'manage';
  initialSampleSetId?: string;
  onSampleOrderRouteClose?: () => void;
  /** A screen change from inside Curate, for the route to record in history. */
  onModeChange?: (mode: CompassMode) => void;
}

// ─── Desktop-only right column placeholder ───────────────────────────────────

const CompassRightEmptyState: React.FC<{
  mode: CompassMode;
  onNewCapture: () => void;
}> = ({ mode, onNewCapture }) => {
  const content = {
    sourcing: { title: 'Ready to capture', body: 'Select a session entry on the left, or start a new one.' },
    library: { title: 'Select an entry', body: 'Choose a tea from your library to view or edit its notes.' },
    buying:  { title: 'Transactions expand inline', body: 'Open a transaction on the left to see its line items.' },
  }[mode];
  return (
    <div className="flex flex-col items-center justify-center h-full min-h-[300px] py-20 text-center">
      <CompassIcon className="w-8 h-8 text-tea-gold/20 mb-4" />
      <p className="font-serif text-ui-15 text-tea-text/50 mb-1.5 tracking-wide">{content.title}</p>
      <p className="text-ui-12 text-tea-text-dim max-w-[220px] leading-relaxed mb-6">{content.body}</p>
      {mode !== 'sourcing' && (
        <button
          type="button"
          onClick={onNewCapture}
          className="flex items-center gap-1.5 px-4 py-2 rounded-full border border-tea-gold/40 text-tea-gold text-ui-12 font-semibold hover:bg-tea-gold/10 transition-colors"
          style={{ fontFamily: 'var(--font-display)', letterSpacing: '0.06em' }}
        >
          <Plus size={12} />
          New Entry
        </button>
      )}
    </div>
  );
};

// ─── Main Tea Compass ────────────────────────────────────────────────────

export const TeaCompass: React.FC<TeaCompassProps> = ({ onBack, initialMode, initialEntryId, initialDevelopmentProduct, initialCaptureOption, initialBringIn, initialSampleOrder, initialSampleSetId, onSampleOrderRouteClose, onModeChange }) => {
  useReconcileReceivedSampleDrafts();
  const [libraryDisplayPreference, setLibraryDisplayPreference] = useState(readLibraryPricePreference);
  const activeEntryId = useTeaCompassStore((s) => s.activeEntryId);
  const setActiveEntry = useTeaCompassStore((s) => s.setActiveEntry);
  const startNewCapture = useTeaCompassStore((s) => s.startNewCapture);
  const discardEntry = useTeaCompassStore((s) => s.discardEntry);
  const updateEntry = useTeaCompassStore((s) => s.updateEntry);
  const getEntry = useTeaCompassStore((s) => s.getEntry);
  const initialEntryExists = useTeaCompassStore((s) => initialEntryId
    ? s.pendingEntries.some((entry) => entry.id === initialEntryId) || s.entries.some((entry) => entry.id === initialEntryId)
    : false);
  const isPendingEntry = useTeaCompassStore((s) =>
    s.activeEntryId != null && s.pendingEntries.some((e) => e.id === s.activeEntryId)
  );
  const getSessionEntries = useTeaCompassStore((s) => s.getSessionEntries);
  const activeCategory: CompassCategory = useTeaCompassStore((s) => {
    const id = s.activeEntryId;
    if (!id) return 'tea';
    const entry = s.pendingEntries.find((e) => e.id === id) ?? s.entries.find((e) => e.id === id);
    return entry?.category || 'tea';
  });

  const { activeUserId, activeAccountId, activeAccount } = useAppStore();

  const addSampleTasting = useSampleStore((s) => s.addTasting);
  const samplesList = useSampleStore((s) => s.samples);

  const navigate = useNavigate();
  const queryClient = useQueryClient();


  // Mode: sourcing (editing an entry), library (browse past captures), or buying (ledger).
  // Tasting (the Tasting Journal) is its own surface at /account/journal, not a Compass mode.
  const [mode, setMode] = useState<CompassMode>(initialMode || 'sourcing');
  const [libraryAddOpen, setLibraryAddOpen] = useState(!!initialBringIn);
  // Bring in's "Sample, or bought?" answer, opened on the new capture once it is drawn.
  const pendingCaptureAction = useRef<BringInKind | null>(null);
  const [developmentStarted, setDevelopmentStarted] = useState(false);

  // Account changes always swap the isolated draft bucket. Only Source owns
  // capture-shell creation; opening Library or Ledger must remain read-only.
  useEffect(() => {
    useTeaCompassStore.getState().switchAccount(activeAccountId, activeUserId);
    useLedgerStore.getState().switchAccount(activeAccountId);
    if (mode === 'sourcing' && activeAccountId && activeUserId && !initialDevelopmentProduct && !useTeaCompassStore.getState().activeEntryId) {
      startNewCapture('tea');
    }
  }, [activeAccountId, activeUserId, initialDevelopmentProduct, mode, startNewCapture]);

  // Incoming pending shares (not yet accepted into compass)
  const [shareModalOpen, setShareModalOpen] = useState(false);
  // Track dismissed IDs locally for instant UI removal before refetch
  const [dismissedShareIds, setDismissedShareIds] = useState<Set<string>>(new Set());
  // Track which share ID is being acted on for per-card loading state
  const [actingShareId, setActingShareId] = useState<string | null>(null);

  const { data: incomingShares } = useQuery({
    queryKey: ['compass-incoming'],
    queryFn: () => api.compass.getIncoming(),
    enabled: hasToken(),
    refetchInterval: 60_000,
    select: (data: any) => (data?.shares || []) as Array<{
      id: string;
      tea_key: string;
      shared_metadata: any;
      source_user_name?: string;
      source_account_name?: string;
    }>,
  });

  // Visible shares = server list minus optimistically dismissed ones
  const visibleShares = (incomingShares || []).filter(s => !dismissedShareIds.has(s.id));

  const acceptShareMutation = useMutation({
    mutationFn: (shareId: string) => api.compass.acceptShare(shareId),
    onMutate: (shareId) => {
      setActingShareId(shareId);
      // Optimistically remove from UI immediately
      setDismissedShareIds(prev => new Set([...prev, shareId]));
    },
    onSuccess: async () => {
      await hydrateCompassEntries();
      queryClient.invalidateQueries({ queryKey: ['compass-incoming'] });
    },
    onError: (_, shareId) => {
      // Restore if failed
      setDismissedShareIds(prev => { const s = new Set(prev); s.delete(shareId); return s; });
    },
    onSettled: () => setActingShareId(null),
  });

  const declineShareMutation = useMutation({
    mutationFn: (shareId: string) => api.compass.declineShare(shareId),
    onMutate: (shareId) => {
      setActingShareId(shareId);
      setDismissedShareIds(prev => new Set([...prev, shareId]));
    },
    onError: (_, shareId) => {
      setDismissedShareIds(prev => { const s = new Set(prev); s.delete(shareId); return s; });
    },
    onSettled: () => {
      setActingShareId(null);
      queryClient.invalidateQueries({ queryKey: ['compass-incoming'] });
    },
  });

  // Screen and address in step, both ways (browser back and forward work).
  useModeInAddress<CompassMode>(mode, setMode, initialMode || 'sourcing', onModeChange);

  // Track whether the user navigated to Capture from the Library (to show back link)
  const [fromLibrary, setFromLibrary] = useState(false);

  // Batch entry mode, rapid-fire name + type row for vendor table sessions
  const [batchMode, setBatchMode] = useState(false);
  const [sampleOrderOpen, setSampleOrderOpen] = useState(initialSampleOrder != null);
  const [sampleOrderManaging, setSampleOrderManaging] = useState(initialSampleOrder === 'manage');
  const sampleOrderRequestRef = useRef(`${initialSampleOrder ?? ''}:${initialSampleSetId ?? ''}`);
  useEffect(() => {
    const request = `${initialSampleOrder ?? ''}:${initialSampleSetId ?? ''}`;
    if (request === sampleOrderRequestRef.current) return;
    sampleOrderRequestRef.current = request;
    setSampleOrderOpen(initialSampleOrder != null);
    setSampleOrderManaging(initialSampleOrder === 'manage');
  }, [initialSampleOrder, initialSampleSetId]);
  const [importOpen, setImportOpen] = useState(false);
  const [importDetail, setImportDetail] = useState<CurateImportDetail | null>(null);
  const [importDetails, setImportDetails] = useState<CurateImportDetail[]>([]);
  const [importAccountId, setImportAccountId] = useState<string | null>(null);
  const [importPanelVersion, setImportPanelVersion] = useState(0);
  const [busyLibraryImportId, setBusyLibraryImportId] = useState<string | null>(null);
  const [libraryImportErrors, setLibraryImportErrors] = useState<Record<string, string>>({});
  const [libraryDeleteFocusRequest, setLibraryDeleteFocusRequest] = useState<LibraryImportFocusRequest | null>(null);
  const [importPointerId, setImportPointerId] = useState<string | null>(null);
  const importTriggerRef = useRef<HTMLButtonElement>(null);
  // The Add to Library button that opened the sheet. An import opened from the
  // sheet returns focus here on close: the row it was opened from lives in the
  // sheet, which has closed and taken that button with it.
  const libraryAddTriggerRef = useRef<HTMLButtonElement | null>(null);
  const { data: incompleteImports } = useQuery({
    queryKey: ['curate-imports', 'incomplete', activeAccountId],
    queryFn: () => api.curateImports.listIncomplete(),
    enabled: hasToken() && !!activeAccountId,
  });
  useLayoutEffect(() => {
    setImportOpen(false); setImportDetail(null); setImportDetails([]); setImportAccountId(activeAccountId); setImportPanelVersion(version => version + 1);
    setBusyLibraryImportId(null); setLibraryImportErrors({}); setLibraryDeleteFocusRequest(null);
    importTriggerRef.current = null;
    setImportPointerId(activeAccountId ? localStorage.getItem(`teajia-curate-import:${activeAccountId}`) : null);
  }, [activeAccountId, activeUserId]);
  const { data: pointedImport } = useQuery({
    queryKey: ['curate-import', importPointerId, activeAccountId],
    queryFn: () => api.curateImports.get(importPointerId!),
    enabled: hasToken() && !!activeAccountId && !!importPointerId,
  });
  useEffect(() => {
    if (importAccountId !== activeAccountId) return;
    if (importDetail?.batch.review_state === 'completed' || importDetail?.batch.review_state === 'abandoned') {
      setImportDetails(current => current.filter(detail => detail.batch.id !== importDetail.batch.id));
      if (importPointerId === importDetail.batch.id) setImportPointerId(null);
      setImportDetail(null);
      if (activeAccountId) localStorage.removeItem(`teajia-curate-import:${activeAccountId}`);
      return;
    }
    const imports = (incompleteImports?.imports ?? []).filter(detail => detail.batch.review_state !== 'completed' && detail.batch.review_state !== 'abandoned');
    const selected = importPointerId && pointedImport && pointedImport.batch.review_state !== 'completed' && pointedImport.batch.review_state !== 'abandoned' ? pointedImport : imports[0] ?? null;
    const queried = selected && !imports.some(detail => detail.batch.id === selected.batch.id) ? [selected, ...imports] : imports;
    const activeDetail = importDetail;
    const merged = queried.map(detail => activeDetail?.batch.id === detail.batch.id ? activeDetail : detail);
    setImportDetails(activeDetail && !merged.some(detail => detail.batch.id === activeDetail.batch.id) ? [activeDetail, ...merged] : merged);
  }, [activeAccountId, importAccountId, importDetail, importOpen, importPointerId, incompleteImports, pointedImport]);
  const rememberImportDetail = useCallback((detail: CurateImportDetail) => {
    if (detail.batch.review_state === 'completed' || detail.batch.review_state === 'abandoned') {
      setImportDetails(current => current.filter(candidate => candidate.batch.id !== detail.batch.id));
      if (activeAccountId) {
        queryClient.setQueryData<{ imports: CurateImportDetail[] }>(['curate-imports', 'incomplete', activeAccountId], current => current
          ? { ...current, imports: current.imports.filter(candidate => candidate.batch.id !== detail.batch.id) }
          : current);
        queryClient.setQueryData(['curate-import', detail.batch.id, activeAccountId], detail);
      }
      if (activeAccountId) localStorage.removeItem(`teajia-curate-import:${activeAccountId}`);
      setImportDetail(detail);
      return;
    } else {
      setImportDetails(current => [detail, ...current.filter(candidate => candidate.batch.id !== detail.batch.id)]);
      if (activeAccountId) {
        queryClient.setQueryData<{ imports: CurateImportDetail[] }>(['curate-imports', 'incomplete', activeAccountId], current => current
          ? { ...current, imports: [detail, ...current.imports.filter(candidate => candidate.batch.id !== detail.batch.id)] }
          : { imports: [detail] });
        queryClient.setQueryData(['curate-import', detail.batch.id, activeAccountId], detail);
      }
    }
    setImportDetail(detail);
    if (activeAccountId) {
      localStorage.setItem(`teajia-curate-import:${activeAccountId}`, detail.batch.id);
      setImportPointerId(detail.batch.id);
    }
  }, [activeAccountId, queryClient]);
  const beginNewImport = useCallback(() => {
    setImportDetail(null); setImportPointerId(null); setImportPanelVersion(version => version + 1); setImportOpen(true);
    if (activeAccountId) localStorage.removeItem(`teajia-curate-import:${activeAccountId}`);
  }, [activeAccountId]);
  const beginNewImportFrom = useCallback((trigger: HTMLButtonElement) => {
    importTriggerRef.current = trigger;
    beginNewImport();
  }, [beginNewImport]);

  // Auto-collapse the header on scroll. We hide it when the user scrolls
  // down (engaged with the form) and reveal on scroll up. Threshold + a
  // ref to the scroll container; updates a flag the header reads to apply
  // translate-y. Skipped on lg+ where the header doesn't compete for
  // viewport space the same way.
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const lastScrollTopRef = useRef(0);
  const [headerCollapsed, setHeaderCollapsed] = useState(false);
  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const SCROLL_DOWN_THRESHOLD = 24;
    const SCROLL_UP_THRESHOLD = 8;
    const onScroll = () => {
      const current = el.scrollTop;
      const last = lastScrollTopRef.current;
      const delta = current - last;
      // Always reveal when at the top.
      if (current < 12) {
        if (headerCollapsed) setHeaderCollapsed(false);
      } else if (delta > SCROLL_DOWN_THRESHOLD && !headerCollapsed) {
        setHeaderCollapsed(true);
      } else if (delta < -SCROLL_UP_THRESHOLD && headerCollapsed) {
        setHeaderCollapsed(false);
      }
      lastScrollTopRef.current = current;
    };
    el.addEventListener('scroll', onScroll, { passive: true });
    return () => el.removeEventListener('scroll', onScroll);
  }, [headerCollapsed]);

  // Track just-committed entry for banner
  const [justCommitted, setJustCommitted] = useState<{ id: string; name: string } | null>(null);
  const committedSynced = useTeaCompassStore(state => state.entries.some(entry => entry.id === justCommitted?.id && entry.synced));
  const commitTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => { setDevelopmentStarted(false); }, [initialDevelopmentProduct?.id]);

  const startInventoryDevelopment = useCallback(() => {
    if (!initialDevelopmentProduct) return;
    const category: CompassCategory = initialDevelopmentProduct.type === 'Teaware' ? 'teaware' : 'tea';
    const entryId = startNewCapture(category);
    const validTeaTypes: readonly string[] = ['Green', 'White', 'Yellow', 'Oolong', 'Red', 'Dark', 'Sheng', 'Shou', 'Herbal', 'Teaware'];
    const compassType = initialDevelopmentProduct.type && validTeaTypes.includes(initialDevelopmentProduct.type)
      ? initialDevelopmentProduct.type as TeaType
      : undefined;
    updateEntry(entryId, {
      name: initialDevelopmentProduct.name,
      ...(compassType ? { type: compassType } : {}),
      draftProductId: initialDevelopmentProduct.id,
    });
    setActiveEntry(entryId);
    setMode('sourcing');
    setCaptureOption(category);
    setDevelopmentStarted(true);
  }, [initialDevelopmentProduct, setActiveEntry, startNewCapture, updateEntry]);

  const sessionEntries = getSessionEntries();
  // Subscribe to the active entry itself, not only its id. Desktop action-bar
  // readiness must update while fields are edited inside CaptureCard.
  const activeEntry = useTeaCompassStore((state) => activeEntryId
    ? state.pendingEntries.find((entry) => entry.id === activeEntryId)
      ?? state.entries.find((entry) => entry.id === activeEntryId)
      ?? null
    : null);

  // ── Capture action footer state ─────────────────────────────────────────
  const captureCardActionsRef = useRef<CaptureCardActions | null>(null);
  const mobileCaptureActionsRef = useRef<CaptureCardActions | null>(null);
  const [captureSaveState, setCaptureSaveState] = useState({ busy: false, error: '' });
  const [captureBuyExpanded, setCaptureBuyExpanded] = useState(false);
  // Done needs a photo OR a name, the promised saveable minimum.
  const captureDoneReady =
    !!activeEntry && entryHasDeliberateInput(activeEntry);

  const handleNewCapture = useCallback((category?: CompassCategory) => {
    startNewCapture(category || activeCategory);
    setFromLibrary(false);
    setMode('sourcing');
  }, [startNewCapture, activeCategory]);

  usePendingCaptureAction(pendingCaptureAction, [captureCardActionsRef, mobileCaptureActionsRef], mode === 'sourcing' ? activeEntryId : null);

  const handleCategorySwitch = useCallback((category: CompassCategory) => {
    // If the current entry is still empty, just switch its category instead of creating a new one
    if (activeEntryId) {
      const current = getEntry(activeEntryId);
      if (current && !entryHasDeliberateInput(current)) {
        const resumable = getSessionEntries().find(
          (entry) => entry.id !== current.id && entry.category === category && entryHasDeliberateInput(entry),
        );
        if (resumable) {
          setActiveEntry(resumable.id);
          return;
        }
        updateEntry(activeEntryId, { category });
        return;
      }
    }
    startNewCapture(category);
    setMode('sourcing');
  }, [startNewCapture, activeEntryId, getEntry, getSessionEntries, setActiveEntry, updateEntry]);

  const closeImport = useCallback(() => {
    setImportOpen(false);
    setImportDetail(null);
    const returnTarget = importTriggerRef.current;
    window.requestAnimationFrame(() => {
      if (returnTarget?.isConnected && returnTarget.getClientRects().length) returnTarget.focus();
    });
  }, []);

  const handleFinalizedImport = useCallback(async (result: CurateImportFinalizeResult) => {
    const finalizedId = result.batch?.id ?? result.batchId ?? importDetail?.batch.id ?? null;
    localStorage.removeItem(`teajia-curate-import:${activeAccountId}`);
    if (finalizedId) {
      queryClient.setQueryData<{ imports: CurateImportDetail[] }>(['curate-imports', 'incomplete', activeAccountId], current => current
        ? { ...current, imports: current.imports.filter(detail => detail.batch.id !== finalizedId) }
        : current);
    }
    setImportDetails(current => finalizedId ? current.filter(detail => detail.batch.id !== finalizedId) : current);
    setImportDetail(null);
    setImportPointerId(null);
    await queryClient.invalidateQueries({ queryKey: ['curate-imports'] });
  }, [activeAccountId, importDetail, queryClient]);

  const openSavedImport = useCallback((detail: CurateImportDetail, trigger: HTMLButtonElement) => {
    importTriggerRef.current = trigger;
    setImportDetail(detail);
    setImportPanelVersion(version => version + 1);
    setImportOpen(true);
  }, []);

  const deleteSavedImport = useCallback(async (detail: CurateImportDetail) => {
    const accountId = activeAccountId;
    const importId = detail.batch.id;
    const targetImportId = nextLibraryImportFocusId(importDetails, importId);
    if (!accountId) return;

    setBusyLibraryImportId(importId);
    setLibraryImportErrors(current => {
      const next = { ...current };
      delete next[importId];
      return next;
    });

    try {
      await api.curateImports.abandon(importId);
      queryClient.setQueryData<{ imports: CurateImportDetail[] }>(['curate-imports', 'incomplete', accountId], current => current
        ? { ...current, imports: current.imports.filter(candidate => candidate.batch.id !== importId) }
        : current);

      if (useAppStore.getState().activeAccountId !== accountId) return;
      setImportDetails(current => current.filter(candidate => candidate.batch.id !== importId));
      setImportDetail(current => current?.batch.id === importId ? null : current);
      setImportPointerId(current => current === importId ? null : current);
      const storageKey = `teajia-curate-import:${accountId}`;
      if (localStorage.getItem(storageKey) === importId) localStorage.removeItem(storageKey);
      setLibraryDeleteFocusRequest(current => ({ requestId: (current?.requestId ?? 0) + 1, targetImportId }));
      setLibraryImportErrors(current => {
        const next = { ...current };
        delete next[importId];
        return next;
      });
    } catch (error) {
      if (useAppStore.getState().activeAccountId === accountId) {
        setLibraryImportErrors(current => ({
          ...current,
          [importId]: error instanceof Error ? error.message : 'Delete import failed. Try again.',
        }));
      }
    } finally {
      if (useAppStore.getState().activeAccountId === accountId) {
        setBusyLibraryImportId(current => current === importId ? null : current);
      }
    }
  }, [activeAccountId, importDetails, queryClient]);

  const handleSelectEntry = useCallback(
    (id: string) => {
      setActiveEntry(id);
      setFromLibrary(true);
      setMode('sourcing');
    },
    [setActiveEntry]
  );

  const handleEditEntry = useCallback(
    (id: string) => {
      setActiveEntry(id);
      setFromLibrary(true);
      setMode('sourcing');
    },
    [setActiveEntry]
  );

  const handleCommitEntry = useCallback(() => {
    // Always clear fromLibrary when committing, the new entry shouldn't inherit it
    setFromLibrary(false);

    // Capture committed entry info before it's removed from session
    const committed = activeEntryId ? getEntry(activeEntryId) : null;

    // If this compass entry is linked to a sample, write tasting data back
    if (committed && entryIsSample(committed) && committed.id && committed.tasting &&
        Object.values(committed.tasting).some((v) => Array.isArray(v) ? v.length > 0 : v != null)) {
      const linkedSample = samplesList.find((s) => s.compassEntryId === committed.id);
      if (linkedSample) {
        const tastingRecord: SampleTasting = {
          id: crypto.randomUUID(),
          tasterId: 'admin',
          tasting: committed.tasting,
          verdict: committed.sampleVerdict || 'neutral',
          wouldBuy: committed.sampleWouldBuy || false,
          personalNote: committed.notes || undefined,
          createdAt: new Date().toISOString(),
        };
        addSampleTasting(linkedSample.id, tastingRecord);
        // The tasting record advances only the explicit sample lifecycle.
        // Verdict remains tasting evidence; it never infers an operational or
        // sourcing status.
      }
    }

    if (committed) {
      setJustCommitted({ id: committed.id, name: committed.name || 'Entry' });
      void syncCompassEntries().catch(() => {});
      if (commitTimerRef.current) clearTimeout(commitTimerRef.current);
      commitTimerRef.current = setTimeout(() => setJustCommitted(null), 5000);
    }

    // After commit removes the entry from session, check if there are remaining session entries
    const remaining = getSessionEntries().filter(
      (e) => e.id !== activeEntryId && entryHasDeliberateInput(e)
    );
    if (remaining.length > 0) {
      setActiveEntry(remaining[0].id);
    } else {
      startNewCapture(
        activeEntryId ? getEntry(activeEntryId)?.category || 'tea' : 'tea'
      );
    }
    scrollContainerRef.current?.scrollTo({ top: 0 });
  }, [getSessionEntries, activeEntryId, setActiveEntry, startNewCapture, getEntry, samplesList, addSampleTasting, setFromLibrary]);

  const handleDoneClick = useCallback(() => {
    void captureCardActionsRef.current?.save();
  }, []);

  const handleDiscardActive = useCallback(() => {
    if (!activeEntryId) return;
    const entry = getEntry(activeEntryId);
    const hasContent = entry && entryHasDeliberateInput(entry);
    if (hasContent && !window.confirm('Discard this entry?')) return;

    // Grab remaining session entries before discarding
    const remaining = getSessionEntries().filter((e) => e.id !== activeEntryId);
    discardEntry(activeEntryId);

    if (remaining.length > 0) {
      setActiveEntry(remaining[0].id);
    } else {
      startNewCapture(activeCategory);
    }
  }, [activeEntryId, getEntry, getSessionEntries, discardEntry, setActiveEntry, startNewCapture, activeCategory]);

  const handleDiscardSessionEntry = useCallback((id: string) => {
    if (id === activeEntryId) {
      const remaining = getSessionEntries().filter((e) => e.id !== id);
      discardEntry(id);
      if (remaining.length > 0) {
        setActiveEntry(remaining[0].id);
      } else {
        startNewCapture(activeCategory);
      }
    } else {
      discardEntry(id);
    }
  }, [activeEntryId, getSessionEntries, discardEntry, setActiveEntry, startNewCapture, activeCategory]);

  // Remember the screen we switched away from, so the header back arrow can
  // return there (Source → Library → back → Source) instead of exiting Curate.
  const [prevMode, setPrevMode] = useState<CompassMode | null>(null);

  const handleSwitchMode = useCallback((newMode: CompassMode) => {
    setMode((current) => {
      if (newMode !== current) setPrevMode(current);
      return newMode;
    });
    if (newMode === 'sourcing' && !activeEntryId) {
      startNewCapture(activeCategory);
    }
  }, [activeEntryId, startNewCapture, activeCategory]);

  // Header back: if we came from another screen within Curate, go back to it;
  // otherwise exit Curate via onBack.
  const handleHeaderBack = useCallback(() => {
    if (prevMode !== null && prevMode !== mode) {
      const target = prevMode;
      setPrevMode(null);
      setMode(target);
      if (target === 'sourcing' && !activeEntryId) startNewCapture(activeCategory);
      return;
    }
    onBack?.();
  }, [prevMode, mode, activeEntryId, startNewCapture, activeCategory, onBack]);

  // Compass + notes hydration / debounced push / online-retry all live
  // in `useCompassSync` and `useNotesSync` at the app root in `App.tsx`,
  // alongside `useFavoritesSync` / `useTastingJournalSync` / `useOfflineSync`.
  // Those hooks run while authenticated regardless of whether this view is
  // mounted, so compass + notes data stays fresh across navigation.

  const handleVoiceTranscript = useCallback(
    async (_text: string, recordingContextKey: string, recording?: VoiceRecording) => {
      const contextPrefix = `curate:${activeUserId ?? 'guest'}:${activeAccountId ?? 'guest'}:`;
      if (!recordingContextKey.startsWith(contextPrefix)) return false;
      const recordedEntryId = recordingContextKey.slice(contextPrefix.length);
      if (!recordedEntryId || recordedEntryId === 'unassigned') return false;
      return saveRecordedTeaNote(recordedEntryId, recording);
    },
    [activeUserId, activeAccountId]
  );

  const voiceUserId = activeUserId ?? 'guest';
  const voiceContextKey = `curate:${voiceUserId}:${activeAccountId ?? 'guest'}:${activeEntryId ?? 'unassigned'}`;
  const voiceRecorder = useVoiceRecorder(handleVoiceTranscript, voiceContextKey, voiceUserId);
  const voiceState = voiceRecorder.state;
  const sourceVoiceRecorder = {
    state: voiceState,
    handlePress: voiceRecorder.handlePress,
    hasPendingRecording: Boolean(voiceRecorder.pendingRecording),
  };
  const isPlatformPrivileged = usePlatformPrivilege();

  const pendingIncomingCount = visibleShares.length;

  const [captureOption, setCaptureOption] = useState<'tea' | 'teaware'>(initialCaptureOption || 'tea');
  useEffect(() => {
    if (mode !== 'sourcing' || !activeEntry) return;
    if (captureOption !== activeEntry.category) setCaptureOption(activeEntry.category);
  }, [activeEntry, captureOption, mode]);
  const showCaptureActionBar = mode === 'sourcing'
    && !!activeEntryId && activeEntry?.category !== 'teaware';

  // Tab-level search, shared across all tabs; cleared on tab switch
  const [tabSearchQuery, setTabSearchQuery] = useState('');
  const mobileSearchInputRef = useRef<HTMLInputElement>(null);
  const desktopSearchInputRef = useRef<HTMLInputElement>(null);
  // Whichever Library search the layout is showing. Deleting the last unfinished
  // import lands focus here, and pointing at the phone's box alone left the
  // laptop with nowhere to go.
  const visibleSearchInputRef = useMemo(() => ({
    get current() {
      return [mobileSearchInputRef.current, desktopSearchInputRef.current]
        .find(input => !!input && input.getClientRects().length > 0) ?? null;
    },
  }), []);

  // Per-share preview expand state
  const [expandedShareIds, setExpandedShareIds] = useState<Set<string>>(new Set());

  const { tastingSelectedEntryId, setTastingSelectedEntryId, selectLibraryRecord } = useLibraryRecordSelection();
  const [pendingLibraryAcquisitionId, setPendingLibraryAcquisitionId] = useState<string | null>(null);
  const initialRecordRequest = useRef('');
  useEffect(() => {
    if (!initialEntryId || !initialEntryExists || !getEntry(initialEntryId)) return;
    const request = `${activeAccountId}:${initialMode}:${initialEntryId}`;
    if (initialRecordRequest.current === request) return;
    initialRecordRequest.current = request;
    if (initialMode === 'library') setMode('library');
    else { setActiveEntry(initialEntryId); setMode('sourcing'); setCaptureOption('tea'); }
  }, [activeAccountId, getEntry, initialEntryExists, initialEntryId, initialMode, setActiveEntry]);
  // Mode changes clear the old selection first; apply route selection afterwards.
  useEffect(() => {
    if (mode !== 'library') return;
    if (initialMode === 'library' && initialEntryId && initialEntryExists) setTastingSelectedEntryId(initialEntryId);
    else if (!initialEntryId) setTastingSelectedEntryId(null);
  }, [initialEntryExists, initialEntryId, initialMode, mode]);


  const openLibraryAcquisition = useCallback((id: string) => {
    setActiveEntry(id);
    setFromLibrary(true);
    selectLibraryRecord(null);
    setPendingLibraryAcquisitionId(id);
    setMode('sourcing');
  }, [selectLibraryRecord, setActiveEntry, setFromLibrary]);

  useEffect(() => {
    if (mode !== 'sourcing') setPendingLibraryAcquisitionId(null);
  }, [mode]);

  // Reset search + tasting selection when switching tabs
  useEffect(() => {
    setTabSearchQuery('');
    setTastingSelectedEntryId(mode === 'library' && initialMode === 'library' && initialEntryId && initialEntryExists ? initialEntryId : null);
  }, [mode]);

  const handleCaptureOption = useCallback((opt: 'tea' | 'teaware') => {
    setCaptureOption(opt);
    handleCategorySwitch(opt as CompassCategory);
  }, [handleCategorySwitch]);

  // Tab config
  const tabs: { id: CompassMode; label: string; badge?: number }[] = [
    { id: 'sourcing', label: 'Source' },
    { id: 'library', label: 'Library', badge: pendingIncomingCount > 0 ? pendingIncomingCount : undefined },
    { id: 'buying', label: 'Orders' },
  ];
  const currentTab = tabs.find((t) => t.id === mode);

  // Inline mic, shown in the Compass header on the sourcing tab for
  // privileged accounts. Previously hijacked the global nav's center
  // logo slot via useBottomBarMic; that broke the home affordance, so
  // voice capture lives contextually here in the panel instead.
  const showInlineMic = mode === 'sourcing' && isPlatformPrivileged;
  // The 'flow' form (the default; `?form=classic` shows the earlier one): the two
  // header rows stay where they are while the page scrolls, mark the active
  // word one way (gold, hairline underline, no boxes), and read as title and
  // subtitle by size and brightness. The microphone is an icon in the second
  // row. Labels, order, targets and what a recording does are unchanged.
  const flowForm = layoutFromAddress() === 'flow';

  // Library, desktop, nothing selected → the list fills the whole pane as a
  // grid (no narrow rail beside an empty detail panel). Selecting an entry
  // collapses back to rail + detail. Only Library has an "empty right pane"
  // state; Source (editor) and Ledger (overview) always fill their pane.
  const libraryGrid = mode === 'library';

  return (
    <div className="flex flex-col relative h-full min-h-0 bg-tea-bg">
      {/* One arrival sheet for a tea, from Waiting or the tea's own page (?arrival=tea:<id>). */}
      <ArrivalReview accepts="tea" />
      {/* ── HEADER (single row prototype) ──
          [back] [Source ▾] [Tea/Teaware/Samples on sourcing] [share/sync]

          Page tabs (Source / Library / Ledger) collapse into a "{screen} ▾"
          chip on the left. Tap it to open a Vaul sheet with the three
          screens to switch between. The Tea / Teaware / Samples sub-tabs
          live INLINE on the same row when sourcing, so the user has one
          horizontal nav surface instead of three stacked rows.

          Auto-collapses on scroll-down (translate-y-full) and reveals on
          scroll-up. Resets to revealed when the user is at the top. */}
      <div
        className={`shrink-0 overflow-hidden bg-tea-bg transition-[max-height,opacity] duration-200 ease-out lg:!max-h-none lg:!opacity-100 ${
          headerCollapsed && !flowForm ? 'max-h-0 opacity-0' : 'max-h-[112px] opacity-100'
        }`}
        style={{ position: 'relative', zIndex: 5 }}
      >
        {/* Row 1: Screen segmented control (Source / Library / Ledger).
            Always visible, one tap between screens. The capture-type
            sub-tabs (Tea / Teaware / Samples) moved to Row 2 so this row
            stays single-purpose: which screen am I on. */}
        <div className="curate-screen-nav border-b border-tea-border" role="tablist" aria-label="Screen">
          <button
            type="button"
            onClick={handleHeaderBack}
            className="tap-target flex h-11 w-11 shrink-0 items-center justify-center text-tea-text-sec hover:text-tea-text transition-colors"
            aria-label="Back"
          >
            <ArrowLeft size={18} strokeWidth={1.75} />
          </button>

          {/* Segmented control, the three Curate screens as peers. The
              active segment carries a gold-tinted fill + gold hairline so
              it reads at a glance; inactive segments stay quiet. */}
          <div className="curate-screen-tabs">
            {tabs.map((tab) => {
              const active = mode === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => handleSwitchMode(tab.id)}
                  className="curate-compact-target min-w-0 flex-1 lg:flex-none"
                  data-curate-compact-target
                >
                  <span
                    className={flowForm ? `curate-compact-chrome w-full border-b text-ui-13 font-medium transition-colors lg:px-3 ${
                      active ? 'border-tea-gold text-tea-gold' : 'border-transparent text-tea-text-sec hover:text-tea-text'
                    }` : `curate-compact-chrome w-full border-b text-ui-12 font-medium transition-colors lg:px-3 ${
                      active ? 'border-tea-gold bg-tea-accent-sub text-tea-text' : 'border-transparent text-tea-text-sec hover:text-tea-text'
                    }`}
                    data-curate-compact-chrome
                  >
                    <span>{tab.label}</span>
                    {tab.badge != null && <span className="text-tea-text-dim tabular-nums">({tab.badge})</span>}
                  </span>
                </button>
              );
            })}
            <SampleOrderAction
              open={sampleOrderOpen}
              managing={sampleOrderManaging}
              initialSetId={initialSampleSetId}
              onOpenChange={setSampleOrderOpen}
              onRequestCloseRoute={initialSampleOrder ? onSampleOrderRouteClose : undefined}
              onManagingChange={setSampleOrderManaging}
              onCaptureTea={() => {
                setSampleOrderOpen(false);
                setSampleOrderManaging(false);
                handleCaptureOption('tea');
                window.requestAnimationFrame(() => Array.from(document.querySelectorAll<HTMLInputElement>('input[placeholder^="Tea name"]')).find(input => input.offsetParent !== null)?.focus());
              }}
              onBrowseLibrary={() => {
                setSampleOrderOpen(false);
                setSampleOrderManaging(false);
                handleSwitchMode('library');
              }}
              chromeClassName={flowForm ? 'curate-compact-chrome w-full whitespace-nowrap border-b border-transparent text-ui-13 font-medium lg:px-3' : undefined}
            />
          </div>

          {mode === 'buying' && (
            <button
              type="button"
              onClick={() => handleNewCapture()}
              className="hidden min-h-tap items-center gap-1 self-center shrink-0 rounded-md border border-tea-gold/40 bg-tea-gold/10 px-3 text-ui-12 text-tea-text sm:flex"
            >
              <Plus size={11} />
              New
            </button>
          )}

        </div>

        {mode === 'buying' && (
          <div className="flex min-h-tap items-center justify-end border-b border-tea-border px-2 sm:hidden">
            <button
              type="button"
              onClick={() => handleNewCapture()}
              className="tap-target flex min-h-tap items-center gap-1 rounded-md border border-tea-gold/40 bg-tea-gold/10 px-3 text-ui-12 text-tea-text"
            >
              <Plus size={12} />
              New entry
            </button>
          </div>
        )}

        {/* Row 2: capture method. Only relevant
            inside Source, so it appears only there; Library and Ledger
            collapse to the single Row 1, keeping their header clean. The
            session draft strip is NOT here, it scrolls with the page
            content below, so the header holds at two sticky rows. */}
        {mode === 'sourcing' && (
          <div className="flex h-10 items-center gap-1 border-b border-tea-border px-2 sm:px-4">
            <div className="flex min-w-0 flex-1 items-center gap-3 sm:gap-4" role="tablist" aria-label="Capture method">
              {/* The samples panel still renders for deep links
                  (?tab=samples) until its migration lands. */}
              {([
                { id: 'tea', label: 'Tea' },
                { id: 'teaware', label: 'Teaware' },
                { id: 'import', label: 'Import' },
              ] as const).map((opt) => {
                const active = opt.id === 'import' ? importOpen : captureOption === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={(event) => opt.id === 'import' ? beginNewImportFrom(event.currentTarget) : handleCaptureOption(opt.id)}
                    className="curate-compact-target shrink-0"
                    data-curate-compact-target
                  >
                    <span
                      className={flowForm ? `curate-compact-chrome border-b px-2 text-ui-12 transition-colors ${
                        active ? 'border-tea-gold text-tea-gold' : 'border-transparent text-tea-text-dim hover:text-tea-text-sec'
                      }` : `curate-compact-chrome border-b px-2 text-ui-12 font-medium transition-colors ${
                        active ? 'border-tea-gold text-tea-text' : 'border-transparent text-tea-text-sec hover:text-tea-text'
                      }`}
                      data-curate-compact-chrome
                    >
                      {opt.label}
                    </span>
                  </button>
                );
              })}
            </div>
            {showInlineMic && (
              <button
                type="button"
                onClick={voiceRecorder.handlePress}
                disabled={voiceState === 'transcribing'}
                aria-label={
                  voiceState === 'recording' ? 'Stop recording'
                  : voiceState === 'transcribing' ? 'Transcribing'
                  : 'Record voice note'
                }
                title={
                  voiceState === 'recording' ? 'Stop recording'
                  : voiceState === 'transcribing' ? 'Transcribing…'
                  : 'Record voice note'
                }
                className={flowForm ? 'tap-target group relative inline-flex h-11 w-11 shrink-0 items-center justify-center' : `tap-target relative inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-md transition-colors ${
                  voiceState === 'recording'
                    ? 'border border-tea-gold/60 bg-tea-gold/10 text-tea-gold'
                    : voiceState === 'error'
                      ? 'text-tea-error hover:bg-tea-accent-sub'
                      : voiceState === 'transcribing'
                        ? 'text-tea-text-dim cursor-wait'
                        : 'text-tea-text-sec hover:text-tea-text hover:bg-tea-accent-sub'
                }`}
              >
                {flowForm ? (
                  <span
                    className={`inline-flex items-center justify-center transition-colors ${
                      voiceState === 'recording'
                        ? 'rounded-full border border-tea-gold/60 bg-tea-gold/10 px-2.5 py-1 text-tea-gold'
                        : voiceState === 'error'
                          ? 'text-tea-error'
                          : voiceState === 'transcribing'
                            ? 'text-tea-text-dim cursor-wait'
                            : 'text-tea-text group-hover:text-tea-gold'
                    }`}
                    data-testid="curate-header-mic"
                  >
                    {voiceState === 'recording' ? (
                      <Square size={14} fill="currentColor" strokeWidth={0} />
                    ) : voiceState === 'transcribing' ? (
                      <Loader2 size={18} className="animate-spin" strokeWidth={1.75} />
                    ) : (
                      <Mic size={18} strokeWidth={1.75} />
                    )}
                  </span>
                ) : voiceState === 'recording' ? (
                  <Square size={12} fill="currentColor" strokeWidth={0} />
                ) : voiceState === 'transcribing' ? (
                  <Loader2 size={14} className="animate-spin" strokeWidth={1.75} />
                ) : (
                  <Mic size={14} strokeWidth={1.75} />
                )}
              </button>
            )}
          </div>
        )}
      </div>

      {/* ── BODY ── */}
      <div className="flex-1 min-h-0 flex flex-col">

        {/* ══════════════════════════════════════════════
            MOBILE PATH, hidden on lg+, original layout
            ══════════════════════════════════════════════ */}
        <div className="flex flex-col flex-1 min-h-0 lg:hidden">

          {/* Search bar, hidden on sourcing (chips strip takes that role) */}
          {mode !== 'sourcing' && (
            <div className="shrink-0 flex flex-wrap items-center gap-2 px-4 pt-2.5 pb-1">
              <div className="relative min-w-[120px] flex-1">
                <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-tea-text-dim pointer-events-none" />
                <input
                  ref={mobileSearchInputRef}
                  type="text"
                  value={tabSearchQuery}
                  onChange={(e) => setTabSearchQuery(e.target.value)}
                  placeholder={
                    mode === 'library'
                      ? 'Search Library'
                      : 'Search transactions…'
                  }
                  className={`w-full min-h-tap bg-tea-surface border border-tea-border text-tea-text text-ui-16 rounded-md pl-9 ${tabSearchQuery ? 'pr-10' : 'pr-3'} py-2 outline-none placeholder:text-tea-text-sec/70 focus:ring-1 focus:ring-tea-gold/40 transition-colors`}
                />
                {tabSearchQuery && (
                  <button
                    type="button"
                    onClick={() => { setTabSearchQuery(''); mobileSearchInputRef.current?.focus(); }}
                    className="tap-target absolute right-2.5 top-1/2 -translate-y-1/2 text-tea-text-sec hover:text-tea-text transition-colors"
                    aria-label="Clear search"
                  >
                    <X size={13} />
                  </button>
                )}
              </div>
              {mode === 'library' && (
                <>
                  <button
                    type="button"
                    onClick={event => { libraryAddTriggerRef.current = event.currentTarget; setLibraryAddOpen(true); }}
                    aria-label="Add to Library"
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md border border-tea-border bg-tea-surface text-tea-text hover:bg-tea-elevated"
                  >
                    <Plus size={18} />
                  </button>
                  <LibraryCurrencyPicker preference={libraryDisplayPreference} onChange={setLibraryDisplayPreference} />
                </>
              )}
            </div>
          )}

          {/* Content area. Capture context actions live in the header cluster;
              Buy, Done, and Sample live in the form footer, so this scroll
              region only needs to clear the BottomTabBar. */}
          <div
            ref={scrollContainerRef}
            className={`flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 pt-3 ${mode === 'sourcing' ? 'pb-nav-gap-lg scroll-pb-nav-gap-lg' : 'pb-3'}`}
            role="tabpanel"
            style={{ WebkitOverflowScrolling: 'touch' }}
          >
            <AnimatePresence mode={mode === 'buying' ? 'popLayout' : 'wait'}>
              {mode === 'sourcing' ? (
                <motion.div
                  key="sourcing"
                  initial={{ opacity: 0, x: 20 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -20 }}
                  transition={{ duration: 0.2 }}
                >
                  {/* Tea / Teaware / Samples sub-tabs moved up into the
                      header row in pass 6, no duplicate segmented
                      control here. */}
                  <>
                      {initialDevelopmentProduct && !developmentStarted && (
                        <div className="mb-3 flex flex-wrap items-center gap-3 rounded-md border border-tea-border bg-tea-surface px-3 py-3" role="status">
                          <div className="min-w-0 flex-1">
                            <div className="font-display text-ui-15 text-tea-text">Develop {initialDevelopmentProduct.name} in Curate</div>
                            <div className="text-ui-12 text-tea-text-sec">No encounter is linked yet. Start one deliberately from this inventory record.</div>
                          </div>
                          <button type="button" onClick={startInventoryDevelopment} className="min-h-tap px-3 rounded-md bg-tea-accent-sub text-ui-12 text-tea-text hover:bg-tea-gold/10">
                            Start development
                          </button>
                        </div>
                      )}
                      {/* The old session strip (+ / Batch / Untitled chips)
                          folded into the Run chip at the top of the capture
                          card; the SyncIndicator moved there with it. */}

                      {/* Batch mode row, rapid-fire entry for vendor tables */}
                      {(!initialDevelopmentProduct || developmentStarted) && batchMode && (
                        <BatchCaptureRow />
                      )}

                      {/* Just-committed banner */}
                      {(!initialDevelopmentProduct || developmentStarted) && <AnimatePresence>
                        {justCommitted && (
                          <motion.div
                            initial={{ opacity: 0, height: 0 }}
                            animate={{ opacity: 1, height: 'auto' }}
                            exit={{ opacity: 0, height: 0 }}
                            className="overflow-hidden mb-3"
                          >
                            <div className="flex items-center gap-2 px-3 py-2.5 rounded-xl bg-tea-gold/10 text-tea-gold text-xs font-medium">
                              <Check size={14} strokeWidth={2.5} />
                              <span className="flex-1 truncate">{justCommitted.name} {committedSynced ? 'saved to the shop' : 'saved on this device'}</span>
                              <button
                                type="button"
                                onClick={() => { setJustCommitted(null); setMode('library'); }}
                                className="flex items-center gap-1 text-tea-text-sec hover:text-tea-text transition-colors shrink-0"
                              >
                                Open Library
                              </button>
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>}

                      {activeEntryId && (!initialDevelopmentProduct || developmentStarted) && <CaptureCard
                        entryId={activeEntryId}
                        voiceRecorder={sourceVoiceRecorder}
                        onSwitchToLedger={() => handleSwitchMode('buying')}
                        onCommit={handleCommitEntry}
                        onReturnToLibrary={fromLibrary ? () => { setFromLibrary(false); setMode('library'); } : undefined}
                        onShare={hasToken() ? () => setShareModalOpen(true) : undefined}
                        purchasePickerId={`capture-purchase-picker-mobile-${activeEntryId}`} actionRef={mobileCaptureActionsRef}
                        openPurchasePicker={pendingLibraryAcquisitionId === activeEntryId}
                        batchMode={batchMode}
                        onToggleBatchMode={() => setBatchMode((v) => !v)}
                      />}
                    </>
                </motion.div>
              ) : mode === 'library' ? (
                <motion.div
                  key="library"
                  initial={{ opacity: 0, x: -20 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: 20 }}
                  transition={{ duration: 0.2 }}
                >
                  {/* Pending incoming shares, require explicit accept/decline */}
                  {visibleShares.length > 0 && (
                    <div className="mb-4 space-y-2">
                      {/* Header row: count + bulk actions */}
                      <div className="flex items-center gap-2 px-0.5">
                        <p className="text-ui-10 uppercase tracking-[0.12em] text-tea-text-dim font-medium flex-1">
                          {visibleShares.length} pending {visibleShares.length === 1 ? 'share' : 'shares'}
                        </p>
                        {visibleShares.length > 1 && (
                          <div className="flex items-center gap-3">
                            <button
                              type="button"
                              onClick={() => visibleShares.forEach((s) => acceptShareMutation.mutate(s.id))}
                              disabled={acceptShareMutation.isPending || declineShareMutation.isPending}
                              className="text-ui-11 text-tea-gold font-semibold hover:text-tea-gold/80 disabled:opacity-40 transition-colors"
                            >
                              Accept all
                            </button>
                            <span className="text-tea-border text-ui-10">·</span>
                            <button
                              type="button"
                              onClick={() => visibleShares.forEach((s) => declineShareMutation.mutate(s.id))}
                              disabled={acceptShareMutation.isPending || declineShareMutation.isPending}
                              className="text-ui-11 text-tea-text-dim font-medium hover:text-tea-text-sec disabled:opacity-40 transition-colors"
                            >
                              Decline all
                            </button>
                          </div>
                        )}
                      </div>

                      {visibleShares.map((share) => {
                        const meta = share.shared_metadata || {};
                        const from = share.source_user_name || share.source_account_name || 'A taster';
                        const isActing = actingShareId === share.id;
                        const isExpanded = expandedShareIds.has(share.id);
                        const toggleExpanded = () => setExpandedShareIds((prev) => {
                          const next = new Set(prev);
                          if (next.has(share.id)) next.delete(share.id); else next.add(share.id);
                          return next;
                        });
                        return (
                          <div
                            key={share.id}
                            className="rounded-xl bg-tea-surface border border-tea-border px-3 py-2.5 space-y-2"
                          >
                            {/* Card header, always visible */}
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0 flex-1">
                                <p className="text-ui-11 text-tea-text-sec mb-0.5">From {from}</p>
                                <p className="text-sm font-medium text-tea-text truncate">
                                  {meta.name || 'Unnamed card'}
                                </p>
                                {(meta.type || meta.year) && (
                                  <p className="text-ui-11 text-tea-text-dim">
                                    {[meta.type, meta.year].filter(Boolean).join(' · ')}
                                  </p>
                                )}
                              </div>
                              <div className="flex items-start gap-2 shrink-0">
                                {meta.photo && (
                                  <img
                                    src={mediaUrl(meta.photo)}
                                    alt={meta.name}
                                    className="w-12 h-12 rounded-md object-cover border border-tea-border"
                                  />
                                )}
                                {/* Preview toggle */}
                                <button
                                  type="button"
                                  onClick={toggleExpanded}
                                  className="mt-0.5 p-1 text-tea-text-dim hover:text-tea-text-sec transition-colors"
                                  aria-label={isExpanded ? 'Collapse preview' : 'Expand preview'}
                                >
                                  {isExpanded ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                                </button>
                              </div>
                            </div>

                            {/* Inline preview, expanded accordion */}
                            <AnimatePresence initial={false}>
                              {isExpanded && (
                                <motion.div
                                  initial={{ opacity: 0, height: 0 }}
                                  animate={{ opacity: 1, height: 'auto' }}
                                  exit={{ opacity: 0, height: 0 }}
                                  transition={{ duration: 0.18 }}
                                  className="overflow-hidden"
                                >
                                  <div className="pt-1 pb-0.5 border-t border-tea-border space-y-1.5 text-ui-12">
                                    {meta.originRegion && (
                                      <div className="flex gap-2">
                                        <span className="text-tea-text-dim w-14 shrink-0">Origin</span>
                                        <span className="text-tea-text-sec">{meta.originRegion}</span>
                                      </div>
                                    )}
                                    {meta.season && (
                                      <div className="flex gap-2">
                                        <span className="text-tea-text-dim w-14 shrink-0">Season</span>
                                        <span className="text-tea-text-sec">{meta.season}</span>
                                      </div>
                                    )}
                                    {meta.form && (
                                      <div className="flex gap-2">
                                        <span className="text-tea-text-dim w-14 shrink-0">Form</span>
                                        <span className="text-tea-text-sec">{meta.form}</span>
                                      </div>
                                    )}
                                    {meta.teawareCategory && (
                                      <div className="flex gap-2">
                                        <span className="text-tea-text-dim w-14 shrink-0">Category</span>
                                        <span className="text-tea-text-sec">{meta.teawareCategory}</span>
                                      </div>
                                    )}
                                    {meta.material && (
                                      <div className="flex gap-2">
                                        <span className="text-tea-text-dim w-14 shrink-0">Material</span>
                                        <span className="text-tea-text-sec">{meta.material}</span>
                                      </div>
                                    )}
                                    {meta.capacityMl && (
                                      <div className="flex gap-2">
                                        <span className="text-tea-text-dim w-14 shrink-0">Capacity</span>
                                        <span className="text-tea-text-sec">{meta.capacityMl} ml</span>
                                      </div>
                                    )}
                                  </div>
                                </motion.div>
                              )}
                            </AnimatePresence>

                            {/* Accept / Decline, always visible */}
                            <div className="flex gap-2">
                              <button
                                type="button"
                                disabled={isActing}
                                onClick={() => acceptShareMutation.mutate(share.id)}
                                className="flex-1 py-1.5 rounded-md bg-tea-gold/10 text-tea-gold text-ui-11 font-semibold uppercase tracking-[0.08em] hover:bg-tea-gold/15 disabled:opacity-50 transition-colors"
                              >
                                {isActing ? '…' : 'Accept'}
                              </button>
                              <button
                                type="button"
                                disabled={isActing}
                                onClick={() => declineShareMutation.mutate(share.id)}
                                className="flex-1 py-1.5 rounded-md bg-tea-surface text-tea-text-dim text-ui-11 font-medium hover:text-tea-text-sec disabled:opacity-50 transition-colors border border-tea-border"
                              >
                                Decline
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                  <div className="flex justify-end"><LegacyLocalRecovery /></div>
                  <BrowseView
                    displayPreference={libraryDisplayPreference}
                    onEditEntry={handleEditEntry}
                    onNewCapture={handleNewCapture}
                    externalSearchQuery={tabSearchQuery}
                    onAcquireEntry={openLibraryAcquisition}
                    onOpenDetail={selectLibraryRecord}
                  />
                </motion.div>
              ) : (
                <motion.div
                  key="buying"
                  initial={false}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -20 }}
                  transition={{ duration: 0.2 }}
                >
                  <LedgerView
                    embedded
                    onOpenEntry={(entryId) => {
                      setActiveEntry(entryId);
                      setMode('sourcing');
                    }}
                    searchQuery={tabSearchQuery}
                  />
                </motion.div>
              )}
            </AnimatePresence>
          </div>


          {/* Voice error toast, floats just above the merged BottomTabBar.
              The mobile action bar moved into CaptureCard's footer (along
              with the Done button), so we no longer stack two fixed bars. */}
          <AnimatePresence>
            {mode === 'sourcing' && voiceRecorder.errorMessage && (
              <motion.div
                key="voice-error"
                role="status"
                aria-live="polite"
                aria-atomic="true"
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 4 }}
                className="lg:hidden fixed left-0 right-0 z-20 bottom-nav flex flex-wrap items-center justify-center gap-2 text-ui-11 text-tea-error text-center px-4 py-1.5 border-t border-tea-border bg-tea-bg"
              >
                <span>{voiceRecorder.errorMessage}</span>
                {voiceRecorder.pendingRecording && (
                  <span className="inline-flex items-center gap-2">
                    <button type="button" onClick={() => void voiceRecorder.retryPending()} className="tap-target text-tea-text-sec hover:text-tea-text">Retry</button>
                    <button type="button" onClick={() => void voiceRecorder.discardPending()} className="tap-target text-tea-text-sec hover:text-tea-text">Discard</button>
                  </span>
                )}
              </motion.div>
            )}
          </AnimatePresence>

        </div>
        {/* END MOBILE */}

        {/* ══════════════════════════════════════════════════
            DESKTOP PATH, hidden on mobile, two-column split
            ══════════════════════════════════════════════════ */}
        <div className="hidden lg:flex flex-row flex-1 min-h-0 overflow-hidden">

          {/* ── LEFT COLUMN (list rail), widens at larger breakpoints so the
              cards breathe and the empty detail panel doesn't read as dead
              space on wide monitors. In Library with nothing selected it
              expands to fill the whole pane as a grid (libraryGrid). ── */}
          <div
            className={`flex flex-col overflow-hidden ${
              libraryGrid || mode === 'buying'
                ? 'flex-1 min-w-0'
                : 'w-[264px] shrink-0 border-r border-tea-border'
            }`}
          >

            {/* Search bar (desktop) */}
            <div className="shrink-0 flex flex-wrap items-center gap-2 px-4 pt-2.5 pb-1">
              <div className="relative min-w-[120px] flex-1">
                <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-tea-text-dim pointer-events-none" />
                <input
                  ref={desktopSearchInputRef}
                  type="text"
                  value={tabSearchQuery}
                  onChange={(e) => setTabSearchQuery(e.target.value)}
                  placeholder={
                    mode === 'sourcing' ? 'Search entries…'
                    : mode === 'library' ? 'Search Library'
                    : 'Search transactions…'
                  }
                  className={`w-full min-h-tap bg-tea-surface border border-tea-border text-tea-text text-ui-16 rounded-md pl-9 ${tabSearchQuery ? 'pr-10' : 'pr-3'} py-2 outline-none placeholder:text-tea-text-sec/70 focus:ring-1 focus:ring-tea-gold/40 transition-colors`}
                />
                {tabSearchQuery && (
                  <button
                    type="button"
                    onClick={() => { setTabSearchQuery(''); }}
                    className="tap-target absolute right-2.5 top-1/2 -translate-y-1/2 text-tea-text-sec hover:text-tea-text transition-colors"
                    aria-label="Clear search"
                  >
                    <X size={13} />
                  </button>
                )}
              </div>
              {mode === 'library' && (
                <>
                  <button
                    type="button"
                    onClick={event => { libraryAddTriggerRef.current = event.currentTarget; setLibraryAddOpen(true); }}
                    aria-label="Add to Library"
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md border border-tea-border bg-tea-surface text-tea-text hover:bg-tea-elevated"
                  >
                    <Plus size={18} />
                  </button>
                  <LibraryCurrencyPicker preference={libraryDisplayPreference} onChange={setLibraryDisplayPreference} />
                </>
              )}
            </div>

            {/* Scrollable left content */}
            <div
              className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 pt-3 pb-4"
              style={{ WebkitOverflowScrolling: 'touch', scrollbarGutter: 'stable' }}
            >
              <AnimatePresence mode={mode === 'buying' ? 'popLayout' : 'wait'}>

                {/* SOURCING LEFT: toggle + SessionStack + banner + new-entry hint */}
                {mode === 'sourcing' && (
                  <motion.div
                    key="left-sourcing"
                    initial={{ opacity: 0, x: 20 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -20 }}
                    transition={{ duration: 0.2 }}
                    className="flex flex-col gap-3"
                    data-testid="curate-run-rail"
                  >
                    <div className="flex items-center justify-between border-b border-tea-border pb-2">
                      <span className="text-ui-12 font-medium text-tea-text">Captures</span>
                      <span className="text-ui-11 tabular-nums text-tea-text-sec">{sessionEntries.length}</span>
                    </div>

                    {activeEntry && (
                      <div
                        data-testid="curate-active-draft"
                        className="flex min-h-tap items-center gap-2 rounded-md border border-tea-border bg-tea-accent-sub px-3 text-left"
                        aria-current="true"
                      >
                        <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-tea-gold" aria-hidden />
                        <span className="min-w-0 flex-1 truncate text-ui-13 font-medium text-tea-text">
                          {activeEntry.name || 'Untitled draft'}
                        </span>
                        <span className="text-ui-10 uppercase tracking-[0.08em] text-tea-text-sec">Active</span>
                      </div>
                    )}

                    {/* Other drafts in this run. */}
                    <SessionStack
                        sessionEntries={sessionEntries}
                        activeEntryId={activeEntryId}
                        onSelectEntry={handleSelectEntry}
                        onDiscardEntry={handleDiscardSessionEntry}
                      />

                    {/* Just-committed banner */}
                    <AnimatePresence>
                      {justCommitted && (
                        <motion.div
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: 'auto' }}
                          exit={{ opacity: 0, height: 0 }}
                          className="overflow-hidden"
                        >
                          <div className="flex items-center gap-2 px-3 py-2.5 rounded-xl bg-tea-gold/10 text-tea-gold text-xs font-medium">
                            <Check size={14} strokeWidth={2.5} />
                            <span className="flex-1 truncate">{justCommitted.name} {committedSynced ? 'saved to the shop' : 'saved on this device'}</span>
                            <button
                              type="button"
                              onClick={() => { setJustCommitted(null); setMode('library'); }}
                              className="flex items-center gap-1 text-tea-text-sec hover:text-tea-text transition-colors shrink-0"
                            >
                              Open Library
                            </button>
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>

                    {/* New entry hint button */}
                    <button
                        type="button"
                        onClick={() => handleNewCapture()}
                        className="flex items-center gap-1.5 px-3 py-2 rounded-md border border-dashed border-tea-border text-tea-text-sec hover:text-tea-text hover:border-tea-gold/40 text-ui-12 transition-colors"
                      >
                        <Plus size={12} />
                        New Entry
                      </button>
                  </motion.div>
                )}

                {/* TASTING LEFT: shares + co-tasting + BrowseView */}
                {mode === 'library' && (
                  <motion.div
                    key="left-tasting"
                    initial={{ opacity: 0, x: -20 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: 20 }}
                    transition={{ duration: 0.2 }}
                  >
                    {/* Pending incoming shares */}
                    {visibleShares.length > 0 && (
                      <div className="mb-4 space-y-2">
                        {/* Header row: count + bulk actions */}
                        <div className="flex items-center gap-2 px-0.5">
                          <p className="text-ui-10 uppercase tracking-[0.12em] text-tea-text-dim font-medium flex-1">
                            {visibleShares.length} pending {visibleShares.length === 1 ? 'share' : 'shares'}
                          </p>
                          {visibleShares.length > 1 && (
                            <div className="flex items-center gap-3">
                              <button
                                type="button"
                                onClick={() => visibleShares.forEach((s) => acceptShareMutation.mutate(s.id))}
                                disabled={acceptShareMutation.isPending || declineShareMutation.isPending}
                                className="text-ui-11 text-tea-gold font-semibold hover:text-tea-gold/80 disabled:opacity-40 transition-colors"
                              >
                                Accept all
                              </button>
                              <span className="text-tea-border text-ui-10">·</span>
                              <button
                                type="button"
                                onClick={() => visibleShares.forEach((s) => declineShareMutation.mutate(s.id))}
                                disabled={acceptShareMutation.isPending || declineShareMutation.isPending}
                                className="text-ui-11 text-tea-text-dim font-medium hover:text-tea-text-sec disabled:opacity-40 transition-colors"
                              >
                                Decline all
                              </button>
                            </div>
                          )}
                        </div>

                        {visibleShares.map((share) => {
                          const meta = share.shared_metadata || {};
                          const from = share.source_user_name || share.source_account_name || 'A taster';
                          const isActing = actingShareId === share.id;
                          const isExpanded = expandedShareIds.has(share.id);
                          const toggleExpanded = () => setExpandedShareIds((prev) => {
                            const next = new Set(prev);
                            if (next.has(share.id)) next.delete(share.id); else next.add(share.id);
                            return next;
                          });
                          return (
                            <div
                              key={share.id}
                              className="rounded-xl bg-tea-surface border border-tea-border px-3 py-2.5 space-y-2"
                            >
                              {/* Card header, always visible */}
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0 flex-1">
                                  <p className="text-ui-11 text-tea-text-sec mb-0.5">From {from}</p>
                                  <p className="text-sm font-medium text-tea-text truncate">
                                    {meta.name || 'Unnamed card'}
                                  </p>
                                  {(meta.type || meta.year) && (
                                    <p className="text-ui-11 text-tea-text-dim">
                                      {[meta.type, meta.year].filter(Boolean).join(' · ')}
                                    </p>
                                  )}
                                </div>
                                <div className="flex items-start gap-2 shrink-0">
                                  {meta.photo && (
                                    <img
                                      src={mediaUrl(meta.photo)}
                                      alt={meta.name}
                                      className="w-12 h-12 rounded-md object-cover border border-tea-border"
                                    />
                                  )}
                                  <button
                                    type="button"
                                    onClick={toggleExpanded}
                                    className="mt-0.5 p-1 text-tea-text-dim hover:text-tea-text-sec transition-colors"
                                    aria-label={isExpanded ? 'Collapse preview' : 'Expand preview'}
                                  >
                                    {isExpanded ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                                  </button>
                                </div>
                              </div>

                              {/* Inline preview, expanded accordion */}
                              <AnimatePresence initial={false}>
                                {isExpanded && (
                                  <motion.div
                                    initial={{ opacity: 0, height: 0 }}
                                    animate={{ opacity: 1, height: 'auto' }}
                                    exit={{ opacity: 0, height: 0 }}
                                    transition={{ duration: 0.18 }}
                                    className="overflow-hidden"
                                  >
                                    <div className="pt-1 pb-0.5 border-t border-tea-border space-y-1.5 text-ui-12">
                                      {meta.originRegion && (
                                        <div className="flex gap-2">
                                          <span className="text-tea-text-dim w-14 shrink-0">Origin</span>
                                          <span className="text-tea-text-sec">{meta.originRegion}</span>
                                        </div>
                                      )}
                                      {meta.season && (
                                        <div className="flex gap-2">
                                          <span className="text-tea-text-dim w-14 shrink-0">Season</span>
                                          <span className="text-tea-text-sec">{meta.season}</span>
                                        </div>
                                      )}
                                      {meta.form && (
                                        <div className="flex gap-2">
                                          <span className="text-tea-text-dim w-14 shrink-0">Form</span>
                                          <span className="text-tea-text-sec">{meta.form}</span>
                                        </div>
                                      )}
                                      {meta.teawareCategory && (
                                        <div className="flex gap-2">
                                          <span className="text-tea-text-dim w-14 shrink-0">Category</span>
                                          <span className="text-tea-text-sec">{meta.teawareCategory}</span>
                                        </div>
                                      )}
                                      {meta.material && (
                                        <div className="flex gap-2">
                                          <span className="text-tea-text-dim w-14 shrink-0">Material</span>
                                          <span className="text-tea-text-sec">{meta.material}</span>
                                        </div>
                                      )}
                                      {meta.capacityMl && (
                                        <div className="flex gap-2">
                                          <span className="text-tea-text-dim w-14 shrink-0">Capacity</span>
                                          <span className="text-tea-text-sec">{meta.capacityMl} ml</span>
                                        </div>
                                      )}
                                    </div>
                                  </motion.div>
                                )}
                              </AnimatePresence>

                              {/* Accept / Decline, always visible */}
                              <div className="flex gap-2">
                                <button
                                  type="button"
                                  disabled={isActing}
                                  onClick={() => acceptShareMutation.mutate(share.id)}
                                  className="flex-1 py-1.5 rounded-md bg-tea-gold/10 text-tea-gold text-ui-11 font-semibold uppercase tracking-[0.08em] hover:bg-tea-gold/15 disabled:opacity-50 transition-colors"
                                >
                                  {isActing ? '…' : 'Accept'}
                                </button>
                                <button
                                  type="button"
                                  disabled={isActing}
                                  onClick={() => declineShareMutation.mutate(share.id)}
                                  className="flex-1 py-1.5 rounded-md bg-tea-surface text-tea-text-dim text-ui-11 font-medium hover:text-tea-text-sec disabled:opacity-50 transition-colors border border-tea-border"
                                >
                                  Decline
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                    <div className="flex justify-end"><LegacyLocalRecovery /></div>
                    <BrowseView
                    displayPreference={libraryDisplayPreference}
                      onEditEntry={handleEditEntry}
                      onNewCapture={handleNewCapture}
                      externalSearchQuery={tabSearchQuery}
                      onSelectEntry={selectLibraryRecord}
                      selectedEntryId={tastingSelectedEntryId}
                      gridMode={libraryGrid}
                      onAcquireEntry={openLibraryAcquisition}
                      onOpenDetail={selectLibraryRecord}
                    />
                  </motion.div>
                )}

                {/* BUYING LEFT: LedgerView */}
                {mode === 'buying' && (
                  <motion.div
                    key="left-buying"
                    initial={false}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -20 }}
                    transition={{ duration: 0.2 }}
                  >
                    <LedgerView
                      embedded
                      onOpenEntry={(entryId) => {
                        setActiveEntry(entryId);
                        setMode('sourcing');
                      }}
                      searchQuery={tabSearchQuery}
                    />
                  </motion.div>
                )}

              </AnimatePresence>
            </div>

            {/* Left column desktop FAB footer: Tasting + Buying only */}
            {mode !== 'sourcing' && (
              <div className="shrink-0 px-4 pb-4 pt-2 border-t border-tea-border">
                <button
                  type="button"
                  onClick={() => handleNewCapture()}
                  className="w-full flex items-center justify-center gap-1.5 py-2.5 rounded-xl border border-tea-gold/40 text-tea-gold bg-tea-gold/5 hover:bg-tea-gold/10 text-ui-12 font-semibold tracking-[0.06em] transition-colors"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  <Plus size={13} />
                  New Entry
                </button>
              </div>
            )}
          </div>
          {/* END LEFT COLUMN */}

          {/* ── RIGHT COLUMN (flex-1), hidden in Library grid mode, where the
              left column owns the full width until an entry is selected. ── */}
          <div className={`flex-col min-w-0 overflow-hidden ${libraryGrid ? 'hidden' : 'flex'} ${mode === 'buying' ? 'w-[min(34%,360px)] shrink-0 border-l border-tea-border' : 'flex-1'}`}>

            {/* Right column scrollable content */}
            <div
              className={`flex-1 min-h-0 overscroll-contain ${
                mode === 'library' || mode === 'buying'
                  ? 'overflow-hidden'
                  : 'overflow-y-auto px-4 pt-3 pb-4'
              }`}
              style={{ WebkitOverflowScrolling: 'touch', scrollbarGutter: 'stable' }}
            >
              <AnimatePresence mode="wait">

                {/* SOURCING RIGHT: CaptureCard */}
                {mode === 'sourcing' && (
                  <motion.div
                    key="right-sourcing"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.15 }}
                    data-testid="curate-desktop-canvas"
                  >
                    {initialDevelopmentProduct && !developmentStarted ? (
                      <div className="mb-3 flex flex-wrap items-center gap-3 rounded-md border border-tea-border bg-tea-surface px-3 py-3" role="status">
                        <div className="min-w-0 flex-1">
                          <div className="font-display text-ui-15 text-tea-text">Develop {initialDevelopmentProduct.name} in Curate</div>
                          <div className="text-ui-12 text-tea-text-sec">No encounter is linked yet. Start one deliberately from this inventory record.</div>
                        </div>
                        <button type="button" onClick={startInventoryDevelopment} className="min-h-tap px-3 rounded-md bg-tea-accent-sub text-ui-12 text-tea-text hover:bg-tea-gold/10">
                          Start development
                        </button>
                      </div>
                    ) : activeEntryId ? (
                      <>
                        {batchMode && <BatchCaptureRow />}
                        <CaptureCard
                          entryId={activeEntryId}
                          voiceRecorder={sourceVoiceRecorder}
                          onSwitchToLedger={() => handleSwitchMode('buying')}
                          onCommit={handleCommitEntry}
                          onReturnToLibrary={fromLibrary ? () => { setFromLibrary(false); setMode('library'); } : undefined}
                          actionRef={captureCardActionsRef}
                          onSaveStateChange={setCaptureSaveState}
                          onShare={hasToken() ? () => setShareModalOpen(true) : undefined}
                          purchasePickerId={`capture-purchase-picker-desktop-${activeEntryId}`}
                          openPurchasePicker={pendingLibraryAcquisitionId === activeEntryId}
                          onBuyExpandedChange={setCaptureBuyExpanded}
                          batchMode={batchMode}
                          onToggleBatchMode={() => setBatchMode((v) => !v)}
                        />
                        {showCaptureActionBar && (
                          <CaptureActionFooter
                            className="mx-auto mt-2 w-full max-w-3xl border-t border-tea-border bg-tea-surface px-3 py-2"
                            onBuy={() => captureCardActionsRef.current?.toggleBuy()}
                            onDone={handleDoneClick}
                            onSample={() => flowForm ? captureCardActionsRef.current?.openSample() : captureCardActionsRef.current?.openTasting()}
                            primaryLast={flowForm}
                            doneEnabled={!!activeEntryId && captureDoneReady}
                            saving={captureSaveState.busy}
                            saveError={captureSaveState.error}
                            doneTestId="compass-done-desktop"
                            buyExpanded={captureBuyExpanded}
                            purchasePickerId={`capture-purchase-picker-desktop-${activeEntryId}`}
                          />
                        )}
                      </>
                    ) : (
                      <CompassRightEmptyState mode="sourcing" onNewCapture={() => handleNewCapture()} />
                    )}
                  </motion.div>
                )}



                {/* BUYING RIGHT: spending overview panel */}
                {mode === 'buying' && (
                  <motion.div
                    key="right-buying"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.15 }}
                    className="h-full"
                  >
                    <LedgerOverviewPanel />
                  </motion.div>
                )}

              </AnimatePresence>
            </div>

            {/* Right column sticky action bar: Sourcing only, single compact row */}
            {mode === 'sourcing' && (
              <div className="shrink-0 border-t border-tea-border">
                <AnimatePresence>
                  {voiceRecorder.errorMessage && (
                    <motion.div
                      role="status"
                      aria-live="polite"
                      aria-atomic="true"
                      initial={{ opacity: 0, y: 4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: 4 }}
                      className="flex flex-wrap items-center justify-center gap-2 text-ui-11 text-tea-error text-center px-4 py-1.5 border-b border-tea-border bg-tea-bg"
                    >
                      <span>{voiceRecorder.errorMessage}</span>
                      {voiceRecorder.pendingRecording && (
                        <span className="inline-flex items-center gap-2">
                          <button type="button" onClick={() => void voiceRecorder.retryPending()} className="tap-target text-tea-text-sec hover:text-tea-text">Retry</button>
                          <button type="button" onClick={() => void voiceRecorder.discardPending()} className="tap-target text-tea-text-sec hover:text-tea-text">Discard</button>
                        </span>
                      )}
                    </motion.div>
                  )}
                </AnimatePresence>

              </div>
            )}
            {/* END right action bar */}

          </div>
          {/* END RIGHT COLUMN */}

        </div>
        {/* END DESKTOP */}

      </div>
      {/* END BODY */}
      <ArCreatePairing />
      <ArTranscriptHandoff />

      <BottomSheet open={mode === 'library' && !!tastingSelectedEntryId} onOpenChange={open => { if (!open) selectLibraryRecord(null); }} title="Tea details" large className="library-details-sheet">
        {tastingSelectedEntryId && <CompassEntryDetailPanel embedded entryId={tastingSelectedEntryId} onClose={() => selectLibraryRecord(null)} onAcquire={openLibraryAcquisition}
          onOpenInventory={(productId) => navigate(`/admin/stock?panel=${encodeURIComponent(productId)}`)}
          onShare={hasToken() ? (id) => { setActiveEntry(id); setShareModalOpen(true); } : undefined} />}
      </BottomSheet>
      <BringInSheet open={libraryAddOpen} onOpenChange={setLibraryAddOpen} onImport={beginNewImport}
        onNewTea={kind => { pendingCaptureAction.current = kind; handleNewCapture(); }} onNewTeaware={kind => { pendingCaptureAction.current = kind; handleNewCapture('teaware'); }}>
        <LibraryImportsSection embedded imports={importAccountId === activeAccountId ? importDetails : []} busyImportId={busyLibraryImportId}
          errorByImportId={libraryImportErrors} focusRequest={libraryDeleteFocusRequest} fallbackFocusRef={visibleSearchInputRef}
          onOpen={(detail, trigger) => { setLibraryAddOpen(false); openSavedImport(detail, libraryAddTriggerRef.current ?? trigger); }} onDelete={deleteSavedImport} />
      </BringInSheet>

      {/* Share modal, global, unchanged */}
      <AnimatePresence>
        {shareModalOpen && activeEntryId && (() => {
          const entry = getEntry(activeEntryId);
          return entry ? (
            <CompassShareModal
              entryId={activeEntryId}
              entryName={entry.name}
              synced={entry.synced}
              onClose={() => setShareModalOpen(false)}
            />
          ) : null;
        })()}
      </AnimatePresence>
      {importOpen && (
        <ImportPanel
          key={importPanelVersion}
          accountId={activeAccountId || 'guest'}
          initialDetail={importDetail}
          onDetailChange={rememberImportDetail}
          onFinalized={handleFinalizedImport}
          onClose={closeImport}
          onNew={beginNewImport}
        />
      )}
    </div>
  );
};

export default TeaCompass;
