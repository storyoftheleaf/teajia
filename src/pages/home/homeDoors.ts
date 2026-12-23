import { READ_SHELVES, SECTION_PAGES, tableDoor, teaSpacesPages } from '../../components/navSections';
import { SHOP_TEAWARE_PATH } from '../../lib/publicProductNavigation';
import { OFFERINGS_PATH } from '../../lib/routes';

/**
 * The four doors with the new bar (Adrian, 2026-11-27): today's four words,
 * each with a few plain words beside it, in the order the line under the
 * headline names them (Adrian's homepage brief, 2026-11-28). Plain data, so
 * the edge (functions/_middleware.ts) writes the same doors for crawlers. Each goes where its
 * bar word goes (navSections.ts), so Deepen follows tableDoor() and Create
 * opens Offerings (Adrian, 2026-12-07). `links` are the pages behind the door,
 * said plainly under it (Adrian, 2026-12-23: "obvious links inside of each one"),
 * shared with the footer (SECTION_PAGES).
 */
export interface HomeDoor { accent: string; words: string; to: string; links: { label: string; to: string }[] }

export function homeDoorsLaunchFour(): HomeDoor[] {
  return [
    { accent: 'Discover', words: 'teachings, conversations and tea wisdom', to: '/read',
      links: READ_SHELVES.map(shelf => ({ label: shelf.label, to: shelf.path })) },
    { accent: 'Source', words: 'fine tea and teaware, old and new, found by hand', to: '/shop',
      links: [SECTION_PAGES.tea, { label: 'Teaware', to: SHOP_TEAWARE_PATH }] },
    { accent: 'Deepen', words: 'journal your tastings, sit at a table, share what you found', to: tableDoor(),
      links: [SECTION_PAGES.tables, ...teaSpacesPages(), SECTION_PAGES.hostTable] },
    { accent: 'Create', words: 'your tea space, designed with us or inspired to make your own', to: OFFERINGS_PATH,
      links: [SECTION_PAGES.openSpace, SECTION_PAGES.business] },
  ];
}
