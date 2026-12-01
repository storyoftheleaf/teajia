import { useState } from 'react';
import { BottomSheet } from '../shared/BottomSheet';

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
  const [reason, setReason] = useState('');
  return (
    <BottomSheet open={open} onOpenChange={onOpenChange} title="Reject tea" description="Keep this tea in Rejected, where you can find and restore it.">
      <label className="block text-ui-13 text-tea-text">Reason (optional)
        <textarea className="w-full rounded border border-tea-border bg-tea-surface text-tea-text p-3" rows={3} value={reason} onChange={event => setReason(event.target.value)} />
      </label>
      {error && <p role="alert" className="text-ui-12 text-tea-text-sec">{error}</p>}
      <button type="button" className="tap-target library-tea-primary text-ui-13" disabled={busy} onClick={() => onSubmit(reason)}>{busy ? 'Saving…' : submitLabel}</button>
    </BottomSheet>
  );
}
