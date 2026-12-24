import { afterEach, beforeEach, expect, it, vi } from 'vitest';

vi.mock('./api', () => ({ hasToken: () => false }));

const reload = vi.fn();
const origin = 'https://teajia.com';
const file = '/assets/useBlobObjectUrl-BLSwrNj_.js';

class Link {
  constructor(readonly href: string, readonly rel = 'modulepreload') {}
  relList = { contains: (name: string) => this.rel === name };
}

beforeEach(() => {
  vi.resetModules();
  vi.useFakeTimers();
  reload.mockClear();
  vi.stubGlobal('navigator', {});
  vi.stubGlobal('window', { location: { reload, origin } });
  vi.stubGlobal('HTMLLinkElement', Link);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it('refreshes only failed local build modules, once, on explicit recovery', async () => {
  const { rememberFailedModule, clearStaleAppCaches, recoverAndReload } = await import('./recoverFromChunkError');
  const read = vi.fn();
  const fetch = vi.fn(async () => ({ ok: true, arrayBuffer: read }));
  vi.stubGlobal('fetch', fetch);
  const fail = (target: unknown) => rememberFailedModule({ target } as Event);
  fail(new Link(origin + file));
  fail(new Link(origin + file));
  fail(new Link(origin + file + '?token=private'));
  fail(new Link(origin + '.example.org' + file));
  fail(new Link(origin + '/api' + file));
  fail(new Link(origin + '/assets/other.js'));
  fail(new Link(origin + '/assets/screen-DwAoxKp8.css', 'stylesheet'));
  fail(new Link(origin + '/assets/other-DwAoxKp8.js', 'preload'));
  fail({ src: origin + '/assets/image-DwAoxKp8.js' });
  await clearStaleAppCaches();
  expect(fetch).not.toHaveBeenCalled();
  expect(reload).not.toHaveBeenCalled();
  await recoverAndReload();
  expect(fetch).toHaveBeenCalledExactlyOnceWith(file, expect.objectContaining({
    cache: 'reload', mode: 'same-origin', redirect: 'error',
  }));
  expect(read).toHaveBeenCalledOnce();
  expect(reload).toHaveBeenCalledOnce();
});

it('also collects route preloads that failed before the app started', async () => {
  const { watchFailedModules, recoverAndReload } = await import('./recoverFromChunkError');
  const fetch = vi.fn(async (_path: string) => new Response(null));
  vi.stubGlobal('fetch', fetch);
  const addEventListener = vi.fn();
  vi.stubGlobal('window', { location: { reload, origin }, addEventListener });
  const early = new Link(origin + file);
  vi.stubGlobal('document', { head: {
    querySelectorAll: (query: string) => query === 'link[data-preload-failed]' ? [early, new Link(origin + file + '?private')] : [],
  } });
  watchFailedModules();
  expect(addEventListener).toHaveBeenCalledWith('error', expect.any(Function), true);
  const listener = addEventListener.mock.calls[0][1];
  listener({ target: new Link(origin + '/assets/Shop-DwAoxKp8.js') });
  expect(fetch).not.toHaveBeenCalled();
  await recoverAndReload();
  expect(fetch.mock.calls.map(([path]) => path)).toEqual([file, '/assets/Shop-DwAoxKp8.js']);
  expect(reload).toHaveBeenCalledOnce();
});

it('keeps the current screen if offline at the tap or when the refresh finishes', async () => {
  const { rememberFailedModule, recoverAndReload } = await import('./recoverFromChunkError');
  const connection = { onLine: false };
  vi.stubGlobal('navigator', connection);
  const fetch = vi.fn(async () => {
    connection.onLine = false;
    return new Response(null);
  });
  vi.stubGlobal('fetch', fetch);
  rememberFailedModule({ target: new Link(origin + file) } as unknown as Event);
  await recoverAndReload();
  expect(fetch).not.toHaveBeenCalled();
  expect(reload).not.toHaveBeenCalled();
  connection.onLine = true;
  await recoverAndReload();
  expect(fetch).toHaveBeenCalledOnce();
  expect(reload).not.toHaveBeenCalled();
  connection.onLine = true;
  fetch.mockResolvedValueOnce(new Response(null));
  await recoverAndReload();
  expect(reload).toHaveBeenCalledOnce();
});

it('keeps the most recent failed modules when a connection drops during many preloads', async () => {
  const { rememberFailedModule, recoverAndReload } = await import('./recoverFromChunkError');
  const fetch = vi.fn(async (_path: string) => new Response(null, { status: 404 }));
  vi.stubGlobal('fetch', fetch);
  for (const n of [0, 1, 2, 3, 4, 5, 6, 7, 0, 8]) {
    const target = new Link(origin + '/assets/route' + n + '-DwAoxKp8.js');
    rememberFailedModule({ target } as unknown as Event);
  }
  await recoverAndReload();
  const paths = fetch.mock.calls.map(([path]) => path);
  expect(paths).toHaveLength(8);
  expect(paths).toContain('/assets/route0-DwAoxKp8.js');
  expect(paths).not.toContain('/assets/route1-DwAoxKp8.js');
  expect(paths).toContain('/assets/route8-DwAoxKp8.js');
  expect(reload).toHaveBeenCalledOnce();
});

it('honours the cache deadline even after two taps, an offline request and a stalled response body', async () => {
  const { rememberFailedModule, recoverAndReload } = await import('./recoverFromChunkError');
  const fetch = vi.fn()
    .mockRejectedValueOnce(new TypeError('Offline'))
    .mockResolvedValueOnce({ ok: true, arrayBuffer: () => new Promise(() => {}) });
  vi.stubGlobal('fetch', fetch);
  for (const path of [file, '/assets/useTastingCount-DwAoxKp8.js']) {
    rememberFailedModule({ target: new Link(origin + path) } as unknown as Event);
  }
  const recovery = Promise.all([recoverAndReload(), recoverAndReload()]);
  await vi.advanceTimersByTimeAsync(1_999);
  expect(fetch).toHaveBeenCalledTimes(2);
  expect(reload).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(1);
  expect(reload).toHaveBeenCalledOnce();
  expect(fetch.mock.calls[1][1].signal.aborted).toBe(true);
  await recovery;
});
