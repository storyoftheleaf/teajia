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

/* ── Design preview (dev only): three places for the Saved moment ───────────
   ?savenote=1|2|3 on a local build picks one; with no param, and always in a
   real build, the site is as it was. Remove with the options not chosen. */
export const SAVE_NOTE_VARIANT: 0 | 1 | 2 | 3 = (() => {
  if (!import.meta.env.DEV || typeof window === 'undefined') return 0;
  const n = Number(new URLSearchParams(window.location.search).get('savenote'));
  return n === 1 || n === 2 || n === 3 ? n : 0;
})();

/** Option 3: what the shop's top bar shows in its drawer for the tea just saved. */
export interface BarMoment { key: string; productId: string; name: string; picking: boolean; pick: (open: boolean) => void; dismiss: () => void }
let barMoment: BarMoment | null = null;
export function setBarMoment(next: BarMoment | null, onlyIfKey?: string) {
  if (onlyIfKey && barMoment?.key !== onlyIfKey) return;
  if (next === barMoment) return;
  barMoment = next;
  listeners.forEach(listener => listener());
}
export const useBarMoment = (): BarMoment | null => useSyncExternalStore(subscribe, () => barMoment, () => null);
