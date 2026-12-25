import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api, hasToken, type CurateImportDetail, type CurateImportFinalizeResult } from '../../lib/api';
import { useAppStore } from '../../lib/store';
import { nextLibraryImportFocusId, type LibraryImportFocusRequest } from '../TeaCompass/LibraryImportsSection';
import { ImportPanel } from '../TeaCompass/import/ImportPanel';
import { buildImportReviewModel } from '../TeaCompass/import/importReviewDomain';
import type { WaitingImport } from './WaitingFromOthers';

const NONE: CurateImportDetail[] = [];

/** Lists being brought in: the unfinished ones, starting, reopening and deleting
 *  one, and the panel they are read and confirmed in. Curate and Stock's Bring
 *  in both use it, so a list started in one carries on in the other. */
export function useSavedImports(activeAccountId: string | null, activeUserId: string | null) {
  const queryClient = useQueryClient();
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

  const unfinished = importAccountId === activeAccountId ? importDetails : NONE;
  /** The unfinished lists as rows that wait, each with how many teas are left to confirm. */
  const waiting = useMemo((): WaitingImport[] => unfinished.map(detail => ({
    id: detail.batch.id, title: detail.batch.title || 'Untitled import', toConfirm: detail.items.length - buildImportReviewModel(detail).readyCount,
  })), [unfinished]);
  const continueImport = useCallback((id: string, trigger: HTMLButtonElement) => {
    const detail = unfinished.find(item => item.batch.id === id);
    if (detail) openSavedImport(detail, trigger);
  }, [unfinished, openSavedImport]);

  return {
    waiting, continueImport, beginNewImport, beginNewImportFrom, openSavedImport,
    importDetails: unfinished,
    section: { imports: unfinished, busyImportId: busyLibraryImportId, errorByImportId: libraryImportErrors, focusRequest: libraryDeleteFocusRequest, onDelete: deleteSavedImport },
    panel: importOpen ? <ImportPanel key={importPanelVersion} accountId={activeAccountId || 'guest'} initialDetail={importDetail} onDetailChange={rememberImportDetail}
      onFinalized={handleFinalizedImport} onClose={closeImport} onNew={beginNewImport} /> : null,
  };
}
