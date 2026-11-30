import { createElement, lazy, useState, type ComponentProps, type ComponentType, type LazyExoticComponent } from 'react';
import { connectionAllowsPreload } from './routePreload';

// Retry a failed chunk load in place. A transient fetch failure is common on a
// jumpy/firewalled connection, especially for the large admin bundle.
//
// Every lazy page goes through this, not just the admin and the shop. Until
// 2026-10-11 the article reader loaded with a bare lazy(), so one dropped
// request on /read/porcelain-and-tea went straight to "Something went wrong"
// while the build was current and nothing was stale to reload into.
//
// Never reload automatically from this path. Automatic reload was the mechanism
// behind the rapid flashing incident: an old shell could fail its AdminApp
// preload, reload, and immediately repeat. After bounded retries, throw to the
// root ErrorBoundary; its button is the only explicit recovery navigation.
export const RETRY_DELAYS_MS = [400, 1200, 2500];

export async function importWithRetry<T>(
  factory: () => Promise<T>,
  delays: readonly number[] = RETRY_DELAYS_MS,
  wait: (ms: number) => Promise<void> = (ms) => new Promise((r) => setTimeout(r, ms)),
): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await factory();
    } catch (err) {
      if (attempt >= delays.length) throw err;
      await wait(delays[attempt]);
    }
  }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function lazyWithRetry<C extends ComponentType<any>>(
  factory: () => Promise<{ default: C }>,
): LazyExoticComponent<C> {
  return lazy(() => importWithRetry(factory));
}

/** A lazy page whose code can be fetched before it is opened. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type PreloadableComponent<C extends ComponentType<any>> = ComponentType<ComponentProps<C>> & {
  preload: () => Promise<unknown>;
};

/**
 * lazyWithRetry that can also be fetched ahead of the tap. Opening a section
 * used to wait on its code every first time, behind the loading emblem
 * (Adrian, 2026-11-29: "How come it takes so long to load every area?"). The
 * page and its preload share one download; a failed preload is forgotten so
 * the real open tries again.
 *
 * Once the code is here, the page draws straight away. A bare lazy() still
 * suspends on its first draw even when its code has arrived, and React then
 * holds the fallback for about 300 ms, so a warmed section still flashed the
 * emblem. Each mount decides once, so a page never switches between the two.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function lazyPreload<C extends ComponentType<any>>(
  factory: () => Promise<{ default: C }>,
): PreloadableComponent<C> {
  let pending: Promise<{ default: C }> | null = null;
  let loaded: C | null = null;
  const load = () => {
    if (!pending) {
      pending = importWithRetry(factory);
      pending.then(module => { loaded = module.default; }, () => { pending = null; });
    }
    return pending;
  };
  const Lazy = lazy(load) as unknown as ComponentType<ComponentProps<C>>;
  const Preloadable = ((props: ComponentProps<C>) => {
    const [ready] = useState(() => loaded);
    return createElement((ready ?? Lazy) as ComponentType<ComponentProps<C>>, props);
  }) as PreloadableComponent<C>;
  Preloadable.preload = () => load().catch(() => undefined);
  return Preloadable;
}

type IdleWindow = Window & {
  requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
  cancelIdleCallback?: (id: number) => void;
};

/**
 * Fetch these pages' code one after another while the browser is idle, so the
 * next section opens at once. Returns a cancel. Keep the list to what is in
 * view (the bar's sections, Manage's rooms); everything else loads on intent
 * (routePreload.ts). Skipped on data saver and 2G.
 */
export function preloadWhenIdle(pages: ReadonlyArray<{ preload: () => Promise<unknown> }>, startDelayMs = 1200): () => void {
  if (typeof window === 'undefined') return () => {};
  if (!connectionAllowsPreload()) return () => {};
  const w = window as IdleWindow;
  let cancelled = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let idle: number | undefined;
  const next = (i: number) => {
    if (cancelled || i >= pages.length) return;
    const run = () => { void pages[i].preload().then(() => next(i + 1)); };
    if (w.requestIdleCallback) idle = w.requestIdleCallback(run, { timeout: 2000 });
    else timer = setTimeout(run, 50);
  };
  timer = setTimeout(() => next(0), startDelayMs);
  return () => {
    cancelled = true;
    if (timer) clearTimeout(timer);
    if (idle !== undefined) w.cancelIdleCallback?.(idle);
  };
}
