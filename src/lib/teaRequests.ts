// A guest's tea requests on a sit, and the host's answers (worker/src/teaRequests.ts).
import { API_URL, authedFetch, fetchWithTimeout } from './api';

export type TeaRequestStatus = 'asked' | 'accepted' | 'declined';
export type GuestTeaRequest = { id: string; name: string; product_id: string | null; status: TeaRequestStatus };
export type HostTeaRequest = GuestTeaRequest & { asked_by: string | null; asked_at: string };
export type AskableTea = { id: string; name: string; type: string | null; year: string | null };

const seatPath = (token: string) => `${API_URL}/api/rsvp/${encodeURIComponent(token)}/tea-requests`;

async function readJson<T>(response: Response): Promise<T> {
  const data = await response.json().catch(() => ({})) as T & { error?: string };
  if (!response.ok) throw new Error(data.error || 'That did not go through. Try again.');
  return data;
}

export async function myTeaRequests(token: string) {
  return readJson<{ requests: GuestTeaRequest[]; open_limit: number }>(await fetchWithTimeout(seatPath(token)));
}

export async function searchAskableTeas(token: string, query: string) {
  const response = await fetchWithTimeout(`${seatPath(token)}/search?q=${encodeURIComponent(query)}`);
  return (await readJson<{ teas: AskableTea[] }>(response)).teas;
}

export async function askForTea(token: string, tea: { product_id: string } | { name: string }) {
  const response = await fetchWithTimeout(seatPath(token), {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(tea),
  });
  return (await readJson<{ requests: GuestTeaRequest[] }>(response)).requests;
}

export async function withdrawTeaRequest(token: string, requestId: string) {
  const response = await fetchWithTimeout(`${seatPath(token)}/${encodeURIComponent(requestId)}`, { method: 'DELETE' });
  return (await readJson<{ requests: GuestTeaRequest[] }>(response)).requests;
}

export async function hostTeaRequests(eventId: string): Promise<HostTeaRequest[]> {
  const data = await authedFetch(`${API_URL}/api/admin/events/${encodeURIComponent(eventId)}/tea-requests`);
  return (data?.requests ?? []) as HostTeaRequest[];
}

export async function answerTeaRequest(eventId: string, requestId: string, answer: 'accept' | 'decline') {
  return authedFetch(`${API_URL}/api/admin/events/${encodeURIComponent(eventId)}/tea-requests/${encodeURIComponent(requestId)}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ answer }),
  });
}
