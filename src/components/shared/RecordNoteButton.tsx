import { Loader2, Mic, Square } from 'lucide-react';
import type { RecorderState } from '../../hooks/useVoiceRecorder';
import { Button } from './Button';
import '../../styles/voice-notes.css';

/**
 * The one "Record a note" control: one tap starts, the same tap stops, and the
 * words arrive through the recorder that owns it (useVoiceRecorder, which
 * sends the audio to /api/transcribe). It draws the recorder's state only; it
 * never records by itself. Used by Curate Source's notes and the Reject sheet.
 */
export function RecordNoteButton({ state, onPress, disabled = false, label = 'Record a note', wide = false }: {
  state: RecorderState;
  onPress: () => void;
  disabled?: boolean;
  label?: string;
  /** Take the row's free width, the words at the start. */
  wide?: boolean;
}) {
  const recording = state === 'recording';
  const writing = state === 'transcribing';
  return (
    <Button variant="secondary" type="button" className={`record-note-btn${wide ? ' is-wide' : ''}`}
      aria-pressed={recording} disabled={disabled || writing} onClick={onPress}
      aria-label={recording ? 'Stop recording' : writing ? 'Writing the words down' : label}
      icon={recording ? <Square size={14} fill="currentColor" strokeWidth={0} aria-hidden="true" />
        : writing ? <Loader2 size={18} className="animate-spin" aria-hidden="true" />
        : <Mic size={18} strokeWidth={1.6} aria-hidden="true" />}>
      {recording ? 'Stop recording' : writing ? 'Writing it down…' : label}
    </Button>
  );
}
