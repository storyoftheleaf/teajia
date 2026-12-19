import { useEffect } from 'react';
import { flushSync } from 'react-dom';
import { useLocation, useNavigate, type NavigateFunction } from 'react-router-dom';
import { linkTitle, rememberLinkTitle, rememberShownTitle, shownTitle } from './pageTitles';

// How a tap on a link becomes a page change, so it feels immediate
// (Adrian, 2026-12-15: "when I am clicking on a link on the site... is there a
// way to make it appear as things are moving faster even when the internet is
// slow?"). He picked "3+": what you touched comes with you, and the rest of
// the page waits in its shimmering outline (PageOutline in SectionSkeleton).
//
// Two things happen here, once for the whole site:
//
// 1. A plain <a href="/..."> to a page of this site opens inside the app,
//    the way a <Link> does. It used to reload the whole site, so the visitor
//    waited for everything again instead of one page.
// 2. A link that carries data-glide carries what was touched into the next
//    page: its title (an h1 to h3, or the element marked data-glide="title")
//    moves onto the new page's h1, and its photo onto the new page's first
//    photo, with the View Transitions API. The new page is not marked: it is
//    found when it has drawn. Without the API, or with reduced motion, the
//    link opens as it always did.

// Addresses the worker or a static file answers, or that index.tsx picks by
// pathname when the page first loads: the browser must load these itself.
const NOT_IN_APP = /^\/(?:oauth|i|media|mcp\/public|tasting-v[23]|preview\/tea-ui)(?:\/|$)|^\/dev\/library-preview\/?$/;

const TITLE = 'glide-title';
const PHOTO = 'glide-photo';

type ViewTransitionDocument = Document & {
  startViewTransition?: (update: () => void) => { finished: Promise<void> };
};

function plainClick(event: MouseEvent): boolean {
  return event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;
}

/** The in-app address a link opens, or null when the browser should follow it itself. */
export function inAppAddress(anchor: HTMLAnchorElement, here: Location = window.location): string | null {
  if (anchor.target && anchor.target !== '_self') return null;
  if (anchor.hasAttribute('download') || anchor.hasAttribute('data-reload')) return null;
  if (anchor.getAttribute('rel')?.split(/\s+/).includes('external')) return null;
  const raw = anchor.getAttribute('href');
  if (!raw || raw.startsWith('#')) return null;
  let url: URL;
  try { url = new URL(raw, here.href); } catch { return null; }
  if (url.origin !== here.origin) return null;
  // The API, and files such as a feed or a PDF, are not pages of the app.
  if (url.pathname.startsWith('/api/') || /\.[a-z0-9]{2,5}$/i.test(url.pathname)) return null;
  if (NOT_IN_APP.test(url.pathname)) return null;
  // Same page, another place on it: let the browser scroll there.
  if (url.pathname === here.pathname && url.search === here.search && url.hash) return null;
  return url.pathname + url.search + url.hash;
}

function setName(el: Element | null | undefined, name: string): HTMLElement | null {
  if (!(el instanceof HTMLElement)) return null;
  el.style.setProperty('view-transition-name', name);
  return el;
}

function clearNames(els: Array<HTMLElement | null>) {
  for (const el of els) el?.style.removeProperty('view-transition-name');
}

/** The new page's title and first real photo, once it has drawn. */
function landing(): [Element | null, Element | null] {
  const main = document.getElementById('main-content') ?? document.body;
  const title = main.querySelector('h1');
  const photo = Array.from(main.querySelectorAll('img')).find(img => img.getBoundingClientRect().width >= 120) ?? null;
  return [title, photo];
}

/** Open `to`, carrying the touched link's title and photo onto the new page. Returns false when it cannot glide. */
export function glideTo(source: Element, to: string, navigate: NavigateFunction): boolean {
  const doc = document as ViewTransitionDocument;
  if (!doc.startViewTransition || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
  const touched = [
    setName(source.querySelector('[data-glide="title"]') ?? source.querySelector('h1, h2, h3'), TITLE),
    setName(source.querySelector('img'), PHOTO),
  ];
  let landed: Array<HTMLElement | null> = [];
  const transition = doc.startViewTransition(() => {
    clearNames(touched);
    flushSync(() => navigate(to));
    // A new page opens at its top. Done here, before the new page is
    // pictured, or the page would jump in the middle of the move.
    if (!to.includes('#')) window.scrollTo(0, 0);
    const [title, photo] = landing();
    landed = [touched[0] ? setName(title, TITLE) : null, touched[1] ? setName(photo, PHOTO) : null];
  });
  const done = () => clearNames([...touched, ...landed]);
  transition.finished.then(done, done);
  return true;
}

/**
 * Listen once for link taps anywhere on the page. A data-glide link is taken
 * before its own handler (capture), so a <Link> does not also navigate. A
 * plain anchor is taken after every handler (bubble), only when nothing
 * else has handled the tap.
 */
export function installPageLinks(navigate: NavigateFunction): () => void {
  // Every tap on a link to this site leaves the page it opens its name, so the
  // outline can show the title at once (src/lib/pageTitles.ts).
  const name = (event: MouseEvent) => {
    if (!plainClick(event)) return;
    const anchor = (event.target as Element | null)?.closest?.<HTMLAnchorElement>('a[href]');
    const to = anchor && inAppAddress(anchor);
    if (to) rememberLinkTitle(to, linkTitle(anchor));
  };
  const glide = (event: MouseEvent) => {
    if (event.defaultPrevented || !plainClick(event)) return;
    const anchor = (event.target as Element | null)?.closest?.<HTMLAnchorElement>('a[href][data-glide]');
    const to = anchor && inAppAddress(anchor);
    if (to && glideTo(anchor, to, navigate)) event.preventDefault();
  };
  const plain = (event: MouseEvent) => {
    if (event.defaultPrevented || !plainClick(event)) return;
    const anchor = (event.target as Element | null)?.closest?.<HTMLAnchorElement>('a[href]');
    const to = anchor && inAppAddress(anchor);
    if (!to) return;
    event.preventDefault();
    navigate(to);
  };
  document.addEventListener('click', name, true);
  document.addEventListener('click', glide, true);
  document.addEventListener('click', plain);
  return () => {
    document.removeEventListener('click', name, true);
    document.removeEventListener('click', glide, true);
    document.removeEventListener('click', plain);
  };
}

/**
 * Keep the title each page draws, so the next time it opens its outline
 * already carries it. Read twice, once the page has usually drawn and once
 * more for a slow one; reading a heading is cheap and nothing is drawn.
 */
function useRememberShownTitles() {
  const { pathname } = useLocation();
  useEffect(() => {
    const read = () => rememberShownTitle(pathname, shownTitle());
    const soon = window.setTimeout(read, 1200);
    const late = window.setTimeout(read, 4000);
    return () => { window.clearTimeout(soon); window.clearTimeout(late); };
  }, [pathname]);
}

/** Mount once inside the router (src/index.tsx). Draws nothing. */
export function PageLinks(): null {
  const navigate = useNavigate();
  useEffect(() => installPageLinks(navigate), [navigate]);
  useRememberShownTitles();
  return null;
}
