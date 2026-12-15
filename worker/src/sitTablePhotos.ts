// A guest adds a photograph to a sit they were at, straight onto its Tea table
// piece, and says what is in it (Adrian, 2026-12-15): "if you were at the
// session, you can add stuff to it... extremely easy to do this and fast", and
// a photo is tagged with "the room, the space, the event, other tea, other
// people who are there... because you know who's there, it's on the list".
// His answers (10:00 UTC): the photograph shows at once, and so does a tagged
// person's first name. The host can still pass a photograph (Guest book review),
// and the guest can take their own off at any time.
//
// One upload writes the whole chain the public recap already reads: the private
// copy (private_kept_setup_photos), the guest-book offer, already included, the
// public-recap permission with the guest's first name as credit, and the tags
// (sit_photo_tags, migration 0183). D1 runs the batch as one transaction, and
// each step selects from the one before, so a refused step leaves nothing.
import { privateAttendeeSeatMatch } from './privateSessionReflections';
import { privatePhotoResponse as response, readPrivatePhotoUpload, validatePrivatePhotoBytes } from './privatePhotoUpload';
import { retryKeptPhotoCleanup } from './privateKeptSetupPhotos';
import { namedSetupTeas } from './privateKeptSetups';
import { readSessionServedTeas } from './sessionServedTeas';
import { readShownSpace } from './teaSpacePages';
import { spaceSaidYes } from './teaSpaceAsks';

import { SIT_PHOTO_WORDS_LIMIT, type SitTag, type SitTagKind, type SitTagOptions } from '../../shared/sessionTea';

export type { SitTag, SitTagKind, SitTagOptions };
type Event = { id: string; account_id: string; title: string };

/** The most photographs one guest adds to one sit (the private copy's own limit). */
const PER_GUEST = 12;
const MOST_TAGS = 16;

export function firstName(fullName: string | null | undefined): string {
  return (fullName ?? '').trim().split(/\s+/)[0] || '';
}

/** The tea space the sit was held in, when that space is shown on Tea spaces. */
export async function sitSpace(db: D1Database, event: { id: string; account_id: string }) {
  const row = await db.prepare('SELECT location_id FROM events WHERE id = ? AND account_id = ?')
    .bind(event.id, event.account_id).first<{ location_id: string | null }>();
  const placeId = row?.location_id ?? await spaceSaidYes(db, event.id).catch(() => null);
  const space = placeId ? await readShownSpace(db, placeId).catch(() => null) : null;
  return space ? { id: space.id, name: space.name } : null;
}

/** Everyone who was there by the host's own list: confirmed and marked as come. */
async function sitPeople(db: D1Database, event: { id: string; account_id: string }) {
  const { results } = await db.prepare(
    `SELECT id, full_name FROM event_attendees
     WHERE account_id = ? AND event_id = ? AND status = 'confirmed' AND attended = 1
     ORDER BY full_name COLLATE NOCASE, id`,
  ).bind(event.account_id, event.id).all<{ id: string; full_name: string | null }>();
  return results.map(row => ({ id: row.id, name: firstName(row.full_name) })).filter(person => person.name);
}

export async function sitTagOptions(db: D1Database, event: { id: string; account_id: string }): Promise<SitTagOptions> {
  const [served, space, people] = await Promise.all([
    readSessionServedTeas(db, event.account_id, event.id), sitSpace(db, event), sitPeople(db, event),
  ]);
  const teas = served.results.map(tea => ({ id: String(tea.id), name: String(tea.name ?? '').trim() })).filter(tea => tea.name);
  return { teas, space, people };
}

/** Keeps only tags this sit can carry; anything else is refused, not dropped. */
export function checkSitTags(raw: unknown, options: SitTagOptions): SitTag[] | null {
  if (raw === undefined || raw === null || raw === '') return [];
  let list: unknown = raw;
  if (typeof raw === 'string') {
    try { list = JSON.parse(raw); } catch { return null; }
  }
  if (!Array.isArray(list) || list.length > MOST_TAGS) return null;
  const allowed: Record<SitTagKind, Set<string>> = {
    tea: new Set(options.teas.map(tea => tea.id)),
    space: new Set(options.space ? [options.space.id] : []),
    person: new Set(options.people.map(person => person.id)),
  };
  const seen = new Set<string>();
  const tags: SitTag[] = [];
  for (const item of list) {
    const { kind, ref } = (item ?? {}) as { kind?: unknown; ref?: unknown };
    if ((kind !== 'tea' && kind !== 'space' && kind !== 'person') || typeof ref !== 'string' || !allowed[kind].has(ref)) return null;
    const key = `${kind}:${ref}`;
    if (!seen.has(key)) { seen.add(key); tags.push({ kind, ref }); }
  }
  return tags;
}

