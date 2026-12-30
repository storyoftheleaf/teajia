import type { Section } from '../types';
import { homeBarOpen } from '../lib/homeBar';
import { teaTableOpen } from '../lib/teaTable';
import { teaHousesOpen } from '../lib/teaHouses';
import { OFFERINGS_PATH } from '../lib/routes';
import { PUBLIC_REFERENCE_ROUTES } from './navigationConnections';

/**
 * The site's four sections, read by the phone bar (BottomTabBar), the desktop
 * rail (LeftSidebar), keys 1 to 5 (useSectionKeys) and Home. The rail and the
 * bar both draw from here, so they cannot fall out of step. Manage's rooms are
 * not here: they come from manageNav.ts only.
 *
 * Behind HOME_BAR_OPEN (src/lib/homeBar.ts). Off, they are today's three: read,
 * advise, shop (Craft was removed, Adrian 2026-11-27). On, they are the four
 * words below.
 */

/**
 * The four words with the new bar on. Change a word here, on this one line, and the bar, the rail and Home follow.
 * Offerings took the place of Tea spaces (Adrian, 2026-12-07): the rooms where tables happen moved under Tea
 * table, and Offerings holds what Teajia offers and every way to take part ("how people can engage with the site").
 */
export const BAR_WORDS = { read: 'Read', table: 'Tea table', offerings: 'Offerings', shop: 'Shop' } as const;

/**
 * Read's three shelves, the row at the top of /read, /read/lessons and /wisdom
 * with the new bar on: Stories (the magazine), Lessons (what Craft became) and
 * Wisdom (Adrian, 2026-11-27, "Read: Stories, Lessons, Wisdom").
 */
export const READ_SHELVES = [
  { id: 'stories', label: 'Stories', path: '/read' },
  { id: 'lessons', label: 'Lessons', path: '/read/lessons' },
  { id: 'wisdom', label: 'Wisdom', path: '/wisdom' },
] as const;
export type ReadShelfId = (typeof READ_SHELVES)[number]['id'];

export type BarSectionId = 'read' | 'advise' | 'table' | 'offerings' | 'shop';

export interface BarSection {
  id: BarSectionId;
  label: string;
  /** The section the word belongs to, for a word that routes by section. */
  section: Section;
  /** Where the word goes, for a word that routes by address. */
  path?: string;
  /** The addresses that light the word. Without it, a word with a path lights on that path, otherwise on its section. */
  lights?: readonly string[];
}

/** Today's words with the new bar off. Craft was removed (Adrian, 2026-11-27), so three until HOME_BAR_OPEN turns on. */
const TODAY: readonly BarSection[] = [
  { id: 'read', label: 'Read', section: 'MAGAZINE', path: '/read' },
  { id: 'advise', label: 'Advise', section: 'OFFERINGS' },
  { id: 'shop', label: 'Shop', section: 'SHOP' },
];

/**
 * Where "table" goes. The Tea Table while it is open; until then the
 * sessions, which belong to the same word, because /tea-table sends a visitor
 * Home while it is shut.
 */
export function tableDoor(): string {
  return teaTableOpen() ? '/tea-table' : '/events';
}

/**
 * Where the tea spaces page is, under Tea table: the rooms at /tea-houses
 * while the portfolio is open, and nowhere (null) until then, so no row
 * leads to a missing page.
 */
export function teaSpacesDoor(): string | null {
  return teaHousesOpen() ? '/tea-houses' : null;
}

/** The pages named under a section's word, where more than one place lists them: the footer and Home's opening. */
export const SECTION_PAGES = {
  tables: { label: 'Tables', to: '/events' },
  hostTable: { label: 'Host a table', to: '/account/host' },
  openSpace: { label: 'Open a tea space', to: '/advise' },
  business: { label: 'Tea for your business', to: '/for-your-space' },
  tea: { label: 'Tea', to: '/shop' },
} as const;

/** The Tea spaces page as a listed link: none while teaSpacesDoor() is shut. */
export function teaSpacesPages(): { label: string; to: string }[] {
  const to = teaSpacesDoor();
  return to ? [{ label: 'Tea spaces', to }] : [];
}

