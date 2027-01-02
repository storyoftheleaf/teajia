import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Section } from '../types';

// The new bar (HOME_BAR_OPEN) is a switch; each test sets it.
const flags = vi.hoisted(() => ({ bar: false, table: false, houses: false }));
vi.mock('../lib/homeBar', () => ({ homeBarOpen: () => flags.bar, HOME_BAR_OPEN: false }));
vi.mock('../lib/teaTable', () => ({ teaTableOpen: () => flags.table }));
vi.mock('../lib/teaHouses', () => ({ teaHousesOpen: () => flags.houses }));

const storeState = { activeAccount: null, upcomingEventsCount: 0 };
vi.mock('../lib/store', () => ({
  useAppStore: (select?: (state: typeof storeState) => unknown) => (select ? select(storeState) : storeState),
  selectHasBundle: () => false,
  selectIsOwnerTier: () => false,
}));
vi.mock('../hooks/useAuth', () => ({ useAuth: () => ({ isAdmin: false, isAuthenticated: false, user: null }) }));
vi.mock('../lib/useSiteIncidents', () => ({ useSiteProblemCount: () => 0 }));
vi.mock('../hooks/useNeedsYouWaiting', () => ({ useNeedsYouWaiting: () => false }));
vi.mock('../context/ThemeContext', () => ({ useTheme: () => ({ theme: 'light' }) }));
vi.mock('../samples/sampleCartStore', () => ({ useSampleCartStore: (select: (s: { items: unknown[] }) => unknown) => select({ items: [] }) }));
vi.mock('./manageNav', () => ({
  useManageNav: () => ({ items: [], today: null, canCreateCollections: false, hasManageRoom: false }),
  isManagePathActive: () => false,
  TODAY_PATH: '/account',
}));

import { BottomTabBar } from './BottomTabBar';
import { DesktopHeader } from './DesktopHeader';
import { headerRowFor } from './headerRow';
import { SiteMenu } from './SiteMenu';
import { BAR_WORDS, barSectionActive, barSections, sectionKeyPaths, sectionMap } from './navSections';

function bar(path = '/', section: Section = 'HOME') {
  return renderToStaticMarkup(
    <MemoryRouter initialEntries={[path]}>
      <BottomTabBar activeSection={section} onNavigate={() => {}} />
    </MemoryRouter>,
  );
}

function header(path = '/', section: Section = 'HOME') {
  return renderToStaticMarkup(
    <MemoryRouter initialEntries={[path]}>
      <DesktopHeader activeSection={section} onNavigate={() => {}} />
    </MemoryRouter>,
  );
}

