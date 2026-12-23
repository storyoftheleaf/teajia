import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Upload, FileSpreadsheet, Image as ImageIcon, Loader2, Check,
  AlertTriangle, Trash2, Store,
  Sparkles, ArrowRight, Inbox, Receipt, Truck, RotateCw,
  MessageCircle,
} from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { useAppStore } from '../../lib/store';
import { refreshCommerceQueries } from '../../lib/refreshCommerce';
import { confirmedIntakeRows, purchaseRecordsForIntake, prepareIntakeProducts } from '../lib/intakeCommit';
import { hydrateIntakeItems, intakeStorageKey, loadIntakeSnapshot, readIntakeSnapshot, resumableIntake, type IntakeSnapshot } from '../lib/intakeDraft';
import { useNavigate, useSearchParams } from 'react-router-dom';
import Papa from 'papaparse';
import { api } from '../../lib/api';
import type { CurateImportDetail } from '../../lib/api';
import { useToast } from '../components/Toast';
import { BatchPicker } from '../components/BatchPicker';
import { TYPOGRAPHY_CLASSES } from '../../designTokens';
import {
  TARGET_FIELDS, TARGET_BY_KEY, type ColumnMapping, type StagedItem,
  autoMap, loadRememberedMapping, rememberMapping, rowToStaged,
  isReadyItem, extractedToStaged,
} from '../lib/intakeMapping';
import { TEA_TYPES } from '../../wisdom';
import { enteredCostCell } from '../productUpdatePayload';
import { freightRefusalWords } from '../lib/intakeFreight';
import { assertSupportedIntakeFile, readXlsxIntakeFile } from '../lib/xlsxIntake';
import { IntakeChatSheet, type ChatAnswer } from '../components/IntakeChatSheet';
import { Modal } from '../../components/shared/Modal';
import { LoadFailed } from '../../components/shared/LoadFailed';

interface SheetSource {
  id: string;
  kind: 'sheet';
  name: string;
  headers: string[];
  rawRows: Record<string, any>[];
  sampleRows: Record<string, any>[];
  mapping: ColumnMapping;
  defaultPersonal: boolean;
  expanded: boolean;
}
interface ImageSource {
  id: string;
  kind: 'image';
  name: string;
  status: 'extracting' | 'ready' | 'error';
  error?: string;
}
type Source = SheetSource | ImageSource;

let uid = 0;
const nextId = () => `src-${Date.now()}-${uid++}`;

type Rate = { currency: string; rateToUSD: number };

const CURRENCIES = ['USD', 'NT', 'Yuan', 'HKD', 'JPY', 'MYR', 'IDR', 'AUD'];

type IntakeProps = { onRefresh?: () => void; rates?: Rate[] };
type FirstUpload = { draftKey: string; files: File[] };

export const IntakeWorkspace: React.FC<IntakeProps> = props => {
  const [params] = useSearchParams();
  const accountId = useAppStore(state => state.activeAccountId);
  const userId = useAppStore(state => state.activeUserId);
  const firstUpload = useRef<FirstUpload | null>(null);
  // Give each draft its own editor. A late parse or read must not replace
  // the rows of a different draft, user or shop.
  const key = intakeStorageKey(accountId, userId, params.get('importId'));
  return <IntakeEditor key={key} firstUpload={firstUpload} {...props} />;
};

