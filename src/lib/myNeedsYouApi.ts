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

/** The guest looked at a table's new day and hour, so it leaves Needs you. */
export function markMovedSeen(attendeeId: string): Promise<{ ok: true }> {
  return authedFetch(`${API_URL}/api/me/moved/${encodeURIComponent(attendeeId)}/seen`, { method: 'POST' });
}

/** The shop's owner opened an invoice to read what its buyer wrote, so it leaves Needs you. */
export function markBuyerWordsSeen(invoiceId: string): Promise<{ ok: true }> {
  return authedFetch(`${API_URL}/api/me/buyer-words/${encodeURIComponent(invoiceId)}/seen`, { method: 'POST' });
}

/** The owner's answer to a question about the shop's records; it can be changed for a few minutes. */
export function answerRecordQuestion(questionId: string, answer: string): Promise<{ ok: true }> {
  return authedFetch(`${API_URL}/api/me/questions/${encodeURIComponent(questionId)}/answer`, { method: 'POST', body: JSON.stringify({ answer }) });
}
