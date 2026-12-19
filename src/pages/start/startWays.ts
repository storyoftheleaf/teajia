import { HOME_PHOTO } from '../home/HomeLaunchFour';
import { HOST_TABLE_PATH } from '../../hooks/useMayHost';
import { teaTableOpen } from '../../lib/teaTable';
import { teaHousesOpen } from '../../lib/teaHouses';
import { hostArticlesOpen } from '../../lib/hostArticles';

/** One thing a way in leads to: a real page on the site, with its picture. */
export interface StartThing {
  title: string;
  line: string;
  to: string;
  photo: string;
  /** Read when the space opens: a page that is switched off is not offered. */
  open?: () => boolean;
}

/** One way in on the Start Here page: its card, and the space it opens into. */
export interface StartWay {
  id: string;
  title: string;
  line: string;
  /** The sentence on the space's cover. */
  lede: string;
  /** The one button on the cover, and where it goes. */
  action: string;
  to: string;
  photo: string;
  /** Where the photograph is held, as a CSS object-position. */
  position: string;
  things: StartThing[];
}

/**
 * Adrian's own photographs, chosen from his Misc Tea and Spaces and People
 * albums (2026-11-29): one cover per way and one per row, never repeated.
 * The rooms under "I want to open a space" are fillers until he names his own.
 */
const cover = (way: string) => `/start/${way}-cover.webp`;
const row = (way: string, n: number) => `/start/${way}-row-${n}.webp`;

/** Offer an article, where the shared offer form lives. */
export const OFFER_A_PIECE_PATH = '/account/settings?articleOffer=write';

/**
 * The ways in, under Adrian's names. Since the page became the Offerings
 * front (Adrian, 2026-12-07), what Teajia does for a space or a business
 * comes first, then hosting, then the rest in his first order.
 */
