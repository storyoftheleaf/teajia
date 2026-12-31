import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

function storage(): Storage {
  const values = new Map<string, string>();
  return {
    get length() { return values.size; }, clear: () => values.clear(),
    getItem: key => values.get(key) ?? null, key: index => [...values.keys()][index] ?? null,
    removeItem: key => { values.delete(key); }, setItem: (key, value) => { values.set(key, value); },
  };
}

const credential = 'a'.repeat(64);

function openPage(opened?: string) {
  vi.stubGlobal('window', {
    sessionStorage: globalThis.sessionStorage,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
    location: { origin: 'https://teajia.com', pathname: '/after-sit', search: '', hash: '' },
    __teajiaAfterSit: opened,
  });
}

describe('the thank-you link across signing in', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.stubGlobal('sessionStorage', storage());
    vi.stubGlobal('localStorage', storage());
  });
  afterEach(() => vi.unstubAllGlobals());

  it('comes back to the same sit after a reload, and keeps the sit only when she asked', async () => {
    openPage(credential);
    let access = await import('./afterSitAccess');
    access.captureAfterSitCredential();
    expect(access.getAfterSitCredential().credential).toBe(credential);
    expect(access.keepSitAsked(credential)).toBe(false);
    access.askToKeepSit(credential);

    // Signing in may reload the page with no fragment: the tab still holds the link.
    vi.resetModules();
    openPage();
    access = await import('./afterSitAccess');
    access.captureAfterSitCredential();
    expect(access.getAfterSitCredential().credential).toBe(credential);
    expect(access.keepSitAsked(credential)).toBe(true);
    access.forgetKeepSit();
    expect(access.keepSitAsked(credential)).toBe(false);
  });

  it('holds nothing that is not a thank-you link', async () => {
    sessionStorage.setItem('teajia.afterSit', 'not-a-link');
    openPage();
    const access = await import('./afterSitAccess');
    access.captureAfterSitCredential();
    expect(access.getAfterSitCredential().credential).toBe('');
  });

  it('reads a link opened in the same tab before the address is cleaned', async () => {
    openPage();
    const access = await import('./afterSitAccess');
    vi.stubGlobal('history', { state: null });
    vi.stubGlobal('location', { pathname: '/after-sit', hash: `#${credential}` });
    expect(access.currentAfterSitCredential(null)).toBe(credential);
    vi.stubGlobal('location', { pathname: '/shop', hash: `#${credential}` });
    expect(access.currentAfterSitCredential(null)).toBe('');
    vi.stubGlobal('location', { pathname: '/after-sit', hash: '#teas' });
    vi.stubGlobal('history', { state: { afterSitCredential: credential } });
    expect(access.currentAfterSitCredential(null)).toBe(credential);
  });
});
