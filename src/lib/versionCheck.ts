// Self-heal for a stale build. Fetches the deployed version.json and, when the
// server's buildId no longer matches the one this page was loaded with, purges the
// stale service-worker precache and reloads. Keeps a long-open tab (or a page
// left on an old build behind a stale cache) from silently drifting behind
// production.
import { clearStaleAppCaches } from './recoverFromChunkError';

// Cap version-triggered reloads so a genuinely wedged browser (one where even a
// purge + reload can't reach the new build) settles on the old-but-working
// shell instead of reloading in a tight loop. Survives the reload via
// sessionStorage as "<time>:<build reloaded from>".
//
// Only a reload made FROM THIS SAME BUILD counts. A reload that worked lands on
// a newer build, so a second deploy minutes later (auto-merge ships several a
// morning) may reload again. Counting every reload is what left Read on
// "Importing a module script failed" in the iPhone app on 2026-12-06: the app
// had reloaded into one build, the next deploy landed inside 30 seconds, and
// the tap on Read was refused its reload.
const RELOAD_KEY = 'versionReloadAt';

/**
 * The build this page was loaded with, from the `<meta name="teajia-build">`
 * that vite.config.ts writes into index.html. It is read from the page, not
 * baked into a script: a stamp inside the entry script changed that script on
 * every build, and with it the name of every file that imports it (396 of 456
 * on 2026-12-15), so each deploy carried forward a fresh copy of almost the
 * whole site and burned the Cloudflare request allowance. Empty in dev.
 */
export function thisBuild(): string {
  return globalThis.document?.querySelector?.('meta[name="teajia-build"]')?.getAttribute('content') || '';
}
const RELOAD_COOLDOWN = 30_000;

/** True when this very build already reloaded a moment ago and is still here. */
function reloadedFromThisBuildJustNow(now: number, serverBuild?: string): boolean {
  const [at, from] = (sessionStorage.getItem(RELOAD_KEY) || '').split(':');
  if (now - Number(at || '0') >= RELOAD_COOLDOWN) return false;
  // An entry without a build (the old format) is treated as this build.
  if (!from || from === thisBuild()) return true;
  // Going back to the build we just left (an edge still serving the old
  // version while a deploy spreads) would bounce between two builds.
  return serverBuild !== undefined && from === serverBuild;
}

function markReload(now: number) {
  sessionStorage.setItem(RELOAD_KEY, `${now}:${thisBuild()}`);
}

let lastCheck = 0;
let reloading = false;

// Recovery must still show its reload action if the version endpoint
// or its response body hangs on the same connection as the failed chunk.
async function readBuild(now: number): Promise<{ buildId?: string }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3_000);
  try {
    const res = await fetch(`/version.json?ts=${now}`, { cache: 'no-store', signal: controller.signal });
    return res.ok ? await res.json() : {};
  } finally {
    clearTimeout(timer);
  }
}

async function check() {
  if (reloading || !navigator.onLine) return;
  const now = Date.now();
  if (now - lastCheck < 60_000) return; // at most once a minute
  lastCheck = now;
  try {
    const data = await readBuild(now);
    const current = thisBuild();
    if (current && data.buildId && data.buildId !== current) {
      // Already reloaded for a version mismatch a moment ago and still stale?
      // Stop, don't loop; the shipped chunk-error recovery + next real visit
      // will converge.
      if (reloadedFromThisBuildJustNow(now, data.buildId)) return;
      markReload(now);
      reloading = true;
      await clearStaleAppCaches();
      window.location.reload();
    }
  } catch {
    // offline or blocked, ignore and try again next trigger
  }
}

/** A failed dynamic import, in the wording each browser uses for it. */
export function isChunkLoadError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error ?? '');
  return /dynamically imported module|Importing a module script failed|error loading dynamically imported module|Loading chunk [\w-]+ failed|ChunkLoadError/i.test(message);
}

/**
 * A page asked for a file from the build it was loaded with, and a deploy has
 * since replaced it. When the server is on a newer build, load that build
 * instead of showing the error screen: the visitor sees a moment of loading,
 * not "Something went wrong" (2026-10-07, /read/porcelain-and-tea).
 *
 * Shares the version reload's cooldown, so one build reloads at most once per
 * 30 seconds per tab. That is what keeps it from the rapid-flashing loop the
 * lazy-import retry warns about: a second failure inside the window, or a
 * server still on this build, answers false and the caller shows its screen.
 */
export async function reloadIntoNewerBuild(): Promise<boolean> {
  if (reloading) return true;
  try {
    const now = Date.now();
    if (reloadedFromThisBuildJustNow(now)) return false;
    const data = await readBuild(now);
    const current = thisBuild();
    if (!current || !data.buildId || data.buildId === current) return false;
    if (reloadedFromThisBuildJustNow(now, data.buildId)) return false;
    markReload(now);
    reloading = true;
    await clearStaleAppCaches();
    window.location.reload();
    return true;
  } catch {
    return false;
  }
}

/** Start the self-heal: check on load, when the tab regains focus, and hourly. */
export function startVersionCheck() {
  check();
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') check();
  });
  window.setInterval(check, 60 * 60 * 1000);
}
