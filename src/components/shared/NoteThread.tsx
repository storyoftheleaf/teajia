/**
 * NoteThread, unified note thread component.
 *
 * Renders anywhere a tea appears: compass capture, compass ledger,
 * product page, tasting journal. Always shows the same thread.
 *
 * Layout:
 *   Input row (always at top)
 *   ↓
 *   Thread (chronological, oldest at top)
 *     • Manual / voice notes, editable if you authored them
 *     • Tasting artifacts, read-only summary cards
 *     • Attribution shown only when >1 unique author
 */

import React, { useCallback, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Mic, Square, Loader2, X, Plus, Leaf, Sparkles, BookOpen } from 'lucide-react';
import { useNotesStore } from '../../lib/notesStore';
import { syncNotes } from '../../lib/notesSync';
import { useAppStore } from '../../lib/store';
import type { Note, NoteVisibility } from '../../lib/notesStore';
import type { TastingData, CustomerTasting } from '../../types';
import { tastingWithoutScores } from '../../lib/tastingScores';
import type { RecorderState } from '../../hooks/useVoiceRecorder';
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

// ── Audio recording helpers ──────────────────────────────────────────────────

function getSupportedMimeType(): string {
  if (typeof MediaRecorder === 'undefined') return 'audio/mp4';
  if (MediaRecorder.isTypeSupported('audio/webm;codecs=opus')) return 'audio/webm;codecs=opus';
  if (MediaRecorder.isTypeSupported('audio/webm')) return 'audio/webm';
  if (MediaRecorder.isTypeSupported('audio/mp4')) return 'audio/mp4';
  return 'audio/mp4';
}

// ── Tasting artifact renderer ────────────────────────────────────────────────

const ARTIFACT_DOT: Record<string, string> = {
  body: '#a08060',
  flavor: '#9a7a6a',
  finish: '#8a8a72',
  feeling: '#7a9a80',
};

const TastingArtifact: React.FC<{ snapshot: TastingData }> = ({ snapshot }) => {
  const groups = [
    { cat: 'body',    color: ARTIFACT_DOT.body,    terms: snapshot.body ?? [] },
    { cat: 'flavor',  color: ARTIFACT_DOT.flavor,  terms: snapshot.flavor ?? [] },
    { cat: 'finish',  color: ARTIFACT_DOT.finish,  terms: snapshot.finish ?? [] },
    { cat: 'feeling', color: ARTIFACT_DOT.feeling, terms: snapshot.feeling ?? [] },
  ];
  const allTerms = groups.flatMap(g => g.terms.map(t => ({ t, color: g.color })));
  const visible = allTerms.slice(0, 7);
  const overflow = allTerms.length - visible.length;

  return (
    <div className="flex flex-col gap-2">
      {snapshot.quality != null && (
        <div className="flex items-center gap-2">
          <div className="flex-1 h-[2px] rounded-full overflow-hidden bg-tea-elevated">
            <div
              className="h-full rounded-full"
              // The second copy of the tasting journal's quality bar, carrying
              // the same two raw golds (`#d4ac6666`, `#b8924e`) that neither
              // theme declares, so it has always painted a brighter gold than
              // the palette allows. Real tokens, same intent.
              style={{ width: `${snapshot.quality * 10}%`, background: 'linear-gradient(90deg, rgb(var(--tea-gold-lt-rgb) / 0.5), var(--tea-gold))' }}
            />
          </div>
          <span className="text-ui-12 font-semibold tabular-nums text-tea-gold shrink-0" style={{ fontFamily: 'var(--font-mono)' }}>
            {snapshot.quality}<span className="text-tea-text-dim font-normal text-ui-10">/10</span>
          </span>
        </div>
      )}
      {visible.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {visible.map(({ t, color }) => (
            <span key={t} className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-ui-11 text-tea-text-sec bg-tea-bg border border-tea-border">
              <span className="shrink-0 rounded-full" style={{ width: 5, height: 5, background: color, display: 'inline-block', opacity: 0.85 }} />
              {t}
            </span>
          ))}
          {overflow > 0 && (
            <span className="self-center text-ui-10 text-tea-text-dim">+{overflow}</span>
          )}
        </div>
      )}
      {snapshot.huiGan && (
        <span className="inline-flex items-center gap-1 text-ui-11 font-medium text-tea-gold/80">
          <Sparkles size={9} />
          回甘
        </span>
      )}
      {snapshot.cleanliness && (
        <span className="text-ui-10 text-tea-text-dim capitalize">{snapshot.cleanliness}</span>
      )}
    </div>
  );
};

