import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { QueryClient } from '@tanstack/react-query';
import { shouldRetryQuery } from './serviceAvailability';
import { fetchStoreProduct } from './storefrontApi';
import { api, ensureTokenRefreshed, fetchWithTimeout, NETWORK_ERROR_EVENT, type ApiRequestInit } from './api';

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

describe('API transport failures and read budgets', () => {
  const dispatchEvent = vi.fn();
  let reportIncident: ReturnType<typeof vi.spyOn>;
  let testClock = Date.now();

  beforeEach(() => {
    vi.useFakeTimers();
    testClock += 60_000;
    vi.setSystemTime(testClock);
    dispatchEvent.mockReset();
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    vi.stubGlobal('localStorage', memoryStorage());
    vi.stubGlobal('sessionStorage', memoryStorage());
    vi.stubGlobal('navigator', { onLine: true });
    vi.stubGlobal('window', {
      addEventListener: vi.fn(),
      dispatchEvent,
      location: { origin: 'https://teajia.test' },
      removeEventListener: vi.fn(),
    });
    reportIncident = vi.spyOn(api.incidents, 'report').mockResolvedValue({} as never);
  });

  afterEach(() => {
    testClock = Math.max(testClock, Date.now());
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  function stallUntilAborted(_url: RequestInfo | URL, init?: RequestInit): Promise<Response> {
    return new Promise((_, reject) => {
      init?.signal?.addEventListener('abort', () => reject(init.signal!.reason));
    });
  }

  it('gives a stalled read a second connection within six seconds and finishes within twelve', async () => {
    vi.mocked(fetch).mockImplementation(stallUntilAborted);
    const start = Date.now();
    const elapsed = api.notes.getAll().catch(() => Date.now() - start);
    await vi.runAllTimersAsync();
    expect(await elapsed).toBeLessThanOrEqual(12_000);
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(reportIncident).toHaveBeenCalledTimes(1);
  });

  it('recovers a stalled read on the next connection without a network notice', async () => {
    vi.mocked(fetch).mockImplementationOnce(stallUntilAborted).mockResolvedValueOnce(Response.json({ notes: [] }));
    const start = Date.now();
    const outcome = api.notes.getAll().then(() => Date.now() - start);
    await vi.runAllTimersAsync();
    expect(await outcome).toBeLessThanOrEqual(6_000);
    expect(reportIncident).not.toHaveBeenCalled();
  });

  it('ends a stalled JSON body even after headers arrive', async () => {
    vi.mocked(fetch).mockImplementation(async (_, init) => new Response(new ReadableStream({
      start(controller) {
        init?.signal?.addEventListener('abort', () => controller.error(init.signal!.reason));
      },
    })));
    const failed = vi.fn();
    void api.notes.getAll().catch(failed);
    await vi.advanceTimersByTimeAsync(12_000);
    expect(failed).toHaveBeenCalledWith(expect.objectContaining({ message: expect.stringContaining('timed out') }));
    expect(reportIncident).toHaveBeenCalledTimes(1);
  });

  it('stops an offline foreground read after the first failed attempt', async () => {
    vi.stubGlobal('navigator', { onLine: false });
    const rejection = expect(api.notes.getAll()).rejects.toThrow("Couldn't reach the server");
    await vi.runAllTimersAsync();
    await rejection;
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it.each(['before', 'during', 'backoff'])('stops cancelled reads %s the request without retries or incidents', async when => {
    const controller = new AbortController();
    if (when === 'before') controller.abort();
    if (when === 'during') vi.mocked(fetch).mockImplementation(stallUntilAborted);
    const outcome = fetchWithTimeout('/api/read', { signal: controller.signal }).catch(error => error);
    await vi.advanceTimersByTimeAsync(1);
    controller.abort();
    await vi.runAllTimersAsync();
    expect(await outcome).toMatchObject({ name: 'AbortError' });
    expect(fetch).toHaveBeenCalledTimes(when === 'before' ? 0 : 1);
    expect(reportIncident).not.toHaveBeenCalled();
  });

  it('shares only simultaneous product lists in the same session, never completed data', async () => {
    vi.mocked(fetch).mockImplementation(async () => Response.json([]));
    const reads = [api.products.list(), api.products.list(), api.products.listPublic(), api.products.listPublic()];
    localStorage.setItem('teajia_token', 'another-session');
    reads.push(api.products.list());
    await Promise.all(reads);
    expect(fetch).toHaveBeenCalledTimes(3);
    await api.products.list();
    expect(fetch).toHaveBeenCalledTimes(4);
  });

  it.each(['teajia-bali', 'second-shop'])('bounds store product bodies and preserves missing items for %s', async slug => {
    vi.mocked(fetch).mockResolvedValueOnce(Response.json({ error: 'missing' }, { status: 404 }))
      .mockImplementation(async (_, init) => new Response(new ReadableStream({
        start(controller) {
          init?.signal?.addEventListener('abort', () => controller.error(init.signal!.reason));
        },
      })));
    await expect(fetchStoreProduct(slug, 'missing')).resolves.toBeNull();
    const failed = vi.fn();
    void fetchStoreProduct(slug, 'tea').catch(failed);
    await vi.advanceTimersByTimeAsync(12_000);
    expect(failed).toHaveBeenCalledWith(expect.objectContaining({ message: expect.stringContaining('timed out') }));
  });

  it('does not multiply timeouts in React Query', async () => {
    vi.mocked(fetch).mockImplementation(stallUntilAborted);
    const client = new QueryClient();
    const request = client.fetchQuery({
      queryKey: ['stalled'], retry: shouldRetryQuery,
      queryFn: ({ signal }) => fetchWithTimeout('/api/stalled', { signal }),
    });
    const rejection = expect(request).rejects.toThrow('timed out');
    await vi.runAllTimersAsync();
    await rejection;
    expect(fetch).toHaveBeenCalledTimes(2);
    client.clear();
  });

  it('never joins a pre-write list after a successful save', async () => {
    let finish!: (response: Response) => void;
    vi.mocked(fetch).mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }))
      .mockResolvedValueOnce(Response.json({ ok: true }))
      .mockResolvedValueOnce(Response.json(['current']));
    const earlier = api.products.list();
    await fetchWithTimeout('/api/products/tea', { method: 'PUT' });
    const current = api.products.list();
    finish(Response.json(['old']));
    await expect(current).resolves.toEqual(['current']);
    await expect(earlier).resolves.toEqual(['old']);
  });

  it('does not leave an interactive read waiting on a diagnostic probe or show a late error after recovery', async () => {
    let finishProbe!: (response: Response) => void;
    vi.mocked(fetch).mockImplementation(async url => {
      if (String(url).includes('probe=1')) return new Promise(resolve => { finishProbe = resolve; });
      throw new TypeError('Failed to fetch');
    });
    const failed = vi.fn();
    void api.notes.getAll().catch(failed);
    await vi.advanceTimersByTimeAsync(4_500);
    expect(failed).toHaveBeenCalledOnce();
    vi.mocked(fetch).mockResolvedValueOnce(Response.json({ notes: [] }));
    await api.notes.getAll();
    finishProbe(Response.json({}));
    await vi.runAllTimersAsync();
    expect(dispatchEvent).not.toHaveBeenCalledWith(expect.objectContaining({ type: NETWORK_ERROR_EVENT }));
    expect(reportIncident).toHaveBeenCalledOnce();
  });

  it('keeps the session on a stalled refresh body and releases bootstrap within twelve seconds', async () => {
    localStorage.setItem('teajia_token', 'stored-session');
    vi.mocked(fetch).mockImplementation(async (_, init) => new Response(new ReadableStream({
      start(controller) {
        init?.signal?.addEventListener('abort', () => controller.error(init.signal!.reason));
      },
    })));
    const start = Date.now();
    const result = ensureTokenRefreshed().then(status => ({ status, elapsed: Date.now() - start }));
    await vi.runAllTimersAsync();
    expect((await result).status).toBe('network_error');
    expect((await result).elapsed).toBeLessThanOrEqual(12_000);
    expect(localStorage.getItem('teajia_token')).toBe('stored-session');
  });

  it('throws without dispatching the global banner event', async () => {
    const syncNotes = api.notes.sync as (
      notes: Record<string, unknown>[],
      options?: Pick<ApiRequestInit, 'background'>,
    ) => Promise<void>;
    const request = syncNotes([], { background: true });
    const rejection = expect(request).rejects.toThrow("Couldn't reach the server");

    await vi.runAllTimersAsync();
    await rejection;

    expect(fetch).toHaveBeenCalledTimes(5);
    expect(fetch).not.toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ background: true }),
    );
    expect(dispatchEvent).not.toHaveBeenCalledWith(
      expect.objectContaining({ type: NETWORK_ERROR_EVENT }),
    );
  });

  it('also suppresses the banner when a background request times out', async () => {
    const timeoutError = new Error('aborted');
    timeoutError.name = 'AbortError';
    vi.mocked(fetch).mockRejectedValue(timeoutError);
    const syncNotes = api.notes.sync as (
      notes: Record<string, unknown>[],
      options?: Pick<ApiRequestInit, 'background'>,
    ) => Promise<void>;

    const request = syncNotes([], { background: true });
    const rejection = expect(request).rejects.toThrow('Request timed out');

    await vi.runAllTimersAsync();
    await rejection;

    expect(fetch).toHaveBeenCalledTimes(3);
    expect(dispatchEvent).not.toHaveBeenCalledWith(
      expect.objectContaining({ type: NETWORK_ERROR_EVENT }),
    );
  });

  it('gives import analysis one long attempt instead of restarting it every 15 seconds', async () => {
    vi.mocked(fetch).mockImplementation((input, init) => {
      if (String(input).includes('/version.json?probe=1')) return Promise.resolve(new Response('{}', { status: 200 }));
      return new Promise((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => {
          const error = new Error('aborted');
          error.name = 'AbortError';
          reject(error);
        });
      });
    });

    const outcome = api.curateImports.analyze('batch-long').catch(error => error as Error);

    await vi.advanceTimersByTimeAsync(15_500);
    expect(vi.mocked(fetch).mock.calls.filter(([input]) => String(input).includes('/batch-long/analyze'))).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(104_500);
    await expect(outcome).resolves.toMatchObject({ message: 'Request timed out. Please try again.' });
  });

  it('uses a successful site probe to classify an API failure and dispatches recovery after success', async () => {
    vi.mocked(fetch).mockImplementation((input) => {
      if (String(input).includes('/version.json?probe=1')) {
        return Promise.resolve(new Response('{}', { status: 200 }));
      }
      return Promise.reject(new TypeError('Failed to fetch'));
    });
    const request = api.notes.sync([]);
    const rejection = expect(request).rejects.toThrow("Couldn't reach the server");

    await vi.runAllTimersAsync();
    await rejection;

    expect(dispatchEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        type: NETWORK_ERROR_EVENT,
        detail: { kind: 'slow' },
      }),
    );

    dispatchEvent.mockClear();
    vi.mocked(fetch).mockResolvedValue(new Response(JSON.stringify({ notes: [] }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    }));

    await api.notes.getAll();

    expect(dispatchEvent).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'teajia:network-recovered' }),
    );
  });

  it('classifies a foreground transport failure as offline without probing when the browser is offline', async () => {
    vi.stubGlobal('navigator', { onLine: false });
    const request = api.notes.sync([]);
    const rejection = expect(request).rejects.toThrow("Couldn't reach the server");

    await vi.runAllTimersAsync();
    await rejection;

    expect(fetch).toHaveBeenCalledTimes(5);
    expect(dispatchEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        type: NETWORK_ERROR_EVENT,
        detail: { kind: 'offline' },
      }),
    );
    expect(reportIncident).toHaveBeenCalledTimes(1);
    expect(reportIncident).toHaveBeenCalledWith(expect.objectContaining({
      category: 'network',
      error_code: 'transport_failure',
      method: 'POST',
      route: '/api/notes/sync',
    }));
  });

  it('reports a server response once with request context', async () => {
    vi.mocked(fetch).mockImplementation(() => Promise.resolve(
      new Response(JSON.stringify({ error: 'Unavailable' }), {
        status: 503,
        headers: { 'Content-Type': 'application/json' },
      }),
    ));

    await expect(api.notes.getAll()).rejects.toMatchObject({ status: 503 });
    await expect(api.notes.getAll()).rejects.toMatchObject({ status: 503 });

    expect(reportIncident).toHaveBeenCalledTimes(1);
    expect(reportIncident).toHaveBeenCalledWith(expect.objectContaining({
      category: 'server',
      error_code: 'http_503',
      http_status: 503,
      method: 'GET',
      route: '/api/notes',
    }));
  });

  it('does not recurse when the incident endpoint itself fails', async () => {
    reportIncident.mockRestore();
    vi.mocked(fetch).mockResolvedValue(new Response(JSON.stringify({ error: 'Unavailable' }), {
      status: 503,
      headers: { 'Content-Type': 'application/json' },
    }));

    await expect(api.incidents.report({ signature: 'test' })).rejects.toMatchObject({ status: 503 });

    expect(fetch).toHaveBeenCalledTimes(1);
    expect(dispatchEvent).not.toHaveBeenCalledWith(
      expect.objectContaining({ type: NETWORK_ERROR_EVENT }),
    );
  });
});