const IntakeEditor: React.FC<IntakeProps & { firstUpload: React.RefObject<FirstUpload | null> }> = ({ onRefresh, rates = [], firstUpload }) => {
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const importId = searchParams.get('importId');
  const queryClient = useQueryClient();
  const accountId = useAppStore(state => state.activeAccountId);
  const userId = useAppStore(state => state.activeUserId);
  const draftKey = intakeStorageKey(accountId, userId, importId);
  const [draftReady, setDraftReady] = useState(false);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [draftStatus, setDraftStatus] = useState('Loading draft…');
  const [rowErrors, setRowErrors] = useState<Record<string, string>>({});
  const snapshotRef = useRef<IntakeSnapshot | null>(null);
  const openingDraft = useRef(true);
  const saveQueue = useRef(Promise.resolve());
  const revisions = useRef(new Map<string,number>());
  const conflictedScopes = useRef(new Set<string>());
  const savedScope = useRef(draftKey);
  savedScope.current = draftKey;

  const [sources, setSources] = useState<Source[]>([]);
  const [items, setItems] = useState<StagedItem[]>([]);
  // Intake batch (BatchPicker), separate concept from the curate-import draft (importId).
  const [editingBatch, setEditingBatch] = useState(false);
  const [batchId, setBatchId] = useState<string | null>(null);
  const [committing, setCommitting] = useState(false);
  const [savePurchaseRecord, setSavePurchaseRecord] = useState(true);
  const [pendingPurchaseRecords, setPendingPurchaseRecords] = useState<IntakeSnapshot['pendingPurchaseRecords']>([]);
  const [savedPlan, setSavedPlan] = useState<Awaited<ReturnType<typeof api.intakeCommits.get>> | null>(null);
  const [planLookup, setPlanLookup] = useState<'loading' | 'ready' | 'error' | 'completed'>(importId ? 'loading' : 'ready');
  const [lookupAttempt, setLookupAttempt] = useState(0);
  const [shippingTotal, setShippingTotal] = useState<number>(0);
  const [shippingCurrency, setShippingCurrency] = useState<string>('');
  const [isDragging, setIsDragging] = useState(false);
  const [incompleteImports, setIncompleteImports] = useState<CurateImportDetail[]>([]);
  const [resumeFailed, setResumeFailed] = useState(false);
  const dragDepth = useRef(0);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [starting, setStarting] = useState<{ files: File[]; key: string; failed?: boolean } | null>(null);
  const [draftFailed, setDraftFailed] = useState(false);
  const [draftAttempt, setDraftAttempt] = useState(0);
  const finalizedImport = useRef<string | null>(null);

  // A saved commit owns the import from this point on. GET is the only resume
  // source; an editable draft never replaces the exact saved write payload.
  useEffect(() => {
    setSavedPlan(null);
    if (!importId) return;
    let cancelled = false;
    setPlanLookup('loading');
    void api.intakeCommits.get(importId).then((plan) => {
      if (cancelled) return;
      if (plan.status === 'pending') {
        setSavedPlan(plan);
        setPlanLookup('ready');
      } else {
        setPlanLookup('completed');
        if (finalizedImport.current !== importId) {
          finalizedImport.current = importId;
          void api.curateImports.get(importId).then(detail => readIntakeSnapshot(detail.batch.intake_state) || loadIntakeSnapshot(draftKey)).catch(() => loadIntakeSnapshot(draftKey)).then(async completedDraft => {
            await api.curateImports.abandon(importId).catch(() => null);
            if (!cancelled) navigate(completedDraft?.correctionImportId ? `/admin/intake?importId=${encodeURIComponent(completedDraft.correctionImportId)}` : completedDraft?.purchaseReviewIds?.[0] ? `/admin/purchase-orders?purchaseId=${encodeURIComponent(completedDraft.purchaseReviewIds[0])}` : '/admin/capture');
          });
        }
      }
    }).catch((error) => {
      if (cancelled) return;
      if (error?.status === 404) setPlanLookup('ready');
      else {
        setPlanLookup('error');
        showToast('Could not check this import. Try again.', 'error');
      }
    });
    return () => { cancelled = true; };
  }, [importId, lookupAttempt]);

  // Browsing the resume list must not create empty imports. Keep the files
  // and the same request identity across retries, including a lost reply.
  useEffect(() => {
    if (importId || !starting || starting.failed) return;
    let cancelled = false;
    void api.curateImports.create({ title: 'Intake', source_kind: 'paste', idempotency_key: starting.key }).then(detail => {
      if (cancelled) return;
      firstUpload.current = { draftKey: intakeStorageKey(accountId, userId, detail.batch.id), files: starting.files };
      setSearchParams(prev => {
        const next = new URLSearchParams(prev);
        next.set('importId', detail.batch.id);
        return next;
      }, { replace: true });
    }).catch(() => {
      if (!cancelled) setStarting({ ...starting, failed: true });
    });
    return () => { cancelled = true; };
  }, [importId, starting, setSearchParams, accountId, userId, firstUpload]);

  const restoreSnapshot = useCallback((snapshot: IntakeSnapshot) => {
    setSources(snapshot.sources.map(source => source.kind === 'image' && source.status === 'extracting' ? {...source,status:'error',error:'Extraction was interrupted. Add the image again to retry.'} : source)); setItems(snapshot.items); setBatchId(snapshot.batchId);
    setSavePurchaseRecord(snapshot.savePurchaseRecord); setShippingTotal(snapshot.shippingTotal);
    setShippingCurrency(snapshot.shippingCurrency); setPendingPurchaseRecords(snapshot.pendingPurchaseRecords);
    setRowErrors(snapshot.rowErrors || {}); snapshotRef.current = snapshot;
  }, []);
  useEffect(() => {
    if (!importId) return;
    setDraftFailed(false);
    setDraftReady(false);
    let cancelled = false;
    const local = loadIntakeSnapshot(draftKey);
    snapshotRef.current=null;
    setSources([]); setItems([]); setBatchId(null); setPendingPurchaseRecords([]); setRowErrors({}); setShippingTotal(0); setShippingCurrency('');
    if (local) restoreSnapshot(local);
    (async () => {
      try {
        const detail = await api.curateImports.get(importId);
        if (cancelled) return;
        revisions.current.set(draftKey, detail.batch?.intake_revision ?? 0);
        conflictedScopes.current.delete(draftKey);
        const remote = readIntakeSnapshot(detail.batch?.intake_state);
        if (remote && (!local || remote.savedAt > local.savedAt)) restoreSnapshot(remote);
        else if (!local) hydrateFromDetail(detail);
        const needsSync = !!local && (!remote || local.savedAt > remote.savedAt);
        openingDraft.current = !needsSync;
        setDraftStatus(needsSync ? 'Saved on this device. Syncing…' : 'Draft ready');
      } catch {
        if (!cancelled) setDraftFailed(true);
        return;
      }
      if (!cancelled) { setLoadedKey(draftKey); setDraftReady(true); }
    })();
    return () => { cancelled = true; };
  }, [importId, draftKey, draftAttempt, restoreSnapshot]);

  const persistSnapshot = useCallback(async (snapshot: IntakeSnapshot) => {
    const key = draftKey;
    try { localStorage.setItem(key, JSON.stringify(snapshot)); }
    catch { setDraftStatus('This device could not save a recovery copy. Keep this page open until server save succeeds.'); }
    if (!importId) return;
    setDraftStatus('Saving draft…');
    const write = saveQueue.current.catch(() => {}).then(async () => {
      if (conflictedScopes.current.has(key)) throw new Error('Another device changed this draft. Reload to review before saving. Your edits remain on this device.');
      try {
        const result = await api.curateImports.saveIntakeState(importId, snapshot, revisions.current.get(key));
        revisions.current.set(key,result.intake_revision);
        return result;
      } catch(error) {
        if (error && typeof error === 'object' && 'status' in error && error.status === 409) conflictedScopes.current.add(key);
        throw error;
      }
    });
    saveQueue.current = write.then(() => {}, () => {});
    try {
      await write;
      if (savedScope.current === key) setDraftStatus('All changes saved');
    } catch (error) {
      if (savedScope.current === key) setDraftStatus(`Saved on this device. Server save failed: ${error instanceof Error ? error.message : 'try again'}`);
      throw error;
    }
  }, [draftKey, importId]);
  useEffect(() => {
    if (committing || !importId || !draftReady || loadedKey !== draftKey || planLookup !== 'ready') return;
    if (savedPlan && snapshotRef.current) return;
    const snapshot: IntakeSnapshot = {...snapshotRef.current,version:1, savedAt:Date.now(),sources,items,batchId,savePurchaseRecord,shippingTotal,shippingCurrency,pendingPurchaseRecords,rowErrors};
    snapshotRef.current = snapshot;
    if (savedPlan || openingDraft.current) {
      openingDraft.current = false;
      return;
    }
    try { localStorage.setItem(draftKey, JSON.stringify(snapshot)); } catch { /* Server persistence still runs. */ }
    const timer = setTimeout(() => { void persistSnapshot(snapshot).catch(() => {}); }, 450);
    return () => clearTimeout(timer);
  }, [committing, importId, loadedKey, draftReady, planLookup, savedPlan, sources, items, batchId, savePurchaseRecord, shippingTotal, shippingCurrency, pendingPurchaseRecords, rowErrors, draftKey, persistSnapshot]);
  // Load the resume list so the user can jump between incomplete drafts across
  // devices / tabs.
  const refreshIncomplete = useCallback(async () => {
    try {
      const res = await api.curateImports.listIncomplete();
      setIncompleteImports(res.imports || []);
      setResumeFailed(false);
    } catch { setResumeFailed(true); }
  }, []);
  useEffect(() => { void refreshIncomplete(); }, [refreshIncomplete, importId]);

  const hydrateFromDetail = useCallback((detail: CurateImportDetail) => {
    setSources((prev) => {
      if (prev.length) return prev;
      const hydrated: Source[] = [];
      for (const s of detail.sources) {
        {
          const meta = (s.metadata || {}) as Record<string, unknown>;
          const name = String(meta.filename || meta.name || s.r2_object_key || s.kind);
          hydrated.push({ id: s.id, kind: 'image', name, status: 'ready' });
        }
      }
      return hydrated;
    });
    setItems(previous => previous.length ? previous : hydrateIntakeItems(detail));
  }, []);

  const resumeImport = useCallback((id: string) => {
    if (id === importId) return;
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set('importId', id);
      return next;
    }, { replace: true });
  }, [importId, setSearchParams]);

  // A read can finish after its file was removed, or after another batch
  // replaced it. Only a read still owned by this workspace may stage rows.
  const pendingFiles = useRef(new Set<string>());
  const [readingFiles, setReadingFiles] = useState(false);
  const finishRead = useCallback((id: string) => {
    if (!pendingFiles.current.delete(id)) return false;
    setReadingFiles(pendingFiles.current.size > 0);
    return true;
  }, []);
  useEffect(() => () => pendingFiles.current.clear(), []);

  const clearAll = useCallback(() => {
    pendingFiles.current.clear();
    setReadingFiles(false);
    setSources([]);
    setItems([]);
    setRowErrors({});
    setShippingTotal(0);
    setShippingCurrency('');
  }, []);

  // ── Item helpers ───────────────────────────────────────────────────────────
  const replaceSourceItems = useCallback((sourceId: string, next: StagedItem[]) => {
    setItems((prev) => [...prev.filter((i) => i.sourceId !== sourceId), ...next.filter(item=>!snapshotRef.current?.committedRowIds?.includes(item.id))]);
  }, []);

  const updateItem = useCallback((id: string, patch: Partial<StagedItem>) => {
    setItems((prev) => prev.map((i) => (i.id === id ? { ...i, ...patch } : i)));
    setRowErrors(current => { const next = {...current}; delete next[id]; return next; });
  }, []);

  // ── In-flow "Ask about this tea" chat sheet (THEN-T2) ─────────────────────
  // Held here (not in ItemsTable) so an open sheet survives item re-renders and
  // so the answer can flow back into the staged item via updateItem.
  const [chatItemId, setChatItemId] = useState<string | null>(null);
  const chatItem = useMemo(
    () => (chatItemId ? items.find((i) => i.id === chatItemId) : null) || null,
    [chatItemId, items],
  );
  const handleChatAnswer = useCallback((answer: ChatAnswer) => {
    if (!chatItemId) return;
    if (answer.kind !== 'value' || answer.value == null) return;
    const patch: Partial<StagedItem> = {};
    switch (answer.field) {
      case 'vendor':          patch.vendor = String(answer.value); break;
      case 'origin_country':  patch.originCountry = String(answer.value); break;
      // `Number(x) || 0` here answered "I do not know" with "it was free". An
      // answer of 0 is kept, because a gift is a real tea.
      case 'price_paid':      patch.costAmount = enteredCostCell(answer.value); break;
      case 'cost_currency':   patch.costCurrency = String(answer.value); break;
      case 'weight_grams':    patch.stockGrams = Number(answer.value) || 0; break;
      // pack_count, purchase_date, purchase_location and shipping_mode have no
      // direct StagedItem field; they still persist on the server (parsed_data).
      default: break;
    }
    if (Object.keys(patch).length) updateItem(chatItemId, patch);
  }, [chatItemId, updateItem]);

  // ── Parsing ──────────────────────────────────────────────────────────────
  const ingestSheet = useCallback((name: string, rows: Record<string, any>[]) => {
    const clean = rows.filter((r) => Object.values(r).some((v) => v != null && String(v).trim() !== ''));
    if (clean.length === 0) {
      showToast(`${name}: no rows found`, 'error');
      return;
    }
    const headers = Object.keys(clean[0]);
    const mapping = loadRememberedMapping(headers) || autoMap(headers);
    const src: SheetSource = {
      id: nextId(), kind: 'sheet', name, headers, rawRows: clean,
      sampleRows: clean.slice(0, 3), mapping, defaultPersonal: false, expanded: true,
    };
    setSources((prev) => [...prev, src]);
    replaceSourceItems(src.id, clean.map((r, i) => rowToStaged(r, mapping, src.id, i, false)));
  }, [replaceSourceItems, showToast]);

  const parseFile = useCallback(async (file: File) => {
    const lower = file.name.toLowerCase();
    const id = nextId();
    const beginRead = () => {
      pendingFiles.current.add(id);
      setReadingFiles(true);
    };
    if (lower.endsWith('.csv')) {
      beginRead();
      Papa.parse(file, {
        header: true, skipEmptyLines: 'greedy',
        complete: (res: any) => { if (finishRead(id)) ingestSheet(file.name, res.data); },
        error: () => { if (finishRead(id)) showToast(`Could not parse ${file.name}`, 'error'); },
      });
    } else if (lower.endsWith('.xlsx')) {
      beginRead();
      try {
        const rows = await readXlsxIntakeFile(file);
        if (finishRead(id)) ingestSheet(file.name, rows);
      } catch (error) {
        if (finishRead(id)) showToast(error instanceof Error ? `${file.name}: ${error.message}` : `Could not read ${file.name}`, 'error');
      }
    } else if (lower.endsWith('.xls')) {
      try { assertSupportedIntakeFile(file.name); } catch (error) {
        showToast(error instanceof Error ? error.message : `Unsupported file: ${file.name}`, 'error');
      }
    } else if (file.type.startsWith('image/')) {
      beginRead();
      const src: ImageSource = { id, kind: 'image', name: file.name, status: 'extracting' };
      setSources((prev) => [...prev, src]);
      // Best-effort mirror to the server draft so the source is durably attached
      // to the batch (visible on resume). Failure is silent, extraction below
      // still runs and remains the display path.
      if (importId) {
        const clientEvidenceId = (typeof crypto !== 'undefined' && 'randomUUID' in crypto) ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`;
        api.curateImports.uploadEvidence(importId, file, clientEvidenceId).catch(() => null);
      }
      try {
        const [imageUrl, result] = await Promise.all([
          api.uploadImage(file).catch(() => ''),
          api.extractFromImage(file).catch(() => null),
        ]);
        if (!pendingFiles.current.has(id)) return;
        if (!result) throw new Error('extract failed');
        replaceSourceItems(src.id, [extractedToStaged(result as Record<string, any>, imageUrl || '', src.id, false)]);
        setSources((prev) => prev.map((s) => (s.id === src.id ? { ...s, status: 'ready' } : s)));
      } catch {
        if (!pendingFiles.current.has(id)) return;
        setSources((prev) => prev.map((s) => (s.id === src.id ? { ...s, status: 'error', error: 'Extraction failed' } : s)));
        showToast(`Could not read ${file.name}`, 'error');
      } finally {
        finishRead(id);
      }
    } else {
      showToast(`Unsupported file: ${file.name}`, 'error');
    }
  }, [ingestSheet, replaceSourceItems, showToast, importId, finishRead]);

  const editable = !committing && !savedPlan && planLookup === 'ready' && !starting && (!importId || draftReady);
  const handleFiles = useCallback((files: FileList | File[]) => {
    if (!editable || !files.length) return;
    if (!importId) {
      setStarting({ files: Array.from(files), key: crypto.randomUUID() });
      return;
    }
    Array.from(files).forEach(f => { void parseFile(f); });
  }, [editable, importId, parseFile]);

  useEffect(() => {
    const upload = firstUpload.current;
    if (!upload || upload.draftKey !== draftKey || !editable || !importId) return;
    firstUpload.current = null;
    handleFiles(upload.files);
  }, [firstUpload, draftKey, editable, importId, handleFiles]);

  // ── Drop + paste ───────────────────────────────────────────────────────────
  const onDragEnter = useCallback((e: React.DragEvent) => {
    e.preventDefault(); dragDepth.current += 1; setIsDragging(true);
  }, []);
  const onDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault(); dragDepth.current -= 1; if (dragDepth.current <= 0) setIsDragging(false);
  }, []);
  const onDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault(); dragDepth.current = 0; setIsDragging(false);
    if (e.dataTransfer.files?.length) handleFiles(e.dataTransfer.files);
  }, [handleFiles]);

  const onPaste = useCallback((e: React.ClipboardEvent) => {
    const imgs = Array.from(e.clipboardData.items)
      .filter((it) => it.type.startsWith('image/'))
      .map((it) => it.getAsFile())
      .filter((f): f is File => !!f);
    if (imgs.length) handleFiles(imgs);
  }, [handleFiles]);

  // ── Mapping editor ─────────────────────────────────────────────────────────
  const remapSource = useCallback((src: SheetSource, mapping: ColumnMapping) => {
    setSources(prev => prev.map(s => s.id === src.id && s.kind === 'sheet' ? { ...s, mapping } : s));
    // Update only fields affected by the mapping. Keep edits, excluded rows,
    // the chosen destination, and the set of rows left after a partial import.
    const rows = new Map(src.rawRows.map((row, index) => {
      const before = rowToStaged(row, src.mapping, src.id, index, src.defaultPersonal);
      const after = rowToStaged(row, mapping, src.id, index, src.defaultPersonal);
      return [before.id, { before, after }];
    }));
    setItems(prev => prev.map(item => {
      const pair = rows.get(item.id);
      if (!pair || item.sourceId !== src.id) return item;
      const next = { ...item, order: pair.after.order };
      for (const field of Object.keys(pair.after) as (keyof StagedItem)[]) {
        if (field === 'isPersonal' && item.inventoryPurpose) continue;
        if (item[field] === pair.before[field] && pair.after[field] !== pair.before[field]) {
          Object.assign(next, { [field]: pair.after[field] });
        }
      }
      return next;
    }));
    rememberMapping(src.headers, mapping);
  }, []);

  const setSourcePurpose = useCallback((source: SheetSource, purpose: Destination) => {
    const personal = purpose === 'personal';
    setSources(prev => prev.map(s => s.id === source.id && s.kind === 'sheet' ? { ...s, defaultPersonal: personal } : s));
    setItems(prev => prev.map(i => i.sourceId === source.id ? { ...i, isPersonal: personal, inventoryPurpose: purpose } : i));
  }, []);

  const removeSource = useCallback((id: string) => {
    finishRead(id);
    setSources((prev) => prev.filter((s) => s.id !== id));
    setItems((prev) => prev.filter((i) => i.sourceId !== id));
  }, [finishRead]);

  const sourceName = useCallback((id: string) => sources.find((s) => s.id === id)?.name ?? '', [sources]);

  // ── Counts ──────────────────────────────────────────────────────────────────
  const included = useMemo(() => items.filter((i) => i.include), [items]);
  const counts = useMemo(() => ({
    total: included.length,
    forSale: included.filter(i => destinationFor(i) === 'working').length,
    samples: included.filter(i => destinationFor(i) === 'sample').length,
    personal: included.filter(i => destinationFor(i) === 'personal').length,
    review: included.filter((i) => i.needsReview || !isReadyItem(i)).length,
  }), [included]);

  // ── Shipping proration ──────────────────────────────────────────────────────
  // Spread one total shipping cost across the included items by estimated size:
  // each item's share = shippingTotal × (its size ÷ total size).
  /* The share each line carries, and who cannot be given one, in
     admin/lib/intakeFreight.ts. It answered NaN here, with a comment saying
     that surfaces as a dash; it did not, it surfaced as a line stored cheaper
     than it was bought. It lives out there now because a rule nothing can call
     is a rule nothing can check. */
  const dominantCurrency = useMemo(() => {
    const t: Record<string, number> = {};
    included.forEach((i) => { if (i.costCurrency !== 'UNK') t[i.costCurrency] = (t[i.costCurrency] || 0) + 1; });
    return Object.entries(t).sort((a, b) => b[1] - a[1])[0]?.[0] || 'USD';
  }, [included]);
  const shipCur = shippingCurrency || dominantCurrency;
  const totalSize = useMemo(() => included.reduce((s, i) => s + (i.sizeEstimate || 0), 0), [included]);
  // shipping share for an item, expressed in the shipping currency (for display)
  const shareShip = useCallback((it: StagedItem) => (
    shippingTotal > 0 && totalSize > 0 ? (shippingTotal * (it.sizeEstimate || 0)) / totalSize : 0
  ), [shippingTotal, totalSize]);

  // A saved plan freezes inventory requests; row outcomes and the purchase
  // follow-up queue are saved before any further external write.
  const finishImport = useCallback(async () => {
    onRefresh?.();
    await refreshCommerceQueries(queryClient, accountId);
    if (importId && finalizedImport.current !== importId) {
      finalizedImport.current = importId;
      await api.curateImports.abandon(importId).catch(() => null);
    }
    setDraftReady(false);
    try { localStorage.removeItem(draftKey); localStorage.removeItem(intakeStorageKey(accountId, userId, null)); } catch { /* Server completion is authoritative. */ }
    setSources([]); setItems([]);
    const reviewId=snapshotRef.current?.purchaseReviewIds?.[0];
    navigate(reviewId ? `/admin/purchase-orders?purchaseId=${encodeURIComponent(reviewId)}` : '/admin/capture');
  }, [onRefresh, importId, navigate, queryClient, accountId, userId, draftKey]);

  const runSavedPlan = useCallback(async (plan: Awaited<ReturnType<typeof api.intakeCommits.get>>) => {
    if (!importId || !draftReady || loadedKey !== draftKey) return;
    const modern = plan.products.every(product => typeof product.client_row_id === 'string');
    let snapshot = snapshotRef.current;
    try {
      if (!modern) {
        // Older pending plans must keep their exact bodies and keys on replay.
        for (let i = 0; i < plan.products.length; i += 50) {
          await api.products.bulkCreate(plan.products.slice(i, i + 50), plan.batch_id ?? undefined, `Intake ${importId} part ${Math.floor(i / 50) + 1}`);
        }
        for (let i = 0; i < plan.purchase_records.length; i++) {
          const purchase=await api.purchaseOrders.create({...plan.purchase_records[i], idempotency_key:`intake:${importId}:po:${i}`});
          if (purchase.receipt_review_required && snapshot) {
            snapshot={...snapshot,purchaseReviewIds:[...new Set([...(snapshot.purchaseReviewIds || []),purchase.id])]};
            snapshotRef.current=snapshot;await persistSnapshot(snapshot);
          }
        }
      } else {
        if (!snapshot) throw new Error('The saved draft could not be loaded. Reload before resuming.');
        if (!snapshot.stockCommitted) {
          const staged = new Map(snapshot.items.map(item => [item.id,item]));
          const confirmed: Array<{item:StagedItem;productId:string;ledgerId?:string}> = [];
          const errors: Record<string,string> = {};
          for (let i = 0; i < plan.products.length; i += 50) {
            const part = plan.products.slice(i,i+50);
            const rows = part.map(product => staged.get(product.client_row_id));
            if (rows.some(row => !row)) throw new Error('The original staged rows are unavailable. Reload before resuming.');
            const response = await api.products.bulkCreate(part,plan.batch_id ?? undefined,`Intake ${importId} part ${Math.floor(i/50)+1}`);
            const result = confirmedIntakeRows(rows as StagedItem[],response);
            confirmed.push(...result.confirmed); Object.assign(errors,result.errors);
          }
          const successful = new Set(confirmed.map(row=>row.item.id));
          const remaining = snapshot.items.filter(item=>!successful.has(item.id));
          for (const item of remaining) if (item.include && !errors[item.id]) errors[item.id]='Check this line’s currency and freight, then retry.';
          const records = snapshot.savePurchaseRecord ? purchaseRecordsForIntake(confirmed,rates,id=>snapshot!.sources.find(source=>source.id===id)?.name || '',importId) : [];
          const originalSize=snapshot.items.filter(item=>item.include).reduce((total,item)=>total+(item.sizeEstimate || 0),0);
          const remainingSize=remaining.filter(item=>item.include).reduce((total,item)=>total+(item.sizeEstimate || 0),0);
          const remainingFreight=originalSize>0?snapshot.shippingTotal*remainingSize/originalSize:snapshot.shippingTotal;
          snapshot = {...snapshot,shippingTotal:remainingFreight,savedAt:Date.now(),stockCommitted:true,committedRowIds:[...(snapshot.committedRowIds || []),...successful],items:remaining,pendingPurchaseRecords:records,rowErrors:errors};
          snapshotRef.current=snapshot;
          setItems(remaining);setShippingTotal(remainingFreight);setRowErrors(errors);setPendingPurchaseRecords(records);
          await persistSnapshot(snapshot);
        }
        // A failed draft save may have left only a local recovery copy. Confirm
        // its queue on the server before sending any purchase request.
        await persistSnapshot(snapshot);
        for (const record of snapshot.pendingPurchaseRecords) await api.purchaseOrders.create(record);
        if (snapshot.items.length > 0 && !snapshot.correctionImportId) {
          const correction=await api.curateImports.create({title:'Intake corrections',source_kind:'paste',idempotency_key:`intake-corrections:${importId}`});
          const correctionSnapshot:IntakeSnapshot={...snapshot,savedAt:Date.now(),stockCommitted:false,correctionImportId:undefined,pendingPurchaseRecords:[]};
          await api.curateImports.saveIntakeState(correction.batch.id,correctionSnapshot,correction.batch.intake_revision ?? 0);
          try { localStorage.setItem(intakeStorageKey(accountId,userId,correction.batch.id),JSON.stringify(correctionSnapshot)); } catch { /* Server saved the corrections. */ }
          snapshot={...snapshot,correctionImportId:correction.batch.id};snapshotRef.current=snapshot;
          await persistSnapshot(snapshot);
        }
      }
      await api.intakeCommits.complete(importId);
      setSavedPlan(null);setPendingPurchaseRecords([]);
      onRefresh?.();await refreshCommerceQueries(queryClient,accountId);
      if (modern && snapshot?.correctionImportId) {
        await api.curateImports.abandon(importId).catch(()=>null);
        showToast('Confirmed items saved. The remaining lines are ready to correct.','error');
        setSearchParams({importId:snapshot.correctionImportId},{replace:true});
      } else {
        showToast(snapshot?.purchaseReviewIds?.length ? 'Inventory saved. Link the original stock entries to finish reviewing the purchase.' : 'Import saved.',snapshot?.purchaseReviewIds?.length ? 'info' : 'success');await finishImport();
      }
    } catch (error:any) {
      setSavedPlan(plan);
      showToast(`Import paused: ${error?.message || 'request failed'}. Resume import to finish.`,'error');
    }
  },[importId,draftReady,loadedKey,draftKey,rates,persistSnapshot,accountId,userId,onRefresh,queryClient,setSearchParams,showToast,finishImport]);

  const resumeSavedPlan=useCallback(async()=>{
    if (!importId || committing || !savedPlan) return;
    setCommitting(true);
    try { await runSavedPlan(savedPlan); } finally { setCommitting(false); }
  },[importId,committing,savedPlan,runSavedPlan]);

  const commit = useCallback(async () => {
    if (!importId || !draftReady || loadedKey!==draftKey || planLookup!=='ready' || included.length===0 || committing || editingBatch || savedPlan || pendingFiles.current.size) return;
    setCommitting(true);
    try {
      const {products,priced,unconvertible}=prepareIntakeProducts(included, shipCur, shareShip, rates);
      const skipReasons = new Set<string>();
      if (unconvertible.size > 0) skipReasons.add(freightRefusalWords(unconvertible));
      if (products.length === 0) { showToast([...skipReasons].join(' ') || 'Nothing to import.', 'error');return; }
      if (savePurchaseRecord) purchaseRecordsForIntake(priced.map(({it})=>({item:it,productId:it.id})),rates,sourceName,importId);
      const snapshot:IntakeSnapshot={version:1,committedRowIds:snapshotRef.current?.committedRowIds,savedAt:Date.now(),sources,items,batchId,savePurchaseRecord,shippingTotal,shippingCurrency,pendingPurchaseRecords:[],rowErrors:{}};
      snapshotRef.current=snapshot;
      await persistSnapshot(snapshot);
      // Persist the exact requests before the first inventory write. Purchase
      // records are formed only from confirmed product and movement identities.
      const plan=await api.intakeCommits.save(importId, {batch_id:batchId,products,purchase_records:[]});
      setSavedPlan(plan);await runSavedPlan(plan);
    } catch(error:any) {
      setPlanLookup('error');showToast(`Import failed: ${error?.message || 'error'}`,'error');
    } finally { setCommitting(false); }
  },[importId,draftReady,loadedKey,draftKey,planLookup,included,committing,editingBatch,savedPlan,shipCur,shareShip,rates,savePurchaseRecord,sourceName,sources,items,batchId,shippingTotal,shippingCurrency,persistSnapshot,runSavedPlan,showToast]);

  const hasContent=sources.length>0 || items.length>0 || !!savedPlan;

  return (
    <div
      className="h-full min-h-0 overflow-y-auto scroll-pb-nav-gap-lg pb-nav-gap relative"
      data-plan-lookup={planLookup}
      onPaste={editable ? onPaste : undefined}
      onDragEnter={editable ? onDragEnter : undefined}
      onDragOver={(e) => e.preventDefault()}
      onDragLeave={onDragLeave}
      onDrop={editable ? onDrop : e => e.preventDefault()}
    >
      {/* Drag overlay */}
      {isDragging && (
        <div className="absolute inset-0 z-modal pointer-events-none flex items-center justify-center p-6">
          <div className="absolute inset-3 rounded-xl border-2 border-dashed border-tea-gold bg-tea-bg/80 backdrop-blur-sm" />
          <div className="relative flex flex-col items-center gap-2 text-tea-text">
            <Inbox size={40} strokeWidth={1.25} className="text-tea-gold" />
            <span className={`${TYPOGRAPHY_CLASSES.h3} text-tea-text`}>Drop to load</span>
            <span className="text-ui-12 text-tea-text-sec">CSV, .xlsx & photos</span>
          </div>
        </div>
      )}

      {/* The durable request and its source rows must stay identical while saving. */}
      <fieldset disabled={committing} className="min-w-0">
      {/* Header */}
      <header className="px-4 md:px-7 py-3 flex items-center justify-between gap-3">
        <h1 className={`${TYPOGRAPHY_CLASSES.h2} text-tea-text`}>Inventory intake</h1>
        {hasContent && draftReady && !savedPlan && planLookup === 'ready' && (
          <div className="flex items-center gap-5 flex-shrink-0">
            <div className="hidden md:flex items-center gap-5">
              <Stat value={counts.forSale} label="Shop" />
              <span className="w-px h-8 bg-tea-border" aria-hidden />
              {counts.samples > 0 && <Stat value={counts.samples} label="Sample" />}
              <Stat value={counts.personal} label="Personal" tone="gold" />
              {counts.review > 0 && (
                <>
                  <span className="w-px h-8 bg-tea-border" aria-hidden />
                  <Stat value={counts.review} label="Review" tone="gold" />
                </>
              )}
              <span className="w-px h-8 bg-tea-border" aria-hidden />
            </div>
            <button
              type="button"
              onClick={clearAll}
              className="tap-target inline-flex items-center gap-1.5 text-ui-11 text-tea-text-sec hover:text-tea-text transition-colors"
              title="Remove everything staged"
            >
              <Trash2 size={13} /> Clear all
            </button>
          </div>
        )}
      </header>

      <div className="divider-warm mx-4 md:mx-7 flex-shrink-0" />

      {/* Body */}
      <div className="min-w-0">
        <div className="px-4 md:px-7 py-3 space-y-3">
          {readingFiles && <p role="status" className="text-ui-13 text-tea-text-sec">Reading files…</p>}
          {starting?.failed ? (
            <LoadFailed sentence="Couldn’t start this intake. Your files are still here." onRetry={() => setStarting({ ...starting, failed: false })} />
          ) : starting ? (
            <p role="status" className="text-ui-13 text-tea-text-sec">Starting intake…</p>
          ) : draftFailed ? (
            <LoadFailed sentence="Couldn’t load this draft. Try again before making changes." onRetry={() => setDraftAttempt(value => value + 1)} />
          ) : planLookup === 'loading' || (importId && !draftReady && planLookup === 'ready') ? (
            <div role="status" className="bg-tea-surface border border-tea-border rounded-md p-4 text-ui-13 text-tea-text-sec">Checking this import…</div>
          ) : planLookup === 'error' ? (
            <div role="alert" className="bg-tea-surface border border-tea-border rounded-md p-4 text-tea-text">
              <p className="text-ui-14 font-semibold">Could not check this import</p>
              <p className="text-ui-12 text-tea-text-sec mt-1">The saved import may already contain inventory. Check it before continuing.</p>
              <button type="button" onClick={() => setLookupAttempt(value => value + 1)} className="tap-target text-ui-13 text-tea-gold mt-2">Try again</button>
            </div>
          ) : planLookup === 'completed' ? (
            <div role="status" className="bg-tea-surface border border-tea-border rounded-md p-4 text-ui-13 text-tea-text">Import complete. Opening inventory capture…</div>
          ) : savedPlan ? (
            <div role="status" className="bg-tea-surface border border-tea-border rounded-md p-4 text-tea-text">
              <p className="text-ui-14 font-semibold">Import ready to resume</p>
              <p className="text-ui-12 text-tea-text-sec mt-1">
                {savedPlan.products.length} inventory item{savedPlan.products.length !== 1 ? 's' : ''} and{' '}
                {pendingPurchaseRecords.length || savedPlan.purchase_records.length} purchase record{(pendingPurchaseRecords.length || savedPlan.purchase_records.length) !== 1 ? 's' : ''} are saved in this import.
                Resume safely after an interrupted request.
              </p>
            </div>
          ) : !hasContent ? (
            <HeroDropzone onBrowse={() => fileInputRef.current?.click()} dragging={isDragging} />
          ) : (
            <div className="space-y-4">
              <SlimAdd onBrowse={() => fileInputRef.current?.click()} dragging={isDragging} />
              <div className="space-y-3">
                {sources.map((src) => (
                  <SourceCard
                    key={src.id}
                    src={src}
                    rows={items.filter(i => i.sourceId === src.id)}
                    onRemove={() => removeSource(src.id)}
                    onRemap={remapSource}
                    onSetPurpose={setSourcePurpose}
                  />
                ))}
              </div>
              {items.length > 0 && (
                <>
                  <ShippingSplit
                    total={shippingTotal}
                    onTotal={setShippingTotal}
                    currency={shipCur}
                    onCurrency={setShippingCurrency}
                    itemCount={counts.total}
                    totalSize={totalSize}
                  />
                  <ItemsTable
                    items={items}
                    onUpdate={updateItem}
                    onAsk={setChatItemId}
                    sourceName={sourceName}
                    shippingActive={shippingTotal > 0}
                    shipCur={shipCur}
                    shareShip={shareShip}
                  />
                </>
              )}
            </div>
          )}

          <input
            ref={fileInputRef} type="file" multiple accept=".csv,.xlsx,image/*"
            disabled={!editable}
            className="hidden"
            onChange={(e) => { if (e.target.files) handleFiles(e.target.files); e.target.value = ''; }}
          />
        </div>
      </div>

      {importId && editable && <div className="flex items-center justify-between gap-2 px-4 md:px-7 text-ui-12 text-tea-text-sec" role="status">{draftStatus} <button type="button" className="tap-target shrink-0 underline" onClick={() => { if (snapshotRef.current) void persistSnapshot(snapshotRef.current).catch(() => {}); }}>Save now</button></div>}
      {Object.keys(rowErrors).length > 0 && <div role="alert" className="px-4 py-2 text-ui-12 text-tea-text-sec">{items.filter(item => rowErrors[item.id]).map(item => <p key={item.id}>{item.givenName || item.productName}: {rowErrors[item.id]}</p>)}</div>}
      {/* Footer action bar */}
      {savedPlan ? (
        <div className="flex-shrink-0 glass-panel border-t border-tea-border px-4 md:px-7 py-3 flex justify-end">
          <button type="button" onClick={resumeSavedPlan} disabled={committing || !draftReady || loadedKey !== draftKey} className="pill-active text-ui-13 px-5 py-2 inline-flex items-center gap-2 disabled:opacity-50">
            {committing ? <><Loader2 size={14} className="animate-spin" /> Resuming…</> : <><RotateCw size={14} /> Resume import</>}
          </button>
        </div>
      ) : hasContent && draftReady && planLookup === 'ready' && (
        <div className="flex-shrink-0 glass-panel border-t border-tea-border px-4 md:px-7 py-3">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
            <div className="flex items-baseline gap-1.5">
              <span className="text-ui-20 font-display text-tea-text leading-none">{counts.total}</span>
              <span className="text-ui-12 text-tea-text-sec">selected</span>
            </div>
            <div className="hidden md:block w-px h-7 bg-tea-border" aria-hidden />
            <div className="min-w-0 max-w-full"><BatchPicker value={batchId} onChange={setBatchId} onEditingChange={setEditingBatch} /></div>
            <button
              type="button"
              onClick={() => setSavePurchaseRecord((v) => !v)}
              className="inline-flex items-center gap-2 text-ui-12 text-tea-text-sec hover:text-tea-text transition-colors tap-target"
              aria-pressed={savePurchaseRecord}
            >
              <span className={`relative w-8 h-[18px] rounded-full transition-colors ${savePurchaseRecord ? 'bg-tea-gold' : 'bg-tea-border'}`}>
                <span className={`absolute top-[2px] w-[14px] h-[14px] rounded-full bg-tea-bg transition-all ${savePurchaseRecord ? 'left-[16px]' : 'left-[2px]'}`} />
              </span>
              <span className="inline-flex items-center gap-1"><Receipt size={12} /> Purchase record</span>
            </button>
            <button
              type="button"
              onClick={commit}
              disabled={!draftReady || loadedKey !== draftKey || committing || editingBatch || readingFiles || planLookup !== 'ready' || !importId || counts.total === 0}
              className="ml-auto btn-primary tap-target inline-flex items-center gap-2 disabled:opacity-50"
            >
              {committing
                ? <><Loader2 size={14} className="animate-spin" /> Adding…</>
                : <><Check size={14} /> Add {counts.total} to inventory <ArrowRight size={13} /></>}
            </button>
          </div>
        </div>
      )}

      </fieldset>

      {!starting && !committing && resumeFailed && (
        <LoadFailed className="px-4 md:px-7 mt-3" sentence="Couldn’t load other drafts." onRetry={() => void refreshIncomplete()} />
      )}
      {!starting && !committing && incompleteImports.length > 0 && (
        <div className="px-4 md:px-7 mt-3">
          <ResumePicker imports={incompleteImports} currentImportId={importId} onResume={resumeImport} disabled={readingFiles || editingBatch} />
        </div>
      )}
      {chatItem && importId && (
        <IntakeChatSheet
          importId={importId}
          itemId={chatItem.id}
          itemLabel={chatItem.givenName || chatItem.productName || 'Unnamed item'}
          onClose={() => setChatItemId(null)}
          onAnswered={handleChatAnswer}
        />
      )}
    </div>
  );
};

// ─── Stat ──────────────────────────────────────────────────────────────────────
const Stat: React.FC<{ value: number; label: string; tone?: 'text' | 'gold' }> = ({ value, label, tone = 'text' }) => (
  <div className="flex flex-col items-end leading-none">
    <span className={`text-ui-26 font-display ${tone === 'gold' ? 'text-tea-gold' : 'text-tea-text'}`}>{value}</span>
    <span className="label-caps text-tea-text-dim mt-1">{label}</span>
  </div>
);

// ─── Hero dropzone (empty state) ────────────────────────────────────────────────
const HeroDropzone: React.FC<{ onBrowse: () => void; dragging: boolean }> = ({ onBrowse, dragging }) => (
  <button
    type="button"
    onClick={onBrowse}
    className={`w-full border border-dashed transition-colors py-6 px-4 flex flex-col items-center text-center gap-3 ${
      dragging ? 'border-tea-gold bg-tea-accent-sub' : 'border-tea-border hover:border-tea-text-sec admin-card'
    }`}
  >
    <Upload size={24} className="text-tea-gold" aria-hidden />
    <span className="text-ui-14 text-tea-text max-w-sm">Drop a CSV, .xlsx file or photo here, or paste a screenshot.</span>
    <span className="btn-primary">Browse files</span>
    <span className="text-ui-12 text-tea-text-sec">Review each item before adding it to stock.</span>
  </button>
);

const SlimAdd: React.FC<{ onBrowse: () => void; dragging: boolean }> = ({ onBrowse, dragging }) => (
  <button
    type="button"
    onClick={onBrowse}
    className={`tap-target inline-flex items-center gap-2 text-ui-13 ${dragging ? 'text-tea-gold' : 'text-tea-text-sec hover:text-tea-text'}`}
  >
    <Upload size={14} aria-hidden /> Add files
  </button>
);

type Destination = NonNullable<StagedItem['inventoryPurpose']>;
const destinations = [{ value: 'working', label: 'Shop' }, { value: 'sample', label: 'Sample' }, { value: 'personal', label: 'Personal' }];
const destinationFor = (item: StagedItem) => item.inventoryPurpose || (item.isPersonal ? 'personal' : 'working');

// ─── Source card ────────────────────────────────────────────────────────────────
const SourceCard: React.FC<{
  src: Source;
  rows: StagedItem[];
  onRemove: () => void;
  onRemap: (src: SheetSource, mapping: ColumnMapping) => void;
  onSetPurpose: (src: SheetSource, purpose: Destination) => void;
}> = ({ src, rows, onRemove, onRemap, onSetPurpose }) => {
  const [mapping, setMapping] = useState<ColumnMapping | null>(null);
  if (src.kind === 'image') {
    return (
      <div className="admin-card px-4 py-3 flex items-center gap-3">
        <div className="w-9 h-9 rounded-md bg-tea-gold/10 flex items-center justify-center flex-shrink-0">
          <ImageIcon size={16} className="text-tea-gold" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-ui-13 text-tea-text truncate">{src.name}</p>
          <p className="text-ui-11 text-tea-text-dim">
            {src.status === 'extracting' && 'Reading the photo…'}
            {src.status === 'ready' && 'Details extracted · 1 item'}
            {src.status === 'error' && 'Could not read this image'}
          </p>
        </div>
        {src.status === 'extracting' && <Loader2 size={15} className="animate-spin text-tea-gold flex-shrink-0" />}
        {src.status === 'ready' && <span className="badge-status badge-status-gold flex-shrink-0"><Sparkles size={10} /> AI</span>}
        {src.status === 'error' && <AlertTriangle size={15} className="text-tea-gold flex-shrink-0" />}
        <button type="button" onClick={onRemove} className="tap-target text-tea-text-sec hover:text-tea-text flex-shrink-0" aria-label={`Remove ${src.name}`}><Trash2 size={15} /></button>
      </div>
    );
  }

  const selected = new Set(rows.map(destinationFor));
  const mapped = src.headers.filter(header => TARGET_BY_KEY[src.mapping[header]]).length;
  return (
    <div className="admin-card overflow-hidden">
      <div className="px-4 py-3 flex flex-wrap items-center gap-x-3 gap-y-2">
        <FileSpreadsheet size={16} className="text-tea-gold shrink-0" aria-hidden />
        <div className="min-w-0 flex-1">
          <p className="text-ui-13 text-tea-text truncate" title={src.name}>{src.name}</p>
          <p className="text-ui-11 text-tea-text-sec">
            {rows.length} {rows.length === 1 ? 'row' : 'rows'} · {mapped}/{src.headers.length} mapped
          </p>
        </div>
        <button type="button" onClick={onRemove} className="tap-target text-tea-text-sec hover:text-tea-text" aria-label={`Remove ${src.name}`}><Trash2 size={15} /></button>
        <div role="group" aria-label="All rows in this file" className="basis-full flex flex-wrap items-center justify-between gap-2">
          <Segmented
            value={selected.size === 1 ? destinationFor(rows[0]) : ''}
            onChange={value => onSetPurpose(src, value as Destination)}
            options={destinations}
          />
          <button type="button" className="btn-secondary btn-words tap-target" onClick={event => { event.currentTarget.focus({ preventScroll: true }); setMapping(src.mapping); }}>Map columns</button>
        </div>
      </div>
      {mapping && <Modal isOpen clearBottomNav title="Map columns" onClose={() => setMapping(null)}>
        <div className="px-4 pb-4">
          <p className="text-ui-12 text-tea-text-sec mb-3 break-words">{src.name}</p>
          <div className="space-y-3">
            {src.headers.map((h) => {
              return (
                <label key={h} className="grid grid-cols-1 sm:grid-cols-2 items-center gap-1 sm:gap-2">
                  <span className="flex items-baseline gap-2 min-w-0 text-ui-13 text-tea-text break-words">
                    <span className="truncate" title={h}>{h}</span>
                    <span className="text-ui-11 text-tea-text-sec truncate">{String(src.sampleRows[0]?.[h] ?? '') || '—'}</span>
                  </span>
                  <select
                    aria-label={`Map ${h}`}
                    value={mapping[h] || ''}
                    onChange={e => setMapping({ ...mapping, [h]: e.target.value })}
                    className="admin-input h-tap min-w-0 w-full text-ui-13 px-2"
                  >
                    <option value="">Ignore</option>
                    <optgroup label="Item">
                      {TARGET_FIELDS.filter((f) => f.group === 'item').map((f) => <option key={f.key} value={f.key}>{f.label}</option>)}
                    </optgroup>
                    <optgroup label="Order / logistics">
                      {TARGET_FIELDS.filter((f) => f.group === 'order').map((f) => <option key={f.key} value={f.key}>{f.label}</option>)}
                    </optgroup>
                  </select>
                </label>
              );
            })}
          </div>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
            <button type="button" className="btn-words tap-target text-tea-text-sec" onClick={() => setMapping(null)}>Cancel</button>
            <button type="button" className="btn-primary tap-target" onClick={() => { onRemap(src, mapping); setMapping(null); }}>Apply mapping</button>
          </div>
        </div>
      </Modal>}
    </div>
  );
};

const Segmented: React.FC<{
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
  size?: 'sm' | 'md';
}> = ({ value, onChange, options, size = 'md' }) => (
  <div className="inline-flex p-0.5 bg-tea-bg border border-tea-border flex-shrink-0">
    {options.map((o) => {
      const on = o.value === value;
      return (
        <button
          key={o.value}
          type="button"
          onClick={() => onChange(o.value)}
          aria-pressed={on}
          className={`tap-target transition-colors ${size === 'sm' ? 'px-2 py-1 text-ui-10' : 'px-2.5 py-1 text-ui-11'} ${
            on ? 'bg-tea-gold/15 text-tea-text' : 'text-tea-text-sec hover:text-tea-text'
          }`}
        >
          {o.label}
        </button>
      );
    })}
  </div>
);

// ─── Split shipping bar ──────────────────────────────────────────────────────────
const ShippingSplit: React.FC<{
  total: number;
  onTotal: (n: number) => void;
  currency: string;
  onCurrency: (c: string) => void;
  itemCount: number;
  totalSize: number;
}> = ({ total, onTotal, currency, onCurrency, itemCount, totalSize }) => (
  <div className="admin-card px-4 py-3 flex flex-wrap items-center gap-x-4 gap-y-2">
    <div className="flex items-center gap-2.5">
      <div className="w-8 h-8 rounded-md bg-tea-gold/10 flex items-center justify-center flex-shrink-0">
        <Truck size={15} className="text-tea-gold" />
      </div>
      <div className="min-w-0">
        <p className="text-ui-12 text-tea-text">Split shipping</p>
        <p className="text-ui-10 text-tea-text-dim">Spread across {itemCount} item{itemCount !== 1 ? 's' : ''} by estimated size</p>
      </div>
    </div>
    <div className="flex items-center gap-2 ml-auto flex-shrink-0">
      <input
        type="number" min="0" inputMode="decimal" aria-label="Total shipping" value={total} placeholder="Total"
        onChange={(e) => onTotal(parseFloat(e.target.value) || 0)}
        className="admin-input min-h-tap text-ui-13 px-2.5 py-1.5 w-24 text-right"
      />
      <select aria-label="Shipping currency" value={currency} onChange={(e) => onCurrency(e.target.value)} className="admin-input h-tap text-ui-12 px-2">
        {CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}
      </select>
    </div>
    {total > 0 && (
      <p className="text-ui-10 text-tea-text-dim basis-full">
        Total size {Math.round(totalSize).toLocaleString()} · sizes are auto-estimated per item (edit any you know) · each share folds into landed cost
      </p>
    )}
  </div>
);

// ─── Items table ─────────────────────────────────────────────────────────────────
const ItemsTable: React.FC<{
  items: StagedItem[];
  onUpdate: (id: string, patch: Partial<StagedItem>) => void;
  onAsk: (id: string) => void;
  sourceName: (id: string) => string;
  shippingActive: boolean;
  shipCur: string;
  shareShip: (it: StagedItem) => number;
}> = ({ items, onUpdate, onAsk, sourceName, shippingActive, shipCur, shareShip }) => {
  const allOn = items.every((i) => i.include);
  const toggleAll = () => items.forEach((i) => onUpdate(i.id, { include: !allOn }));

  // group rows by source for structure
  const groups = useMemo(() => {
    const map = new Map<string, StagedItem[]>();
    for (const it of items) {
      if (!map.has(it.sourceId)) map.set(it.sourceId, []);
      map.get(it.sourceId)!.push(it);
    }
    return Array.from(map.entries());
  }, [items]);

  return (
    <div className="admin-card overflow-hidden">
      {/* header strip */}
      <div className="px-4 py-2.5 flex items-center gap-3 border-b border-tea-border bg-tea-bg/40">
        <button type="button" onClick={toggleAll} className="tap-target flex-shrink-0" aria-label="Toggle all" aria-pressed={allOn}>
          <span className={`w-4 h-4 rounded flex items-center justify-center border ${allOn ? 'bg-tea-gold border-tea-gold' : 'border-tea-border'}`}>
            {allOn && <Check size={11} className="text-tea-bg" />}
          </span>
        </button>
        <span className="label-caps text-tea-text-sec flex-1">Review items</span>
        <span className="text-ui-12 text-tea-text-sec">{items.filter(item => item.include).length} of {items.length}</span>
      </div>

      {groups.map(([sid, rows]) => (
        <div key={sid}>
          {groups.length > 1 && (
            <div className="px-4 py-1.5 bg-tea-bg/20 flex items-center gap-2">
              <FileSpreadsheet size={11} className="text-tea-text-dim" />
              <span className="text-ui-10 text-tea-text-dim truncate">{sourceName(sid)}</span>
            </div>
          )}
          {rows.map((it) => {
            const ready = isReadyItem(it);
            return (
              <div
                key={it.id}
                className={`group px-4 py-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 border-b border-tea-border last:border-0 transition-colors hover:bg-tea-gold/[0.03] ${it.include ? '' : 'opacity-45'}`}
              >
                <button type="button" onClick={() => onUpdate(it.id, { include: !it.include })} className="tap-target flex-shrink-0" aria-label="Include" aria-pressed={it.include}>
                  <span className={`w-4 h-4 rounded flex items-center justify-center border ${it.include ? 'bg-tea-gold border-tea-gold' : 'border-tea-border'}`}>
                    {it.include && <Check size={11} className="text-tea-bg" />}
                  </span>
                </button>

                {it.imageUrl
                  ? <img src={it.imageUrl} alt="" className="w-9 h-9 rounded-md object-cover flex-shrink-0 bg-tea-bg" />
                  : <div className="w-9 h-9 rounded-md bg-tea-bg border border-tea-border flex items-center justify-center flex-shrink-0"><Store size={13} className="text-tea-text-dim" /></div>}

                <div className="flex-1 min-w-0 basis-[45%]">
                  <input
                    value={it.givenName}
                    onChange={(e) => onUpdate(it.id, { givenName: e.target.value })}
                    aria-label="English name"
                    placeholder={it.productName || it.chineseName || 'Unnamed item'}
                    className="w-full bg-transparent text-ui-13 text-tea-text border-b border-transparent focus:border-tea-gold outline-none py-0.5"
                  />
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 mt-0.5 text-ui-11 text-tea-text-sec">
                    <span className="truncate">{it.type}</span>
                    {it.vendor && <><span className="opacity-40">·</span><span className="truncate max-w-[140px]">{it.vendor}</span></>}
                    {it.costAmount != null && <><span className="opacity-40">·</span><span className="font-mono">{it.costAmount} {it.costCurrency}</span></>}
                    {shippingActive && (
                      <>
                        <span className="opacity-40">·</span>
                        <span className="inline-flex items-center gap-1" title="Auto-estimated from this item's type, edit if you know its real size">
                          <span>size</span>
                          <input
                            type="number" min="0" value={it.sizeEstimate || ''} placeholder="0"
                            onChange={(e) => onUpdate(it.id, { sizeEstimate: parseFloat(e.target.value) || 0 })}
                            className="w-12 bg-transparent border-b border-tea-border focus:border-tea-gold outline-none text-ui-10 text-tea-text-sec text-right"
                            aria-label="Estimated size"
                          />
                        </span>
                        <span className="opacity-40">·</span>
                        <span className="text-tea-gold">+{shareShip(it).toFixed(2)} {shipCur} ship</span>
                      </>
                    )}
                    {it.needsReview && <><span className="opacity-40">·</span><span className="text-tea-gold inline-flex items-center gap-0.5"><Sparkles size={9} /> review</span></>}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 min-w-0 max-w-full">
                  <button
                    type="button"
                    onClick={() => onAsk(it.id)}
                    className="tap-target inline-flex items-center gap-1 text-ui-11 text-tea-text-sec hover:text-tea-text transition-colors"
                    title="Ask about this tea"
                    aria-label="Ask about this tea"
                  >
                    <MessageCircle size={12} />
                    <span className="hidden md:inline">Ask</span>
                  </button>
                  <Segmented
                    size="sm"
                    value={destinationFor(it)}
                    onChange={(v) => onUpdate(it.id, { isPersonal: v === 'personal',inventoryPurpose:v as 'working'|'sample'|'personal' })}
                    options={destinations}
                  />
                  <span
                    className={`badge-status ${ready ? 'badge-status-default' : 'badge-status-muted'} w-16 justify-center flex-shrink-0`}
                    title={ready ? 'Has name, type, cost & stock: one click to activate in Capture' : 'Missing info: stays a draft until completed'}
                  >
                    {ready ? 'Ready' : 'Review'}
                  </span>
                </div>
                <ItemDetails item={it} onUpdate={onUpdate} />
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
};

const ItemDetails: React.FC<{ item: StagedItem; onUpdate: (id: string, patch: Partial<StagedItem>) => void }> = ({ item, onUpdate }) => {
  const [changes, setChanges] = useState<Partial<StagedItem> | null>(null);
  const it = { ...item, ...changes };
  const edit = (patch: Partial<StagedItem>) => setChanges(previous => ({ ...previous, ...patch }));
  const isWare = it.type === 'Teaware';
  const inputClass = 'admin-input h-tap px-2 mt-1 w-full min-w-0';
  return (
    <>
      <button type="button" className="tap-target text-ui-12 text-tea-text-sec underline" onClick={event => { event.currentTarget.focus({ preventScroll: true }); setChanges({}); }}>Edit details</button>
      {changes && <Modal isOpen clearBottomNav title="Item details" onClose={() => setChanges(null)}>
        <div className="px-4 pb-4 space-y-4">
          <p className="text-ui-14 text-tea-text break-words">{it.givenName || it.productName || it.chineseName || 'Unnamed item'}</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-ui-12 text-tea-text-sec">
            <label className="min-w-0">Total purchase cost
              <input aria-label={`Total purchase cost for ${it.givenName || it.productName}`} type="number" min="0" step="any" value={it.costAmount ?? ''} onChange={event => edit({ costAmount: enteredCostCell(event.target.value) })} className={inputClass} />
            </label>
            <label className="min-w-0">Cost currency
              <select value={it.costCurrency} onChange={event => edit({ costCurrency: event.target.value })} className={inputClass}>
                <option value="UNK">Choose currency</option>
                {CURRENCIES.map(currency => <option key={currency}>{currency}</option>)}
              </select>
            </label>
            <label className="min-w-0">{isWare ? 'On hand · units' : 'On hand · grams'}
              <input type="number" min="0" step={isWare ? 1 : 'any'} value={isWare ? it.quantityUnits : it.stockGrams} onChange={event => edit(isWare ? { quantityUnits: Number(event.target.value) } : { stockGrams: Number(event.target.value) })} className={inputClass} />
            </label>
            <label className="min-w-0">Quantity covered by cost
              <input type="number" min="0" step="any" value={it.quantityPurchased} onChange={event => edit({ quantityPurchased: Number(event.target.value) })} className={inputClass} />
            </label>
            <label className="min-w-0">Type
              <select value={it.type} onChange={event => edit({ type: event.target.value })} className={inputClass}>
                {[...new Set([...TEA_TYPES, 'Teaware', 'Misc', it.type])].map(type => <option key={type}>{type}</option>)}
              </select>
            </label>
            <label className="min-w-0">Vendor
              <input value={it.vendor} onChange={event => edit({ vendor: event.target.value })} className={inputClass} />
            </label>
          </div>
          <div className="flex items-center justify-between gap-2">
            <button type="button" className="tap-target text-ui-13 text-tea-text-sec" onClick={() => setChanges(null)}>Cancel</button>
            <button type="button" className="btn-primary tap-target" onClick={() => { onUpdate(item.id, changes); setChanges(null); }}>Save details</button>
          </div>
        </div>
      </Modal>}
    </>
  );
};

// ─── Resume picker ───────────────────────────────────────────────────────────
// Server drafts other than the current one that are still open, so the operator
// can pick up a batch started on another device or tab.
const ResumePicker: React.FC<{
  imports: CurateImportDetail[];
  currentImportId: string | null;
  onResume: (id: string) => void;
  disabled: boolean;
}> = ({ imports, currentImportId, onResume, disabled }) => {
  const account = useAppStore(state => state.activeAccountId);
  const user = useAppStore(state => state.activeUserId);
  const others = useMemo(() => imports.filter(d => d.batch.id !== currentImportId)
    .map(d => resumableIntake(d, loadIntakeSnapshot(intakeStorageKey(account, user, d.batch.id))))
    .filter(entry => entry !== null), [imports, currentImportId, account, user]);
  if (others.length === 0) return null;
  return (
    <div className="admin-card px-4 py-3">
      <div className="flex items-center gap-2 mb-2">
        <RotateCw size={12} className="text-tea-gold" />
        <span className="label-caps text-tea-text-dim">Resume incomplete intake</span>
      </div>
      <div className="flex flex-wrap gap-2">
        {others.map(({ id, name, summary }) => (
            <button
              key={id}
              type="button"
              onClick={() => onResume(id)}
              disabled={disabled}
              className="btn-secondary btn-words tap-target min-w-0 max-w-full disabled:opacity-50"
              title={`Resume "${name}"`}
            >
              <span className="min-w-0 truncate">{name}</span>
              <span className="shrink-0 text-ui-10 text-tea-text-sec">{summary}</span>
            </button>
        ))}
      </div>
    </div>
  );
};

export default IntakeWorkspace;
