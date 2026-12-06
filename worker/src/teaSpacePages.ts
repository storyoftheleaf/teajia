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
// Guard: worker/tests/tea-space-pages.test.ts.

import { CONTRIBUTOR_EFFECTIVELY_PUBLISHED_SQL } from './sessionHost';

export const SPACE_LINE_MAX = 160;
export const SPACE_ANSWER_MAX = 600;
export const SPACE_PHOTOS_MAX = 8;
const MEDIA_ORIGIN = 'https://media.teajia.co/';
const SITE_PHOTO = /^\/photos\/tea-spaces\/[a-z0-9-]+\.(webp|jpg|jpeg|png|mp4|webm)$/;

export type TeaSpaceWords = { line: string | null; room: string | null; table: string | null; pour: string | null };
export type TeaSpacePage = TeaSpaceWords & { photos: string[] };
export type TeaSpaceOwner = { name: string; slug: string };
export type PublicTeaSpace = TeaSpacePage & { id: string; name: string; area: string | null; served_by: TeaSpaceOwner | null };

type Refused = { refused: { status: number; code: string; error: string } };
const refuse = (code: string, error: string, status = 400): Refused => ({ refused: { status, code, error } });
const clean = (value: unknown) => (typeof value === 'string' ? value.trim().replace(/[ \t]+/g, ' ') : '');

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

function photosOf(value: unknown): string[] {
  if (typeof value !== 'string') return [];
  try {
    const list = JSON.parse(value);
    return Array.isArray(list) ? list.filter((url): url is string => typeof url === 'string' && url.length > 0) : [];
  } catch {
    return [];
  }
}

type Row = { line: string | null; room: string | null; table_words: string | null; pour: string | null; photos: string | null };
const pageOf = (row: Row | null | undefined): TeaSpacePage => ({
  line: clean(row?.line) || null,
  room: clean(row?.room) || null,
  table: clean(row?.table_words) || null,
  pour: clean(row?.pour) || null,
  photos: photosOf(row?.photos),
});

async function ownSpace(db: D1Database, accountId: string, placeId: string): Promise<boolean> {
  const row = await db.prepare('SELECT id FROM saved_locations WHERE id = ? AND account_id = ? AND is_host_table = 1')
    .bind(placeId, accountId).first<{ id: string }>();
  return Boolean(row);
}

/** The owner's own page of one of their tea spaces. */
export async function readSpacePage(db: D1Database, accountId: string, placeId: string): Promise<TeaSpacePage | Refused> {
  if (!(await ownSpace(db, accountId, placeId))) return refuse('tea_space_place', 'That is not one of your tea spaces.', 404);
  const row = await db.prepare('SELECT line, room, table_words, pour, photos FROM tea_space_pages WHERE place_id = ? AND account_id = ?')
    .bind(placeId, accountId).first<Row>();
  return pageOf(row);
}

/** Read the words and photographs a request gives, refusing what is too long or not the space's own. */
export function readSpacePageInput(body: Record<string, unknown> | null, accountId: string, current: TeaSpacePage): TeaSpacePage | Refused {
  const next: TeaSpacePage = { ...current };
  const words: Array<[keyof TeaSpaceWords, number]> = [['line', SPACE_LINE_MAX], ['room', SPACE_ANSWER_MAX], ['table', SPACE_ANSWER_MAX], ['pour', SPACE_ANSWER_MAX]];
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
  return next;
}

/** Save a space's page as given. */
export async function saveSpacePage(db: D1Database, accountId: string, placeId: string, page: TeaSpacePage): Promise<TeaSpacePage> {
  await db.prepare(
    `INSERT INTO tea_space_pages (place_id, account_id, line, room, table_words, pour, photos, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now'))
     ON CONFLICT(place_id) DO UPDATE SET line = excluded.line, room = excluded.room, table_words = excluded.table_words,
       pour = excluded.pour, photos = excluded.photos, updated_at = excluded.updated_at
     WHERE tea_space_pages.account_id = excluded.account_id`,
  ).bind(placeId, accountId, page.line, page.room, page.table, page.pour, JSON.stringify(page.photos)).run();
  return page;
}

const PUBLIC_SPACES_SQL = `
  SELECT sl.id, sl.name, sl.area_hint, p.line, p.room, p.table_words, p.pour, p.photos,
         (SELECT c.display_name FROM contributors c WHERE c.user_id = a.personal_inventory_user_id
             AND ${CONTRIBUTOR_EFFECTIVELY_PUBLISHED_SQL} ORDER BY c.id LIMIT 1) AS host_name,
         (SELECT c.id FROM contributors c WHERE c.user_id = a.personal_inventory_user_id
             AND ${CONTRIBUTOR_EFFECTIVELY_PUBLISHED_SQL} ORDER BY c.id LIMIT 1) AS host_slug
    FROM saved_locations sl
    JOIN accounts a ON a.id = sl.account_id
    LEFT JOIN tea_space_pages p ON p.place_id = sl.id AND p.account_id = sl.account_id
   WHERE sl.is_host_table = 1 AND sl.shown_on_spaces = 1 AND a.personal_inventory_user_id IS NOT NULL`;

type PublicRow = Row & { id: string; name: string | null; area_hint: string | null; host_name: string | null; host_slug: string | null };
function publicOf(row: PublicRow): PublicTeaSpace | null {
  const name = clean(row.name);
  if (!name) return null;
  return {
    id: String(row.id),
    name,
    area: clean(row.area_hint) || null,
    ...pageOf(row),
    served_by: clean(row.host_name) && clean(row.host_slug) ? { name: clean(row.host_name), slug: clean(row.host_slug) } : null,
  };
}

/**
 * Every shown tea space, the ones with photographs first, then by name.
 * Nothing else orders them: no ranking, no counts.
 */
export async function readShownSpaces(db: D1Database): Promise<PublicTeaSpace[]> {
  const rows = (await db.prepare(`${PUBLIC_SPACES_SQL} ORDER BY sl.name COLLATE NOCASE ASC, sl.id ASC`).all<PublicRow>()).results;
  const spaces = rows.map(publicOf).filter((space): space is PublicTeaSpace => space !== null);
  return [...spaces.filter(space => space.photos.length > 0), ...spaces.filter(space => space.photos.length === 0)];
}

/** One shown tea space, or null when it is not shown (or not a space). */
export async function readShownSpace(db: D1Database, placeId: string): Promise<PublicTeaSpace | null> {
  const row = await db.prepare(`${PUBLIC_SPACES_SQL} AND sl.id = ?`).bind(placeId).first<PublicRow>();
  return row ? publicOf(row) : null;
}
