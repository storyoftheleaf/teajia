import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api, authedFetch, clearToken, currentSignInToken, ensureTokenRefreshed, hydrateAccountStateFromToken, setToken } from './api';
import { useAppStore } from './store';
import type { Bundle } from '../types';

function storage() {
  const values = new Map<string, string>();
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value); },
    removeItem: (key: string) => { values.delete(key); },
  };
}

function token(userId: string, accountId: string, bundles?: Bundle[]) {
  return `header.${btoa(JSON.stringify({
    sub: userId,
    active_account_id: accountId,
    memberships: bundles ? [{ account_id: accountId, account_name: accountId, role: 'staff', bundles }] : undefined,
  }))}.signature`;
}

const originalToken = token('original-owner', 'origin');

function pendingResponse() {
  let finish!: (response: Response) => void;
  const wait = new Promise<Response>(resolve => { finish = resolve; });
  return { wait, finish };
}

describe('switching the active account', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', storage());
    vi.stubGlobal('sessionStorage', storage());
    vi.stubGlobal('window', { dispatchEvent: vi.fn(), location: { origin: 'https://test' } });
    vi.stubGlobal('navigator', { onLine: true });
    setToken(originalToken);
  });

  afterEach(() => {
    clearToken();
    vi.unstubAllGlobals();
  });

  it('keeps the more recent table selection when its reply returns first', async () => {
    const first = pendingResponse();
    const second = pendingResponse();
    const fetch = vi.fn().mockReturnValueOnce(first.wait).mockReturnValueOnce(second.wait);
    vi.stubGlobal('fetch', fetch);
    const earlier = api.accounts.switch('first');
    const later = api.accounts.switch('second');
    await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(2));
    const recent = token('original-owner', 'second');
    second.finish(Response.json({ token: recent }));
    await expect(later).resolves.toEqual({ token: recent });
    first.finish(Response.json({ token: token('original-owner', 'first') }));
    await expect(earlier).rejects.toMatchObject({ name: 'AbortError' });
    expect(currentSignInToken()).toBe(recent);
  });

  it('does not replay an order mutation when refresh changed the active table', async () => {
    const fallback = token('original-owner', 'fallback');
    const fetch = vi.fn()
      .mockResolvedValueOnce(Response.json({ code: 'auth_expired' }, { status: 401 }))
      .mockResolvedValueOnce(Response.json({ token: fallback }))
      .mockResolvedValueOnce(Response.json({ success: true }));
    vi.stubGlobal('fetch', fetch);

    await expect(authedFetch('https://test/api/invoices/fixture/fulfill', {
      method: 'POST',
      body: JSON.stringify({}),
    })).rejects.toMatchObject({ name: 'AbortError' });
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(currentSignInToken()).toBe(fallback);
  });

  it('does not restore revoked membership from a renewal already in flight', async () => {
    hydrateAccountStateFromToken();
    expect(useAppStore.getState().activeAccountId).toBe('origin');
    const preRemoval = pendingResponse();
    const fallback = token('original-owner', 'fallback');
    const fetch = vi.fn()
      .mockReturnValueOnce(preRemoval.wait)
      .mockResolvedValueOnce(Response.json({ code: 'account_access_denied', details: { account_id: 'origin' } }, { status: 403 }))
      .mockResolvedValueOnce(Response.json({ token: fallback }));
    vi.stubGlobal('fetch', fetch);

    const oldRenewal = ensureTokenRefreshed();
    await expect(authedFetch('https://test/api/invoices')).rejects.toMatchObject({ status: 403 });
    expect(useAppStore.getState().activeAccountId).toBeNull();
    hydrateAccountStateFromToken();
    expect(useAppStore.getState().activeAccountId).toBeNull();
    const selected: Array<string | null> = [];
    const unsubscribe = useAppStore.subscribe(state => { selected.push(state.activeAccountId); });
    try {
      preRemoval.finish(Response.json({ token: originalToken + '-old-renewal' }));
      await oldRenewal;
      await vi.waitFor(() => expect(currentSignInToken()).toBe(fallback));
      expect(selected).not.toContain('origin');
      expect(useAppStore.getState().activeAccountId).toBe('fallback');
      expect(fetch).toHaveBeenCalledTimes(3);
    } finally {
      unsubscribe();
    }
  });

  it('keeps the retained bundles when a renewal began before one bundle was revoked', async () => {
    const withSell = token('original-owner', 'origin', ['stock', 'sell']);
    const stockOnly = token('original-owner', 'origin', ['stock']);
    setToken(withSell);
    hydrateAccountStateFromToken();
    const old = pendingResponse();
    const fetch = vi.fn()
      .mockReturnValueOnce(old.wait)
      .mockResolvedValueOnce(Response.json({
        code: 'insufficient_bundle', details: { account_id: 'origin', required_bundle: 'sell' },
      }, { status: 403 }))
      .mockResolvedValueOnce(Response.json({ token: stockOnly }));
    vi.stubGlobal('fetch', fetch);

    const previousRenewal = ensureTokenRefreshed();
    await expect(authedFetch('https://test/api/invoices')).rejects.toMatchObject({ status: 403 });
    hydrateAccountStateFromToken();
    expect(useAppStore.getState().activeAccountId).toBe('origin');
    expect(useAppStore.getState().memberships[0].bundles).toEqual(['stock']);
    const observed: (Bundle[] | undefined)[] = [];
    const unsubscribe = useAppStore.subscribe(state => { observed.push(state.memberships[0]?.bundles); });
    try {
      old.finish(Response.json({ token: withSell + '-old-renewal' }));
      await previousRenewal;
      await vi.waitFor(() => expect(currentSignInToken()).toBe(stockOnly));
      expect(observed).not.toContainEqual(['stock', 'sell']);
      expect(fetch).toHaveBeenCalledTimes(3);
    } finally {
      unsubscribe();
    }
  });

  it('leaves the current shop alone when a request to another shop lacks Sell', async () => {
    const withSell = token('original-owner', 'origin', ['stock', 'sell']);
    setToken(withSell);
    hydrateAccountStateFromToken();
    const fetch = vi.fn().mockResolvedValue(Response.json({
      code: 'insufficient_bundle', details: { account_id: 'other', required_bundle: 'sell' },
    }, { status: 403 }));
    vi.stubGlobal('fetch', fetch);

    await expect(authedFetch('https://test/api/invoices', {
      headers: { 'X-Teajia-Account': 'other' },
    })).rejects.toMatchObject({ status: 403 });
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(currentSignInToken()).toBe(withSell);
    expect(useAppStore.getState().memberships[0].bundles).toEqual(['stock', 'sell']);
  });

  it('keeps the new person if an old refreshed request is later denied', async () => {
    const renewed = token('original-owner', 'origin') + '-refreshed';
    const oldRetry = pendingResponse();
    const fetch = vi.fn()
      .mockResolvedValueOnce(Response.json({ error: 'Expired' }, { status: 401 }))
      .mockResolvedValueOnce(Response.json({ token: renewed }))
      .mockReturnValueOnce(oldRetry.wait);
    vi.stubGlobal('fetch', fetch);
    const earlier = api.accounts.switch('first');
    await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(3));
    const next = token('next-owner', 'shop-c');
    setToken(next);
    oldRetry.finish(Response.json({ error: 'Expired' }, { status: 401 }));
    await expect(earlier).rejects.toMatchObject({ name: 'AbortError' });
    expect(currentSignInToken()).toBe(next);
  });
});
