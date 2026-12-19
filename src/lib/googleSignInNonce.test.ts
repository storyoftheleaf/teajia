import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { googleSignInWasStartedHere, googleSignInHref, GOOGLE_SIGN_IN_NONCE_KEY } from './googleSignInNonce';

describe('a Google sign-in finishes only in the tab that started it', () => {
  beforeEach(() => {
    const store = new Map<string, string>();
    vi.stubGlobal('sessionStorage', {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    });
    vi.stubGlobal('window', { location: { href: 'https://www.teajia.com/signin' } });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('adds the nonce it keeps to the link, and accepts it back once', () => {
    const href = googleSignInHref('https://www.teajia.com/api/auth/google?return=%2Fsignin');
    const sent = new URL(href).searchParams.get('nonce');
    expect(sent).toMatch(/^[A-Za-z0-9_-]{16,64}$/);
    expect(new URL(href).searchParams.get('return')).toBe('/signin');
    expect(sessionStorage.getItem(GOOGLE_SIGN_IN_NONCE_KEY)).toBe(sent);
    expect(new URL(googleSignInHref(href)).searchParams.get('nonce')).toBe(sent);
    expect(googleSignInWasStartedHere(sent)).toBe(true);
    expect(googleSignInWasStartedHere(sent)).toBe(false);
  });

  it('refuses a token with no nonce, or another one', () => {
    expect(googleSignInWasStartedHere(null)).toBe(false);
    sessionStorage.setItem(GOOGLE_SIGN_IN_NONCE_KEY, 'mine-mine-mine-mine');
    expect(googleSignInWasStartedHere('theirs-theirs-theirs')).toBe(false);
  });
});