// ── Individual note card ─────────────────────────────────────────────────────

const NoteCard: React.FC<{
  note: Note;
  showAuthor: boolean;
  currentAuthorId: string;
  noteFont: string;
  /** Two lines and an ellipsis under a small "when · Voice" line; a tap opens it in full. */
  brief?: boolean;
}> = ({ note, showAuthor, currentAuthorId, noteFont, brief = false }) => {
  const { updateNote, removeNote } = useNotesStore();
  const { addTasting } = useAppStore();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(note.text);
  const [converted, setConverted] = useState(false);
  const [open, setOpen] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const isOwn = note.authorId === currentAuthorId;
  const isTasting = note.sourceType === 'tasting';
  // Feature 6: show convert button when note is anchored to a tea or compass entry
  const canConvertToJournal = !isTasting && (!!note.teaKey || !!note.compassEntryId) && !converted;

  const handleConvertToJournal = () => {
    const productId = note.teaKey || note.compassEntryId;
    if (!productId) return;
    const id = crypto.randomUUID();
    const entry: CustomerTasting = {
      id,
      productId,
      productName: note.teaKey || 'Tea note',
      productType: '',
      note: {
        tasting: { notes: [note.text] },
        personalNote: note.text,
        updatedAt: note.createdAt,
      },
      tastings: [{
        id,
        createdAt: note.createdAt,
        tasting: { notes: [note.text] },
        sourceType: note.compassEntryId ? 'compass' : 'product',
      }],
      compassEntryId: note.compassEntryId,
      synced: false,
      createdAt: note.createdAt,
    };
    addTasting(entry);
    setConverted(true);
  };

  const commitEdit = useCallback(() => {
    const trimmed = draft.trim();
    if (trimmed && trimmed !== note.text) {
      updateNote(note.id, trimmed);
      syncNotes().catch(() => {});
    } else {
      setDraft(note.text); // revert
    }
    setEditing(false);
  }, [draft, note.id, note.text, updateNote]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); commitEdit(); }
    if (e.key === 'Escape') { setDraft(note.text); setEditing(false); }
  };

  const handleRemove = () => {
    removeNote(note.id);
    syncNotes().catch(() => {});
  };

  const startEdit = () => {
    if (isTasting || !isOwn) return;
    setEditing(true);
    setTimeout(() => textareaRef.current?.focus(), 0);
  };

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: -4 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, x: 10, scale: 0.97 }}
      transition={{ duration: 0.18 }}
      className={`group flex gap-2 ${isTasting ? '' : 'items-start'}`}
    >
      {/* Left accent */}
      <div className={`shrink-0 w-0.5 self-stretch rounded-full mt-1 ${
        isTasting ? 'bg-tea-gold/30' : 'bg-tea-border'
      }`} />

      <div className="flex-1 min-w-0">
        {/* Author + timestamp, only when multiple authors */}
        {showAuthor && (
          <div className="flex items-center gap-1.5 mb-1">
            <span className="text-ui-10 font-medium text-tea-text-dim uppercase tracking-[0.08em]">
              {note.authorName}
            </span>
            {isTasting && (
              <>
                <span className="text-tea-border">·</span>
                <Leaf size={9} className="text-tea-gold/60" />
                <span className="text-ui-10 text-tea-gold/60">Tasting</span>
              </>
            )}
          </div>
        )}

        {brief && !isTasting && (
          <div className="note-brief-meta">{[noteWhen(note.createdAt), note.sourceType === 'voice' ? 'Voice' : 'Typed'].filter(Boolean).join(' · ')}</div>
        )}

        {/* Content */}
        {isTasting && note.tastingSnapshot ? (
          <TastingArtifact snapshot={note.tastingSnapshot as TastingData} />
        ) : editing ? (
          <textarea
            aria-label="Notes"
            ref={textareaRef}
            value={draft}
            onChange={e => setDraft(e.target.value)}
            onBlur={commitEdit}
            onKeyDown={handleKeyDown}
            rows={2}
            className="w-full bg-transparent text-ui-13 text-tea-text resize-none outline-none focus-visible:ring-1 focus-visible:ring-tea-gold/40 rounded px-1 -mx-1"
            style={{ fontFamily: noteFont }}
          />
        ) : brief && !open ? (
          <button type="button" className="note-brief-words" aria-expanded={false} onClick={() => setOpen(true)} style={{ fontFamily: noteFont }}>
            {note.text}
          </button>
        ) : (
          <p
            onClick={startEdit}
            className={`${brief ? 'note-brief-full' : 'text-ui-13 leading-relaxed'} text-tea-text whitespace-pre-wrap ${
              isOwn && !isTasting ? 'cursor-text hover:text-tea-text' : ''
            }`}
            style={{ fontFamily: noteFont }}
          >
            {note.text}
          </p>
        )}

        {/* Timestamp, only visible while editing */}
        {editing && (
          <div className="text-ui-10 text-tea-text-dim mt-1">
            {new Date(note.createdAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
            {note.sourceType === 'voice' && ' · voice'}
          </div>
        )}
      </div>

      {/* Actions column */}
      <div className="shrink-0 flex flex-col gap-1 mt-0.5">
        {/* Feature 6: Convert to journal entry */}
        {canConvertToJournal && (
          <button
            type="button"
            onClick={handleConvertToJournal}
            title="Save to tasting journal"
            className="p-1 text-tea-text-dim opacity-0 group-hover:opacity-60 hover:!opacity-100 hover:text-tea-gold transition-all"
            aria-label="Convert to journal entry"
          >
            <BookOpen size={11} />
          </button>
        )}
        {converted && (
          <span className="text-ui-9 text-tea-gold/60 px-1">saved</span>
        )}
        {/* Remove, own non-tasting notes only */}
        {isOwn && !isTasting && (
          <button
            type="button"
            onClick={handleRemove}
            className="p-1 text-tea-text-dim opacity-0 group-hover:opacity-60 hover:!opacity-100 hover:text-tea-text transition-all"
            aria-label="Remove note"
          >
            <X size={11} />
          </button>
        )}
      </div>
    </motion.div>
  );
};

