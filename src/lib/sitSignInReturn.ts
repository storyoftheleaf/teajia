import { safeAuthReturnTo } from './authNavigation';

export type SitSignInReturn = { path: string; afterSitCredential?: string };

export function readSitSignInReturn(value: unknown): SitSignInReturn | null {
  if (!value || typeof value !== 'object' || !('path' in value)) return null;
  const path = safeAuthReturnTo(value.path);
  if (!path) return null;
  const url = new URL(path, 'https://teajia.com');
  if (/^\/m\/[^/]+$/.test(url.pathname) && !url.hash) return { path };
  const credential = 'afterSitCredential' in value ? value.afterSitCredential : null;
  if (path !== '/after-sit' || typeof credential !== 'string' || !/^[a-f0-9]{64}$/.test(credential)) return null;
  return { path, afterSitCredential: credential };
}

// Google sees only a random reference. The private destination stays in the app tab.
export function sitOAuthReturn(nonce: string) {
  return `/after-sit?resume=${nonce}`;
}

const SIT_OAUTH_KEY = 'teajia-sit-signin';

function isSitOAuthReturn(returnTo: string | null) {
  return /^\/after-sit\?resume=[a-f0-9-]{36}$/.test(returnTo ?? '');
}

export function holdSitOAuthReturn(returnTo: string, sit: SitSignInReturn) {
  if (!isSitOAuthReturn(returnTo)) return;
  try { sessionStorage.setItem(SIT_OAUTH_KEY, JSON.stringify({ returnTo, sit })); }
  catch { /* storage unavailable */ }
}

export function readSitOAuthReturn(returnTo: string | null) {
  if (!isSitOAuthReturn(returnTo)) return null;
  try {
    const pending = JSON.parse(sessionStorage.getItem(SIT_OAUTH_KEY) ?? 'null');
    return pending?.returnTo === returnTo ? readSitSignInReturn(pending.sit) : null;
  } catch { return null; }
}

export function clearSitOAuthReturn(returnTo: string | null) {
  if (!readSitOAuthReturn(returnTo)) return;
  try { sessionStorage.removeItem(SIT_OAUTH_KEY); } catch { /* storage unavailable */ }
}
