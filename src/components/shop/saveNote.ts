import { useSyncExternalStore } from 'react';

/**
 * The word after a tap on Save: "Saved", with a way on to the person's
 * collections (Adrian, 2026-12-04: "when you click it, it says you've saved it
 * to your likes, and then you say, do you want to change it to one of these
 * instead?"). One note for the whole site: a new save replaces it, it goes by
 * itself after four seconds, and nothing shows it but the person's own tap.
 */
export const SAVE_NOTE_MS = 4000;

let current: string | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;
const listeners = new Set<() => void>();

function set(next: string | null) {
  if (timer !== null) clearTimeout(timer);
  timer = next === null ? null : setTimeout(() => set(null), SAVE_NOTE_MS);
  current = next;
  listeners.forEach(listener => listener());
}

export const clearSaveNote = () => set(null);
/** Which Save button the note belongs to now, by the key it was shown with. */
export const currentSaveNote = () => current;

/**
 * Call after a tap on Save. `key` names the button, and is null for a guest,
 * who gets no note. A tap that saved shows the note; a tap that unsaved shows
 * none and puts away the one that was up.
 */
export function afterSaveTap(key: string | null, wasSaved: boolean) {
  if (key === null) return;
  set(wasSaved ? null : key);
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export const useSaveNote = (): string | null => useSyncExternalStore(subscribe, currentSaveNote, () => null);
