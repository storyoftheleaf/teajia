import { useEffect, useState } from 'react';
import { BottomSheet } from '../shared/BottomSheet';
import { REJECT_REASON_GROUPS, RejectReasonLook, rejectLookFromAddress } from './RejectReasonLooks';

/** The reasons a tea is turned down most, one tap each (Adrian, 2026-12-02:
 *  "a few preset button options and room for notes if needed"). */
export const REJECT_REASONS = ['Too expensive', 'Not to my taste', 'Quality not there', 'Have one like it', 'Cannot get enough'] as const;

/** The words saved to the notes: the tapped reasons, then the typed note. */
export function rejectReasonText(picked: readonly string[], note: string): string {
  const every = [...new Set<string>([...REJECT_REASONS, ...REJECT_REASON_GROUPS.flatMap(group => group.reasons.map(reason => reason.word))])];
  const chosen = every.filter(reason => picked.includes(reason)).join(', ');
  const typed = note.trim();
  return chosen && typed ? `${chosen}. ${typed}` : chosen || typed;
}

/** Today's "Reject tea" sheet, the one place a reason is written: the Library
 *  card opens it before rejecting; the redesign's pair opens it from "Add a
 *  reason" after a Reject that already happened. */
export function RejectReasonSheet({ open, onOpenChange, onSubmit, submitLabel = 'Reject', busy = false, error = '' }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (reason: string) => void;
  submitLabel?: string;
  busy?: boolean;
  error?: string;
}) {
  const [picked, setPicked] = useState<string[]>([]);
  const [reason, setReason] = useState('');
  // Each opening starts clear, so one tea's reason never carries to the next.
  useEffect(() => { if (open) { setPicked([]); setReason(''); } }, [open]);
  const toggle = (word: string) => setPicked(now => now.includes(word) ? now.filter(item => item !== word) : [...now, word]);
  // Design pass: ?rejectLook=1, 2 or 3 shows a proposed sheet while developing.
  const look = rejectLookFromAddress();
  return (
    <BottomSheet open={open} onOpenChange={onOpenChange} title="Reject tea" description="Keep this tea in Rejected, where you can find and restore it.">
      {look ? <RejectReasonLook look={look} picked={picked} onToggle={toggle} /> : <div className="flex flex-wrap gap-2 pb-3" role="group" aria-label="Reasons">
        {REJECT_REASONS.map(word => (
          <button key={word} type="button" aria-pressed={picked.includes(word)} onClick={() => toggle(word)}
            className={`tap-target ${picked.includes(word) ? 'pill-active' : 'pill'}`}>{word}</button>
        ))}
      </div>}
      <label className="block text-ui-13 text-tea-text">Note (optional)
        <textarea className="w-full rounded border border-tea-border bg-tea-surface text-tea-text p-3" rows={2} value={reason} onChange={event => setReason(event.target.value)} />
      </label>
      {error && <p role="alert" className="text-ui-12 text-tea-text-sec">{error}</p>}
      <div className="flex justify-end pt-3">
        <button type="button" className="tap-target library-tea-primary text-ui-13" disabled={busy} onClick={() => onSubmit(rejectReasonText(picked, reason))}>{busy ? 'Saving…' : submitLabel}</button>
      </div>
    </BottomSheet>
  );
}