function seatOf(db: D1Database, event: Event, userId: string) {
  return db.prepare(
    `SELECT a.id, a.full_name FROM event_attendees a
     WHERE a.event_id = ? AND ${privateAttendeeSeatMatch} LIMIT 1`,
  ).bind(event.id, event.account_id, userId, userId).first<{ id: string; full_name: string | null }>();
}

/** POST /api/me/sit-recaps/:slug/photos: one photograph, its words and its tags, shown at once. */
export async function addSitPhoto(request: Request, db: D1Database, bucket: R2Bucket | undefined, event: Event, userId: string) {
  const seat = await seatOf(db, event, userId);
  if (!seat) return response({ error: 'Only someone who sat at this table can add to it.' }, 403);
  if (!bucket) return response({ error: 'Photo storage is unavailable.' }, 503);
  const upload = await readPrivatePhotoUpload(request, true);
  if (upload.error) return upload.error;
  const { form } = upload;
  const wordsValue = form.get('words');
  const words = typeof wordsValue === 'string' ? wordsValue.trim().replace(/\s+/g, ' ') : '';
  if (words.length > SIT_PHOTO_WORDS_LIMIT) return response({ error: `Keep the line to ${SIT_PHOTO_WORDS_LIMIT} characters.` }, 400);
  const options = await sitTagOptions(db, event);
  const tags = checkSitTags(form.get('tags'), options);
  if (!tags) return response({ error: 'Name only the teas, the space and the people of this sit.' }, 400);
  const teaId = upload.teaId ? String(upload.teaId) : tags.find(tag => tag.kind === 'tea')?.ref ?? null;
  const tea = teaId ? options.teas.find(item => item.id === teaId) : null;
  if (teaId && !tea) return response({ error: 'That tea was not poured at this sit.' }, 400);
  // A retry of a request that already landed (same photo id) is the same photograph, not a second one.
  const already = await db.prepare(
    `SELECT id FROM sit_photo_public_permissions WHERE account_id = ? AND user_id = ? AND event_id = ? AND photo_id = ?
       AND audience = 'public_recap' AND revoked_at IS NULL`,
  ).bind(event.account_id, userId, event.id, upload.photoId).first<{ id: string }>();
  if (already) return response({ id: already.id }, 200);
  const credit = firstName(seat.full_name) || 'A guest';
  const alt = (words || (tea ? `Photo of ${tea.name}` : `Photo from ${event.title}`)).slice(0, 250);

  const parsed = await validatePrivatePhotoBytes(upload.image);
  if (parsed.error) return parsed.error;
  const key = 'private-kept-setups/' + crypto.randomUUID() + '.jpg';
  await bucket.put(key, parsed.bytes, { httpMetadata: { contentType: 'image/jpeg' } });
  const now = new Date().toISOString();
  const photoId = upload.photoId;
  const grantId = crypto.randomUUID();
  const permissionId = crypto.randomUUID();
  const own = [event.account_id, userId, event.id];
  const thePhoto = `FROM private_kept_setup_photos p WHERE p.account_id = ? AND p.user_id = ? AND p.event_id = ? AND p.id = ?
    AND p.object_key = ?`;
  let persisted = false;
  try {
    const written = await db.batch([
      db.prepare(`UPDATE event_attendees SET user_id = ? WHERE id = ? AND account_id = ? AND user_id IS NULL`)
        .bind(userId, seat.id, event.account_id),
      db.prepare(
        `INSERT INTO private_kept_setups (account_id, user_id, event_id, event_title, event_date, teas_json, saved_at)
         SELECT a.account_id, ?, a.event_id, e.title, e.event_date,
                (SELECT json_group_array(json_patch(json_object('id', tea.id, 'name', tea.name), json_object('productId', tea.product_id)))
                 FROM (${namedSetupTeas}) AS tea), ?
         FROM event_attendees a JOIN events e ON e.id = a.event_id AND e.account_id = a.account_id
         WHERE a.id = ? AND a.account_id = ? AND a.user_id = ?
         ON CONFLICT(account_id, user_id, event_id) DO NOTHING`,
      ).bind(userId, now, seat.id, event.account_id, userId),
      db.prepare(
        `INSERT INTO private_kept_setup_photos (account_id, user_id, event_id, id, tea_id, object_key, created_at)
         SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7
         WHERE (SELECT count(*) FROM private_kept_setup_photos WHERE account_id = ?1 AND user_id = ?2 AND event_id = ?3) < ?8
         ON CONFLICT(account_id, user_id, event_id, id) DO NOTHING`,
      ).bind(...own, photoId, teaId, key, now, PER_GUEST),
      db.prepare(
        `INSERT INTO session_guest_book_photos
           (id, account_id, event_id, attendee_id, user_id, photo_id, alt_text, status, offered_at, show_name, words)
         SELECT ?, p.account_id, p.event_id, ?, p.user_id, p.id, ?, 'included', ?, 1, ? ${thePhoto}`,
      ).bind(grantId, seat.id, alt, now, words || null, ...own, photoId, key),
      db.prepare(
        `INSERT INTO sit_photo_public_permissions
           (id, account_id, user_id, event_id, photo_id, attendee_id, audience, credit, offered_at)
         SELECT ?, p.account_id, p.user_id, p.event_id, p.id, ?, 'public_recap', ?, ? ${thePhoto}`,
      ).bind(permissionId, seat.id, credit, now, ...own, photoId, key),
      ...tags.map(tag => db.prepare(
        `INSERT INTO sit_photo_tags (account_id, event_id, permission_id, kind, ref, created_at)
         SELECT account_id, event_id, id, ?, ?, ? FROM sit_photo_public_permissions WHERE id = ? AND account_id = ? AND event_id = ?`,
      ).bind(tag.kind, tag.ref, now, permissionId, event.account_id, event.id)),
    ]);
    persisted = Boolean(written[4]?.meta?.changes);
    return persisted ? response({ id: permissionId }, 201)
      : response({ error: 'You have added the most photographs this sit can hold.' }, 409);
  } finally {
    if (!persisted) {
      await db.prepare('INSERT OR IGNORE INTO private_kept_photo_cleanup (object_key) VALUES (?)').bind(key).run();
      await retryKeptPhotoCleanup(db, bucket);
    }
  }
}

