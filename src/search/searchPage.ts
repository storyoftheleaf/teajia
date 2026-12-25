/**
 * What a crawler that runs no script is given for one page, when SEARCH_OPEN
 * is on (src/lib/searchOpen.ts, docs/claude/search.md). The build writes one
 * of these for each page whose words live in the code (searchPages.ts); the
 * edge makes the rest from live reads (functions/searchEdge.ts).
 */
export interface SearchLink { href: string; name: string; node?: WisdomNode }

/** A Wisdom entry Adrian can hide from the public at any moment. */
export interface WisdomNode { type: string; id: string }

export interface SearchPage {
  title: string;
  description: string;
  heading: string;
  /** The page's own words, already safe HTML. */
  html: string;
  /** Pages it leads to, listed after its words. */
  links?: SearchLink[];
  node?: WisdomNode;
  jsonLd?: object;
}

export const SEARCH_SITE = 'https://www.teajia.com';
/** Where the build keeps them. The edge answers "not found" to anyone who asks for one directly. */
export const SEARCH_FILES = '/_search';

export const escapeHtml = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export const paragraph = (text: string | null | undefined) => (text?.trim() ? `<p>${escapeHtml(text.trim())}</p>` : '');

/** The first words of a text, cut at a word, for a description. */
export function firstWords(text: string, most = 160): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= most) return clean;
  const cut = clean.slice(0, most - 1);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(' '), 1)).replace(/[,;:]$/, '')}…`;
}

/** The trail from a section to a page, named the way the page's own data names it. */
export function breadcrumb(path: string, trail: readonly { name: string; path: string }[]) {
  return {
    '@type': 'BreadcrumbList',
    '@id': `${SEARCH_SITE}${path}#breadcrumb`,
    itemListElement: trail.map((step, index) => ({
      '@type': 'ListItem', position: index + 1, name: step.name, item: `${SEARCH_SITE}${step.path}`,
    })),
  };
}

const MAIN_LINKS: readonly SearchLink[] = [
  { href: '/', name: 'Teajia' }, { href: '/read', name: 'Read' }, { href: '/wisdom', name: 'The Tea Wisdom Base' },
  { href: '/tea-table', name: 'Tea table' }, { href: '/tea-houses', name: 'Tea spaces' },
  { href: '/offerings', name: 'Offerings' }, { href: '/shop', name: 'Shop' }, { href: '/about', name: 'About' },
];

const list = (links: readonly SearchLink[]) =>
  `<ul>${links.map(link => `<li><a href="${escapeHtml(link.href)}">${escapeHtml(link.name)}</a></li>`).join('')}</ul>`;

/** The whole page as plain HTML, without the entries Adrian has hidden. */
export function searchPageBody(page: SearchPage, hidden: (node: WisdomNode) => boolean = () => false): string {
  const links = (page.links ?? []).filter(link => !link.node || !hidden(link.node));
  return `<main><h1>${escapeHtml(page.heading)}</h1>${page.html}${links.length ? list(links) : ''}</main>` +
    `<nav aria-label="Teajia">${list(MAIN_LINKS)}</nav>`;
}
