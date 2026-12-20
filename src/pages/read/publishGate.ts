/**
 * The one publish gate every /read/* article route obeys.
 *
 * Before this file existed, `ReadIndex.tsx` was the only place that knew
 * which pieces were live: a `live?: boolean` flag sat on each row of its own
 * contents list, read only to decide what a visitor's index shows. The
 * fourteen article page components had no gate of their own, so a route with
 * no `live` flag was still fully public at its own URL. An anonymous visitor
 * with empty storage could read the entire Rock Remembers interview at
 * /read/rock-remembers even though the index never lists it for them.
 * (JOBC-2, prime-time audit 2026-09.)
 *
 * `ARTICLE_LIVE` is now the single map both ReadIndex's contents list and
 * every article route check. Flip a route to `true` here and it becomes
 * visible to a visitor everywhere: the index and the direct URL together,
 * with one edit. The map itself lives in `articleLive.ts`, dependency-free,
 * so `functions/_middleware.ts` (the edge function that writes crawler-facing
 * <head> meta) can read the same map without pulling React and the token
 * store into a Workers-runtime bundle; this file re-exports it so every
 * existing caller here keeps working unchanged.
 */
import {
  ARTICLE_LIVE,
  isArticleVisible,
  isCuratedReadPath,
  isReadPathPublic,
  isUngatedReadPath,
  UNGATED_READ_PATHS,
  type ReadPublishOverrides,
} from './articleLive';
export { ARTICLE_LIVE, isArticleVisible, isReadPathPublic, isUngatedReadPath, UNGATED_READ_PATHS };

import { useEffect, useState, useSyncExternalStore } from 'react';
import { useAppStore } from '../../lib/store';
import { usePublicationResume } from './PublicationCheck';
import { getReadEditor, loadReadEditor, subscribeReadEditor } from './readEditorState';
import {
  getReadPublishSnapshot,
  loadReadPublishState,
  subscribeReadPublishState,
  type ReadPublishSnapshot,
} from './readPublishState';

/** A new gated visit waits for current state even with an already warm tab. */
export function useReadPublishState(entry?: string): ReadPublishSnapshot {
  const snap = useSyncExternalStore(subscribeReadPublishState, getReadPublishSnapshot, getReadPublishSnapshot);
  const [checkedEntry, setCheckedEntry] = useState<string>();
  useEffect(() => {
    let active = true;
    void loadReadPublishState(entry !== undefined).then(() => {
      if (active) setCheckedEntry(entry);
    });
    return () => { active = false; };
  }, [entry]);
  return entry !== checkedEntry ? { ...snap, settled: false } : snap;
}

/**
 * The stored states this page already knows, WITHOUT asking the API. For the
 * surfaces outside /read that list a Read story (Craft, a person's page): they
 * honour a press as soon as this browser has read the states, and otherwise
 * fall back to the map, rather than adding a request to every page they render.
 */
export function useKnownReadOverrides(): ReadPublishOverrides {
  return useSyncExternalStore(subscribeReadPublishState, getReadPublishSnapshot, getReadPublishSnapshot).states;
}

/** The browser displays editor controls only after a verified server grant.
 * Native module requests use the HttpOnly session established by that grant;
 * the delivery Function checks authorization again for every module request.
 */
export function useIsReadOwner(): boolean {
  const isDevAdmin = useAppStore((s) => s.isDevAdmin);
  const editor = useSyncExternalStore(subscribeReadEditor, getReadEditor, () => false);
  useEffect(() => { void loadReadEditor(); }, []);
  return (import.meta.env.DEV && isDevAdmin) || editor;
}

const refreshReadPublication = () => loadReadPublishState(true);

/** Public access to a curated story requires current, verified state. */
export function useArticleAccess(href: string): boolean | 'pending' | 'rechecking' | 'unavailable' {
  const isOwner = useIsReadOwner();
  const curated = isCuratedReadPath(href);
  const { states, settled, verified } = useReadPublishState(curated ? href : undefined);
  const checking = usePublicationResume(curated && !isOwner ? refreshReadPublication : undefined);
  if (isOwner) return true;
  if (!curated) return isArticleVisible(href, false, states);
  if (!settled) return 'pending';
  const publicStory = verified && isArticleVisible(href, false, states);
  if (checking) return publicStory ? 'rechecking' : 'pending';
  return verified ? publicStory : 'unavailable';
}
