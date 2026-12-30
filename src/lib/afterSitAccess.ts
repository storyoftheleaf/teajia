import type { PublicSessionTea } from '../../shared/sessionTea';
import { API_URL, authedBlobFetch, authedFetch, fetchWithTimeout } from './api';

type AfterSitWindow = Window & { __teajiaAfterSit?: string };
let captured = { credential: '', revision: 0 };
let revision = 0;
const listeners = new Set<() => void>();

// The thank-you link, held for this tab, so signing in or joining from the
// after page comes back to the same sit: the address never carries it, and a
// sign-in may reload the page (Google does).
const HELD_KEY = 'teajia.afterSit';
const KEEP_KEY = 'teajia.afterSitKeep';
const credentialFormat = /^[a-f0-9]{64}$/;

function holdForTab(credential: string) {
  try { window.sessionStorage.setItem(HELD_KEY, credential); } catch { /* the link still works where it was opened */ }
}

function heldForTab() {
  try {
    const held = window.sessionStorage.getItem(HELD_KEY) ?? '';
    return credentialFormat.test(held) ? held : '';
  } catch {
    return '';
  }
}

export function captureAfterSitCredential() {
  const browser = window as AfterSitWindow;
  const opened = browser.__teajiaAfterSit ?? '';
  if (opened) holdForTab(opened);
  captured = { credential: opened || heldForTab(), revision: 0 };
  delete browser.__teajiaAfterSit;
  window.addEventListener('hashchange', () => {
    if (!/^\/after-sit\/?$/.test(location.pathname) || !/^#[a-f0-9]{64}$/.test(location.hash)) return;
    history.replaceState({ ...history.state, afterSitCredential: location.hash.slice(1) }, '', location.pathname + location.search);
    revision++;
    listeners.forEach(listener => listener());
  });
}

export function getAfterSitRevision() {
  return revision;
}

export function getAfterSitCredential() {
  return captured;
}

/** She chose "Keep this sit" while signed out: once she is signed in, the after page keeps it. */
export function askToKeepSit(credential: string) {
  holdForTab(credential);
  try { window.sessionStorage.setItem(KEEP_KEY, credential); } catch { /* she taps Keep again after signing in */ }
}

export function keepSitAsked(credential: string) {
  try { return window.sessionStorage.getItem(KEEP_KEY) === credential; } catch { return false; }
}

export function forgetKeepSit() {
  try { window.sessionStorage.removeItem(KEEP_KEY); } catch { /* nothing held */ }
}

/** The credential belongs to this recap's history entry. Never copy it to a tea link. */
export function currentAfterSitCredential(state: { afterSitCredential?: unknown } | null) {
  // A link opened in a tab already on this page draws once before `hashchange` moves its credential into history.
  const inAddress = /^\/after-sit\/?$/.test(location.pathname) ? location.hash.slice(1) : '';
  const credential: unknown = credentialFormat.test(inAddress) ? inAddress : history.state?.afterSitCredential ?? state?.afterSitCredential;
  return typeof credential === 'string' && /^[a-f0-9]{64}$/.test(credential) ? credential : '';
}

export function subscribeAfterSitCredential(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export type AfterSitRecap = {
  event: { id: string; title: string; event_date: string };
  host_note: string | null;
  /**
   * `path` is the tea's own page when it has a public one; `kept` is filled
   * only when the caller is signed in (Launch 1, src/lib/firstTable.ts).
   */
  teas: Array<{ id: string; name: string; path?: string | null; kept?: boolean }>;
  /** The same teas as the shop's own rows, when the shop's reader resolved them. */
  served?: PublicSessionTea[];
  playlist_url?: string | null;
  reading?: { slug: string; title: string } | null;
  /** Carried as `via` on the thank-you's tea links; never the seat's secret. */
  thanks_ref?: string | null;
  /** Launch 3 (J8): the session was a tasting; `journal_teas` are the poured teas that have a record. */
  is_tasting?: boolean;
  journal_teas?: Array<{ id: string; name: string; product_id: string }>;
  /**
   * Who holds the seat behind the link, as the caller sees it: 'open' is a
   * seat nobody's account holds yet (a guest who asked with a name and a
   * number), which she can keep in her own account. Absent on a party link.
   */
  seat?: 'yours' | 'taken' | 'open';
  /** Where the sit leads on, each only when it is public: the host's published page, the public recap, the shown tea space. */
  host?: { slug: string; name: string };
  recap_slug?: string;
  space?: { id: string; name: string };
};

/**
 * `signInToken` is passed when the guest is signed in, so the recap can say
 * whether the seat is hers and (Launch 1) which teas are already in her Tea Chest.
 */
export async function lookupAfterSitRecap(credential: string, signInToken?: string | null) {
  const response = await fetchWithTimeout(`${API_URL}/api/after-sit/recap`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(signInToken ? { Authorization: `Bearer ${signInToken}` } : {}) },
    body: JSON.stringify({ credential }),
    cache: 'no-store',
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    reportIncident: false,
  });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error('The recap could not be loaded.');
  return response.json() as Promise<AfterSitRecap>;
}

