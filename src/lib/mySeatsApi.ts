// The person's own seats at every table: the next ones and the sits they
// were at (worker/src/mySeats.ts). Its own module, so api.ts does not grow.
import { API_URL, authedFetch } from './api';
import type { MySeat } from './mySeatsTypes';

export function fetchMySeats(): Promise<{ next: MySeat[]; past: MySeat[] }> {
  return authedFetch(`${API_URL}/api/me/seats`);
}