export interface SectionMapEntry { id: BarSectionId; name: string; to: string; links: { label: string; to: string }[] }

/**
 * The four sections with the pages inside each, in bar order (docs/SECTIONS.md).
 * One list for the footer's columns and the leaf that opens beside a rail word
 * (Adrian, 2026-12-30: a rail word says what is behind it), so they cannot differ.
 */
export function sectionMap(): SectionMapEntry[] {
  return [
    { id: 'read', name: BAR_WORDS.read, to: '/read', links: READ_SHELVES.map(shelf => ({ label: shelf.label, to: shelf.path })) },
    {
      id: 'table',
      name: BAR_WORDS.table,
      to: tableDoor(),
      links: [SECTION_PAGES.tables, { label: 'People', to: PUBLIC_REFERENCE_ROUTES.people }, ...teaSpacesPages(), SECTION_PAGES.hostTable],
    },
    {
      id: 'offerings',
      name: BAR_WORDS.offerings,
      to: OFFERINGS_PATH,
      links: [SECTION_PAGES.openSpace, SECTION_PAGES.business, { label: 'Open a tea shop', to: '/store-launch-playbook' }],
    },
    { id: 'shop', name: BAR_WORDS.shop, to: '/shop', links: [SECTION_PAGES.tea, { label: 'Your Table', to: '/account' }] },
  ];
}

const READ_LIGHTS = ['/read', '/article', '/craft', '/learn', '/wisdom', '/magazine'] as const;
const TABLE_LIGHTS = ['/tea-table', '/tea-feed', '/events', '/event', '/people', '/sits', '/session', '/tea-houses', '/spaces'] as const;
const OFFERINGS_LIGHTS = [OFFERINGS_PATH, '/start', '/advise', '/consult', '/for-your-space', '/store-launch-playbook', '/discover'] as const;

function launchFour(): readonly BarSection[] {
  return [
    { id: 'read', label: BAR_WORDS.read, section: 'MAGAZINE', path: '/read', lights: READ_LIGHTS },
    { id: 'table', label: BAR_WORDS.table, section: 'EVENTS', path: tableDoor(), lights: TABLE_LIGHTS },
    { id: 'offerings', label: BAR_WORDS.offerings, section: 'OFFERINGS', path: OFFERINGS_PATH, lights: OFFERINGS_LIGHTS },
    { id: 'shop', label: BAR_WORDS.shop, section: 'SHOP' },
  ];
}

/** The sections, in bar order. The first two sit left of the emblem, the rest right. */
export function barSections(open: boolean = homeBarOpen()): readonly BarSection[] {
  return open ? launchFour() : TODAY;
}

function under(pathname: string, prefix: string): boolean {
  return pathname === prefix || pathname.startsWith(prefix + '/');
}

/**
 * A tea opened from a shared link (an invoice sheet or a collection, with
 * ?tea=) is the shop's own tea page, so the bar lights Shop there, exactly as
 * it does in the shop (Adrian, 2026-11-27). An invoice or pay page is the
 * shop's too, whether or not a tea is open on it: it lights Shop, not Tea
 * table, although its address sits under /people (Adrian, 2026-12-16).
 */
function shopOverLink(pathname: string, search: string): boolean {
  if (/^\/people\/[^/]+\/pay\/?$/.test(pathname)) return true;
  return Boolean(new URLSearchParams(search).get('tea')) && under(pathname, '/c');
}

/** Whether a word is lit at this address. */
export function barSectionActive(item: BarSection, pathname: string, activeSection: Section, search = ''): boolean {
  if (shopOverLink(pathname, search)) return item.id === 'shop';
  if (item.lights) return item.lights.some(prefix => under(pathname, prefix));
  if (item.path) return pathname.startsWith(item.path);
  return activeSection === item.section;
}

/** What keys 1 to 5 open with the new bar on: Home, then the four words in bar order. */
export function sectionKeyPaths(): readonly string[] {
  return ['/', '/read', tableDoor(), OFFERINGS_PATH, '/shop'];
}
