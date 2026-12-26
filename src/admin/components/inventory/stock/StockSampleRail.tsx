import { Suspense, lazy, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLocation, useNavigate } from 'react-router-dom';
import { ChevronLeft, X } from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { refreshSamples } from '../sampleHoldings';
import { BottomSheet } from '../../../../components/shared/BottomSheet';
import { Button } from '../../../../components/shared/Button';
import { useAppStore } from '../../../../lib/store';
import { useTeaCompassStore } from '../../../../lib/teaCompassStore';
import { useAdminBack } from '../../../hooks/useAdminBack';
import { useAddressWithout, useStepParam, useLiveSearchParams } from '../../../../hooks/useStepParam';
import { hydrateCompassEntries } from '../../../../lib/teaCompassSync';

// Curate's own record of the tea, loaded only when a sample is opened, so the
// Stock list itself stays as light as it was.
// It wears today's Curate (Want / Reject, the card he picked), as /admin/compass does.
type RecordProps = { entryId: string; onClose: () => void; onOpenInventory: (productId: string) => void; onAcquire: (entryId: string) => void; onShare?: (entryId: string) => void };
const ShareSample = lazy(() => import('../../../../components/TeaCompass/CompassShareModal').then(m => ({ default: m.CompassShareModal })));
const CurateRecord = lazy(async () => {
  const [{ CompassEntryDetailPanel }, { CurateRedesignProvider, NEW_CURATE }] = await Promise.all([
    import('../../../../components/TeaCompass/CompassEntryDetailPanel'),
    import('../../../../components/curate/curateRedesign'),
  ]);
  return { default: (props: RecordProps) => <CurateRedesignProvider value={NEW_CURATE}><CompassEntryDetailPanel embedded {...props} /></CurateRedesignProvider> };
});

/** Curate's Share, over Stock (`?share=<sample>`, a step). On a phone the sample's sheet
 *  gives its place to it, since a sheet swallows taps outside itself; Back brings it again. */
function SampleShare() {
  const [id] = useStepParam('share');
  const close = useAdminBack(useAddressWithout('share'));
  const entry = useTeaCompassStore(state => id ? state.pendingEntries.find(item => item.id === id) ?? state.entries.find(item => item.id === id) : undefined);
  return entry ? createPortal(<Suspense fallback={null}>
    <ShareSample entryId={entry.id} entryName={entry.name} synced={entry.synced} onClose={close} />
  </Suspense>, document.body) : null;
}

/** Curate's record of a sample, fetched first when this device has not met it yet. */
function SampleRecord({ entryId, onClose, sheet = false }: { entryId: string; onClose: () => void; sheet?: boolean }) {
  const navigate = useNavigate();
  // What was changed in the record shows in the list once it is left.
  const queryClient = useQueryClient();
  useEffect(() => () => refreshSamples(queryClient), [entryId, queryClient]);
  const accountId = useAppStore(state => state.activeAccountId);
  const known = useTeaCompassStore(state => state.entries.some(entry => entry.id === entryId) || state.pendingEntries.some(entry => entry.id === entryId));
  const [, setParams] = useLiveSearchParams();
  // Order goes to On the way, with this tea already chosen: a step, so Back returns to the sample.
  const order = (id: string) => setParams(current => {
    const next = new URLSearchParams(current);
    ['panel', 'side', 'at', 'pack', 'step'].forEach(key => next.delete(key));
    next.set('view', 'way');
    // A piece is found on the Wares side only, a tea on the Tea side.
    if (useTeaCompassStore.getState().getEntry(id)?.category === 'teaware') next.set('shelf', 'wares');
    else next.delete('shelf');
    next.set('way', `next:${id}`);
    return next;
  });
  const [, setSharing] = useStepParam('share');
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (known) return;
    setFailed(false);
    hydrateCompassEntries(accountId ?? undefined)
      .then(() => { const state = useTeaCompassStore.getState(); if (!state.entries.some(entry => entry.id === entryId)) setFailed(true); })
      .catch(() => setFailed(true));
  }, [known, accountId, entryId]);
  const waiting = <p className="px-1 py-6 text-ui-13 text-tea-text-sec" role={failed ? 'alert' : 'status'}>{failed ? 'This sample could not be loaded. Close it and open it again.' : 'Opening the sample…'}</p>;
  return known ? <Suspense fallback={waiting}>
    <CurateRecord entryId={entryId} onClose={onClose} onAcquire={order} onShare={id => setSharing(id, sheet ? { drop: ['panel'] } : {})} onOpenInventory={productId => navigate(`/admin/stock?panel=${encodeURIComponent(productId)}`)} />
  </Suspense> : waiting;
}

/** A sample opened from Stock's Samples tab (Adrian, 2026-12-22: Samples stay
 *  in the same sheet, not a jump to another page). It takes the side bar's
 *  place like any tea, and shows Curate's own record of it, so tasting, steps,
 *  photos and voice notes work exactly as they do in Curate. */
export function StockSampleRail({ entryId, back, onClose }: { entryId: string; back: string; onClose: () => void }) {
  // Opened from the tea it became, it goes back to that tea.
  const backTo = (useLocation().state as { backTo?: string } | null)?.backTo;
  return <aside aria-label="Sample" data-testid="stock-sample-rail" className="stock-rooms-rail stock-tea-rail custom-scrollbar">
    <div className="stock-tea-rail-top">
      <Button variant="plain" type="button" className="tap-target inline-flex items-center gap-1 text-ui-13 text-tea-text-sec hover:text-tea-text" onClick={onClose}>
        <ChevronLeft size={14} aria-hidden="true" />{backTo ?? back}
      </Button>
      <Button variant="plain" type="button" className="tap-target ml-auto text-tea-text-sec hover:text-tea-text" aria-label="Close" onClick={onClose}><X size={16} aria-hidden="true" /></Button>
    </div>
    <SampleRecord entryId={entryId} onClose={onClose} />
    <SampleShare />
  </aside>;
}

/** The same record where there is no side bar (a phone, a narrow window): a
 *  sheet over Stock, so the list is still there when it closes. */
export function StockSampleSheet({ entryId, onClose }: { entryId: string | null; onClose: () => void }) {
  return <><BottomSheet open={!!entryId} onOpenChange={open => { if (!open) onClose(); }} title="Tea details" large full slim className="library-details-sheet">
    {entryId && <SampleRecord entryId={entryId} onClose={onClose} sheet />}
  </BottomSheet><SampleShare /></>;
}
