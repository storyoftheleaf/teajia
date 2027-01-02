import { isManagePathActive, TODAY_PATH, type ManageItem } from './manageNav';
import { sectionMap, type BarSectionId } from './navSections';

/** The laptop header's second row: the pages of the section, or the Manage rooms, with the one you are on. */
export interface HeaderRow {
  /** The section whose word is lit above the row; null for the person's own rooms. */
  section: BarSectionId | null;
  label: string;
  links: { to: string; label: string; current: boolean }[];
}

const under = (pathname: string, path: string) => pathname === path || pathname.startsWith(`${path}/`);

/** Addresses that belong to a page of the row without starting with its own. */
const ALSO: Record<string, readonly string[]> = {
  '/read': ['/article', '/magazine'],
  '/events': ['/event', '/session', '/sits'],
  '/tea-houses': ['/spaces'],
};

export const isYourTable = (pathname: string) => under(pathname, TODAY_PATH);

/** The Manage rooms with Your Table first, for someone who runs a shop. */
export function manageRow(rooms: ManageItem[], pathname: string, search: string): HeaderRow {
  const here = (path: string) => isManagePathActive(path, pathname, search);
  return {
    section: null,
    label: 'Manage',
    links: [
      { to: TODAY_PATH, label: 'Your Table', current: isYourTable(pathname) },
      ...rooms.map(room => ({
        to: room.path,
        label: room.label,
        current: here(room.path) || (room.children?.some(child => here(child.path)) ?? false),
      })),
    ],
  };
}

/**
 * The pages of a section, the list the footer's columns carry. The shop has
 * none here: its own bar of shelves is the second row (ShopBar).
 */
export function sectionRow(lit: BarSectionId | undefined, pathname: string): HeaderRow | null {
  const map = sectionMap();
  // A page listed under a word may live at another address (Host a table, /account/host).
  const entry = map.find(e => e.id === lit) ?? map.find(e => e.id !== 'shop' && e.links.some(link => link.to !== TODAY_PATH && link.to === pathname));
  if (!entry || entry.id === 'shop') return null;
  const matches = entry.links.filter(link => [link.to, ...(ALSO[link.to] ?? [])].some(path => under(pathname, path)));
  // The closest address wins: a lesson at /read/lessons/x is Lessons, not Stories.
  const current = matches.sort((a, b) => b.to.length - a.to.length)[0];
  return { section: entry.id, label: entry.name, links: entry.links.map(link => ({ ...link, current: link === current })) };
}

/** The row for where someone stands: their rooms on Your Table and in Manage, the section's pages elsewhere. */
export function headerRowFor({ lit, rooms, pathname, search }: {
  lit: BarSectionId | undefined; rooms: ManageItem[]; pathname: string; search: string;
}): HeaderRow | null {
  const section = pathname.startsWith('/admin') ? null : sectionRow(lit, pathname);
  if (section) return section;
  return rooms.length > 0 && (pathname.startsWith('/admin') || isYourTable(pathname)) ? manageRow(rooms, pathname, search) : null;
}
