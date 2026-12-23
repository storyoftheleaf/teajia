import { useMemo } from 'react';
import { api } from './api';
import { useNotesStore, type Note } from './notesStore';
import { useTeaCompassStore } from './teaCompassStore';
import { useAppStore } from './store';
import { serverStampDate } from './serverStamp';
import { notesInOrder, useThreadNotes } from '../components/shared/NoteThread';
import { syncNotes } from './notesSync';

/** The notes left on teas and whether their words have gone into the writing
 *  yet (Adrian, 2026-12-22: "see where they're left and then later on use them").
 *  A note on a tea in Stock is held by the product's id; one on a sample by its
 *  Curate record, and it follows that record into Stock. Server: worker/src/teaNotes.ts. */

/** His own words, spoken or typed: not a tasting's copy, not a supplier's line. */
export const isHisNote = (note: Note) => !note.deleted && (note.sourceType === 'voice' || note.sourceType === 'manual');
export const isWaitingNote = (note: Note) => isHisNote(note) && !note.usedAt && !note.practical;

/** A note's day, "22 Dec". */
export const noteDay = (at: string) => serverStampDate(at)?.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) ?? '';

/** Your own notes on one Stock tea and its sample record, newest first. */
export function useTeaNotes(productId: string): Note[] {
  const userId = useAppStore(state => state.activeUserId);
  const entryId = useTeaCompassStore(state => state.entries.find(item => item.draftProductId === productId)?.id);
  const thread = useThreadNotes({ teaKey: productId, compassEntryId: entryId });
  return useMemo(() => notesInOrder(thread.filter(note => isHisNote(note) && note.authorId === userId), true), [thread, userId]);
}

/** How many notes wait on each tea: by product id, and by Curate record id. */
export function countWaitingNotes(notes: readonly Note[], entries: ReadonlyArray<{ id: string; draftProductId?: string | null }>, userId: string | null): ReadonlyMap<string, number> {
  const productOf = new Map(entries.map(entry => [entry.id, entry.draftProductId]));
  const counts = new Map<string, number>();
  for (const note of notes) {
    if (!isWaitingNote(note) || note.authorId !== userId) continue; // a shared note from someone else is not yours to use
    const product = note.compassEntryId ? productOf.get(note.compassEntryId) : null;
    for (const key of new Set([note.teaKey, note.compassEntryId, product])) if (key) counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return counts;
}

// Every row and card in a list asks, so they share one count until a note or a record changes.
let last: { notes: unknown; entries: unknown; userId: string | null; counts: ReadonlyMap<string, number> } | null = null;
export function useWaitingNotes(): ReadonlyMap<string, number> {
  const notes = useNotesStore(state => state.notes);
  const entries = useTeaCompassStore(state => state.entries);
  const userId = useAppStore(state => state.activeUserId);
  if (last?.notes !== notes || last.entries !== entries || last.userId !== userId) last = { notes, entries, userId, counts: countWaitingNotes(notes, entries, userId) };
  return last.counts;
}

/** How many of your own notes wait, on any tea or sample. */
export const useWaitingNoteCount = (): number => {
  const userId = useAppStore(state => state.activeUserId);
  return useNotesStore(state => state.notes.filter(note => isWaitingNote(note) && note.authorId === userId && (note.teaKey || note.compassEntryId)).length);
};

/** The notes on this device follow what Your words was just told: practical ones stop waiting. */
export function showNotesPractical(ids: readonly string[], practical: boolean) {
  const wanted = new Set(ids);
  useNotesStore.setState(state => ({ notes: state.notes.map(note => wanted.has(note.id) ? { ...note, practical } : note) }));
}

/** Mark notes used in the writing, or waiting again. */
export async function setNotesUsed(ids: readonly string[], used: boolean): Promise<void> {
  if (!ids.length) return;
  await syncNotes(); // a note typed a moment ago has to be on the server first
  const wanted = new Set(ids);
  // syncNotes stays quiet when it fails, so a note still unsent is not marked here.
  if (useNotesStore.getState().notes.some(note => wanted.has(note.id) && !note.synced)) throw new Error('The note has not reached the server yet.');
  await api.notes.setUsed([...ids], used);
  const userId = useAppStore.getState().activeUserId;
  const at = new Date().toISOString();
  useNotesStore.setState(state => ({ notes: state.notes.map(note => wanted.has(note.id) && note.authorId === userId ? { ...note, usedAt: used ? note.usedAt ?? at : undefined } : note) }));
}
