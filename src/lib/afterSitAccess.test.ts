import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { afterSitFromSeat } from './afterSitAccess';
import { fetchWithTimeout } from './api';

vi.mock('./api', () => ({ API_URL: '', fetchWithTimeout: vi.fn() }));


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
});

describe('recap from a finished seat', () => {
  it('lets a temporary failure reach the retry control', async () => {
    const signal = new AbortController().signal;
    vi.mocked(fetchWithTimeout).mockResolvedValueOnce(new Response(null, { status: 503 }));
    await expect(afterSitFromSeat('fixture-seat', signal)).rejects.toThrow('The recap could not be loaded.');
    expect(fetchWithTimeout).toHaveBeenLastCalledWith('/api/rsvp/fixture-seat/after-sit', expect.objectContaining({ signal }));
  });

  it('uses the older seat view if no recap is available', async () => {
    vi.mocked(fetchWithTimeout).mockResolvedValueOnce(new Response(null, { status: 404 }));
    await expect(afterSitFromSeat('fixture-seat', new AbortController().signal)).resolves.toBeNull();
  });
});
