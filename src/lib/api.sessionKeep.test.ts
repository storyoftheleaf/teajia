import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { authedFetch, ensureTokenRefreshed, SESSION_EXPIRED_EVENT, setToken } from './api';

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
    setToken(token(1));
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

  it('keeps one refused read from renewing the same session over and over', async () => {
    let refreshes = 0;
    let reads = 0;
    fetchMock.mockImplementation(async (input: RequestInfo | URL) => {
      if (String(input).endsWith('/api/auth/refresh')) return reply(200, { token: token(++refreshes + 1) });
      reads++;
      return reply(401, { error: 'Not available for this person.' });
    });
    for (const url of ['/api/notes', '/api/notes?page=2', '/api/notes']) {
      await expect(authedFetch(url)).rejects.toMatchObject({ status: 401 });
    }
    expect(refreshes).toBe(1);
    expect(reads).toBe(4); // Three real reads and one retry.
    expect(expired()).toBe(false);
    await expect(authedFetch('/api/other')).rejects.toMatchObject({ status: 401 });
    expect(refreshes).toBe(2);
    setToken(token(9));
    await expect(authedFetch('/api/notes')).rejects.toMatchObject({ status: 401 });
    expect(refreshes).toBe(3);
  });

  it('does not suppress renewal for a write to the same path', async () => {
    const denied = () => reply(401, { error: 'Unavailable' });
    fetchMock.mockResolvedValueOnce(denied())
      .mockResolvedValueOnce(reply(200, { token: token(2) }))
      .mockResolvedValueOnce(denied())
      .mockResolvedValueOnce(denied())
      .mockResolvedValueOnce(reply(200, { token: token(3) }))
      .mockResolvedValueOnce(reply(200, { saved: true }));
    await expect(authedFetch('/api/notes')).rejects.toMatchObject({ status: 401 });
    await expect(authedFetch('/api/notes', { method: 'POST' })).resolves.toEqual({ saved: true });
    expect(localStorage.getItem('teajia_token')).toBe(token(3));
  });

  it('allows the read to recover, and honors a later session rejection', async () => {
    const denied = () => reply(401, { error: 'Unavailable' });
    fetchMock.mockResolvedValueOnce(denied())
      .mockResolvedValueOnce(reply(200, { token: token(2) }))
      .mockResolvedValueOnce(denied())
      .mockResolvedValueOnce(reply(200, { ok: true }))
      .mockResolvedValueOnce(denied())
      .mockResolvedValueOnce(reply(401, { code: 'auth_session_invalid' }));
    await expect(authedFetch('/api/recover')).rejects.toMatchObject({ status: 401 });
    await expect(authedFetch('/api/recover')).resolves.toEqual({ ok: true });
    await expect(authedFetch('/api/recover')).rejects.toMatchObject({ status: 401 });
    expect(expired()).toBe(true);
  });

  it('tries a fresh session again after the short refusal window', async () => {
    let refreshes = 0;
    fetchMock.mockImplementation(async (input: RequestInfo | URL) =>
      String(input).endsWith('/api/auth/refresh')
        ? reply(200, { token: token(++refreshes + 1) })
        : reply(401, { error: 'Still unavailable' }));
    const now = Date.now();
    const time = vi.spyOn(Date, 'now').mockReturnValue(now);
    try {
      await expect(authedFetch('/api/recheck')).rejects.toMatchObject({ status: 401 });
      await expect(authedFetch('/api/recheck')).rejects.toMatchObject({ status: 401 });
      expect(refreshes).toBe(1);
      time.mockReturnValue(now + 61_000);
      await expect(authedFetch('/api/recheck')).rejects.toMatchObject({ status: 401 });
      expect(refreshes).toBe(2);
    } finally { time.mockRestore(); }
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