export const START_WAYS: StartWay[] = [
  {
    // One way in for a space, opened or supplied, with the choices inside
    // (Adrian, 2026-12-02: "the same place has different options inside").
    // "I want to open a space" and "Tea for my business" were two ways to the
    // same pages. The title and line are placeholders until he names them.
    id: 'open-a-space',
    title: 'Your tea space',
    line: 'Open one, or bring tea to the one you have',
    lede: 'Twenty years in tea culture, from Taiwan to Bali. Open a tea space from the first idea, or bring tea, training and sessions to the one you have.',
    action: 'Start a conversation',
    to: '/advise',
    photo: cover('open-a-space'),
    position: '50% 55%',
    things: [
      { title: 'Open a tea space', line: 'design, tea selection, training, opening', to: '/advise', photo: row('open-a-space', 1) },
      { title: 'Tea for your business', line: 'hotels, studios and retreats: tea kept in stock, a team that can serve it', to: '/for-your-space', photo: row('business', 1) },
      { title: 'Open a tea shop', line: 'from the first order to the shelf', to: '/store-launch-playbook', photo: row('open-a-space', 2) },
      { title: 'Visit a tea space', line: 'come and sit', to: '/tea-houses', photo: row('open-a-space', 3), open: teaHousesOpen },
    ],
  },
  {
    id: 'hosts',
    // Adrian, 2026-12-12: named for what it opens, and no "free" in its lede.
    title: 'Host a table',
    line: 'A table of your own, in a space you choose',
    lede: 'Your record is yours. Keep your teas, your tables and your guests in one place.',
    action: 'Host a table',
    to: HOST_TABLE_PATH,
    photo: cover('hosts'),
    position: '50% 50%',
    things: [
      { title: 'Host a table', line: 'invite, pour, and keep the record', to: HOST_TABLE_PATH, photo: row('hosts', 1) },
      { title: 'Your shop and stock', line: 'sourcing, stock, invoices and events', to: '/admin', photo: row('hosts', 2) },
    ],
  },
  {
    // Walk 9: no door said how to sit at a table. It opens the public tables.
    id: 'sit-at-a-table',
    title: 'Sit at a table',
    line: 'Come and taste with someone who pours',
    lede: 'A host sets a table, pours a few teas and talks about them. Find one near you and take a seat.',
    action: 'See the tables',
    to: '/events',
    // Adrian, 2026-12-16: the old picture was one man alone; a class at the table says it.
    photo: '/read/porcelain-and-tea/class-at-the-table.jpg',
    position: '50% 40%',
    things: [
      { title: 'The tables coming up', line: 'pick a day and take a seat', to: '/events', photo: row('new-to-tea', 4) },
      { title: 'The tea table', line: 'what happened at the tables', to: '/tea-table', photo: row('practice', 4), open: teaTableOpen },
      { title: 'Enter the code', line: 'if you sat at one already', to: '/join', photo: row('discover', 3) },
    ],
  },
  {
    id: 'discover',
    title: 'Discover your tea',
    line: 'A few questions to find where you fit',
    lede: 'A few short questions about what you like to drink, and a place to go next.',
    action: 'Begin',
    to: '/discover',
    photo: cover('discover'),
    position: '50% 50%',
    things: [
      { title: 'On the shelf', line: 'fine tea, old and new, found by hand', to: '/shop', photo: row('discover', 1) },
      { title: 'Lessons', line: 'what to read first', to: '/read/lessons', photo: row('discover', 2) },
      { title: 'Come to a table', line: 'the tables coming up', to: '/events', photo: row('discover', 3) },
    ],
  },
  {
    id: 'new-to-tea',
    title: 'New to tea',
    line: 'Discover what tea really is',
    lede: 'One leaf, and a few thousand years of people sitting together. Start with the first lesson and a single good tea.',
    action: 'Begin with the lessons',
    to: '/read/lessons',
    photo: cover('new-to-tea'),
    position: '50% 45%',
    things: [
      { title: 'Lessons', line: 'leaf to liquor, water, the first pot', to: '/read/lessons', photo: row('new-to-tea', 1) },
      { title: 'Wisdom', line: 'every tea type, place and word, explained', to: '/wisdom', photo: row('new-to-tea', 2) },
      { title: 'A first tea', line: 'chosen one lot at a time', to: '/shop', photo: row('new-to-tea', 3) },
      { title: 'Come to a table', line: 'taste with someone who pours', to: '/events', photo: row('new-to-tea', 4) },
    ],
  },
  {
    id: 'practice',
    title: 'I have a practice',
    line: 'Deepen your knowledge and find your next tea',
    lede: 'Old and rare lots found by hand, a journal for your tastings, and a chest that remembers what you have drunk.',
    action: 'Go to the shelf',
    to: '/shop',
    photo: '/read/porcelain-and-tea/setting-cups.jpg',
    position: '50% 50%',
    things: [
      { title: 'On the shelf', line: 'fine tea and teaware, old and new', to: '/shop', photo: row('practice', 1) },
      { title: 'Your tasting journal', line: 'write what you found, and keep it yours', to: '/account/journal', photo: row('practice', 2) },
      { title: 'Your tea chest', line: 'every tea you hold, and what is left', to: '/account/cellar', photo: row('practice', 3) },
      { title: 'The tea table', line: 'what happened at the tables', to: '/tea-table', photo: row('practice', 4), open: teaTableOpen },
    ],
  },
  {
    id: 'magazine',
    title: 'The Magazine',
    line: 'Read, learn, and contribute to the conversation',
    lede: 'Stories from the people who make, mend and pour. Begin with Porcelain and Tea.',
    action: 'Read Porcelain and Tea',
    to: '/read/porcelain-and-tea',
    photo: '/read/porcelain-and-tea/gold-mended-bowl.jpg',
    position: '50% 78%',
    things: [
      { title: 'Porcelain and Tea', line: 'when we repair objects, we are also repairing ourselves', to: '/read/porcelain-and-tea', photo: HOME_PHOTO.bowl },
      { title: 'Stories', line: 'ritual, atlas, tasting, leaf to liquor', to: '/read', photo: row('magazine', 1) },
      { title: 'Lessons', line: 'the practice, one step at a time', to: '/read/lessons', photo: row('magazine', 2) },
      // Home board, start-2: the contribute the line promises.
      { title: 'Offer a piece', line: 'send a story of your own for the magazine', to: OFFER_A_PIECE_PATH, photo: cover('magazine'), open: hostArticlesOpen },
    ],
  },
  {
    // Home board, start-3: the way back in for a guest after a sit. Placeholder words, Adrian to name.
    id: 'came-to-a-table',
    title: 'I came to a table',
    line: 'Find the table you sat at',
    lede: 'Your host gave you a short code at the table. It opens that table again: the teas poured, the photographs, the thank-you.',
    action: 'Enter the code',
    to: '/join',
    photo: cover('came-to-a-table'),
    position: '50% 50%',
    things: [
      { title: 'Enter the code', line: 'the six digits your host read out', to: '/join', photo: row('discover', 3) },
      { title: 'The tea table', line: 'what happened at the tables', to: '/tea-table', photo: row('practice', 4), open: teaTableOpen },
      { title: 'Come to another table', line: 'the tables coming up', to: '/events', photo: row('new-to-tea', 4) },
    ],
  },
];

/** Lower-case roman numerals for the ways and their rows. */
export const ROMAN_LOWER = ['i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii', 'viii'] as const;

/** The Offerings front's own words, read by the page and by its loading outline so both say the same. */
export const OFFERINGS_FRONT = {
  kicker: 'Start here',
  lede: 'Choose the way in that meets you where you are.',
  ask: 'Where would you like to begin?',
} as const;

/** The first way, and a last one left alone on its row, take the full width. */
export const wayCardSpan = (index: number) =>
  index === 0 || (index === START_WAYS.length - 1 && (START_WAYS.length - 1) % 3 === 1) ? 'sm:col-span-2 lg:col-span-3' : '';

/** The first way's card stands taller than the rest. */
export const wayCardHeight = (index: number) => (index === 0 ? 'h-56 lg:h-64' : 'h-44');

/** A way's own cover photograph: most of a phone's screen, the right half of a laptop's. */
export const WAY_COVER_PHOTO = 'h-[52vh] min-h-[18rem] lg:order-2 lg:h-[86vh]';
