/**
 * The browser's half of publishing from the page (migration 0030).
 *
 * What this pins: the stored states are read once and override the map in
 * both directions; a failed or fresh lookup cannot reuse verified access; a visitor's route waits while the read is
 * in flight instead of flashing the wrong page; unverified owner claims never bypass that wait; and a
 * press updates every reader at once.
 *
 * The real store and the real gate hook run here. Only `fetch` and the one
 * authenticated write are stubbed, since the network is the thing being
 * simulated, and storage is a plain map so the real hook reads a real token.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const store = vi.hoisted(() => {
  const map = new Map<string, string>();
  const storage = {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
    removeItem: (k: string) => void map.delete(k),
    clear: () => map.clear(),
    key: () => null,
    length: 0,
  };
  (globalThis as Record<string, unknown>).localStorage = storage;
  (globalThis as Record<string, unknown>).sessionStorage = storage;
  return map;
});

const write = vi.hoisted(() => vi.fn());
vi.mock('../../lib/api', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../lib/api')>();
  return { ...real, setReadPublishStateRequest: write };
});

import { getReadPublishSnapshot, loadReadPublishState, resetReadPublishStateForTests, setReadPublishState } from './readPublishState';
import { useArticleAccess } from './publishGate';

const Probe: React.FC<{ href: string }> = ({ href }) => <span>{String(useArticleAccess(href))}</span>;
const access = (href: string) => renderToStaticMarkup(<Probe href={href} />).replace(/<\/?span>/g, '');

function signInAsTeajiaOwner() {
  const body = Buffer.from(JSON.stringify({
    sub: 'adrian', memberships: [{ account_id: 'acc_teajia_bali', role: 'owner', account_kind: 'platform', is_platform_account: true }],
  }), 'utf8').toString('base64url');
  store.set('teajia_token', `header.${body}.signature`);
}

beforeEach(() => {
  store.clear();
  resetReadPublishStateForTests();
  write.mockReset();
  // The site's shared read tells the window when the line drops or comes back.
  vi.stubGlobal('window', Object.assign(new EventTarget(), { navigator: {}, location: new URL('https://teajia.com/read') }));
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

describe('reading the stored states', () => {
  it('overrides the map in both directions once read', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({
      states: { '/read/history': 'live', '/read/porcelain-and-tea': 'draft', '/read/x': 'nonsense' },
    })));
    await loadReadPublishState();
    expect(getReadPublishSnapshot()).toEqual({ settled: true, verified: true, states: { '/read/history': 'live', '/read/porcelain-and-tea': 'draft' } });
    // /read/history is a draft in the map, /read/porcelain-and-tea is live there.
    expect(access('/read/history')).toBe('pending');
    expect(access('/read/porcelain-and-tea')).toBe('pending');
    // A path with no stored state is the map's: /read/leaf-to-liquor public, /read/legend a draft.
    expect(access('/read/leaf-to-liquor')).toBe('true');
    expect(access('/read/legend')).toBe('pending');
  });

  it('cannot verify publication when the lookup fails', async () => {
    for (const failing of [
      vi.fn(async () => new Response('down', { status: 503 })),
      vi.fn(async () => { throw new TypeError('network'); }),
      // The dev server's own shell, which is what an unmocked /api call returns in the browser suite.
      vi.fn(async () => new Response('<!doctype html><html></html>', { headers: { 'content-type': 'text/html' } })),
    ]) {
      resetReadPublishStateForTests();
      vi.stubGlobal('fetch', failing);
      vi.useFakeTimers();
      const lookup = loadReadPublishState();
      await vi.runAllTimersAsync();
      await lookup;
      vi.useRealTimers();
      expect(getReadPublishSnapshot()).toEqual({ settled: true, verified: false, states: {} });
      expect(access('/read/porcelain-and-tea')).toBe('pending');
    }
  });

  it('asks again by itself when an answer is lost', async () => {
    vi.useFakeTimers();
    const upstream = vi.fn()
      .mockRejectedValueOnce(new TypeError('network'))
      .mockResolvedValueOnce(new Response('down', { status: 503 }))
      .mockResolvedValueOnce(Response.json({ states: {} }));
    vi.stubGlobal('fetch', upstream);
    const lookup = loadReadPublishState();
    await vi.runAllTimersAsync();
    await lookup;
    expect(upstream.mock.calls.filter(([url]) => String(url).includes('publish-state'))).toHaveLength(3);
    expect(getReadPublishSnapshot()).toEqual({ settled: true, verified: true, states: {} });
  });

  it('gives up on a lookup that never answers', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('fetch', vi.fn((_url: string, init: RequestInit) => new Promise((_resolve, reject) => {
      init.signal!.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')));
    })));
    const lookup = loadReadPublishState();
    await vi.runAllTimersAsync();
    await lookup;
    expect(vi.mocked(fetch).mock.calls.filter(([url]) => String(url).includes('publish-state'))).toHaveLength(2);
    expect(getReadPublishSnapshot()).toMatchObject({ settled: true, verified: false });
  });

  it('rechecks a later visit instead of reusing the verified map', async () => {
    const path = '/read/porcelain-and-tea';
    const upstream = vi.fn()
      .mockResolvedValueOnce(Response.json({ states: { [path]: 'live' } }))
      .mockResolvedValueOnce(Response.json({ states: { [path]: 'draft' } }));
    vi.stubGlobal('fetch', upstream);
    await loadReadPublishState();
    await loadReadPublishState(true);
    expect(upstream).toHaveBeenCalledTimes(2);
    expect(upstream.mock.calls[1][1]).toMatchObject({ cache: 'no-store' });
    expect(getReadPublishSnapshot()).toEqual({ settled: true, verified: true, states: { [path]: 'draft' } });
  });

  it('asks only once per page load', async () => {
    const upstream = vi.fn(async () => Response.json({ states: {} }));
    vi.stubGlobal('fetch', upstream);
    await Promise.all([loadReadPublishState(), loadReadPublishState()]);
    await loadReadPublishState();
    expect(upstream).toHaveBeenCalledTimes(1);
  });
});

describe('the route while the read is in flight', () => {
  it('holds a visitor on the loader rather than guessing', () => {
    expect(getReadPublishSnapshot().settled).toBe(false);
    expect(access('/read/porcelain-and-tea')).toBe('pending');
    expect(access('/read/history')).toBe('pending');
  });

  it('holds unverified owner claims on the loader', () => {
    signInAsTeajiaOwner();
    expect(access('/read/history')).toBe('pending');
  });
});

describe('pressing the button', () => {
  it('updates every reader with the states the worker answers', async () => {
    write.mockResolvedValue({ path: '/read/history', state: 'live', changed: true, states: { '/read/history': 'live' } });
    await setReadPublishState('/read/history', 'live');
    expect(write).toHaveBeenCalledWith('/read/history', 'live');
    expect(getReadPublishSnapshot()).toEqual({ settled: true, verified: true, states: { '/read/history': 'live' } });
    expect(access('/read/history')).toBe('pending');
  });

  it.each(['live', 'failed'])('keeps an acknowledged withdrawal when a preceding read arrives %s', async oldResult => {
    const path = '/read/porcelain-and-tea';
    resetReadPublishStateForTests({ settled: true, verified: true, states: { [path]: 'live' } });
    let finishLookup: (response: Response) => void = () => {};
    vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>(resolve => { finishLookup = resolve; })));
    const staleLookup = loadReadPublishState(true);
    write.mockResolvedValue({ path, state: 'draft', states: { [path]: 'draft' } });

    await setReadPublishState(path, 'draft');
    finishLookup(oldResult === 'live'
      ? Response.json({ states: { [path]: 'live' } })
      : new Response('temporarily unavailable', { status: 503 }));
    await staleLookup;

    expect(getReadPublishSnapshot()).toEqual({
      settled: true, verified: true, states: { [path]: 'draft' },
    });
  });

  it('keeps the later acknowledged withdrawal while reconciling a delayed earlier reply', async () => {
    const firstPath = '/read/history';
    const secondPath = '/read/porcelain-and-tea';
    const current = { [firstPath]: 'live', [secondPath]: 'draft' };
    resetReadPublishStateForTests({
      settled: true, verified: true, states: { [firstPath]: 'draft', [secondPath]: 'live' },
    });
    let finishEarlier: (value: unknown) => void = () => {};
    const earlier = new Promise(resolve => { finishEarlier = resolve; });
    write.mockReturnValueOnce(earlier).mockResolvedValueOnce({ states: current });
    const pendingPublish = setReadPublishState(firstPath, 'live');
    await setReadPublishState(secondPath, 'draft');

    let finishLookup: (response: Response) => void = () => {};
    const currentLookup = new Promise<Response>(resolve => { finishLookup = resolve; });
    const upstream = vi.fn(() => currentLookup);
    vi.stubGlobal('fetch', upstream);
    finishEarlier({ states: { [firstPath]: 'live', [secondPath]: 'live' } });

    try {
      await earlier;
      expect(getReadPublishSnapshot().states).toEqual(current);
      await vi.waitFor(() => expect(upstream).toHaveBeenCalledTimes(1));
      expect(getReadPublishSnapshot().states).toEqual(current);
    } finally {
      finishLookup(Response.json({ states: current }));
      await pendingPublish;
    }
  });

  it('reconciles when the later request commits first and an older lookup is still pending', async () => {
    const firstPath = '/read/history';
    const secondPath = '/read/porcelain-and-tea';
    const initial = { [firstPath]: 'draft' as const, [secondPath]: 'live' as const };
    const current = { [firstPath]: 'live', [secondPath]: 'draft' };
    resetReadPublishStateForTests({ settled: true, verified: true, states: initial });

    let finishLater: (value: unknown) => void = () => {};
    const later = new Promise(resolve => { finishLater = resolve; });
    write.mockResolvedValueOnce({ states: current }).mockReturnValueOnce(later);
    const pendingPublish = setReadPublishState(firstPath, 'live');
    const pendingWithdrawal = setReadPublishState(secondPath, 'draft');
    await pendingPublish;

    let finishPriorLookup: (response: Response) => void = () => {};
    const priorLookup = new Promise<Response>(resolve => { finishPriorLookup = resolve; });
    const upstream = vi.fn().mockReturnValueOnce(priorLookup).mockResolvedValueOnce(Response.json({ states: current }));
    vi.stubGlobal('fetch', upstream);
    const pendingLookup = loadReadPublishState(true);
    finishLater({ states: { [firstPath]: 'draft', [secondPath]: 'draft' } });
    try {
      await later;
      expect(getReadPublishSnapshot().states).toEqual(current);
      expect(upstream).toHaveBeenCalledTimes(1);
    } finally {
      finishPriorLookup(Response.json({ states: initial }));
      await pendingLookup;
      await pendingWithdrawal;
    }

    expect(upstream).toHaveBeenCalledTimes(2);
    expect(getReadPublishSnapshot().states).toEqual(current);
  });

  it('keeps the newer acknowledgement for one path until the authority settles the final state', async () => {
    const path = '/read/porcelain-and-tea';
    let finishEarlier: (value: unknown) => void = () => {};
    const earlier = new Promise(resolve => { finishEarlier = resolve; });
    write.mockReturnValueOnce(earlier).mockResolvedValueOnce({ states: { [path]: 'draft' } });
    const pendingPublish = setReadPublishState(path, 'live');
    await setReadPublishState(path, 'draft');

    let finishLookup: (response: Response) => void = () => {};
    vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>(resolve => { finishLookup = resolve; })));
    finishEarlier({ states: { [path]: 'live' } });
    try {
      await earlier;
      expect(getReadPublishSnapshot().states[path]).toBe('draft');
    } finally {
      await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(1));
      finishLookup(Response.json({ states: { [path]: 'live' } }));
      await pendingPublish;
    }
    expect(getReadPublishSnapshot().states[path]).toBe('live');
  });

  it('changes nothing when the worker refuses', async () => {
    write.mockRejectedValue(new Error('Only Teajia\'s own editors may publish a Read story'));
    resetReadPublishStateForTests({ settled: true, verified: true, states: {} });
    await expect(setReadPublishState('/read/history', 'live')).rejects.toThrow(/editors/);
    expect(getReadPublishSnapshot().states).toEqual({});
    expect(access('/read/history')).toBe('pending');
  });
});
