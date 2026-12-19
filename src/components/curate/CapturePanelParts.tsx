// The redesign's Source panel pieces (todo/ux-upgrade/curate-redesign.md,
// Source rows 7 to 9), each a small part CaptureCard draws when the redesign
// is on, so a different look is a swap of one part.
import '../../styles/manage-rooms.css';
import React, { useRef, useState } from 'react';
import { Button } from '../shared/Button';
import { DecisionPair, pairAnswerOf, pairPatch, rejectReasonNotes } from './DecisionControl';
import { RejectReasonSheet } from './RejectReasonSheet';
import { SampleChoice } from './SampleChoice';
import { useCurateRedesign, type CurateRedesign } from './curateRedesign';
import { useAutosaveOnLeave } from './useAutosaveOnLeave';
import type { TeaCompassEntry } from '../TeaCompass/types';

/** Whether CaptureCard draws the panel (the redesign on, in the flow layout), and the note Save keeps.
 *  The panel saves its tea as the person leaves it (useAutosaveOnLeave); Save stays for anyone who taps it. */
export function useCapturePanel(flowLayout: boolean, entryId: string) {
  const redesign = useCurateRedesign();
  const keepNoteRef = useRef<(() => void) | null>(null);
  const panelOn = !!redesign && flowLayout;
  useAutosaveOnLeave(entryId, panelOn, () => keepNoteRef.current?.());
  return { redesign, panelOn, keepNoteRef };
}

/** Row 7: the pair, full width. Reject is one tap; the reason is optional after. */
export function CapturePanelDecision({ entry, redesign, update }: {
  entry: TeaCompassEntry;
  redesign: CurateRedesign;
  update: (patch: Partial<TeaCompassEntry>) => void;
}) {
  const [reasonOpen, setReasonOpen] = useState(false);
  return (
    <>
      <DecisionPair full look={redesign.pairLook} value={pairAnswerOf(entry)} label="Want or reject this tea" testId="curate-decision-pair"
        onAddReason={() => setReasonOpen(true)}
        onChange={next => { if (next === 'reject' && !redesign.rejectAtOnce) { setReasonOpen(true); return; } update(pairPatch(entry, next)); }} />
      <RejectReasonSheet open={reasonOpen} onOpenChange={setReasonOpen} submitLabel={redesign.rejectAtOnce ? 'Save reason' : 'Reject'}
        onSubmit={reason => {
          update({ ...(redesign.rejectAtOnce ? {} : { decision: 'passed_on' }), ...(reason.trim() ? { notes: rejectReasonNotes(entry.notes, reason) } : {}) });
          setReasonOpen(false);
        }} />
    </>
  );
}

function PanelButton({ children, onClick, ...extra }: { children: React.ReactNode; onClick: () => void } & Record<string, unknown>) {
  return (
    <button type="button" onClick={onClick} className="curate-action curate-compact-target w-full min-w-0" data-curate-action {...extra}>
      <span className="curate-compact-chrome w-full border border-tea-border bg-tea-surface text-tea-text-sec hover:text-tea-text" data-curate-compact-chrome>{children}</span>
    </button>
  );
}

/** Row 8: Taste, Sample and Order as three equal buttons (teaware: Order only). */
export function CapturePanelActions({ withTaste, tasted, quality, buyOpen, pickerId, onTaste, onSample, onOrder }: {
  withTaste: boolean;
  tasted: boolean;
  quality?: number | null;
  /** Which purchase picker is open, if any ('sample' or an order). */
  buyOpen: string | null;
  pickerId: string;
  onTaste: () => void;
  onSample: () => void;
  onOrder: () => void;
}) {
  const tasteLabel = tasted && quality != null ? `Tasting ${quality}/10` : tasted ? 'Tasted' : 'Taste';
  const sampleOpen = buyOpen === 'sample';
  const orderOpen = buyOpen != null && buyOpen !== 'sample';
  return (
    <div className={`grid gap-2 ${withTaste ? 'grid-cols-3' : 'grid-cols-1'}`} data-testid="capture-action-footer">
      {withTaste && <PanelButton onClick={onTaste} data-testid="curate-taste-button" aria-label={tasted ? 'Edit tasting' : 'Taste'}>{tasteLabel}</PanelButton>}
      {withTaste && <PanelButton onClick={onSample} aria-expanded={sampleOpen} aria-controls={pickerId} aria-label="Sample">Sample</PanelButton>}
      <PanelButton onClick={onOrder} aria-expanded={orderOpen} aria-controls={pickerId} aria-label="Draft supplier order">Order</PanelButton>
    </div>
  );
}

/** Row 9's right: Save, which keeps any note still typed. */
export function CapturePanelSave({ error, busy, disabled, teaware, onSave }: {
  error?: string;
  busy: boolean;
  disabled: boolean;
  teaware: boolean;
  onSave: () => void;
}) {
  return (
    <div className="flex shrink-0 flex-col items-end gap-1">
      {error && <p role="alert" className="curate-support">{error}</p>}
      <Button variant="primary" type="button" onClick={onSave} disabled={disabled || busy}
        aria-label={teaware ? 'Save teaware' : 'Save tea'} data-testid="capture-panel-save">{busy ? 'Saving…' : 'Save'}</Button>
    </div>
  );
}

/** The Sample panel: "Ask for one" or "It is here"; weighing is optional after. */
export function CapturePanelSample({ entry, grams, onGrams, onItIsHere }: {
  entry: TeaCompassEntry;
  grams: number;
  onGrams: (grams: number) => void;
  onItIsHere: () => void;
}) {
  return (
    <SampleChoice item={{ id: entry.id, name: entry.name, chineseName: entry.chineseName, type: entry.type, vendorName: entry.vendorName, compassEntryId: entry.id }}
      inHand={entry.sampleState === 'received' || entry.sampleState === 'tasted'}
      onItIsHere={onItIsHere}
      weigh={<label className="curate-support flex flex-wrap items-center gap-2 text-tea-text-sec">
        <span>Weighed it? (optional)</span>
        <input type="number" aria-label="Received quantity" min="0" step="any" value={Number.isFinite(grams) && grams > 0 ? grams : ''}
          onChange={event => onGrams(event.currentTarget.valueAsNumber)} className="curate-field min-h-tap w-24 px-2" />
        <span>g</span>
      </label>} />
  );
}
