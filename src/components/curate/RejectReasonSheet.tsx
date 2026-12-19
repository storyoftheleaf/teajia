import '../../styles/manage-rooms.css';
import { useEffect, useState } from 'react';
import { BottomSheet } from '../shared/BottomSheet';
import { Button } from '../shared/Button';
import { RecordNoteButton } from '../shared/RecordNoteButton';
import { useVoiceRecorder } from '../../hooks/useVoiceRecorder';
import { useAppStore } from '../../lib/store';
import '../../styles/voice-notes.css';

/** The reasons a tea is turned down most, one tap each (Adrian, 2026-12-02:
 *  "a few preset button options and room for notes if needed"), in two groups:
 *  what was in the cup and what the deal was (Adrian picked the boxed cells,
 *  2026-12-03). */
export const REJECT_REASON_GROUPS = [
  { name: 'The cup', reasons: ['Not to my taste', 'Not clean', 'Not the feeling', 'Quality not there'] },
  { name: 'The deal', reasons: ['Too expensive', 'Cannot get enough', 'Have one like it'] },
] as const;

export const REJECT_REASONS: readonly string[] = REJECT_REASON_GROUPS.flatMap(group => group.reasons);

/** The words saved to the notes: the tapped reasons, then the spoken or typed note. */
export function rejectReasonText(picked: readonly string[], note: string): string {
  const chosen = REJECT_REASONS.filter(reason => picked.includes(reason)).join(', ');
  const typed = note.trim();
  return chosen && typed ? `${chosen}. ${typed}` : chosen || typed;
}

/** The note under the reasons: Record first; "Type" opens a small field. The
 *  spoken words land in that same field, so they can be read and corrected. */
function ReasonNote({ note, setNote }: { note: string; setNote: (next: (now: string) => string) => void }) {
  const userId = useAppStore(state => state.activeUserId) ?? 'guest';
  const accountId = useAppStore(state => state.activeAccountId) ?? 'guest';
  const context = `reject-reason:${userId}:${accountId}`;
  const [typing, setTyping] = useState(false);
  const voice = useVoiceRecorder((text, capturedContext) => {
    if (capturedContext !== context) return false;
    const words = text.trim();
    if (words) setNote(now => now.trim() ? `${now.trim()} ${words}` : words);
    return true;
  }, context, userId);
  const showField = typing || note.trim().length > 0;
  return (
    <div className="reject-note">
      <div className="reject-note-row">
        <RecordNoteButton wide state={voice.state} onPress={voice.handlePress} disabled={!!voice.pendingRecording} />
        {!showField && <Button variant="quiet" size="sm" type="button" className="tap-target" aria-label="Type a note" onClick={() => setTyping(true)}>Type</Button>}
      </div>
      {voice.pendingRecording && <Button variant="quiet" size="sm" type="button" className="tap-target" onClick={() => void voice.retryPending()}>Try the words again</Button>}
      {voice.errorMessage && <p role="alert" className="text-ui-12 text-tea-text-sec">{voice.errorMessage}</p>}
      {showField && (
        <textarea className="reject-note-field" aria-label="Note" rows={2} autoFocus={typing && !note} placeholder="A word on why"
          value={note} onChange={event => { const next = event.target.value; setNote(() => next); }} />
      )}
    </div>
  );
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
  return (
    <BottomSheet open={open} onOpenChange={onOpenChange} title="Reject tea" description="It stays in Rejected, to restore any time.">
      <div className="reject-cells">
        {REJECT_REASON_GROUPS.map(group => (
          <div key={group.name} className="reject-cells-group" role="group" aria-label={group.name}>
            <p className="reject-cells-name">{group.name}</p>
            <div className="reject-cells-grid">
              {group.reasons.map(word => (
                <Button key={word} variant="plain" type="button" className="reject-cell" aria-pressed={picked.includes(word)} onClick={() => toggle(word)}>{word}</Button>
              ))}
            </div>
          </div>
        ))}
      </div>
      {open && <ReasonNote note={reason} setNote={setReason} />}
      {error && <p role="alert" className="text-ui-12 text-tea-text-sec">{error}</p>}
      <div className="flex justify-end pt-3">
        <button type="button" className="tap-target library-tea-primary text-ui-13" disabled={busy} onClick={() => onSubmit(rejectReasonText(picked, reason))}>{busy ? 'Saving…' : submitLabel}</button>
      </div>
    </BottomSheet>
  );
}
