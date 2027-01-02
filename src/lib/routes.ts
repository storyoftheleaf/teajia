import { Section } from '../types';
import { shopTagAt } from '../../shared/shopTagPath';

/** The Offerings section front: what Teajia offers and every way to take part (Adrian, 2026-12-07). */
export const OFFERINGS_PATH = '/offerings';

/** The pages inside Offerings, each under its own address. */
const OFFERINGS_PAGES = ['/advise', '/consult', '/for-your-space', '/store-launch-playbook', '/discover'] as const;

export const SECTION_TO_PATH: Record<Section, string> = {
  HOME: '/',
  // The historical MAGAZINE section now resolves to the unified Read experience.
  MAGAZINE: '/read',
  SHOP: '/shop',
  OFFERINGS: OFFERINGS_PATH,
  EVENTS: '/events',
  YOUR_TABLE: '/account',
  ABOUT: '/about',
};

export const PATH_TO_SECTION: Record<string, Section> = Object.fromEntries(
  Object.entries(SECTION_TO_PATH).map(([section, path]) => [path, section as Section])
) as Record<string, Section>;

export function pathToSection(pathname: string): Section {
  // A collection link is a page of the shop, and so are a store and a tag's shelf.
  if (pathname.startsWith('/c/') || pathname.startsWith('/store/') || shopTagAt(pathname)) return 'SHOP';
  // Exact match first
  if (PATH_TO_SECTION[pathname]) return PATH_TO_SECTION[pathname];
  // Nested route match (e.g. /shop/product/xxx -> SHOP)
  for (const [path, section] of Object.entries(PATH_TO_SECTION)) {
    if (path !== '/' && pathname.startsWith(path + '/')) return section;
  }
  if (OFFERINGS_PAGES.some(path => pathname === path || pathname.startsWith(path + '/'))) return 'OFFERINGS';
  return 'HOME';
}

export function sectionToPath(section: Section): string {
  return SECTION_TO_PATH[section] || '/';
}

/** Pages outside the four sections' own addresses that still close on the site's footer. */
const FOOTED_PAGES = ['/wisdom', '/tea-table', '/tea-houses', '/people', '/privacy', '/contact', '/photographs', '/mcp'];

/**
 * The footer closes every page but Home (docs/SECTIONS.md). An address no section owns
 * reads as Home above, so those pages are named here; sign-in, pages opened from
 * someone's own link and the Wisdom map go without.
 */
export function hasSiteFooter(pathname: string): boolean {
  if (pathname === '/wisdom/map') return false;
  if (pathToSection(pathname) !== 'HOME') return true;
  return FOOTED_PAGES.some(path => pathname === path || pathname.startsWith(path + '/'));
}
