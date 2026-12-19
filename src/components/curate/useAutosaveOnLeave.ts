import { useEffect, useRef } from 'react';
import { entryHasDeliberateInput, useTeaCompassStore } from '../../lib/teaCompassStore';
import { useNotesStore } from '../../lib/notesStore';
import { ensureCompassEncounterSaved } from '../../lib/teaCompassSync';

/** Saves in flight, by tea, so a leave that fires twice (pagehide and hidden) sends once. */
const inFlight = new Set<string>();

/** Whether this tea has something to save: enough entered, and something not yet with the shop. */
export function needsAutosave(entryId: string): boolean {
  const compass = useTeaCompassStore.getState();
  const entry = compass.getEntry(entryId);
  if (!entry || !entryHasDeliberateInput(entry)) return false;
  if (!entry.synced || entry.unsyncedEdits) return true;
  const { accountScopeId: accountId, userScopeId: userId } = compass;
  return useNotesStore.getState().notes.some(note => !note.synced && note.compassEntryId === entryId && note.accountId === accountId && note.authorId === userId);
}

/**
 * The ways a person leaves without a tap: the tab closing, browser back or
 * forward, the app going to the background. Calls `onLeave` for each; returns
 * the cleanup. Shared by every autosave (Curate teas, the tasting).
 */
export function listenForLeave(onLeave: () => void): () => void {
  const onHidden = () => { if (document.visibilityState === 'hidden') onLeave(); };
  window.addEventListener('pagehide', onLeave);
  window.addEventListener('popstate', onLeave);
  document.addEventListener('visibilitychange', onHidden);
  return () => {
    window.removeEventListener('pagehide', onLeave);
    window.removeEventListener('popstate', onLeave);
    document.removeEventListener('visibilitychange', onHidden);
  };
}

/**
 * Save the tea as the person leaves it (Adrian, 2026-12-04: "When I leave, it
 * should autosave. So you don't have to click save unless you're swiping
 * back."): another tab or screen, browser or swipe back, the panel closing,
 * another tea opened, or the app going to the background. It goes through the
 * same save as the Save button (ensureCompassEncounterSaved, which keeps the
 * tea's own id, so a second save updates it and never adds a copy), first
 * keeping any note still typed, and only when something changed and the tea
 * has enough to save. A failure stays on the tea as unsaved, where the header
 * offers Retry.
 */
export function useAutosaveOnLeave(entryId: string, enabled: boolean, beforeSave?: () => void) {
  const keep = useRef(beforeSave);
  keep.current = beforeSave;
  useEffect(() => {
    if (!enabled) return;
    const save = () => {
      keep.current?.();
      if (inFlight.has(entryId) || !needsAutosave(entryId)) return;
      inFlight.add(entryId);
      ensureCompassEncounterSaved(entryId).catch(() => undefined).finally(() => inFlight.delete(entryId));
    };
    const stopListening = listenForLeave(save);
    return () => {
      stopListening();
      // The card closing, or another tea taking its place, is leaving this one.
      save();
    };
  }, [entryId, enabled]);
}