/** DELETE /api/me/sit-recaps/:slug/photos/:id: the guest takes their own photograph off. */
export async function takeOffSitPhoto(db: D1Database, event: Event, userId: string, permissionId: string) {
  const now = new Date().toISOString();
  const mine = `account_id = ? AND event_id = ? AND user_id = ?`;
  const source = `SELECT photo_id FROM sit_photo_public_permissions WHERE id = ? AND ${mine}`;
  const binds = [event.account_id, event.id, userId];
  const [, revoked] = await db.batch([
    db.prepare(`UPDATE session_guest_book_photos SET revoked_at = COALESCE(revoked_at, ?)
      WHERE ${mine} AND revoked_at IS NULL AND photo_id IN (${source})`).bind(now, ...binds, permissionId, ...binds),
    db.prepare(`UPDATE sit_photo_public_permissions SET revoked_at = COALESCE(revoked_at, ?)
      WHERE id = ? AND ${mine} AND revoked_at IS NULL`).bind(now, permissionId, ...binds),
  ]);
  return revoked.meta?.changes ? response({ success: true }) : response({ error: 'Photo not found.' }, 404);
}

/** The words and tags of a sit's public photographs, by permission id, with each tag's shown name. */
type TagRow = { permission_id: string; kind: SitTagKind; ref: string; full_name: string | null };
export async function readSitPhotoTags(db: D1Database, event: { id: string; account_id: string }): Promise<TagRow[]> {
  const { results } = await db.prepare(
    `SELECT t.permission_id, t.kind, t.ref, a.full_name FROM sit_photo_tags t
     LEFT JOIN event_attendees a ON t.kind = 'person' AND a.id = t.ref AND a.account_id = t.account_id
       AND a.event_id = t.event_id AND a.status = 'confirmed' AND a.attended = 1
     WHERE t.account_id = ? AND t.event_id = ?
     ORDER BY CASE t.kind WHEN 'tea' THEN 0 WHEN 'space' THEN 1 ELSE 2 END, t.created_at, t.ref`,
  ).bind(event.account_id, event.id).all<TagRow>();
  return results ?? [];
}