// ── Main component ────────────────────────────────────────────────────────────

export interface NoteThreadVoiceRecorder {
  state: RecorderState;
  handlePress: () => void;
  hasPendingRecording: boolean;
}

interface NoteThreadProps {
  /** Anchor, pass one */
  teaKey?: string;
  compassEntryId?: string;
  /** A thought that is not about a tea: the person's own notes with no anchor
   *  (Your Table's Quick note). Your words lists them as "Not on a tea". */
  loose?: boolean;
  /** The words in the empty box, when the tea's own do not fit. */
  placeholder?: string;
  /** Default visibility for new notes */
  defaultVisibility?: NoteVisibility;
  /** Compact mode, used inside capture cards */
  compact?: boolean;
  /** Hide the mic button, when recording is handled externally (e.g. bottom bar) */
  hideMic?: boolean;
  /** The parent owns capture and recovery when this recorder is supplied. */
  voiceRecorder?: NoteThreadVoiceRecorder;
  /** Suppress tasting artifact cards, use when TastingProfileStrip already shows the same data */
  hideTastingArtifacts?: boolean;
  /** Bigger textarea + mic, used in teaware capture where the notes field
   *  was reported as too cramped to engage with on mobile. */
  larger?: boolean;
  /** Render note text in the sans UI face instead of the body serif, used
   *  on the capture card so the notes field matches the form's sans system
   *  (elsewhere, e.g. tasting sessions, notes stay in the prose serif). */
  sans?: boolean;
  /** Which half to draw. 'all' (default) is the saved notes above the writing
   *  box. The Source form's flow order draws them in two places from the same
   *  store: 'composer' (the box with its microphone, near the top) and 'list'
   *  (the saved notes, lower down, so a growing list never pushes the form's
   *  decision down). Only the composer writes or syncs notes. */
  part?: 'all' | 'composer' | 'list';
  /** Optional: set to a function that keeps what is typed in the box as a
   *  note, so a Save elsewhere on the form can keep it (the redesign's Source). */
  keepDraftRef?: React.MutableRefObject<(() => void) | null>;
  /** Put the cursor in the writing box when it appears (opened by a "Type" tap). */
  autoFocus?: boolean;
  /** The list newest first (Source's notes at the foot of the card). */
  newestFirst?: boolean;
  /** Draw at most this many notes; the page offers the rest. */
  limit?: number;
  /** Each note two lines with an ellipsis, its time and Voice or Typed above it; a tap opens it in full. */
  brief?: boolean;
}

