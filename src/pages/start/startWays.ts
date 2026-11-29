import { HOME_PHOTO } from '../home/HomeLaunchFour';
import { HOST_TABLE_PATH } from '../../hooks/useMayHost';
import { teaTableOpen } from '../../lib/teaTable';
import { teaHousesOpen } from '../../lib/teaHouses';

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
 * Photographs borrowed from the Porcelain and Tea story until each way in has
 * its own (Adrian saw them as stand-ins and chose the page with them,
 * 2026-11-29). Named here and nowhere else, so each is replaced in one place.
 */
const STORY = '/read/porcelain-and-tea';
const STAND_IN = {
  kettle: `${STORY}/kettle-over-charcoal.jpg`,
  cup: `${STORY}/cup-on-wood.jpg`,
  courtyard: `${STORY}/courtyard-table.jpg`,
  table: `${STORY}/class-at-the-table.jpg`,
  cups: `${STORY}/setting-cups.jpg`,
  shelves: `${STORY}/display-shelves.jpg`,
  studio: `${STORY}/studio-table.jpg`,
} as const;

/** The seven ways in, in Adrian's order and under his names. */
export const START_WAYS: StartWay[] = [
  {
    id: 'discover',
    title: 'Discover your tea',
    line: 'A few questions to find where you fit',
    lede: 'A few short questions about what you like to drink, and a place to go next.',
    action: 'Begin',
    to: '/discover',
    photo: HOME_PHOTO.pots,
    position: '50% 38%',
    things: [
      { title: 'On the shelf', line: 'fine tea, old and new, found by hand', to: '/shop', photo: HOME_PHOTO.bowl },
      { title: 'Lessons', line: 'what to read first', to: '/read/lessons', photo: STAND_IN.kettle },
      { title: 'Come to a table', line: 'the sessions coming up', to: '/events', photo: HOME_PHOTO.pour },
    ],
  },
  {
    id: 'new-to-tea',
    title: 'New to tea',
    line: 'Discover what tea really is',
    lede: 'One leaf, and a few thousand years of people sitting together. Start with the first lesson and a single good tea.',
    action: 'Begin with the lessons',
    to: '/read/lessons',
    photo: STAND_IN.kettle,
    position: '50% 60%',
    things: [
      { title: 'Lessons', line: 'leaf to liquor, water, the first pot', to: '/read/lessons', photo: STAND_IN.cups },
      { title: 'Wisdom', line: 'every tea type, place and word, explained', to: '/wisdom', photo: STAND_IN.shelves },
      { title: 'A first tea', line: 'chosen one lot at a time', to: '/shop', photo: HOME_PHOTO.bowl },
      { title: 'Come to a table', line: 'taste with someone who pours', to: '/events', photo: HOME_PHOTO.pour },
    ],
  },
  {
    id: 'practice',
    title: 'I have a practice',
    line: 'Deepen your knowledge and find your next tea',
    lede: 'Old and rare lots found by hand, a journal for your tastings, and a chest that remembers what you have drunk.',
    action: 'Go to the shelf',
    to: '/shop',
    photo: STAND_IN.cup,
    position: '50% 55%',
    things: [
      { title: 'On the shelf', line: 'fine tea and teaware, old and new', to: '/shop', photo: HOME_PHOTO.pots },
      { title: 'Your tasting journal', line: 'write what you found, and keep it yours', to: '/account/journal', photo: STAND_IN.studio },
      { title: 'Your tea chest', line: 'every tea you hold, and what is left', to: '/account/cellar', photo: STAND_IN.shelves },
      { title: 'The tea table', line: 'what happened at the tables', to: '/tea-table', photo: HOME_PHOTO.pour, open: teaTableOpen },
    ],
  },
  {
    id: 'open-a-space',
    title: 'I want to open a space',
    line: 'A tea house, a tea room, a corner of your home',
    lede: 'Twenty years in tea culture. Taiwan, China, Japan, Bali, and beyond. From concept through opening.',
    action: 'Start a conversation',
    to: '/advise',
    photo: STAND_IN.courtyard,
    position: '50% 62%',
    things: [
      { title: 'Tea house design and curation', line: 'design, tea selection, training, operations', to: '/advise', photo: HOME_PHOTO.pour },
      { title: 'Tea for your business', line: 'hotels, studios, and teams', to: '/for-your-space', photo: STAND_IN.table },
      { title: 'Visit a tea space', line: 'come and sit', to: '/tea-houses/visit', photo: HOME_PHOTO.pots, open: teaHousesOpen },
    ],
  },
  {
    id: 'business',
    title: 'Tea for my business',
    line: 'Tea in your hotel, studio, or retreat',
    lede: 'A menu sourced and kept in stock, a team that knows how to serve it, and sessions for your guests.',
    action: 'See what we do for a space',
    to: '/for-your-space',
    photo: STAND_IN.table,
    position: '50% 50%',
    things: [
      { title: 'For your space', line: 'hotels, studios, and teams', to: '/for-your-space', photo: STAND_IN.table },
      { title: 'Start a conversation', line: 'every engagement begins with one', to: '/advise', photo: HOME_PHOTO.pour },
    ],
  },
  {
    id: 'hosts',
    title: 'Hosts & Professionals',
    line: 'Tools for sourcing, stock, and events',
    lede: 'Free to host, and your record is yours. Keep your teas, your tables and your guests in one place.',
    action: 'Host a table',
    to: HOST_TABLE_PATH,
    photo: STAND_IN.cups,
    position: '50% 55%',
    things: [
      { title: 'Host a table', line: 'invite, pour, and keep the record', to: HOST_TABLE_PATH, photo: HOME_PHOTO.pour },
      { title: 'Your shop and stock', line: 'sourcing, stock, invoices and events', to: '/admin', photo: STAND_IN.shelves },
    ],
  },
  {
    id: 'magazine',
    title: 'The Magazine',
    line: 'Read, learn, and contribute to the conversation',
    lede: 'Stories from the people who make, mend and pour. Begin with Porcelain and Tea.',
    action: 'Read Porcelain and Tea',
    to: '/read/porcelain-and-tea',
    photo: HOME_PHOTO.bowl,
    position: '50% 50%',
    things: [
      { title: 'Porcelain and Tea', line: 'when we repair objects, we are also repairing ourselves', to: '/read/porcelain-and-tea', photo: HOME_PHOTO.bowl },
      { title: 'Stories', line: 'ritual, atlas, tasting, leaf to liquor', to: '/read', photo: STAND_IN.studio },
      { title: 'Lessons', line: 'the practice, one step at a time', to: '/read/lessons', photo: STAND_IN.kettle },
    ],
  },
];

/** Lower-case roman numerals for the seven ways and their rows. */
export const ROMAN_LOWER = ['i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii'] as const;
