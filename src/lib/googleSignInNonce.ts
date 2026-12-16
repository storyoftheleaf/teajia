// A Google sign-in finishes only in the browser tab that started it. The tab
// keeps a nonce, sends it with /api/auth/google, and the worker hands it
// back beside the token (signed into the state). A token from a sign-in that
// someone else started, sent as a crafted link, comes back with no nonce or
// theirs, and is refused instead of signing the visitor into their account.
const KEY = 'teajia.googleSignInNonce';

function freshNonce(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(18));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** The Continue with Google link's address with this tab's nonce added. Keeps one nonce per tab until a
 * sign-in returns, so it is safe to call on every render, and a middle-click or "open in new tab" still
 * carries it (no click handler is needed). */
export function googleSignInHref(href: string): string {
  let nonce: string | null = null;
  try {
    nonce = sessionStorage.getItem(KEY);
    if (!nonce) { nonce = freshNonce(); sessionStorage.setItem(KEY, nonce); }
  } catch { return href; }
  const url = new URL(href, window.location.href);
  url.searchParams.set('nonce', nonce);
  return url.toString();
}

/** True only when the returned nonce is the one this tab started with. Spends it either way. */
export function googleSignInWasStartedHere(returnedNonce: string | null): boolean {
  let started: string | null = null;
  try { started = sessionStorage.getItem(KEY); sessionStorage.removeItem(KEY); } catch { /* storage refused */ }
  return !!started && started === returnedNonce;
}

export const GOOGLE_SIGN_IN_NONCE_KEY = KEY;