/** The notes of one tea's thread: notes anchored to the entry and to the tea
 *  merge into one, oldest first. NoteThread draws them; a page that counts
 *  them (Source's "Show all") reads them here so both agree. */
export function useThreadNotes({ teaKey, compassEntryId, loose = false, hideTastingArtifacts = false }: { teaKey?: string; compassEntryId?: string; loose?: boolean; hideTastingArtifacts?: boolean }): Note[] {
  const allNotes = useNotesStore(state => state.notes);
  return useMemo(() => {
    const seen = new Set<string>();
    return allNotes.filter(n => {
      if (n.deleted) return false;
      if (hideTastingArtifacts && n.sourceType === 'tasting') return false;
      const match = (teaKey && n.teaKey === teaKey) || (compassEntryId && n.compassEntryId === compassEntryId)
        || (loose && !n.teaKey && !n.compassEntryId && !n.sessionId);
      if (!match || seen.has(n.id)) return false;
      seen.add(n.id);
      return true;
    });
  }, [allNotes, teaKey, compassEntryId, loose, hideTastingArtifacts]);
}

/** The notes a list draws: newest first when asked, then at most `limit`. */
export function notesInOrder(notes: readonly Note[], newestFirst: boolean, limit?: number): Note[] {
  const ordered = newestFirst ? [...notes].sort((a, b) => b.createdAt.localeCompare(a.createdAt)) : [...notes];
  return limit != null ? ordered.slice(0, limit) : ordered;
}

type RecState = 'idle' | 'recording' | 'transcribing';

