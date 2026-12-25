/**
 * The browser tab's name for a page that does not name itself. A page inside
 * Your Table or Manage used to share one name with every other, so six open
 * tabs read the same. The longest matching path wins; any other page keeps its
 * section's name. Manage's words come from its own room list (manageNav.ts).
 */
import type { Section } from '../types';
import { buildManageItems, isManagePathActive, roomPages } from '../components/manageNav';
import { sectionTitle } from './siteMeta';

const PAGES: Record<string, string> = {
  '/account/journal': 'Tasting journal',
  '/account/collection': 'Kept teas',
  '/account/favourites': 'Kept teas',
  '/account/collections': 'Shared collections',
  '/account/cellar': 'Tea Chest',
  '/account/sits': 'Your tables',
  '/account/settings': 'Settings',
  '/account/orders': 'Order history',
  '/account/tea-credit': 'Tea credit',
  '/account/samples': 'Your samples',
  '/account/host': 'Host a table',
  '/account/fixes': 'Site fixes',
  '/collection': 'Shared collection',
  '/photographs': 'Photographs',
  '/journey': 'Your journey',
};

const MANAGE_PAGES: Record<string, string> = {
  '/admin/pour': 'Pour',
  // Its row in the rooms is a tab of Sales; the page stands alone for someone who only publishes.
  '/admin/collections': 'Collections',
  '/admin/currency': 'Exchange rates',
  '/admin/mcp-tokens': 'Agents',
  '/admin/platform': 'Platform',
};

const EVERY_ROOM = buildManageItems({
  hasCatalog: true, hasSell: true, hasPublish: true, hasStock: true, isAdmin: true, isOwnerTier: true, platformRole: null,
}).flatMap(roomPages);

function named(pages: Record<string, string>, pathname: string): string | undefined {
  const path = Object.keys(pages)
    .filter(candidate => pathname === candidate || pathname.startsWith(`${candidate}/`))
    .sort((left, right) => right.length - left.length)[0];
  return path && pages[path];
}

export function tabTitle(pathname: string, search: string, section: Section): string {
  const page = named(PAGES, pathname);
  if (page) return `${page} · Teajia`;
  if (pathname.startsWith('/admin')) {
    const room = named(MANAGE_PAGES, pathname) ?? EVERY_ROOM.find(tab => isManagePathActive(tab.path, pathname, search))?.label
      ?? (pathname.startsWith('/admin/compass') ? 'Curate' : undefined);
    return room ? `${room} · Manage · Teajia` : 'Manage · Teajia';
  }
  return sectionTitle(section);
}
