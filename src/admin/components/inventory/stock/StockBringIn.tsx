import { useEffect, useRef, useState, type MutableRefObject } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { BottomSheet, SheetOption } from '../../../../components/shared/BottomSheet';
import { BringInSheet, usePendingCaptureAction, type BringInKind } from '../../../../components/curate/BringInSheet';
import type { CaptureCardActions } from '../../../../components/curate/captureCardTypes';
import { CurateRedesignProvider, NEW_CURATE } from '../../../../components/curate/curateRedesign';
import { useSavedImports } from '../../../../components/curate/useSavedImports';
import { BatchCaptureRow } from '../../../../components/TeaCompass/BatchCaptureRow';
import { CaptureCard } from '../../../../components/TeaCompass/CaptureCard';
import { LibraryImportsSection } from '../../../../components/TeaCompass/LibraryImportsSection';
import type { CompassCategory } from '../../../../components/TeaCompass/types';
import { useAdminBack } from '../../../hooks/useAdminBack';
import { useStepParam } from '../../../../hooks/useStepParam';
import { useVoiceRecorder } from '../../../../hooks/useVoiceRecorder';
import { sharedStockRecordHref } from '../../../../lib/sharedTeaRecord';
import { saveRecordedTeaNote } from '../../../../lib/recordedTeaNote';
import { useAppStore } from '../../../../lib/store';
import { useTeaCompassStore } from '../../../../lib/teaCompassStore';
import { useToast } from '../../Toast';
import { withParam } from '../helpers';
import { refreshSamples } from '../sampleHoldings';

/** Stock's +: Curate's own Bring in, opened over Stock (Adrian, 2026-12-23: a
 *  tea, a sample or a list comes in without leaving Stock). `?bring=1` is the
 *  question, `?bring=<record>` the form it opens; both are steps. A stock sheet
 *  (CSV with counts) opens Stock's own importer, which left Stock's menu for here. */
export default function StockBringIn({ onStockSheet }: { onStockSheet?: () => void }) {
  const [bring, setBring] = useStepParam('bring');
  const accountId = useAppStore(state => state.activeAccountId);
  const userId = useAppStore(state => state.activeUserId);
  const { setLastVendor, startNewCapture } = useTeaCompassStore.getState();
  const lastVendorName = useTeaCompassStore(state => state.lastVendorName);
  const lists = useSavedImports(accountId, userId);
  const kind = useRef<BringInKind | null>(null);
  const begin = (as: BringInKind, category: CompassCategory) => { kind.current = as; setBring(startNewCapture(category)); };
  const entryId = bring && bring !== '1' ? bring : null;
  // The form of a tea already on the shelf goes back to that tea. Which forms those are is settled
  // as each opens: an ordinary new tea can gain a shelf record while open (It is here).
  const open = useTeaCompassStore(state => entryId ? state.getEntry(entryId) : undefined);
  const shelfForms = useRef(new Map<string, string | undefined>());
  if (open && !shelfForms.current.has(open.id)) shelfForms.current.set(open.id, open.draftProductId);
  const shelfTeaId = entryId ? shelfForms.current.get(entryId) : undefined;
  const toShelfTea = useAdminBack(shelfTeaId ? sharedStockRecordHref(shelfTeaId) : undefined);
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const kept = (id: string) => {
    const entry = useTeaCompassStore.getState().getEntry(id);
    const name = entry?.name;
    // A shelf tea's own record (Develop this tea) is not a sample.
    if (shelfForms.current.get(id)) showToast(`${name || 'This tea'} has its record`, 'success');
    else showToast(name ? `${name} is in Samples` : 'Saved in Samples', 'success');
    refreshSamples(queryClient);
  };
  // The form saves itself when it is left (useAutosaveOnLeave); say so, since Save was not tapped.
  const shown = useRef<string | null>(null);
  useEffect(() => {
    const left = shown.current;
    shown.current = entryId;
    if (left && left !== entryId && useTeaCompassStore.getState().entries.some(entry => entry.id === left)) kept(left);
  });

  return <CurateRedesignProvider value={NEW_CURATE}>
    <BringInSheet open={bring === '1'} onOpenChange={open => { if (!open) setBring(null); }} onImport={lists.beginNewImport}
      onPickVendor={vendor => setLastVendor(vendor?.id ?? null, vendor?.name ?? null)} lastVendorName={lastVendorName ?? undefined}
      onNewTea={as => begin(as, 'tea')} onNewTeaware={as => begin(as, 'teaware')}>
      {onStockSheet && <SheetOption label="A stock sheet" hint="A spreadsheet of teas you hold, with their counts (CSV)" onSelect={() => { setBring(null); onStockSheet(); }} />}
      <LibraryImportsSection embedded {...lists.section} fallbackFocusRef={{ current: null }} onOpen={(detail, trigger) => { setBring(null); lists.openSavedImport(detail, trigger); }} />
    </BringInSheet>
    <BottomSheet open={!!entryId} onOpenChange={open => { if (!open) (shelfTeaId ? toShelfTea() : setBring(null)); }} title={shelfTeaId ? 'Start its record' : 'Bring in'} large full slim className="library-details-sheet">
      {entryId && <NewTea key={entryId} entryId={entryId} kind={kind} onShelf={shelfTeaId ? toShelfTea : undefined} onSaved={() => { shown.current = null; kept(entryId); }} />}
    </BottomSheet>
    {lists.panel}
  </CurateRedesignProvider>;
}

/** Curate's form for a new tea. Save shows it in Samples, or goes back to the shelf tea it belongs to. */
function NewTea({ entryId, kind, onShelf, onSaved }: { entryId: string; kind: MutableRefObject<BringInKind | null>; onShelf?: () => void; onSaved: () => void }) {
  const [, setParams] = useSearchParams();
  const userId = useAppStore(state => state.activeUserId) ?? 'guest';
  const accountId = useAppStore(state => state.activeAccountId) ?? 'guest';
  const entry = useTeaCompassStore(state => state.getEntry(entryId));
  const actions = useRef<CaptureCardActions | null>(null);
  // Name, type, Enter, next: for a table with twenty teas on it.
  const [rapid, setRapid] = useState(false);
  usePendingCaptureAction(kind, [actions], entryId);
  const context = `curate:${userId}:${accountId}:${entryId}`;
  const voice = useVoiceRecorder(async (_text, captured, recording) => captured === context && saveRecordedTeaNote(entryId, recording), context, userId);
  // A link to a form that was never saved on this device has nothing to show.
  const gone = !entry;
  const saved = useRef(false);
  // history: refine (a redirect off an empty place)
  useEffect(() => { if (gone && !saved.current) setParams(current => withParam(current, 'bring', null), { replace: true }); }, [gone, setParams]);
  if (!entry) return null;

  const done = () => {
    saved.current = true;
    if (onShelf) { onShelf(); return; } // leaving the form says it is saved
    // history: refine (the finished form gives its place to the samples it joined)
    setParams(current => withParam(withParam(current, 'bring', null), 'view', 'samples'), { replace: true });
    onSaved();
  };
  return <div className="px-4">
    {rapid && <BatchCaptureRow />}
    <CaptureCard entryId={entryId} actionRef={actions} onCommit={done} batchMode={rapid} onToggleBatchMode={() => setRapid(on => !on)} purchasePickerId={`stock-bring-in-buy-${entryId}`}
      voiceRecorder={{ state: voice.state, handlePress: voice.handlePress, hasPendingRecording: !!voice.pendingRecording }} />
  </div>;
}