/** The four words on the bar, in order: the labels of the section buttons, between the menu and Your Table. */
function barWords(html: string): string[] {
  return [...html.matchAll(/<span class="bottom-nav-label[^"]*"[^>]*>([^<]+)<\/span>/g)].map(m => m[1]);
}

/** The four words on the laptop header, in order. */
function headerWords(html: string): string[] {
  return [...html.matchAll(/class="site-header__word"[^>]*>([^<]+)</g)].map(m => m[1]);
}

/** The header's second row: its links in order, and the one marked as where you are. */
function pagesRow(html: string) {
  const row = html.match(/<nav[^>]*data-testid="site-header-pages"[\s\S]*?<\/nav>/)?.[0] ?? '';
  return {
    links: [...row.matchAll(/href="([^"]+)"/g)].map(m => m[1]),
    current: row.match(/aria-current="page"[^>]*>([^<]+)</)?.[1] ?? null,
  };
}

/** The words lit on the bar. */
function litBar(html: string): string[] {
  return [...html.matchAll(/aria-current="page" aria-label="([^"]+)"/g)].map(m => m[1]);
}

beforeEach(() => {
  flags.bar = false;
  flags.table = false;
  flags.houses = false;
});

describe('with the new bar off, today less Craft', () => {
  it('the phone bar carries read, advise, shop, in that order, and no Craft', () => {
    const html = bar();
    expect(barWords(html)).toEqual(['read', 'advise', 'shop']);
    expect(html).not.toContain('data-bar-words');
    expect(html).toContain('aria-label="Read"');
    expect(html).not.toContain('aria-label="Craft"');
    expect(html).toContain('aria-label="Advise"');
    expect(html).toContain('aria-label="Shop"');
  });

  it('the laptop header carries Read, Advise, Shop, with no Craft', () => {
    const html = header();
    expect(headerWords(html)).toEqual(['Read', 'Advise', 'Shop']);
    expect(html).not.toContain('href="/craft"');
  });

  it('lights the same words for the same places as before', () => {
    expect(litBar(bar('/read', 'MAGAZINE'))).toEqual(['Read']);
    expect(litBar(bar('/advise', 'OFFERINGS'))).toEqual(['Advise']);
    expect(litBar(bar('/shop', 'SHOP'))).toEqual(['Shop']);
    expect(litBar(bar('/events', 'EVENTS'))).toEqual([]);
  });

  it('the phone menu lists sessions, people, places and Tea Wisdom', () => {
    const html = renderToStaticMarkup(
      <MemoryRouter><SiteMenu isOpen onClose={() => {}} onSearchClick={() => {}} onCartClick={() => {}} /></MemoryRouter>,
    );
    for (const href of ['/events', '/people', '/tea-houses', '/wisdom', '/about']) expect(html).toContain(`href="${href}"`);
    expect(html).not.toContain('Open a tea space');
  });

  it('the definition is today, with Craft gone', () => {
    expect(barSections(false).map(s => [s.label, s.section, s.path ?? null])).toEqual([
      ['Read', 'MAGAZINE', '/read'],
      ['Advise', 'OFFERINGS', null],
      ['Shop', 'SHOP', null],
    ]);
  });
});

describe('with the new bar on', () => {
  beforeEach(() => { flags.bar = true; });

  it('the phone bar and the laptop header carry the same four words, from one place', () => {
    const words = [BAR_WORDS.read, BAR_WORDS.table, BAR_WORDS.offerings, BAR_WORDS.shop];
    expect(barWords(bar())).toEqual(words.map(w => w.toLowerCase()));
    expect(headerWords(header())).toEqual(words);
    expect(words).toEqual(['Read', 'Tea table', 'Offerings', 'Shop']);
  });

  it('the second row lists the section\'s pages, the footer\'s own list, with the closest one lit', () => {
    flags.table = true;
    flags.houses = true;
    const at = (path: string, section: Section = 'HOME') => pagesRow(header(path, section));
    for (const section of sectionMap().filter(s => s.id !== 'shop')) expect(at(section.to).links).toEqual(section.links.map(l => l.to));
    expect(at('/read').current).toBe('Stories');
    expect(at('/read/lessons').current).toBe('Lessons');
    expect(at('/wisdom/types').current).toBe('Wisdom');
    expect(at('/events').current).toBe('Tables');
    expect(at('/tea-table').current).toBeNull();
    // Host a table lives under Your Table's address but belongs to Tea table.
    expect(at('/account/host').current).toBe('Host a table');
    // Home has no pages of its own; the shop's shelves are the shop's own bar.
    expect(at('/').links).toEqual([]);
    expect(at('/shop', 'SHOP').links).toEqual([]);
    // Your Table gives a visitor no second row.
    expect(at('/account', 'YOUR_TABLE').links).toEqual([]);
  });

  it('on Your Table and in Manage the second row is the person\'s rooms', () => {
    const rooms = [{ id: 'inventory', label: 'Stock', path: '/admin/stock', Icon: () => null }];
    const at = (pathname: string) => headerRowFor({ lit: undefined, rooms, pathname, search: '' })?.links.map(l => l.label);
    expect(at('/account')).toEqual(['Your Table', 'Stock']);
    expect(at('/admin/stock')).toEqual(['Your Table', 'Stock']);
    expect(at('/')).toBeUndefined();
    expect(headerRowFor({ lit: undefined, rooms: [], pathname: '/admin/stock', search: '' })).toBeNull();
  });

  it('marks the bar so its words go one size smaller under 340px', () => {
    expect(bar()).toContain('data-bar-words="launch-4"');
  });

  it('every word leads to a page that exists, with or without the Tea Table and the portfolio', () => {
    const html = header();
    expect(html).toContain('href="/read"');
    expect(html).toContain('href="/events"');
    expect(html).toContain('href="/offerings"');
    flags.table = true;
    flags.houses = true;
    const open = header('/shop', 'SHOP');
    expect(open).toContain('href="/tea-table"');
    expect(open).toContain('href="/offerings"');
    // Tea spaces left the bar (Adrian, 2026-12-07): its page is reached from Tea table's second row.
    expect(open).not.toContain('href="/tea-houses"');
  });

  it('read lights on all three shelves; table on sessions, people and the tea spaces; offerings on its front and its pages', () => {
    for (const path of ['/read', '/wisdom', '/wisdom/cultivars', '/wisdom/glossary', '/article/x']) expect(litBar(bar(path, 'MAGAZINE'))).toEqual(['Read']);
    for (const path of ['/tea-table', '/events', '/event/a', '/people/bo']) expect(litBar(bar(path, 'EVENTS'))).toEqual(['Tea table']);
    for (const path of ['/tea-houses', '/tea-houses/visit', '/tea-houses/space/a', '/spaces']) expect(litBar(bar(path, 'HOME'))).toEqual(['Tea table']);
    for (const path of ['/offerings', '/start', '/advise', '/consult', '/for-your-space', '/store-launch-playbook', '/discover']) expect(litBar(bar(path, 'OFFERINGS'))).toEqual(['Offerings']);
    expect(litBar(bar('/shop', 'SHOP'))).toEqual(['Shop']);
  });

  it('the person is the last thing in the header, and there is no separate manage word (Adrian, 2026-12-19)', () => {
    const html = header();
    const buttons = html.match(/<button[^>]*aria-label="[^"]*"/g) ?? [];
    expect(buttons.at(-1)).toContain('aria-label="Your Table"');
    expect(html).not.toMatch(/>Manage</);
  });

  it('the phone menu shrinks to search, cart, about and opening a tea space', () => {
    const html = renderToStaticMarkup(
      <MemoryRouter><SiteMenu isOpen onClose={() => {}} onSearchClick={() => {}} onCartClick={() => {}} /></MemoryRouter>,
    );
    expect(html).toContain('href="/advise"');
    expect(html).toContain('Open a tea space');
    expect(html).not.toContain('Work with');
    expect(html).toContain('href="/about"');
    for (const href of ['/events', '/people', '/spaces', '/wisdom']) expect(html).not.toContain(`href="${href}"`);
  });

  it('keys 1 to 5 follow the words', () => {
    expect(sectionKeyPaths()).toEqual(['/', '/read', '/events', '/offerings', '/shop']);
    flags.table = true;
    flags.houses = true;
    expect(sectionKeyPaths()).toEqual(['/', '/read', '/tea-table', '/offerings', '/shop']);
  });

  it('a word never lights for a different word', () => {
    const [read, table, offerings] = barSections(true);
    expect(barSectionActive(read, '/readers', 'HOME')).toBe(false);
    expect(barSectionActive(table, '/events-old', 'HOME')).toBe(false);
    expect(barSectionActive(offerings, '/offerings-old', 'HOME')).toBe(false);
    expect(barSectionActive(offerings, '/tea-houses', 'HOME')).toBe(false);
  });

  it('a tea opened from an invoice sheet or a collection lights Shop, as in the shop', () => {
    const words = barSections(true);
    const lit = (path: string, search: string) => words.filter(w => barSectionActive(w, path, 'EVENTS', search)).map(w => w.id);
    expect(lit('/people/adrian/pay', '?reference=TJB-1&tea=abc')).toEqual(['shop']);
    expect(lit('/c/tias-teas', '?tea=abc')).toEqual(['shop']);
    // An invoice or pay page is the shop's, with or without a tea open (Adrian, 2026-12-16).
    expect(lit('/people/adrian/pay', '?reference=TJB-1')).toEqual(['shop']);
    expect(lit('/people/adrian/pay', '')).toEqual(['shop']);
    expect(lit('/people/adrian', '?tea=abc')).toEqual(['table']);
  });
});