export const NoteThread: React.FC<NoteThreadProps> = ({
  teaKey,
  compassEntryId,
  loose = false,
  placeholder,
  defaultVisibility = 'private',
  compact = false,
  hideMic = false,
  voiceRecorder,
  hideTastingArtifacts = false,
  larger = false,
  sans = false,
  part = 'all',
  keepDraftRef,
  autoFocus = false,
  newestFirst = false,
  limit,
  brief = false,
}) => {
  const noteFont = sans ? 'var(--font-sans)' : 'var(--font-body)';
  const textareaRows = larger ? 3 : compact ? 1 : 2;
  const inputPad = larger ? 'px-4 py-3.5' : 'px-3 py-2.5';
  const inputText = 'text-ui-16';
  const micIconSize = larger ? 20 : 14;
  const micBtnExtra = larger ? 'tasting-voice-btn-large' : '';
  const { addNote } = useNotesStore();
  const { activeAccountId, activeUserId, activeAccount } = useAppStore();

  const scopeKey = `${activeUserId ?? 'guest'}:${activeAccountId ?? 'guest'}`;
  const [scopedDraft, setScopedDraft] = useState({ scopeKey, text: '' });
  const draft = scopedDraft.scopeKey === scopeKey ? scopedDraft.text : '';
  const setDraft = (text: string) => setScopedDraft({ scopeKey, text });
  const [standaloneState, setRecState] = useState<RecState>('idle');
  const recState = voiceRecorder?.state ?? standaloneState;
  const [error, setError] = useState<string | null>(null);
  const [showTyping, setShowTyping] = useState(false);
  const draftTextareaRef = useRef<HTMLTextAreaElement | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const isMountedRef = useRef(true);

  React.useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      streamRef.current?.getTracks().forEach(t => t.stop());
    };
  }, []);

  // Notes belong to the page's single scroll flow. Grow the writing surface
  // with its contents so wrapped text never creates a nested scrollbar.
  React.useLayoutEffect(() => {
    const textarea = draftTextareaRef.current;
    if (!textarea) return;
    textarea.style.height = 'auto';
    textarea.style.height = `${textarea.scrollHeight}px`;
  }, [draft, compact, larger]);

  // Current author info from store
  const authorId = activeUserId ?? 'guest';
  const accountId = activeAccountId ?? 'guest';
  const authorName = activeAccount?.name ?? 'You';

  const threadNotes = useThreadNotes({ teaKey, compassEntryId, loose, hideTastingArtifacts });
  const notes = threadNotes;
  const shownNotes = useMemo(() => notesInOrder(notes, newestFirst, limit), [notes, newestFirst, limit]);

  // Show attribution only when multiple unique authors exist
  const multipleAuthors = useMemo(() => {
    const ids = new Set(notes.map(n => n.authorId));
    return ids.size > 1;
  }, [notes]);

  const writeNote = useCallback((text: string, sourceType: Note['sourceType'] = 'manual') => {
    const trimmed = text.trim();
    if (!trimmed) return;
    addNote({
      accountId,
      teaKey,
      compassEntryId,
      text: trimmed,
      sourceType,
      authorId,
      authorName,
      visibility: defaultVisibility,
    });
    syncNotes().catch(() => {});
  }, [addNote, accountId, authorId, authorName, teaKey, compassEntryId, defaultVisibility]);

  const submitDraft = useCallback(() => {
    writeNote(draft, 'manual');
    setDraft('');
  }, [draft, writeNote]);
  if (keepDraftRef && part !== 'list') keepDraftRef.current = submitDraft;

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); submitDraft(); }
  };

  // Recording
  const stopStream = useCallback(() => {
    streamRef.current?.getTracks().forEach(t => t.stop());
    streamRef.current = null;
  }, []);

  const startRecording = useCallback(async () => {
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!isMountedRef.current) { stream.getTracks().forEach(t => t.stop()); return; }
      streamRef.current = stream;

      const mimeType = getSupportedMimeType();
      const recorder = new MediaRecorder(stream, { mimeType });
      mediaRecorderRef.current = recorder;
      chunksRef.current = [];

      recorder.ondataavailable = e => { if (e.data.size > 0) chunksRef.current.push(e.data); };
      recorder.onerror = () => {
        if (!isMountedRef.current) return;
        setError('Recording failed. Try typing instead.');
        setRecState('idle');
        stopStream();
      };
      recorder.onstop = async () => {
        stopStream();
        const blob = new Blob(chunksRef.current, { type: mimeType });
        chunksRef.current = [];
        if (blob.size < 100) { if (isMountedRef.current) setRecState('idle'); return; }
        if (isMountedRef.current) setRecState('transcribing');
        try {
          const { api } = await import('../../lib/api');
          const result = await api.transcribeAudio(blob);
          if (!isMountedRef.current) return;
          if (result.text?.trim()) writeNote(result.text.trim(), 'voice');
        } catch (err: unknown) {
          if (!isMountedRef.current) return;
          const msg = err instanceof Error ? err.message : '';
          setError(msg.toLowerCase().includes('timeout')
            ? 'Took too long. Try again.'
            : 'Transcription failed. Try typing.');
        }
        if (isMountedRef.current) setRecState('idle');
      };

      recorder.start(250);
      setRecState('recording');
    } catch {
      if (!isMountedRef.current) return;
      setRecState('idle');
      setError('Microphone access denied.');
    }
  }, [stopStream, writeNote]);

  const stopRecording = useCallback(() => {
    if (mediaRecorderRef.current?.state !== 'inactive') mediaRecorderRef.current?.stop();
  }, []);

  const handleMicPress = useCallback(() => {
    if (standaloneState === 'recording') stopRecording();
    else if (standaloneState === 'idle') startRecording();
  }, [standaloneState, startRecording, stopRecording]);

  if (!teaKey && !compassEntryId && !loose) return null;
  if (part === 'list' && notes.length === 0) return null;

  return (
    <div className={`flex flex-col gap-3 ${compact ? '' : 'py-1'}`}>

      {/* ── Thread ── */}
      {part !== 'composer' && notes.length > 0 && (
        <div className="flex flex-col gap-3">
          <AnimatePresence initial={false}>
            {shownNotes.map(note => (
              <NoteCard
                key={`${scopeKey}:${note.id}`}
                note={note}
                showAuthor={multipleAuthors}
                currentAuthorId={authorId}
                noteFont={noteFont}
                brief={brief}
              />
            ))}
          </AnimatePresence>
        </div>
      )}

      {/* ── Input row, textarea always visible, mic on the right ── */}
      {part !== 'list' && <>
      <div className="tasting-voice-field">
        {recState !== 'recording' ? (
          <textarea
            ref={draftTextareaRef}
            autoFocus={autoFocus}
            aria-label="Notes"
            value={draft}
            onChange={e => setDraft(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={placeholder ?? (notes.length > 0 ? 'Add another note…' : 'Impressions or vendor story…')}
            rows={textareaRows}
            className={`min-h-tap flex-1 overflow-y-hidden ${inputPad} bg-transparent ${inputText} text-tea-text placeholder:text-tea-text-dim/40 focus:outline-none resize-none`}
            style={{ fontFamily: noteFont }}
          />
        ) : (
          <div className={`flex-1 flex items-center ${inputPad}`}>
            <motion.span
              animate={{ opacity: [1, 0.4, 1] }}
              transition={{ duration: 1.2, repeat: Infinity, ease: 'easeInOut' }}
              className={`${inputText} text-tea-gold/70`}
              style={{ fontFamily: noteFont }}
            >
              Recording…
            </motion.span>
          </div>
        )}

        {/* Right button: Send when there's text, Mic when idle (unless hideMic) */}
        {draft.trim() ? (
          <button
            type="button"
            onClick={submitDraft}
            className={`tasting-voice-btn ${micBtnExtra}`}
            aria-label="Add note"
          >
            <Plus size={micIconSize} />
          </button>
        ) : !hideMic ? (
          <button
            type="button"
            onClick={voiceRecorder?.handlePress ?? handleMicPress}
            disabled={recState === 'transcribing' || voiceRecorder?.hasPendingRecording}
            className={`tasting-voice-btn ${micBtnExtra} ${recState === 'recording' ? 'tasting-voice-btn-recording' : ''}`}
            aria-label={recState === 'recording' ? 'Stop recording' : 'Tap to record a note'}
          >
            {recState === 'transcribing' ? (
              <motion.span animate={{ rotate: 360 }} transition={{ duration: 1, repeat: Infinity, ease: 'linear' }}>
                <Loader2 size={micIconSize} />
              </motion.span>
            ) : recState === 'recording' ? (
              <Square size={micIconSize - 2} fill="currentColor" />
            ) : (
              <Mic size={micIconSize} />
            )}
          </button>
        ) : null}
      </div>

      {error && (
        <p className="text-ui-11 text-tea-error" style={{ fontFamily: noteFont }}>{error}</p>
      )}
      </>}
    </div>
  );
};

/**
 * Inject a tasting session summary into the note thread when a session is saved.
 * Call this from TastingSession.handleSave when compassEntryId or teaKey is known.
 */
export function injectTastingNote({
  teaKey,
  compassEntryId,
  tastingId,
  tastingData,
  authorId,
  authorName,
  accountId,
  visibility = 'private',
}: {
  teaKey?: string;
  compassEntryId?: string;
  tastingId: string;
  tastingData: TastingData;
  authorId: string;
  authorName: string;
  accountId: string;
  visibility?: NoteVisibility;
}) {
  // Build a concise text summary for fallback rendering / search
  // No score in the copy: a score stays in the giver's own tasting.
  const parts: string[] = [];
  if (tastingData.body?.length) parts.push(tastingData.body.join(', '));
  if (tastingData.flavor?.length) parts.push(tastingData.flavor.slice(0, 3).join(', '));
  if (tastingData.huiGan) parts.push('hui gan');
  const text = parts.join(' · ') || 'Tasting session';

  useNotesStore.getState().addNote({
    accountId,
    teaKey,
    compassEntryId,
    text,
    sourceType: 'tasting',
    tastingId,
    tastingSnapshot: tastingWithoutScores(tastingData) as unknown as Record<string, unknown>,
    authorId,
    authorName,
    visibility,
  });
  syncNotes().catch(() => {});
}
