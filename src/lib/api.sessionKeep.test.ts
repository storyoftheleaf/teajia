import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { authedFetch, ensureTokenRefreshed, SESSION_EXPIRED_EVENT } from './api';

// A person stays signed in for weeks. Only the refresh route's own 401 ends a
// session on this device (2026-12-14: valid sessions were being cleared).

function memoryStorage(): Storage {
  const values = new Map<string, string>();
  return {
    get length() { return values.size; },
    clear: () => values.clear(),
    getItem: key => values.get(key) ?? null,
    key: index => Array.from(values.keys())[index] ?? null,
    removeItem: key => { values.delete(key); },
    setItem: (key, value) => { values.set(key, value); },
  };
}

const b64 = (value: unknown) => btoa(JSON.stringify(value));
// One expiry for the whole file: reading the clock per call made token(2) differ from the
// refreshed token whenever the test crossed a second boundary (red in CI on PR 1010).
const exp = Math.floor(Date.now() / 1000) + 30 * 86400;
const token = (n: number) => `${b64({ alg: 'HS256' })}.${b64({ sub: 'u1', exp, n })}.sig`;
const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

describe('signed-in sessions survive refusals that are not about the session', () => {
  const dispatchEvent = vi.fn();
  const fetchMock = vi.fn();

  beforeEach(() => {
    dispatchEvent.mockReset();
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
    vi.stubGlobal('localStorage', memoryStorage());
    vi.stubGlobal('sessionStorage', memoryStorage());
    vi.stubGlobal('navigator', { onLine: true });
    vi.stubGlobal('window', {
      addEventListener: vi.fn(),
      dispatchEvent,
      location: { origin: 'https://teajia.test' },
      removeEventListener: vi.fn(),
    });
    localStorage.setItem('teajia_token', token(1));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const expired = () => dispatchEvent.mock.calls.some(([event]) => event?.type === SESSION_EXPIRED_EVENT);

  it('keeps the session when a route still refuses after a good refresh', async () => {
    fetchMock.mockImplementation(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith('/api/auth/refresh')) return reply(200, { token: token(2) });
      return reply(401, { error: 'Sign in to your personal account.' });
    });
    await expect(authedFetch('/api/somewhere')).rejects.toMatchObject({ status: 401 });
    expect(localStorage.getItem('teajia_token')).toBe(token(2));
    expect(expired()).toBe(false);
  });

  it('keeps the session when the refresh route is rate limited', async () => {
    fetchMock.mockResolvedValueOnce(reply(429, { error: 'Too many requests' }));
    await expect(ensureTokenRefreshed()).resolves.toBe('network_error');
    expect(localStorage.getItem('teajia_token')).toBe(token(1));
  });

  it('ends the session when the refresh route itself rejects the token', async () => {
    fetchMock.mockImplementation(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith('/api/auth/refresh')) return reply(401, { error: 'Invalid or expired token' });
      return reply(401, { error: 'Unauthorized', code: 'auth_expired' });
    });
    await expect(authedFetch('/api/somewhere')).rejects.toMatchObject({ status: 401 });
    expect(localStorage.getItem('teajia_token')).toBeNull();
    expect(expired()).toBe(true);
  });
});
