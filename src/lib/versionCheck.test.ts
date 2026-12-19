import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * A page that loses its files to a deploy loads the new build instead of
 * showing "Something went wrong", and never more than once per cooldown, so a
 * server still on the old build cannot start a reload loop.
 */

const reload = vi.fn();
const THIS_BUILD = 'this-build';

function memoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => { map.set(k, String(v)); },
    removeItem: (k: string) => { map.delete(k); },
    clear: () => map.clear(),
  };
}

beforeEach(() => {
  vi.resetModules();
  reload.mockReset();
  vi.stubGlobal('sessionStorage', memoryStorage());
  vi.stubGlobal('navigator', { onLine: true });
  vi.stubGlobal('window', { location: { reload } });
  vi.stubGlobal('document', {
    querySelector: (sel: string) => (sel === 'meta[name="teajia-build"]' ? { getAttribute: () => THIS_BUILD } : null),
  });
});
afterEach(() => vi.unstubAllGlobals());

function serverBuild(buildId: string) {
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ buildId }), { status: 200 })));
}

async function load() {
  return import('./versionCheck');
}

describe('isChunkLoadError', () => {
  it('recognises each browser wording for a missing build file', async () => {
    const { isChunkLoadError } = await load();
    expect(isChunkLoadError(new TypeError('Failed to fetch dynamically imported module: https://teajia.com/assets/ArticlePage-abc.js'))).toBe(true);
    expect(isChunkLoadError(new TypeError('Importing a module script failed.'))).toBe(true);
    expect(isChunkLoadError(new TypeError('error loading dynamically imported module'))).toBe(true);
    expect(isChunkLoadError(new Error('Cannot read properties of undefined'))).toBe(false);
  });
});

describe('reloadIntoNewerBuild', () => {
  it('reloads when the server is on a newer build', async () => {
    serverBuild('a-newer-build');
    const { reloadIntoNewerBuild } = await load();
    expect(await reloadIntoNewerBuild()).toBe(true);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('does not reload when the server is on this same build', async () => {
    serverBuild(THIS_BUILD);
    const { reloadIntoNewerBuild } = await load();
    expect(await reloadIntoNewerBuild()).toBe(false);
    expect(reload).not.toHaveBeenCalled();
  });

  it('does not reload twice inside the cooldown, so it cannot loop', async () => {
    serverBuild('a-newer-build');
    sessionStorage.setItem('versionReloadAt', `${Date.now()}:${THIS_BUILD}`);
    const { reloadIntoNewerBuild } = await load();
    expect(await reloadIntoNewerBuild()).toBe(false);
    expect(reload).not.toHaveBeenCalled();
  });

  it('reloads again when the last reload came from an older build and another deploy landed', async () => {
    // 2026-12-06: the app reloaded into a new build, the next deploy landed
    // seconds later, and tapping Read showed "Importing a module script failed".
    serverBuild('the-deploy-after-that');
    sessionStorage.setItem('versionReloadAt', `${Date.now()}:an-older-build`);
    const { reloadIntoNewerBuild } = await load();
    expect(await reloadIntoNewerBuild()).toBe(true);
    expect(reload).toHaveBeenCalledTimes(1);
    expect(sessionStorage.getItem('versionReloadAt')).toMatch(new RegExp(`:${THIS_BUILD}$`));
  });

  it('does not bounce back to the build it just reloaded from', async () => {
    serverBuild('an-older-build');
    sessionStorage.setItem('versionReloadAt', `${Date.now()}:an-older-build`);
    const { reloadIntoNewerBuild } = await load();
    expect(await reloadIntoNewerBuild()).toBe(false);
    expect(reload).not.toHaveBeenCalled();
  });

  it('treats an old-format marker as this build', async () => {
    serverBuild('a-newer-build');
    sessionStorage.setItem('versionReloadAt', String(Date.now()));
    const { reloadIntoNewerBuild } = await load();
    expect(await reloadIntoNewerBuild()).toBe(false);
    expect(reload).not.toHaveBeenCalled();
  });
});

it('offers recovery if even the version check stalls', async () => {
  const { reloadIntoNewerBuild } = await load();
  vi.useFakeTimers();
  try {
    vi.stubGlobal('fetch', (_url: string, { signal }: RequestInit) =>
      new Promise((_resolve, reject) => signal?.addEventListener('abort', () => reject(signal.reason))));
    const recovery = reloadIntoNewerBuild();
    await vi.advanceTimersByTimeAsync(3_000);
    expect(await Promise.race([recovery, Promise.resolve('still waiting')])).toBe(false);
    expect(reload).not.toHaveBeenCalled();
  } finally {
    vi.useRealTimers();
  }
});

describe('the build stamp', () => {
  it('stays out of the scripts, so an unchanged file keeps its name between builds', async () => {
    const { readFileSync } = await import('node:fs');
    const config = readFileSync(new URL('../../vite.config.ts', import.meta.url), 'utf8');
    expect(config).not.toMatch(/__BUILD_ID__\s*:/);
    expect(config).toMatch(/name: 'teajia-build'/);
  });
});
