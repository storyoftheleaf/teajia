import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { BottomSheet, SheetOption } from '../shared/BottomSheet';
import { useCurateRedesign } from './curateRedesign';
import { VendorFaceSheet } from '../vendors/VendorFaceSheet';
import { useFaceVendors, type FaceVendor } from '../vendors/vendorFaces';
import type { SupplierList } from '../vendors/supplierKinds';
import { useTeaCompassStore } from '../../lib/teaCompassStore';

/** What the tea is when it comes in. "sample" opens Source's Sample record
 *  (a received sample, never weighed); "bought" opens its Buy record. */
/** Fair capture: one maker's card and bags at a time (`curate/fair/FairCapture.tsx`). */
export const FAIR_CAPTURE_PATH = '/admin/compass/fair';

export type BringInKind = 'noted' | 'sample' | 'bought';

const KINDS: { kind: BringInKind; label: string; hint: string }[] = [
  { kind: 'noted', label: 'Just noting it', hint: 'Not bought, no sample yet' },
  { kind: 'sample', label: 'A sample is here', hint: 'Taste it when you like; it never has to be weighed' },
  { kind: 'bought', label: 'Bought it', hint: 'Ordered, on the way or here; the amount and cost go with it' },
];

/** The one way in for a tea, a sample or a list (step 2 of the intake plan,
 *  Adrian 2026-11-27). Asks "Sample, or bought?" once, then how it comes in.
 *  Stock's Add tea opens this same sheet, so every tea starts in the Library. */
export const BringInSheet: React.FC<{
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onNewTea: (kind: BringInKind) => void;
  onNewTeaware: (kind: BringInKind) => void;
  onImport: () => void;
  /**
   * Whose tea, asked before a new tea or piece opens (Adrian, 2026-12-15: "when
   * I enter this, something pops up and I can pick the vendor"). He remembers a
   * seller by face or the Chinese name on their card, not by name, so the faces
   * come up first; the one he taps is given here, and becomes the new capture's
   * vendor. "Not sure yet" gives null. Without it the capture opens straight away.
   */
  onPickVendor?: (vendor: FaceVendor | null) => void;
  /** The vendor the last capture used, marked among the faces. */
  lastVendorName?: string;
  children?: React.ReactNode;
}> = ({ open, onOpenChange, onNewTea, onNewTeaware, onImport, onPickVendor, lastVendorName, children }) => {
  const [kind, setKind] = useState<BringInKind>('noted');
  const redesign = useCurateRedesign();
  const navigate = useNavigate();
  const close = () => onOpenChange(false);
  // The capture waiting on the faces: what to open once a vendor is chosen.
  const [waiting, setWaiting] = useState<(() => void) | null>(null);
  // A new tea shows the tea sellers, a new piece the teaware sellers.
  const [waitingList, setWaitingList] = useState<SupplierList>('tea');
  const curateEntries = useTeaCompassStore(s => s.entries);
  const faces = useFaceVendors({ enabled: !!onPickVendor && !!waiting, list: waitingList, keep: lastVendorName, entries: curateEntries });
  const begin = (open: () => void, list: SupplierList) => {
    close();
    setWaitingList(list);
    if (onPickVendor) setWaiting(() => open); else open();
  };
  const settle = (vendor: FaceVendor | null) => {
    const open = waiting;
    setWaiting(null);
    if (!open) return;
    onPickVendor?.(vendor);
    open();
  };
  return (
    <>
    <BottomSheet open={open} onOpenChange={onOpenChange} title="Bring in" description="A tea, a sample or a list" large>
      <p className="px-3 pt-1 text-ui-11 uppercase tracking-[0.08em] text-tea-text-sec" id="bring-in-kind">Sample, or bought?</p>
      <div role="group" aria-labelledby="bring-in-kind" data-testid="bring-in-kind">
        {KINDS.map(option => (
          <SheetOption key={option.kind} label={option.label} hint={option.hint} selected={kind === option.kind} onSelect={() => setKind(option.kind)} />
        ))}
      </div>
      <p className="px-3 pt-3 text-ui-11 uppercase tracking-[0.08em] text-tea-text-sec">How it comes in</p>
      <SheetOption label="New tea" hint="Whose it is, then a name, talking, or a photo of the package" onSelect={() => { const k = kind; begin(() => onNewTea(k), 'tea'); }} />
      <SheetOption label="New teaware" hint="Whose it is, then the piece and its provenance" onSelect={() => { const k = kind; begin(() => onNewTeaware(k), 'teaware'); }} />
      <SheetOption label="Several teas at once" hint="Talk them through, or paste a list; each one waits for you to confirm" onSelect={() => { close(); onImport(); }} />
      {/* The redesign's question 8: "Several teas at once" opens the same panel. */}
      {!redesign?.oneDoor && <SheetOption label="Import files" hint="A WeChat list, an invoice, a sheet or photos" onSelect={() => { close(); onImport(); }} />}
      <SheetOption label="At a fair" hint="Card, then one tap a bag; read, translated and filed as samples" onSelect={() => { close(); navigate(FAIR_CAPTURE_PATH); }} />
      {children}
    </BottomSheet>
    {onPickVendor && (
      <VendorFaceSheet
        open={!!waiting}
        onClose={() => setWaiting(null)}
        title="Whose tea is it?"
        vendors={faces.vendors}
        loading={faces.isLoading}
        selectedName={lastVendorName}
        onPick={vendor => settle(vendor)}
        skip={{ label: 'Not sure yet', onSkip: () => settle(null) }}
      />
    )}
    </>
  );
};

/** Opens the answer to "Sample, or bought?" on the new capture once Source has
 *  drawn it: Sample opens the received-sample record, Bought the Buy record. */
export function usePendingCaptureAction(
  pending: React.MutableRefObject<BringInKind | null>,
  // Source draws a phone and a laptop form (one hidden); each opens its own.
  actions: React.MutableRefObject<{ openSample: () => void; toggleBuy: () => void } | null>[],
  sourcingEntryId: string | null,
) {
  const refs = useRef(actions);
  refs.current = actions;
  useEffect(() => {
    const kind = pending.current;
    if (!kind || !sourcingEntryId) return;
    if (kind === 'noted') { pending.current = null; return; }
    // Each form fills its ref as it draws (a new object each render), so try
    // each ref once, for a few frames.
    const opened = new Set<unknown>();
    let frame = 0;
    let tries = 0;
    const step = () => {
      for (const ref of refs.current) {
        const a = ref.current;
        if (!a || opened.has(ref)) continue;
        opened.add(ref);
        pending.current = null;
        if (kind === 'sample') a.openSample(); else a.toggleBuy();
      }
      if (opened.size < refs.current.length && ++tries < 30) frame = window.requestAnimationFrame(step);
    };
    frame = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(frame);
  }, [pending, sourcingEntryId]);
}
