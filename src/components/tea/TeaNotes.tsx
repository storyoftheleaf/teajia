import '../../styles/tea-notes.css';
import { useState } from 'react';
import { Mic } from 'lucide-react';
import { Button } from '../shared/Button';
import { RecordVoice } from '../shared/RecordVoice';
import { LibraryInlineValue } from '../TeaCompass/LibraryInlineValue';
import { useAppStore } from '../../lib/store';
import { useNotesStore, type Note } from '../../lib/notesStore';
import { syncNotes } from '../../lib/notesSync';
import { setNotesUsed, useTeaNotes, useWaitingNotes } from '../../lib/teaNotes';

const day = (at: string) => { const date = new Date(at); return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }); };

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
export function NoteUse({ note }: { note: Note }) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const used = !!note.usedAt;
  const change = async () => {
    setBusy(true); setFailed(false);
    try { await setNotesUsed([note.id], !used); }
    catch { setFailed(true); }
    finally { setBusy(false); }
  };
  return <button type="button" className="tea-note-use tap-target" data-used={used || undefined} disabled={busy} onClick={() => void change()}
    title={used ? 'Use this note again' : 'Mark as used'}>{failed ? 'Did not save, tap again' : used ? `Used ${day(note.usedAt!)}` : 'Not used yet'}</button>;
}

/** A Stock tea's notes: talk or type, then what was left, newest first. The
 *  same notes and recorder a sample has on its own record. */
export function TeaNotes({ productId, shown = 3 }: { productId: string; shown?: number }) {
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
  return <section className="tea-said" aria-label="Your notes" data-testid="tea-notes">
    <div className="tea-said__talk">
      <div className="min-w-0 flex-1"><RecordVoice key={productId} productId={productId} line /></div>
      <button type="button" className="tea-said__type tap-target" aria-expanded={typing} onClick={() => setTyping(open => !open)}>Type</button>
    </div>
    {typing && <div className="tea-said__box">
      <textarea aria-label="Add a note" rows={2} autoFocus value={text} onChange={event => setText(event.target.value)} placeholder="Your words about this tea…" className="input-field w-full min-w-0 resize-y px-3 py-2 text-ui-16" />
      {text.trim() && <Button variant="quiet" size="sm" type="button" className="tap-target" onClick={keep}>Keep these words</Button>}
    </div>}
    {notes.length > 0 && <ul className="tea-said__list">
      {(all ? notes : notes.slice(0, shown)).map(note => <li key={note.id}>
        <span className="tea-said__meta">{day(note.createdAt)}<NoteUse note={note} /></span>
        <LibraryInlineValue multiline value={note.text} display={note.text} label={`Edit this ${note.sourceType === 'voice' ? 'voice note' : 'note'}`} className="tea-said__words"
          onSave={async words => { if (words.trim() && words !== note.text) { useNotesStore.getState().updateNote(note.id, words.trim()); void syncNotes().catch(() => {}); } }} />
      </li>)}
    </ul>}
    {notes.length > shown && <Button variant="quiet" size="sm" type="button" className="tap-target" aria-expanded={all} onClick={() => setAll(open => !open)}>{all ? 'Show fewer' : `Show all ${notes.length}`}</Button>}
  </section>;
}
