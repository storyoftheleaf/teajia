import { useEffect } from 'react';
import { BAR_WORDS, READ_SHELVES } from '../components/navSections';
import { buildManageItems } from '../components/manageNav';
import { OFFERINGS_PATH } from './routes';

// What a page is called before it has drawn, so a page on its way shows its
// own name at once instead of a bare wait (Adrian, 2026-12-15: "it should
// start by loading the actual title name and a few other things so it feels
// like it loads very fast"). The outline (PageOutline in SectionSkeleton)
// asks `pageTitleFor(path)` and writes the answer where the page's h1 will
// land; the rest of the page keeps its shimmering outline.
//
// Three places a name can come from, best first:
// 1. the page itself, the last time it drew on this device (its h1, kept
//    here by `rememberShownTitle`), so a second visit opens on exactly the
//    words it will show;
// 2. the site's own words for its sections and Manage rooms (`routeWords`);
// 3. the link that was tapped to get here (`rememberLinkTitle`, called by
//    PageLinks for every tap on a link to this site), for a tea, a story or
//    a person the site has no fixed word for.

const SEEN_KEY = 'teajia.page-titles';
const SEEN_MAX = 150;
const TITLE_MAX = 80;

/** The section words, the same words the bar, the rail and Manage carry. */
function routeWords(): Array<[string, string]> {
  const words: Array<[string, string]> = [
    ['/shop', BAR_WORDS.shop],
    ['/tea-table', BAR_WORDS.table],
    [OFFERINGS_PATH, BAR_WORDS.offerings],
    ['/read', 'Read'],
    ['/account', 'Your Table'],
    ['/wisdom/glossary', 'Glossary'],
    ['/tea-houses', 'Tea spaces'],
    ['/events', 'Tables'],
    ['/about', 'About'],
    ['/advise', 'Work with Teajia'],
    ['/signin', 'Sign in'],
    ['/signup', 'Join'],
    // Every Manage word below comes from the rooms; this one's row there is a tab of Sales.
    ['/admin/collections', 'Collections'],
    // Its rows are in Stock now; the page itself still opens from older links.
    ['/admin/compass', 'Curate'],
  ];
  for (const shelf of READ_SHELVES) if (shelf.path !== '/read') words.push([shelf.path, shelf.label]);
  const rooms = buildManageItems({
    hasCatalog: true, hasSell: true, hasPublish: true, hasStock: true,
    isAdmin: true, isOwnerTier: true, platformRole: null,
  });
  for (const room of rooms) {
    words.push([room.path, room.label]);
    for (const child of room.children ?? []) if (!child.path.includes('?')) words.push([child.path, child.label]);
  }
  return words;
}

let routeTable: Array<[string, string]> | null = null;
/** Longest matching prefix first, so /wisdom/glossary wins over /wisdom. */
function table(): Array<[string, string]> {
  routeTable ??= routeWords().sort((a, b) => b[0].length - a[0].length);
  return routeTable;
}

function under(path: string, prefix: string): boolean {
  return path === prefix || path.startsWith(`${prefix}/`);
}

/** The site's word for exactly this address, or null. */
export function routeTitle(path: string): string | null {
  return table().find(([p]) => p === path)?.[1] ?? null;
}

/** The section an address sits in (Read for a story, Curate for a Curate screen), or null. */
export function sectionWord(path: string): string | null {
  return table().find(([p]) => under(path, p))?.[1] ?? null;
}

function clean(text: string | null | undefined): string | null {
  const one = text?.replace(/\s+/g, ' ').trim();
  return one && one.length <= TITLE_MAX ? one : null;
}

function keyOf(to: string): string {
  try { return new URL(to, 'https://teajia.invalid').pathname.replace(/\/+$/, '') || '/'; } catch { return to; }
}

const tapped = new Map<string, string>();

/** The name a tapped link gave the page it opens. */
export function rememberLinkTitle(to: string, title: string | null | undefined): void {
  const name = clean(title);
  if (name) tapped.set(keyOf(to), name);
}

function readSeen(): Record<string, string> {
  try {
    const raw = window.localStorage.getItem(SEEN_KEY);
    return raw ? JSON.parse(raw) as Record<string, string> : {};
  } catch { return {}; }
}

/** Keep the title a page drew, for the next time it opens on this device. */
export function rememberShownTitle(to: string, title: string | null | undefined): void {
  const name = clean(title);
  if (!name) return;
  const key = keyOf(to);
  const seen = readSeen();
  if (seen[key] === name) return;
  delete seen[key];
  seen[key] = name;
  const keys = Object.keys(seen);
  for (const old of keys.slice(0, Math.max(0, keys.length - SEEN_MAX))) delete seen[old];
  try { window.localStorage.setItem(SEEN_KEY, JSON.stringify(seen)); } catch { /* storage full or closed: the outline falls back */ }
}

/** The name to show while `path` is on its way, best source first, or null when nothing knows it. */
export function pageTitleFor(path: string): string | null {
  const key = keyOf(path);
  return readSeen()[key] ?? routeTitle(key) ?? tapped.get(key) ?? null;
}

/** What a tapped link calls the page it opens: its marked title, a heading inside it, or its own short words. */
export function linkTitle(anchor: Element): string | null {
  const marked = anchor.getAttribute('data-page-title')
    ?? anchor.querySelector('[data-glide="title"]')?.textContent
    ?? anchor.querySelector('h1, h2, h3')?.textContent;
  return clean(marked) ?? clean(anchor.getAttribute('aria-label')) ?? clean((anchor as HTMLElement).innerText ?? anchor.textContent);
}

/** The h1 the page drew, skipping the outline's own stand-in. */
export function shownTitle(root: ParentNode = document): string | null {
  // A tea opened over the shop draws in a dialog, outside the page's main.
  const main = root.querySelector('[aria-modal="true"]') ?? root.querySelector('#main-content') ?? root.querySelector('main') ?? root;
  const h1 = Array.from(main.querySelectorAll('h1')).find(el => !el.closest('[data-page-outline]'));
  return clean(h1?.textContent);
}

/**
 * For an outline: once it gives way to its page, keep the title the page drew,
 * so the next visit opens on the page's own name. A slow page (a tea from a
 * shared link takes a few seconds on a first visit) draws after the timed
 * reads in PageLinks, so the outline's leaving is the surer moment.
 */
export function useRememberTitleWhenDrawn(path: string): void {
  useEffect(() => () => {
    window.setTimeout(() => {
      if (window.location.pathname === path) rememberShownTitle(path, shownTitle());
    }, 0);
  }, [path]);
}
