import { createElement, lazy, useEffect, useState, type ComponentProps, type ComponentType, type LazyExoticComponent } from 'react';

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
  // Native import() cannot be aborted. Race one deadline across all tries,
  // so a hung transfer reaches recovery without starting duplicate downloads.
  const expired = new Error('Page download timed out. Please reload and try again.');
  let timer: ReturnType<typeof setTimeout>;
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(expired), 20_000);
  });
  try {
    for (let attempt = 0; ; attempt++) {
      try {
        return await Promise.race([factory(), deadline]);
      } catch (err) {
        if (err === expired || attempt >= delays.length) throw err;
        await Promise.race([wait(delays[attempt]), deadline]);
      }
    }
  } finally {
    clearTimeout(timer!);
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
  Loading?: ComponentType,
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
  // When the route has an explicit loader, render it locally. Suspense
  // can hold a newly resolved page for another ~300 ms on a cold open.
  // Other callers retain their nearest boundary's own fallback and layout.
  const Lazy = lazy(load) as unknown as ComponentType<ComponentProps<C>>;
  const Preloadable = ((props: ComponentProps<C>) => {
    const [ready, setReady] = useState(() => loaded);
    const [failure, setFailure] = useState<{ error: unknown }>();
    useEffect(() => {
      if (!Loading || ready) return;
      let current = true;
      load().then(
        module => { if (current) setReady(() => module.default); },
        error => { if (current) setFailure({ error }); },
      );
      return () => { current = false; };
    }, [ready]);
    if (failure) throw failure.error;
    if (!ready && Loading) return createElement(Loading);
    return createElement((ready ?? Lazy) as ComponentType<ComponentProps<C>>, props);
  }) as PreloadableComponent<C>;
  Preloadable.preload = () => load().catch(() => undefined);
  return Preloadable;
}
