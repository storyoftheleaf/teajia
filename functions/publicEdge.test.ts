import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { onRequest } from './api/[[path]]';

// The worker runs beside the database, so the copies of the reads that are the
// same for everyone are kept by this proxy, at the visitor's own edge.
describe('the /api proxy keeps public reads near the visitor', () => {
  const kept = new Map<string, Response>();
  let upstream = 0;
  beforeEach(() => {
    kept.clear(); upstream = 0;
    vi.stubGlobal('caches', { default: {
      match: async (key: Request) => kept.get(key.url)?.clone(),
      put: async (key: Request, response: Response) => { kept.set(key.url, response.clone()); },
    } });
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ read: ++upstream }, { headers: { 'Cache-Control': 'public, max-age=300' } })));
  });
  afterEach(() => vi.unstubAllGlobals());

  const visit = async (path: string, init?: RequestInit) => (await onRequest({
    request: new Request(`https://www.teajia.com${path}`, init),
    env: { WORKER_ORIGIN: 'https://worker.example' }, waitUntil: () => undefined,
  } as any)).json();

  it('answers the next visitor from the copy, and reads again after a signed-in write', async () => {
    expect(await visit('/api/s/teajia-bali')).toEqual({ read: 1 });
    expect(await visit('/api/s/teajia-bali')).toEqual({ read: 1 });
    await visit('/api/accounts/x', { method: 'PUT', body: '{}', headers: { Authorization: 'Bearer t' } });
    expect(await visit('/api/s/teajia-bali')).toEqual({ read: 3 });
  });

  it('reads the copy as nobody, so an owner\'s own answer is never the one kept', async () => {
    await visit('/api/tea-spaces', { headers: { Authorization: 'Bearer owner', 'X-Teajia-Account': 'shop' } });
    const [sent] = vi.mocked(fetch).mock.calls[0] as [Request];
    expect(sent.headers.has('Authorization')).toBe(false);
    expect(sent.headers.has('X-Teajia-Account')).toBe(false);
  });

  it('never keeps an invoice', async () => {
    const path = '/api/public/people/kenji/pay-access?t=abc&with=payment';
    expect(await visit(path)).toEqual({ read: 1 });
    expect(await visit(path)).toEqual({ read: 2 });
  });
});
