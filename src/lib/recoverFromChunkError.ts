// Shared recovery for a broken/stale app load. A new deployment rotates the
// hashed chunk filenames; a stale service-worker precache or an already-open
// page can keep pointing at names that no longer exist, so a plain reload just
// re-serves the same broken assets. Purging the Workbox precache and refreshing
// the service worker first makes the reload actually pull the current build.
//
// Best-effort throughout: any failure falls through to a plain reload, which is
// still better than leaving the user stuck on the error screen.
import { api, hasToken } from './api';
import { classifyIncident } from './incidents';

async function reportChunkRecovery(): Promise<void> {
  if (!hasToken()) return;
  const route = typeof window === 'undefined' ? '/unknown' : window.location.pathname;
  const incident = classifyIncident(new Error('Chunk load recovery requested'), {
    route,
    method: 'GET',
  });
  const report = api.incidents.report({
    ...incident,
    signature: 'client:get:app-shell:none:chunk_load_recovered',
    category: 'client',
    severity: 'medium',
    error_code: 'chunk_load_recovered',
  }).catch(() => {});
  await Promise.race([
    report,
    new Promise<void>(resolve => setTimeout(resolve, 500)),
  ]);
}

// WebKit can reuse a failed module preload even after a full page reload.
// Keep only recent, same-origin build files in memory until the visitor asks
// to reload. A failed speculative preload alone must never trigger a request.
const failedModules = new Set<string>();
const MAX_FAILED_MODULES = 8;

export function watchFailedModules(): void {
  // The HTML starts route preloads before React runs. Collect any failures
  // already marked by route-files-plugin and capture later non-bubbling errors.
  window.addEventListener('error', rememberFailedModule, true);
  document.head.querySelectorAll('link[data-preload-failed]').forEach(target => rememberFailedModule({ target }));
}

export function rememberFailedModule({ target }: Pick<Event, 'target'>): void {
  if (!(target instanceof HTMLLinkElement) || !target.relList.contains('modulepreload')) return;
  const { origin } = window.location;
  if (!target.href.startsWith(origin + '/')) return;
  const path = target.href.slice(origin.length);
  if (!/^\/assets\/[\w.-]+-[\w-]{8}\.js$/.test(path)) return;
  failedModules.delete(path);
  failedModules.add(path);
  if (failedModules.size > MAX_FAILED_MODULES) failedModules.delete(failedModules.values().next().value!);
}

async function refreshModule(path: string, signal: AbortSignal): Promise<void> {
  const response = await fetch(path, { cache: 'reload', mode: 'same-origin', redirect: 'error', signal });
  if (response.ok) await response.arrayBuffer();
}

// A service worker update or cache lookup can hang on a weak phone connection.
// The reload that follows must never wait on it: an unbounded wait here left
// the iPhone app on a blank screen after a deploy (2026-12-15).
const CACHE_CLEAR_LIMIT_MS = 2_000;

export async function clearStaleAppCaches({ retryFailedModules = false } = {}): Promise<void> {
  const controller = new AbortController();
  const files = retryFailedModules ? Array.from(failedModules) : [];
  let timer: ReturnType<typeof setTimeout>;
  try {
    await Promise.race([
      Promise.allSettled([clearCaches(), ...files.map(path => refreshModule(path, controller.signal))]),
      new Promise<void>(resolve => { timer = setTimeout(resolve, CACHE_CLEAR_LIMIT_MS); }),
    ]);
  } finally {
    clearTimeout(timer!);
    controller.abort();
  }
}

async function clearCaches(): Promise<void> {
  try {
    if ('serviceWorker' in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(regs.map((r) => r.update().catch(() => {})));
    }
    if ('caches' in window) {
      const keys = await caches.keys();
      // Only the Workbox precache holds hashed app chunks; leave the api/media/
      // font runtime caches alone so offline reads survive.
      await Promise.all(
        keys
          .filter((k) => k.includes('precache') || k.includes('workbox') || k === 'assets-cache')
          .map((k) => caches.delete(k))
      );
    }
  } catch {
    // ignore, the caller reloads regardless
  }
}

const offline = () => navigator.onLine === false;

// A second tap while recovery is in flight must not duplicate the requests.
let recovering = false;
export async function recoverAndReload(): Promise<void> {
  if (recovering || offline()) return;
  recovering = true;
  try {
    await reportChunkRecovery().catch(() => {});
    await clearStaleAppCaches({ retryFailedModules: true });
  } finally {
    recovering = false;
    // Losing signal during recovery should leave the button available.
    if (!offline()) window.location.reload();
  }
}
