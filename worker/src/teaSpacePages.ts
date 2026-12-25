// A tea space's own page (Adrian, 2026-12-04): "Tea spaces are places inside
// of people's houses or places inside of tea houses... This will never show
// the location, just how beautiful the place is. A little bit around the
// design aesthetic, the concept, and it can link to whose space it is."
//
// The words and photographs live in tea_space_pages (migration 0173), one row
// per tea space (saved_locations.is_host_table = 1). The public sees a space
// only once its owner shows it (saved_locations.shown_on_spaces), and then
// its name, its area, its line, its three answers, its photographs and whose
// it is. Adrian, 2026-12-04, a moment later: "I like people to know the general
// vicinity so they know where they're going. It's the area, not the point."
// So the area the owner writes shows; never the address, the map link or the way in.
//
// Photographs are public: uploaded under accounts/<id>/tea-space-pages/ (served
// by /api/media like any public photo), or one of the site's own photographs
// under /photos/tea-spaces/ (how an agent fills a space from the site's library).
//
// A space can also be a house of its own (Adrian, 2026-12-06, the Intaaya
// retreat's tea temple): its keeper names that house, with up to three links
// to the house's own site, and those replace the account's person as whose it
// is. What Teajia brought to a space (it set it up, chose the tea, trained the
// staff) is written only by the site's own people (platform owner or admin),
// and shows only on their spaces, so no one else can claim Teajia's hand.
//
// Guard: worker/tests/tea-space-pages.test.ts.

import { readLetter, storedLetter, type LetterPart } from './spaceLetter';
import { CONTRIBUTOR_EFFECTIVELY_PUBLISHED_SQL } from './sessionHost';

export const SPACE_LINE_MAX = 160;
export const SPACE_ANSWER_MAX = 600;
/** What a guest should know before coming: one quiet line. */
export const SPACE_BEFORE_MAX = 200;
export const SPACE_PHOTOS_MAX = 8;
export const SPACE_KEEPER_MAX = 80;
export const SPACE_LINKS_MAX = 3;
export const MEDIA_ORIGIN = 'https://media.teajia.co/';
const SITE_PHOTO = /^\/photos\/tea-spaces\/[a-z0-9-]+\.(webp|jpg|jpeg|png|mp4|webm)$/;

/**
 * `before` is what is always true for a guest arriving (shoes off, no scent):
 * the one thing about pouring that belongs to the space, not to each sit
 * (Adrian, 2026-12-15).
 */
export type TeaSpaceWords = { line: string | null; room: string | null; table: string | null; pour: string | null; before: string | null };
export type TeaSpacePage = TeaSpaceWords & {
  photos: string[];
  /** The house this space belongs to, when it is a house of its own ("Intaaya"), and its own links. */
  keeper: string | null;
  keeper_links: string[];
  /** What Teajia brought to this space; written and shown only on the site's own people's spaces. */
  teajia: string | null;
  /** How Teajia set the space up, told as a letter (spaceLetter.ts); written by the site's own people. */
  letter: LetterPart[];
};
export type TeaSpaceOwner = { name: string; slug: string };
/** `letter` rides only on a space's own page, and only when it has one. */
export type PublicTeaSpace = Omit<TeaSpacePage, 'letter'> & { letter?: LetterPart[]; id: string; name: string; area: string | null; served_by: TeaSpaceOwner | null };

type Refused = { refused: { status: number; code: string; error: string } };
const refuse = (code: string, error: string, status = 400): Refused => ({ refused: { status, code, error } });
const clean = (value: unknown) => (typeof value === 'string' ? value.trim().replace(/[ \t]+/g, ' ') : '');

/** The site's own people, the only ones who say what Teajia brought to a space. */
export const isSiteOwn = (role: unknown) => role === 'platform_owner' || role === 'platform_admin';

/** A photograph a space may show: its own upload, or one of the site's tea space photographs. */
export function spacePhotoAllowed(url: string, accountId: string): boolean {
  if (SITE_PHOTO.test(url)) return true;
  if (!url.startsWith(MEDIA_ORIGIN)) return false;
  const key = url.slice(MEDIA_ORIGIN.length);
  return key.startsWith(`accounts/${accountId}/tea-space-pages/`) && !key.includes('..');
}

/** Where an uploaded photograph of a space is kept. */
export function spacePhotoKey(accountId: string, extension: string): string {
  return `accounts/${accountId}/tea-space-pages/${crypto.randomUUID()}.${extension}`;
}

