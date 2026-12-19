import type { PreloadableComponent } from './lazyWithRetry';

// Load a section's code the moment someone shows they are about to open it,
// the way the fastest sites do (Next.js, Remix, instant.page): a finger
// touching a link, a pointer resting on it, or a key moving onto it. A tap
// takes 100 to 300 ms from touch to click, which is most of a small chunk's
// download, so the section usually opens without the emblem. Nothing is
// fetched for links nobody reaches for (Adrian, 2026-11-29: "only load what
// is needed").

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Page = Pick<PreloadableComponent<any>, 'preload'>;
type Entry = readonly [path: string, page: Page, exact?: boolean];
type Group = Entry[];

const groups = new Set<Group>();

/**
 * Name which page's code an address opens. The longest matching path in a
 * group wins, so '/read/lessons' beats '/read'. Returns the unregister.
 */
export function registerRoutePreloads(entries: Group): () => void {
  groups.add(entries);
  return () => { groups.delete(entries); };
}

function matches(path: string, pathname: string): boolean {
  return pathname === path || pathname.startsWith(path.endsWith('/') ? path : `${path}/`);
}

/** Fetch the code for whatever this address opens, once. */
export function preloadRoute(href: string): void {
  let pathname: string;
  try {
    const url = new URL(href, window.location.href);
    if (url.origin !== window.location.origin) return;
    pathname = url.pathname;
  } catch { return; }
  for (const group of groups) {
    let best: Entry | undefined;
    for (const entry of group) {
      const matchesPage = entry[2] ? pathname.replace(/\/+$/, '') === entry[0] : matches(entry[0], pathname);
      if (matchesPage && (!best || entry[0].length > best[0].length)) best = entry;
    }
    if (best) void best[1].preload();
  }
}

/** False when the visitor saves data or is on a 2G-class connection: then nothing loads ahead. */
export function connectionAllowsPreload(): boolean {
  const connection = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
  if (connection?.saveData) return false;
  return !connection?.effectiveType || !connection.effectiveType.includes('2g');
}

const HOVER_MS = 65;

function hrefOf(target: EventTarget | null): string | null {
  const el = target instanceof Element ? target.closest<HTMLElement>('a[href], [data-preload]') : null;
  if (!el) return null;
  return el.getAttribute('data-preload') || (el instanceof HTMLAnchorElement ? el.href : null);
}

/**
 * Listen once for intent anywhere on the page: touch and press load at once,
 * a pointer resting 65 ms on a link loads it, and so does focus. Links are
 * any <a href> and any control that carries data-preload="/path".
 */
export function installIntentPreload(): () => void {
  if (typeof document === 'undefined') return () => {};
  let hoverTimer: ReturnType<typeof setTimeout> | undefined;
  const now = (event: Event) => {
    if (!connectionAllowsPreload()) return;
    const href = hrefOf(event.target);
    if (href) preloadRoute(href);
  };
  const over = (event: PointerEvent) => {
    if (event.pointerType !== 'mouse' || !connectionAllowsPreload()) return;
    const href = hrefOf(event.target);
    if (!href) return;
    clearTimeout(hoverTimer);
    hoverTimer = setTimeout(() => preloadRoute(href), HOVER_MS);
  };
  const out = () => clearTimeout(hoverTimer);
  const opts = { passive: true, capture: true } as const;
  document.addEventListener('touchstart', now, opts);
  document.addEventListener('pointerdown', now, opts);
  document.addEventListener('focusin', now, opts);
  document.addEventListener('pointerover', over, opts);
  document.addEventListener('pointerout', out, opts);
  return () => {
    clearTimeout(hoverTimer);
    document.removeEventListener('touchstart', now, opts);
    document.removeEventListener('pointerdown', now, opts);
    document.removeEventListener('focusin', now, opts);
    document.removeEventListener('pointerover', over, opts);
    document.removeEventListener('pointerout', out, opts);
  };
}
