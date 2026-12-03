import React, { useState } from 'react';
import { Button } from '../shared/Button';
import { NoteThread, latestNote, useThreadNotes, type NoteThreadVoiceRecorder } from '../shared/NoteThread';
import { RecordNoteButton } from '../shared/RecordNoteButton';
import '../../styles/voice-notes.css';

/** "Today 14:12", "Yesterday 9:05", or "1 Dec 16:40". */
export function noteWhen(createdAt: string, now = new Date()): string {
  const at = new Date(createdAt);
  if (Number.isNaN(at.getTime())) return '';
  const time = at.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', hour12: false });
  const days = Math.round((new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
    - new Date(at.getFullYear(), at.getMonth(), at.getDate()).getTime()) / 86_400_000);
  const day = days === 0 ? 'Today' : days === 1 ? 'Yesterday'
    : at.toLocaleDateString(undefined, { day: 'numeric', month: 'short', ...(at.getFullYear() === now.getFullYear() ? {} : { year: 'numeric' }) });
  return `${day} ${time}`;
}

/**
 * Curate Source's one place for notes (Adrian picked "the words beside the
 * photo", 2026-12-03): the newest note's words sit beside the photo, Record a
 * note under them, then "N earlier" (the rest of the thread) and "Type", which
 * opens the thread's own writing box only when tapped. The notes are the
 * shared NoteThread's; the recording is Source's own recorder.
 */
export function SourceNotes({ compassEntryId, teaKey, photo, voiceRecorder, keepDraftRef }: {
  compassEntryId: string;
  teaKey?: string;
  photo: React.ReactNode;
  voiceRecorder?: NoteThreadVoiceRecorder;
  keepDraftRef?: React.MutableRefObject<(() => void) | null>;
}) {
  const notes = useThreadNotes({ compassEntryId, teaKey, hideTastingArtifacts: true });
  const latest = latestNote(notes);
  const earlier = notes.length - (latest ? 1 : 0);
  const [showEarlier, setShowEarlier] = useState(false);
  // Without Source's recorder the thread's own box (with its microphone) is the way in.
  const [typing, setTyping] = useState(!voiceRecorder);
  const thread = { compassEntryId, teaKey, compact: true, hideTastingArtifacts: true, sans: true } as const;
  return (
    <div className="source-notes" data-testid="curate-source-notes">
      <div className="source-notes-top">
        <div className="shrink-0">{photo}</div>
        {latest && (
          <div className="source-notes-latest">
            <span className="source-notes-meta">{[noteWhen(latest.createdAt), latest.sourceType === 'voice' ? 'Voice' : 'Typed'].filter(Boolean).join(' · ')}</span>
            <p className="source-notes-words">{latest.text}</p>
          </div>
        )}
      </div>
      {showEarlier && earlier > 0 && <div className="source-notes-earlier"><NoteThread {...thread} part="list" skipLatest /></div>}
      <div className="source-notes-row">
        {voiceRecorder && <RecordNoteButton wide state={voiceRecorder.state} onPress={voiceRecorder.handlePress} disabled={voiceRecorder.hasPendingRecording} />}
        {earlier > 0 && (
          <Button variant="quiet" size="sm" type="button" className="tap-target" aria-expanded={showEarlier} onClick={() => setShowEarlier(open => !open)}>
            {showEarlier ? 'Fewer' : `${earlier} earlier`}
          </Button>
        )}
        {!typing && <Button variant="quiet" size="sm" type="button" className="tap-target" aria-label="Type a note" onClick={() => setTyping(true)}>Type</Button>}
      </div>
      {typing && <NoteThread {...thread} part="composer" hideMic={!!voiceRecorder} autoFocus={!!voiceRecorder} keepDraftRef={keepDraftRef} />}
    </div>
  );
}