/** An outside link a keeper may carry: plain https, nothing else. */
function keeperLink(value: string): string | null {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password ? url.toString() : null;
  } catch {
    return null;
  }
}

function photosOf(value: unknown): string[] {
  if (typeof value !== 'string') return [];
  try {
    const list = JSON.parse(value);
    return Array.isArray(list) ? list.filter((url): url is string => typeof url === 'string' && url.length > 0) : [];
  } catch {
    return [];
  }
}

type Row = {
  line: string | null; room: string | null; table_words: string | null; pour: string | null; before_words: string | null; photos: string | null;
  keeper: string | null; keeper_links: string | null; teajia: string | null; letter: string | null;
};
const pageOf = (row: Row | null | undefined): TeaSpacePage => ({
  line: clean(row?.line) || null,
  room: clean(row?.room) || null,
  table: clean(row?.table_words) || null,
  pour: clean(row?.pour) || null,
  before: clean(row?.before_words) || null,
  photos: photosOf(row?.photos),
  keeper: clean(row?.keeper) || null,
  keeper_links: photosOf(row?.keeper_links).map(keeperLink).filter((url): url is string => url !== null),
  teajia: clean(row?.teajia) || null,
  letter: storedLetter(row?.letter),
});
const PAGE_COLUMNS = 'line, room, table_words, pour, before_words, photos, keeper, keeper_links, teajia, letter';

async function ownSpace(db: D1Database, accountId: string, placeId: string): Promise<boolean> {
  const row = await db.prepare('SELECT id FROM saved_locations WHERE id = ? AND account_id = ? AND is_host_table = 1')
    .bind(placeId, accountId).first<{ id: string }>();
  return Boolean(row);
}

/** The owner's own page of one of their tea spaces. */
export async function readSpacePage(db: D1Database, accountId: string, placeId: string): Promise<TeaSpacePage | Refused> {
  if (!(await ownSpace(db, accountId, placeId))) return refuse('tea_space_place', 'That is not one of your tea spaces.', 404);
  const row = await db.prepare(`SELECT ${PAGE_COLUMNS} FROM tea_space_pages WHERE place_id = ? AND account_id = ?`)
    .bind(placeId, accountId).first<Row>();
  return pageOf(row);
}

