import '../../styles/tea-notes.css';
import { useState, type ReactNode } from 'react';
import { Mic } from 'lucide-react';
import { Button } from '../shared/Button';
import { RecordVoice } from '../shared/RecordVoice';
import { LibraryInlineValue } from '../TeaCompass/LibraryInlineValue';
import { useAppStore } from '../../lib/store';
import { useNotesStore, type Note } from '../../lib/notesStore';
import { syncNotes } from '../../lib/notesSync';
import { serverStampDate } from '../../lib/serverStamp';
import { noteDay, setNotesUsed, useTeaNotes, useWaitingNotes } from '../../lib/teaNotes';

/** Talk, or tap Type: the recorder, the writing box and its Keep button, for a
 *  Stock tea's notes and a sample's own record. The caller holds the words. */
export function NoteComposer({ recorder, typing, onToggle, text, onText, keep, look }: {
  recorder: ReactNode; typing: boolean; onToggle: () => void; text: string; onText: (text: string) => void;
  keep: ReactNode; look: { row: string; type: string; box: string };
}) {
  return <>
    <div className={look.row}>
      <div className="min-w-0 flex-1">{recorder}</div>
      <button type="button" className={`${look.type} tap-target`} aria-expanded={typing} onClick={onToggle}>Type</button>
    </div>
    {(typing || text.trim()) && <div className={look.box}>
      <textarea aria-label="Add a note" rows={2} autoFocus value={text} onChange={event => onText(event.target.value)} placeholder="Your words about this tea…" className="input-field w-full min-w-0 resize-y px-3 py-2 text-ui-16" />
      {text.trim() && keep}
    </div>}
  </>;
}

/** The mic on a tea's card or row. A gold dot says notes there wait to be used. */
export function TalkTool({ name, waiting, onTalk, className, size = 18 }: { name: string; waiting: number; onTalk: () => void; className?: string; size?: number }) {
  return <Button variant="plain" type="button" className={`${className ?? ''} tea-talk-tool`} data-waiting={waiting > 0 || undefined} onClick={onTalk}
    aria-label={`Talk about ${name}${waiting ? `, ${waiting} note${waiting === 1 ? '' : 's'} not used yet` : ''}`} title={waiting ? `${waiting} note${waiting === 1 ? '' : 's'} not used yet` : 'Leave a voice note'}>
    <Mic size={size} aria-hidden="true" />
  </Button>;
}

/** The same sign on a row that has no mic of its own: shown only while a note waits. */
export function NotesWaitingMark({ teaId }: { teaId: string }) {
  const waiting = useWaitingNotes().get(teaId) ?? 0;
  if (!waiting) return null;
  const words = `${waiting} note${waiting === 1 ? '' : 's'} not used yet`;
  return <span role="img" aria-label={words} title={words} className="tea-notes-mark"><Mic size={13} aria-hidden="true" /></span>;
}

/** Whether a note's words are in the tea's writing yet; a tap changes it by hand. */
export function NoteUse({ note, onChanged }: { note: Pick<Note, 'id' | 'usedAt'>; onChanged?: (used: boolean) => void }) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const used = !!note.usedAt;
  const change = async () => {
    setBusy(true); setFailed(false);
    try { await setNotesUsed([note.id], !used); onChanged?.(!used); }
    catch { setFailed(true); }
    finally { setBusy(false); }
  };
  return <button type="button" className="tea-note-use tap-target" data-used={used || undefined} disabled={busy} onClick={() => void change()}
    title={used ? 'Use this note again' : 'Mark as used'}>{failed ? 'Did not save, tap again' : used ? `Used ${noteDay(note.usedAt!)}` : 'Not used yet'}</button>;
}

/** A Stock tea's notes: talk or type, then what was left, newest first. The
 *  same notes and recorder a sample has on its own record. */
export function TeaNotes({ productId, shown = 3, tools, tastings = [] }: {
  productId: string; shown?: number;
  /** What else a person can do here, under the recorder (Taste, a photo). */
  tools?: ReactNode;
  /** Tastings of this tea, set among the notes by day. */
  tastings?: ReadonlyArray<{ id: string; at: string; row: ReactNode }>;
}) {
  const accountId = useAppStore(state => state.activeAccountId);
  const userId = useAppStore(state => state.activeUserId);
  const notes = useTeaNotes(productId);
  const [typing, setTyping] = useState(false); // history: not a step (opens the writing box in place)
  const [text, setText] = useState('');
  const [all, setAll] = useState(false); // history: not a step (unfolds the list in place)
  if (!accountId || !userId) return null;
  const keep = () => {
    if (!text.trim()) return;
    useNotesStore.getState().addNote({ accountId, teaKey: productId, text: text.trim(), sourceType: 'manual', authorId: userId, authorName: 'You', visibility: 'private' });
    void syncNotes().catch(() => {});
    setText(''); setTyping(false);
  };
  const time = (at: string) => serverStampDate(at)?.getTime() ?? 0;
  const left = [...notes.map(note => ({ at: note.createdAt, note, tasting: null })), ...tastings.map(tasting => ({ at: tasting.at, note: null, tasting }))]
    .sort((a, b) => time(b.at) - time(a.at));
  return <section className="tea-said" aria-label="Your notes" data-testid="tea-notes">
    <NoteComposer look={{ row: 'tea-said__talk', type: 'tea-said__type', box: 'tea-said__box' }}
      recorder={<RecordVoice key={productId} productId={productId} line />}
      typing={typing} onToggle={() => setTyping(open => !open)} text={text} onText={setText}
      keep={<Button variant="quiet" size="sm" type="button" className="tap-target" onClick={keep}>Keep these words</Button>} />
    {tools}
    {left.length > 0 && <ul className="tea-said__list">
      {(all ? left : left.slice(0, shown)).map(({ note, tasting }) => tasting ? <li key={tasting.id}>{tasting.row}</li> : <li key={note.id}>
        <span className="tea-said__meta">{noteDay(note.createdAt)}<NoteUse note={note} /></span>
        <LibraryInlineValue multiline value={note.text} display={note.text} label={`Edit this ${note.sourceType === 'voice' ? 'voice note' : 'note'}`} className="tea-said__words"
          onSave={async words => { if (words.trim() && words !== note.text) { useNotesStore.getState().updateNote(note.id, words.trim()); void syncNotes().catch(() => {}); } }} />
      </li>)}
    </ul>}
    {left.length > shown && <Button variant="quiet" size="sm" type="button" className="tap-target" aria-expanded={all} onClick={() => setAll(open => !open)}>{all ? 'Show fewer' : `Show all ${left.length}`}</Button>}
  </section>;
}