/**
 * The guest's own seat link after the sit: a thank-you link for this seat when
 * the host marked them as come to a finished sit, else null (the seat page
 * keeps its own ending).
 */
export async function afterSitFromSeat(seatToken: string, signal: AbortSignal) {
  const response = await fetchWithTimeout(`${API_URL}/api/rsvp/${encodeURIComponent(seatToken)}/after-sit`, {
    method: 'POST',
    cache: 'no-store',
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    reportIncident: false,
    signal,
  });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error('The recap could not be loaded.');
  const data = await response.json() as { credential?: unknown };
  return typeof data.credential === 'string' && /^[a-f0-9]{64}$/.test(data.credential) ? data.credential : null;
}

export async function afterSitDeviceKey(credential: string) {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`device:${credential}`));
  return `teajia-after-sit-${Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, '0')).join('')}`;
}

/**
 * Keep this sit in the signed-in account: the thank-you link proves the seat,
 * and a seat no account holds yet is linked to hers. Refused (409) when
 * another account holds it.
 */
export function keepSitInAccount(credential: string, identity: { accountId: string | null; userId: string }) {
  return authedFetch(`${API_URL}/api/after-sit/claim`, {
    expectedAuth: identity, cache: 'no-store', referrerPolicy: 'no-referrer', reportIncident: false,
    method: 'POST', body: JSON.stringify({ credential }), retryTimeouts: true,
  }) as Promise<{ seat: 'yours' }>;
}

/** One photograph from the table. `taker_first_name` is present only when the taker chose to show it. */
export type SessionGalleryPhoto = { id: string; alt_text: string; taker_first_name: string | null; own: boolean };
export type SessionGallery = { photos: SessionGalleryPhoto[]; can_add: boolean; waiting: boolean };
type GalleryIdentity = { accountId: string | null; userId: string };

const galleryEndpoint = `${API_URL}/api/after-sit/gallery`;
const galleryOptions = (credential: string, body: object, expectedAuth: GalleryIdentity, signal?: AbortSignal) => ({
  expectedAuth, cache: 'no-store', referrerPolicy: 'no-referrer', reportIncident: false, background: true,
  method: 'POST', body: JSON.stringify({ credential, ...body }), signal,
} as const);

/**
 * Launch 3 (J7): the session gallery on the after-sit page. Read by a signed-in
 * person holding a seat link for this session (the booking's own or a personal
 * party link). Photographs are offered and withdrawn through the Guest Book.
 */
export const sessionGalleryApi = {
  list: async (credential: string, identity: GalleryIdentity, signal?: AbortSignal): Promise<SessionGallery> => {
    const gallery = await authedFetch(galleryEndpoint, galleryOptions(credential, { action: 'read' }, identity, signal)) as Partial<SessionGallery> | null;
    return {
      photos: Array.isArray(gallery?.photos) ? gallery.photos : [],
      can_add: gallery?.can_add === true,
      waiting: gallery?.waiting === true,
    };
  },
  bytes: (credential: string, grantId: string, identity: GalleryIdentity, signal?: AbortSignal) =>
    authedBlobFetch(galleryEndpoint, galleryOptions(credential, { action: 'bytes', grantId }, identity, signal)),
  /** Keeps this sit's setup privately (a no-op when already kept): a photograph is saved there before it is offered. */
  keepSetup: (credential: string, identity: GalleryIdentity) =>
    authedFetch(`${API_URL}/api/after-sit/setup`, {
      expectedAuth: identity, cache: 'no-store', referrerPolicy: 'no-referrer', reportIncident: false,
      method: 'POST', body: JSON.stringify({ credential, action: 'save' }), retryTimeouts: true,
    }),
};
