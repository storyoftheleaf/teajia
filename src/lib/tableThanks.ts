// The thank-you for a whole table, by one link (worker/src/tableThanks.ts):
// what a guest reads and does there, and the host's side of it.
import type { PublicSessionTea } from '../../shared/sessionTea';
import { API_URL, ApiError, authedFetch, fetchWithTimeout } from './api';

export interface ThanksPhoto { id: string; src: string; by?: string }
export interface ThanksPageData {
  title: string;
  date: string;
  timezone: string | null;
  note: string | null;
  /** The host's first name. */
  from: string | null;
  teas: PublicSessionTea[];
  photos: ThanksPhoto[];
  reading: { slug: string; title: string } | null;
  playlist_url: string | null;
  thanks_ref: string | null;
  host?: { slug: string; name: string };
  recap_slug?: string;
}
/** What this guest has said on the page; `guest` is the id their own device holds. */
export interface ThanksGuestState {
  guest: string | null;
  name: string | null;
  come_again: boolean;
  kept: boolean;
  photos: Array<{ id: string; src: string; shown: boolean }>;
}
export interface HostThanks {
  open: boolean;
  link: string | null;
  page: ThanksPageData;
  /** Photographs guests added, waiting or shown. */
  offered: Array<{ id: string; src: string; by: string | null; shown: boolean; may_post: boolean }>;
  come_again: Array<{ name: string; phone: string | null }>;
  /** The evening on the Tea table; absent for a host who may not put one there. */
  post?: { on: boolean; slug: string; photos: Array<{ id: string; chosen: boolean }>; no_photographs: string[] };
}

const root = (code: string) => `${API_URL}/api/thanks/${encodeURIComponent(code)}`;
const absolute = <T extends { src: string }>(photos: T[]) => photos.map(photo => ({ ...photo, src: `${API_URL}${photo.src}` }));

/** The page behind a link, or null when it is not open. */
export async function readThanksPage(code: string): Promise<ThanksPageData | null> {
  const response = await fetchWithTimeout(root(code), { cache: 'no-store', credentials: 'omit', reportIncident: false });
  if (response.status === 404) return null;
  if (!response.ok) throw new ApiError('Could not open the page.', response.status);
  const page = await response.json() as ThanksPageData;
  return { ...page, photos: absolute(page.photos) };
}

const deviceKey = (code: string) => `teajia-thanks-${code}`;
function heldGuest(code: string): string | null {
  try { return localStorage.getItem(deviceKey(code)); } catch { return null; }
}

async function asGuest(code: string, path: string, init: RequestInit = {}): Promise<ThanksGuestState> {
  const held = heldGuest(code);
  const state = await authedFetch(`${root(code)}${path}`, {
    ...init, cache: 'no-store', headers: held ? { 'X-Teajia-Thanks-Guest': held } : {},
  }) as ThanksGuestState;
  if (state.guest) try { localStorage.setItem(deviceKey(code), state.guest); } catch { /* storage off: this visit only */ }
  return { ...state, photos: absolute(state.photos) };
}

export const thanksGuestApi = {
  read: (code: string) => asGuest(code, '/me'),
  save: (code: string, change: { name?: string; phone?: string; come_again?: boolean; keep?: true }) =>
    asGuest(code, '/me', { method: 'PUT', body: JSON.stringify(change) }),
  addPhoto: (code: string, photo: Blob, mayPost: boolean) => {
    const form = new FormData();
    form.append('image', photo, 'photo.jpg');
    return asGuest(code, `/photos${mayPost ? '?may_post=1' : ''}`, { method: 'POST', body: form });
  },
  removePhoto: (code: string, id: string) => asGuest(code, `/photos/${encodeURIComponent(id)}`, { method: 'DELETE' }),
};

// A tea kept here before there is an account waits on the device, and goes into
// the account the first time they are back signed in (the account's own list
// otherwise takes the place of what the device held).
const HELD_TEAS = 'teajia-thanks-teas';
export function heldTeas(): string[] {
  try {
    const held: unknown = JSON.parse(localStorage.getItem(HELD_TEAS) ?? '[]');
    return Array.isArray(held) ? held.filter((id): id is string => typeof id === 'string') : [];
  } catch { return []; }
}
export function holdTea(id: string, kept: boolean): void {
  const rest = heldTeas().filter(other => other !== id);
  try { localStorage.setItem(HELD_TEAS, JSON.stringify(kept ? [...rest, id] : rest)); } catch { /* storage off: this visit only */ }
}
export function takeHeldTeas(): string[] {
  const held = heldTeas();
  try { localStorage.removeItem(HELD_TEAS); } catch { /* nothing was held */ }
  return held;
}

const own = (tableId: string) => `${API_URL}/api/me/tables/${encodeURIComponent(tableId)}/thanks`;
export const hostThanksKey = (tableId: string) => ['host-table-thanks', tableId] as const;
export const hostThanksApi = {
  read: (tableId: string): Promise<HostThanks> => authedFetch(own(tableId)),
  open: (tableId: string, open: boolean): Promise<HostThanks> =>
    authedFetch(`${own(tableId)}/open`, { method: 'PUT', body: JSON.stringify({ open }) }),
  post: (tableId: string, change: { on: boolean; photos?: string[] }): Promise<HostThanks> =>
    authedFetch(`${own(tableId)}/post`, { method: 'PUT', body: JSON.stringify(change) }),
  addPhoto: (tableId: string, photo: Blob): Promise<HostThanks> => {
    const form = new FormData();
    form.append('image', photo, 'photo.jpg');
    return authedFetch(`${own(tableId)}/photos`, { method: 'POST', body: form });
  },
  showPhoto: (tableId: string, id: string, shown: boolean): Promise<HostThanks> =>
    authedFetch(`${own(tableId)}/photos/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify({ shown }) }),
  removePhoto: (tableId: string, id: string): Promise<HostThanks> =>
    authedFetch(`${own(tableId)}/photos/${encodeURIComponent(id)}`, { method: 'DELETE' }),
};
