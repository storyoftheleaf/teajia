// "I really should be there": a guest a person declined asks that host once more,
// with an optional line (worker/src/seatAskAgain.ts). Its own module, so api.ts does not grow.
import { API_URL, fetchWithTimeout, handleResponse } from './api';

export async function askHostAgain(token: string, note?: string): Promise<{ ok: true; status: 'requested' }> {
  const res = await fetchWithTimeout(`${API_URL}/api/rsvp/${encodeURIComponent(token)}/ask-again`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(note?.trim() ? { note: note.trim() } : {}),
  });
  return handleResponse(res);
}