/** Read the words and photographs a request gives, refusing what is too long or not the space's own. */
export function readSpacePageInput(
  body: Record<string, unknown> | null, accountId: string, current: TeaSpacePage, siteOwn = false,
): TeaSpacePage | Refused {
  const next: TeaSpacePage = { ...current };
  if ((body?.teajia !== undefined || body?.letter !== undefined) && !siteOwn) return refuse('tea_space_teajia', 'Only Teajia writes what Teajia brought.', 403);
  const words: Array<[keyof TeaSpaceWords | 'keeper' | 'teajia', number]> = [
    ['line', SPACE_LINE_MAX], ['room', SPACE_ANSWER_MAX], ['table', SPACE_ANSWER_MAX], ['pour', SPACE_ANSWER_MAX], ['before', SPACE_BEFORE_MAX],
    ['keeper', SPACE_KEEPER_MAX], ['teajia', SPACE_ANSWER_MAX],
  ];
  for (const [field, max] of words) {
    if (body?.[field] === undefined) continue;
    const value = body[field] === null ? '' : clean(body[field]);
    if (typeof body[field] !== 'string' && body[field] !== null) return refuse('tea_space_words', 'Write the words as text.');
    if (value.length > max) return refuse('tea_space_words', `Keep it under ${max} characters.`);
    if (/https?:\/\//i.test(value)) return refuse('tea_space_words', 'Leave links out of the words.');
    next[field] = value || null;
  }
  if (body?.photos !== undefined) {
    if (!Array.isArray(body.photos)) return refuse('tea_space_photos', 'Give the photographs as a list.');
    const photos = body.photos.map(clean).filter(Boolean);
    if (photos.length > SPACE_PHOTOS_MAX) return refuse('tea_space_photos', `Up to ${SPACE_PHOTOS_MAX} photographs.`);
    if (photos.some(url => !spacePhotoAllowed(url, accountId))) return refuse('tea_space_photos', 'One of those photographs is not this space’s own.');
    next.photos = [...new Set(photos)];
  }
  if (body?.keeper_links !== undefined) {
    if (!Array.isArray(body.keeper_links)) return refuse('tea_space_links', 'Give the links as a list.');
    const given = body.keeper_links.map(clean).filter(Boolean);
    if (given.length > SPACE_LINKS_MAX) return refuse('tea_space_links', `Up to ${SPACE_LINKS_MAX} links.`);
    const links = given.map(keeperLink);
    if (links.some(url => url === null)) return refuse('tea_space_links', 'Each link starts with https://.');
    next.keeper_links = [...new Set(links as string[])];
  }
  if (body?.letter !== undefined) {
    const read = readLetter(body.letter, url => spacePhotoAllowed(url, accountId));
    if ('error' in read) return refuse('tea_space_letter', read.error);
    next.letter = read.letter;
  }
  return next;
}

/** Save a space's page as given. */
export async function saveSpacePage(db: D1Database, accountId: string, placeId: string, page: TeaSpacePage): Promise<TeaSpacePage> {
  await db.prepare(
    `INSERT INTO tea_space_pages (place_id, account_id, line, room, table_words, pour, before_words, photos, keeper, keeper_links, teajia, letter, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
     ON CONFLICT(place_id) DO UPDATE SET line = excluded.line, room = excluded.room, table_words = excluded.table_words,
       pour = excluded.pour, before_words = excluded.before_words, photos = excluded.photos, keeper = excluded.keeper, keeper_links = excluded.keeper_links,
       teajia = excluded.teajia, letter = excluded.letter, updated_at = excluded.updated_at
     WHERE tea_space_pages.account_id = excluded.account_id`,
  ).bind(placeId, accountId, page.line, page.room, page.table, page.pour, page.before, JSON.stringify(page.photos),
    page.keeper, JSON.stringify(page.keeper_links), page.teajia,
    page.letter.length ? JSON.stringify(page.letter) : null).run();
  return page;
}

const PUBLIC_SPACES_SQL = `
  SELECT sl.id, sl.name, sl.area_hint, p.line, p.room, p.table_words, p.pour, p.before_words, p.photos, p.keeper, p.keeper_links, p.teajia, p.letter,
         (SELECT u.platform_role FROM users u WHERE u.id = a.personal_inventory_user_id) AS owner_role,
         (SELECT c.display_name FROM contributors c WHERE c.user_id = a.personal_inventory_user_id
             AND ${CONTRIBUTOR_EFFECTIVELY_PUBLISHED_SQL} ORDER BY c.id LIMIT 1) AS host_name,
         (SELECT c.id FROM contributors c WHERE c.user_id = a.personal_inventory_user_id
             AND ${CONTRIBUTOR_EFFECTIVELY_PUBLISHED_SQL} ORDER BY c.id LIMIT 1) AS host_slug
    FROM saved_locations sl
    JOIN accounts a ON a.id = sl.account_id
    LEFT JOIN tea_space_pages p ON p.place_id = sl.id AND p.account_id = sl.account_id
   WHERE sl.is_host_table = 1 AND sl.shown_on_spaces = 1 AND a.personal_inventory_user_id IS NOT NULL`;

type PublicRow = Row & {
  id: string; name: string | null; area_hint: string | null; host_name: string | null; host_slug: string | null; owner_role: string | null;
};
function publicOf(row: PublicRow): PublicTeaSpace | null {
  const name = clean(row.name);
  if (!name) return null;
  const { letter, ...page } = pageOf(row);
  const siteOwn = isSiteOwn(row.owner_role);
  return {
    id: String(row.id),
    name,
    area: clean(row.area_hint) || null,
    ...page,
    teajia: siteOwn ? page.teajia : null,
    ...(siteOwn && letter.length ? { letter } : {}),
    served_by: clean(row.host_name) && clean(row.host_slug) ? { name: clean(row.host_name), slug: clean(row.host_slug) } : null,
  };
}

/**
 * Every shown tea space, the ones with photographs first, then by name.
 * Nothing else orders them: no ranking, no counts.
 */
export async function readShownSpaces(db: D1Database): Promise<PublicTeaSpace[]> {
  const rows = (await db.prepare(`${PUBLIC_SPACES_SQL} ORDER BY sl.name COLLATE NOCASE ASC, sl.id ASC`).all<PublicRow>()).results;
  const spaces = rows.map(row => publicOf({ ...row, letter: null })).filter((space): space is PublicTeaSpace => space !== null);
  return [...spaces.filter(space => space.photos.length > 0), ...spaces.filter(space => space.photos.length === 0)];
}

/** One shown tea space, or null when it is not shown (or not a space). */
export async function readShownSpace(db: D1Database, placeId: string): Promise<PublicTeaSpace | null> {
  const row = await db.prepare(`${PUBLIC_SPACES_SQL} AND sl.id = ?`).bind(placeId).first<PublicRow>();
  return row ? publicOf(row) : null;
}
