import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useLocation, useNavigate } from 'react-router-dom';
import { X } from 'lucide-react';
import { useSampleCartStore } from '../../samples/sampleCartStore';
import SampleSetCreator from '../../samples/SampleSetCreator';
import { SampleCartPanel } from '../samples/SampleCartPanel';
import { useSampleStore } from '../../samples/sampleStore';
import { useCurateRedesign } from '../curate/curateRedesign';
import { useStepParam } from '../../hooks/useStepParam';
import { useAdminBack } from '../../admin/hooks/useAdminBack';

/** The address without some keys: where a step's Back lands when it was opened directly. */
function addressWithout(pathname: string, search: string, keys: string[]): string {
  const query = new URLSearchParams(search);
  keys.forEach(key => query.delete(key));
  const rest = query.toString();
  return rest ? `${pathname}?${rest}` : pathname;
}

interface SampleOrderActionProps {
  open: boolean;
  managing: boolean;
  initialSetId?: string;
  onOpenChange: (open: boolean) => void;
  onRequestCloseRoute?: () => void;
  onManagingChange: (managing: boolean) => void;
  onCaptureTea: () => void;
  onBrowseLibrary: () => void;
}

export const SampleOrderAction: React.FC<SampleOrderActionProps> = ({
  open, managing, initialSetId, onOpenChange, onRequestCloseRoute, onManagingChange, onCaptureTea, onBrowseLibrary,
}) => {
  const count = useSampleCartStore((state) => state.items.length);
  // The redesign (Q8): one sheet, the Sample list on top and the batches under
  // it, opened from the pill, which shows while either has something in it.
  const oneSheet = useCurateRedesign()?.oneDoor ?? false;
  const batchCount = useSampleStore((state) => state.sampleSets.filter(set => !set.archived).length);
  const location = useLocation();
  const navigate = useNavigate();
  const [samplesParam, setSamplesParam] = useStepParam('samples');
  const [batchParam, setBatchParam] = useStepParam('batch');
  const leaveSheet = useAdminBack(addressWithout(location.pathname, location.search, ['samples', 'batch']));
  const leaveBatch = useAdminBack(addressWithout(location.pathname, location.search, ['batch']));
  const sheetOpen = oneSheet ? open || samplesParam === '1' : open;
  // The batch on show: one opened from the list (`&batch=`), or one a link
  // named (a card's batch link, Stock's new batch: `sampleOrder=manage&set=`).
  const openBatch = batchParam || (managing ? initialSetId : undefined);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const hasFocusedOpenRef = useRef(false);
  const [nestedOverlayOpen, setNestedOverlayOpen] = React.useState(false);

  const close = () => {
    // Closing leaves the whole sheet: from the list it is a step back; from a
    // batch opened in it, the address without the sheet (Back opens it again).
    if (oneSheet && samplesParam === '1') {
      if (batchParam) navigate(addressWithout(location.pathname, location.search, ['samples', 'batch']));
      else leaveSheet();
    }
    onOpenChange(false);
    onManagingChange(false);
    onRequestCloseRoute?.();
    window.requestAnimationFrame(() => triggerRef.current?.focus());
  };

  useEffect(() => {
    if (!sheetOpen) {
      hasFocusedOpenRef.current = false;
      return;
    }
    if (!hasFocusedOpenRef.current) {
      closeRef.current?.focus();
      hasFocusedOpenRef.current = true;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (nestedOverlayOpen) return;
      if (event.key === 'Escape') close();
      if (event.key !== 'Tab') return;
      const focusable = Array.from(dialogRef.current?.querySelectorAll<HTMLElement>(
        'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [href], [tabindex]:not([tabindex="-1"])',
      ) ?? []).filter((element) => element.offsetParent !== null);
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [sheetOpen, nestedOverlayOpen]);

  return (
    <>
      {/* Not a screen tab any more (Adrian, 2026-11-29): the pick list shows
          as a small pill only while it has teas in it. Sample batches stay
          reachable from Manage, a card's batch link and the Library's View
          sheet, all of which open this workspace from the address. */}
      {(count > 0 || (oneSheet && batchCount > 0)) && (
        <button
          ref={triggerRef}
          type="button"
          onClick={() => (oneSheet ? setSamplesParam('1') : onOpenChange(true))}
          aria-label={`Sample list (${count})`}
          className="curate-samples-pill tap-target ml-1 inline-flex min-h-8 shrink-0 items-center gap-1 self-center whitespace-nowrap rounded-full bg-tea-accent-sub px-3 text-ui-12 text-tea-text transition-colors hover:text-tea-gold"
        >
          <span>Samples</span>
          <span className="tabular-nums">{count}</span>
        </button>
      )}

      {sheetOpen && createPortal((
        <div ref={dialogRef} className="fixed inset-0 z-modal flex bg-tea-bg" role="dialog" aria-modal="true" aria-label="Samples workspace">
          <div className="flex min-w-0 flex-1 flex-col">
            <div className="flex min-h-14 shrink-0 items-center gap-3 border-b border-tea-border px-4">
              <button
                ref={closeRef}
                type="button"
                onClick={close}
                aria-label="Close Samples workspace"
                className="tap-target inline-flex h-8 w-8 items-center justify-center rounded-md text-tea-text-sec transition-colors hover:bg-tea-accent-sub hover:text-tea-text"
              >
                <X size={17} />
              </button>
              <h2 className="font-display text-ui-16 text-tea-text">{oneSheet ? 'Samples' : managing ? 'Sample batches' : 'Sample list'}</h2>
              <div className="flex-1" />
              {!oneSheet && <button
                type="button"
                onClick={() => onManagingChange(!managing)}
                className="tap-target min-h-tap rounded-md px-3 text-ui-12 text-tea-gold transition-colors hover:bg-tea-accent-sub"
              >
                {managing ? 'Back to Sample list' : 'View Sample batches'}
              </button>}
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto pb-nav">
              {oneSheet ? (
                openBatch ? (
                  <SampleSetCreator key={openBatch} initialSetId={openBatch} onNestedOverlayChange={setNestedOverlayOpen}
                    onBackToList={batchParam ? leaveBatch : () => onManagingChange(false)} />
                ) : (
                  <>
                    {/* A plain box, so the list takes its own height and the batches follow it. */}
                    <div><SampleCartPanel onCaptureTea={onCaptureTea} onBrowseLibrary={onBrowseLibrary} /></div>
                    <div className="mx-4 border-t border-tea-border" data-testid="samples-sheet-batches">
                      <SampleSetCreator embeddedMode="list" initialSetId={initialSetId} onNestedOverlayChange={setNestedOverlayOpen} onOpenBatch={id => setBatchParam(id)} />
                    </div>
                  </>
                )
              ) : managing ? <SampleSetCreator key={initialSetId ?? 'sample-sets'} initialSetId={initialSetId} onNestedOverlayChange={setNestedOverlayOpen} /> : <SampleCartPanel onCaptureTea={onCaptureTea} onBrowseLibrary={onBrowseLibrary} />}
            </div>
          </div>
        </div>
      ), document.body)}
    </>
  );
};
