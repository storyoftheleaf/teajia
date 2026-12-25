/**
 * The Read stories' stored states, as the browser knows them: what Adrian set
 * by pressing Publish or Unpublish at the end of a story (migration 0030),
 * read from /api/public/read/publish-state and kept here so
 * every surface that names a story (the route gate, the index, the rail at the
 * foot of each piece, Craft, a person's page) reads the same answer.
 *
 * Curated entries request fresh state on entry. A failed read settles without
 * verifying the publication state, and never holds the visitor on a loader.
 *
 * No React, no store: a tiny external store `useSyncExternalStore` can watch,
 * plus the one write. The write goes through `authedFetch` so a session that
 * needs refreshing is refreshed exactly as every other admin write is.
 */
import type { ReadPublishOverrides, ReadPublishState } from './articleLive';
import { API_URL, ApiError, fetchWithTimeout, handleResponse, setReadPublishStateRequest } from '../../lib/api';
import { editorialRequestUrl } from '../../lib/articlesApi';

export type ReadPublishSnapshot = {
  /** Last state map read successfully, also used by editor controls. */
  states: ReadPublishOverrides;
  /** True once the read answered or gave up; until then a visitor waits. */
  settled: boolean;
  verified: boolean;
};

const FAULT_RETRY_MS = 1200;

let snapshot: ReadPublishSnapshot = { states: {}, settled: false, verified: false };
let inFlight: Promise<void> | null = null;
let latestWrite = 0;
let lastStartedWrite = 0;
let pendingWrites = 0;
let overlappingWrites = false;
const acknowledgedPaths = new Map<string, number>();
const listeners = new Set<() => void>();

function emit(next: ReadPublishSnapshot) {
  snapshot = next;
  listeners.forEach((l) => l());
}

export function subscribeReadPublishState(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function getReadPublishSnapshot(): ReadPublishSnapshot {
  return snapshot;
}

function asStates(body: unknown): ReadPublishOverrides | null {
  const states = (body as { states?: unknown } | null)?.states;
  if (!states || typeof states !== 'object' || Array.isArray(states)) return null;
  const out: Record<string, ReadPublishState> = {};
  for (const [path, state] of Object.entries(states as Record<string, unknown>)) {
    if (state === 'live' || state === 'draft') out[path] = state;
  }
  return out;
}

async function askForStates(): Promise<ReadPublishOverrides> {
  const response = await fetchWithTimeout(editorialRequestUrl(`${API_URL}/api/public/read/publish-state`), { cache: 'no-store' });
  const states = asStates(await handleResponse(response));
  if (!states) throw new Error('shape');
  return states;
}

/** Read again on a curated route entry, sharing any request already in flight. */
export function loadReadPublishState(refresh = false): Promise<void> {
  if (inFlight) return inFlight;
  if (snapshot.settled && !refresh) return Promise.resolve();
  const startedAfter = latestWrite;
  // A slow line is not a withdrawn story: the site's shared read waits for a
  // slow answer and asks again for a dropped one, within its own time limit.
  // A server fault (the API restarting mid-deploy) is asked once more here.
  inFlight = askForStates()
    .catch(async (error) => {
      if (!(error instanceof ApiError && error.status >= 500) || startedAfter !== latestWrite) throw error;
      await new Promise((resolve) => setTimeout(resolve, FAULT_RETRY_MS));
      return askForStates();
    })
    .then((states) => {
      if (startedAfter === latestWrite) emit({ states, settled: true, verified: true });
    })
    .catch(() => {
      if (startedAfter === latestWrite) emit({ states: snapshot.states, settled: true, verified: false });
    })
    .finally(() => {
      inFlight = null;
    });
  return inFlight;
}

/** Publish or unpublish one story. Resolves to the new states; throws on refusal. */
export async function setReadPublishState(path: string, state: ReadPublishState): Promise<ReadPublishOverrides> {
  const started = ++lastStartedWrite;
  overlappingWrites ||= pendingWrites > 0;
  pendingWrites += 1;
  try {
    const body = await setReadPublishStateRequest(path, state);
    latestWrite += 1;
    const states = asStates(body);
    if (!overlappingWrites) {
      emit({ states: states ?? { ...snapshot.states, [path]: state }, settled: true, verified: true });
    } else if (started > (acknowledgedPaths.get(path) ?? 0)) {
      // A full snapshot from concurrent writes can arrive in either order.
      // Acknowledge only the requested path until the writes have finished.
      acknowledgedPaths.set(path, started);
      emit({ ...snapshot, states: { ...snapshot.states, [path]: states?.[path] ?? state }, settled: true });
    }
  } finally {
    pendingWrites -= 1;
    if (pendingWrites === 0 && overlappingWrites) {
      overlappingWrites = false;
      acknowledgedPaths.clear();
      latestWrite += 1;
      await inFlight;
      await loadReadPublishState(true);
    }
  }
  return snapshot.states;
}

/** Tests only: forget everything, as a fresh page load would. */
export function resetReadPublishStateForTests(next: ReadPublishSnapshot = { states: {}, settled: false, verified: false }) {
  inFlight = null;
  latestWrite += 1;
  emit(next);
}
