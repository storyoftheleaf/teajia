import React, { useState } from 'react';
import { Button } from '../shared/Button';
import { NoteThread, useThreadNotes, type NoteThreadVoiceRecorder } from '../shared/NoteThread';
import { RecordNoteButton } from '../shared/RecordNoteButton';
import { useStepParam } from '../../hooks/useStepParam';
import '../../styles/voice-notes.css';

/** How many notes the foot of the card shows before "Show all". */
export const SOURCE_NOTES_SHOWN = 3;

/**
 * Curate Source's notes, written high and read low (Adrian, 2026-12-04: "Recording
 * it can be higher. But displaying should definitely be lower."). This is the
 * writing half: the photo, Record a note beside it and Type, which opens the
 * thread's own writing box only when tapped. The notes themselves are read at
 * the foot of the card (SourceNoteList). The recording is Source's own recorder.
 */
export function SourceNotes({ compassEntryId, teaKey, photo, voiceRecorder, keepDraftRef }: {
  compassEntryId: string;
  teaKey?: string;
  photo: React.ReactNode;
  voiceRecorder?: NoteThreadVoiceRecorder;
  keepDraftRef?: React.MutableRefObject<(() => void) | null>;
}) {
  // Without Source's recorder the thread's own box (with its microphone) is the way in.
  const [typing, setTyping] = useState(!voiceRecorder); // history: not a step (opens the writing box in place)
  return (
    <div className="source-notes" data-testid="curate-source-notes">
      <div className="source-notes-top">
        <div className="shrink-0">{photo}</div>
        <div className="source-notes-row">
          {voiceRecorder && <RecordNoteButton wide state={voiceRecorder.state} onPress={voiceRecorder.handlePress} disabled={voiceRecorder.hasPendingRecording} />}
          {!typing && <Button variant="quiet" size="sm" type="button" className="tap-target source-notes-link" aria-label="Type a note" onClick={() => setTyping(true)}>Type</Button>}
        </div>
      </div>
      {typing && <NoteThread compassEntryId={compassEntryId} teaKey={teaKey} compact hideTastingArtifacts sans part="composer" hideMic={!!voiceRecorder} autoFocus={!!voiceRecorder} keepDraftRef={keepDraftRef} />}
    </div>
  );
}

/**
 * The reading half, at the very foot of Source's card: newest first, three
 * shown, then "Show all" opens the rest in place (a refinement in the address,
 * `?notes=all`). Each note is two small lines and an ellipsis, its time and
 * Voice or Typed above it; a tap opens it in full.
 */
export function SourceNoteList({ compassEntryId, teaKey }: { compassEntryId: string; teaKey?: string }) {
  const notes = useThreadNotes({ compassEntryId, teaKey, hideTastingArtifacts: true });
  const [shown, setShown] = useStepParam('notes');
  const all = shown === 'all';
  if (notes.length === 0) return null;
  const more = notes.length - SOURCE_NOTES_SHOWN;
  return (
    <section className="source-note-list" data-testid="curate-source-note-list" aria-label="Notes">
      <h3 className="source-note-list-name">Notes</h3>
      <NoteThread compassEntryId={compassEntryId} teaKey={teaKey} compact hideTastingArtifacts sans part="list"
        newestFirst brief limit={all ? undefined : SOURCE_NOTES_SHOWN} />
      {more > 0 && (
        <Button variant="quiet" size="sm" type="button" className="tap-target source-notes-link" aria-expanded={all}
          onClick={() => setShown(all ? null : 'all', { refine: true }) /* history: refine */}>
          {all ? 'Show fewer' : `Show all ${notes.length}`}
        </Button>
      )}
    </section>
  );
}
