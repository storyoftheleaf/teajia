// What waits on a person that nothing else tells them about (worker/src/myNeedsYou.ts).
// Its own module, so api.ts does not grow.
import { API_URL, authedFetch } from './api';
import type { MyNeedsYou } from './myNeedsYouTypes';

export function fetchMyNeedsYou(): Promise<MyNeedsYou> {
  return authedFetch(`${API_URL}/api/me/needs-you`);
}

/** The tagged person looked at the photograph, so its ask leaves Needs you. */
export function markTaggedSeen(permissionId: string): Promise<{ ok: true }> {
  return authedFetch(`${API_URL}/api/me/tagged/${encodeURIComponent(permissionId)}/seen`, { method: 'POST' });
}
