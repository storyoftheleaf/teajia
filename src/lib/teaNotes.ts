import { useMemo } from 'react';
import { api } from './api';
import { useNotesStore, type Note } from './notesStore';
import { useTeaCompassStore } from './teaCompassStore';
import { syncNotes } from './notesSync';

/** The notes left on teas and whether their words have gone into the writing
 *  yet (Adrian, 2026-12-22: "see where they're left and then later on use them").
 *  A note on a tea in Stock is held by the product's id; one on a sample by its
 *  Curate record, and it follows that record into Stock. Server: worker/src/teaNotes.ts. */

/** His own words, spoken or typed: not a tasting's copy, not a supplier's line. */
export const isHisNote = (note: Note) => !note.deleted && (note.sourceType === 'voice' || note.sourceType === 'manual');
export const isWaitingNote = (note: Note) => isHisNote(note) && !note.usedAt;

type TeaRef = { productId?: string | null; entryId?: string | null };
export const noteIsOn = (note: Note, { productId, entryId }: TeaRef) =>
  (!!productId && note.teaKey === productId) || (!!entryId && note.compassEntryId === entryId);

/** The notes on one tea, newest first. */
export function useTeaNotes(productId: string, entryId?: string | null): Note[] {
  const notes = useNotesStore(state => state.notes);
  const entries = useTeaCompassStore(state => state.entries);
  return useMemo(() => {
    const entry = entryId ?? entries.find(item => item.draftProductId === productId)?.id;
    return notes.filter(note => isHisNote(note) && noteIsOn(note, { productId, entryId: entry }))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [notes, entries, productId, entryId]);
}

/** How many notes wait on each tea: by product id, and by Curate record id. */
export function countWaitingNotes(notes: readonly Note[], entries: ReadonlyArray<{ id: string; draftProductId?: string | null }>): ReadonlyMap<string, number> {
  const productOf = new Map(entries.map(entry => [entry.id, entry.draftProductId]));
  const counts = new Map<string, number>();
  for (const note of notes) {
    if (!isWaitingNote(note)) continue;
    const product = note.compassEntryId ? productOf.get(note.compassEntryId) : null;
    for (const key of new Set([note.teaKey, note.compassEntryId, product])) if (key) counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return counts;
}

// Every row and card in a list asks, so they share one count until a note or a record changes.
let last: { notes: unknown; entries: unknown; counts: ReadonlyMap<string, number> } | null = null;
export function useWaitingNotes(): ReadonlyMap<string, number> {
  const notes = useNotesStore(state => state.notes);
  const entries = useTeaCompassStore(state => state.entries);
  if (last?.notes !== notes || last.entries !== entries) last = { notes, entries, counts: countWaitingNotes(notes, entries) };
  return last.counts;
}

/** Mark notes used in the writing, or waiting again. */
export async function setNotesUsed(ids: readonly string[], used: boolean): Promise<void> {
  if (!ids.length) return;
  await syncNotes(); // a note typed a moment ago has to be on the server first
  await api.notes.setUsed([...ids], used);
  const wanted = new Set(ids);
  const at = new Date().toISOString();
  useNotesStore.setState(state => ({ notes: state.notes.map(note => wanted.has(note.id) ? { ...note, usedAt: used ? note.usedAt ?? at : undefined } : note) }));
}
