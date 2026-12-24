// An evening on the Tea table (Adrian, 2026-12-24: "this is how we get posts").
// The host chooses the photographs and puts the evening's recap there with one
// tap. The table itself stays as it was: one that goes by its link opens its
// recap and nothing more, and taking the evening off closes that again.
//
// Who may: Teajia's owner, and a host Adrian lists publicly (users.host_reach,
// set by his hand). A guest's photograph goes only when the guest said the site
// may show it and the host shows it on the thank-you.
import { hostStanding } from './hostApproval';
import type { OwnHostedTable } from './hostTableGuests';
import { publishedSitRecap } from './publicSitConnections';
import { firstName } from './sitTablePhotos';

type EventRef = { id: string; account_id: string };

/** A photograph that may be public. Needs p (table_photos). */
export const MAY_POST = '(p.guest_id IS NULL OR (p.may_post = 1 AND p.shown_at IS NOT NULL))';

export async function mayPostTables(db: D1Database, userId: string): Promise<boolean> {
  const user = await db.prepare('SELECT platform_role FROM users WHERE id = ?').bind(userId).first<{ platform_role: string | null }>();
  if (user?.platform_role === 'platform_owner') return true;
  const standing = await hostStanding(db, userId);
  return standing.reach === 'listed' && !standing.stopped;
}

/** Whether the evening is on the Tea table, and its photographs that may go there. */
export async function readTablePost(db: D1Database, table: EventRef) {
  const [event, photos, asked] = await Promise.all([
    db.prepare(`SELECT e.slug, e.tea_table_at IS NOT NULL AND ${publishedSitRecap} AS posted
      FROM events e JOIN accounts a ON a.id = e.account_id WHERE e.id = ? AND e.account_id = ?`)
      .bind(table.id, table.account_id).first<{ slug: string; posted: number }>(),
    db.prepare(`SELECT p.id, p.posted_at FROM table_photos p WHERE p.event_id = ? AND p.account_id = ? AND ${MAY_POST}
      ORDER BY p.guest_id IS NOT NULL, p.position, p.created_at, p.id`)
      .bind(table.id, table.account_id).all<{ id: string; posted_at: string | null }>(),
    // Who came and asked for no photographs, so the host chooses with that in front of him.
    db.prepare(`SELECT full_name FROM event_attendees WHERE event_id = ? AND account_id = ? AND status = 'confirmed'
        AND COALESCE(attended, 1) = 1 AND photo_consent = 0 AND COALESCE(source, '') <> 'host_added' ORDER BY full_name`)
      .bind(table.id, table.account_id).all<{ full_name: string | null }>(),
  ]);
  return {
    on: Number(event?.posted) === 1, slug: event?.slug ?? '',
    photos: photos.results.map(photo => ({ id: photo.id, chosen: Boolean(photo.posted_at) })),
    no_photographs: asked.results.map(guest => firstName(guest.full_name)).filter(Boolean),
  };
}

export type TablePostChange = { on: false } | { on: true; photos: string[] };
export type TablePostRefusal = { refused: { status: number; code: string; error: string } };
const refuse = (status: number, code: string, error: string): TablePostRefusal => ({ refused: { status, code, error } });

export function readTablePostChange(body: unknown): TablePostChange | TablePostRefusal {
  const value = body as { on?: unknown; photos?: unknown } | null;
  if (value?.on === false) return { on: false };
  const photos = Array.isArray(value?.photos) ? [...new Set(value.photos)] : [];
  if (value?.on !== true || !photos.length || photos.length > 100 || !photos.every(id => typeof id === 'string')) {
    return refuse(400, 'table_post_photos', 'Choose at least one photograph.');
  }
  return { on: true, photos: photos as string[] };
}

export async function saveTablePost(
  db: D1Database, table: OwnHostedTable, userId: string, change: TablePostChange,
): Promise<{ ok: true } | TablePostRefusal> {
  const scope = [table.id, table.account_id];
  if (!change.on) {
    await db.batch([
      db.prepare('UPDATE events SET tea_table_at = NULL, tea_table_by = NULL, recap_posted_at = NULL WHERE id = ? AND account_id = ?').bind(...scope),
      db.prepare('UPDATE table_photos SET posted_at = NULL WHERE event_id = ? AND account_id = ?').bind(...scope),
      db.prepare(`DELETE FROM tea_table_holds WHERE item_kind = 'recap' AND item_id = ?
        AND EXISTS (SELECT 1 FROM events WHERE id = ? AND account_id = ?)`).bind(table.id, ...scope),
    ]);
    return { ok: true };
  }
  if (!await mayPostTables(db, userId)) return refuse(403, 'table_post_reach', 'Write to Teajia to put this evening on the Tea table.');
  const ready = await db.prepare(
    `SELECT e.tea_table_hidden_at IS NOT NULL AS hidden, trim(COALESCE(ps.session_notes, '')) <> '' AS words,
            (SELECT COUNT(*) FROM table_photos p WHERE p.event_id = e.id AND p.account_id = e.account_id AND ${MAY_POST}
              AND p.id IN (SELECT value FROM json_each(?))) AS photos
       FROM events e LEFT JOIN event_post_session ps ON ps.event_id = e.id AND ps.account_id = e.account_id
      WHERE e.id = ? AND e.account_id = ? AND e.lifecycle_status IN ('completed', 'archived')`,
  ).bind(JSON.stringify(change.photos), ...scope).first<{ hidden: number; words: number; photos: number }>();
  if (!ready) return refuse(409, 'table_post_early', 'Save who came first.');
  if (ready.hidden) return refuse(409, 'table_post_hidden', 'Teajia took this evening off the Tea table.');
  if (!ready.words) return refuse(409, 'table_post_words', 'Write a few words about the evening first.');
  if (Number(ready.photos) !== change.photos.length) {
    return refuse(409, 'table_post_photos', 'One of those photographs is no longer there. Choose again.');
  }
  await db.batch([
    db.prepare(`UPDATE table_photos AS p SET posted_at = CASE WHEN p.id IN (SELECT value FROM json_each(?)) AND ${MAY_POST}
        THEN COALESCE(p.posted_at, datetime('now')) END WHERE p.event_id = ? AND p.account_id = ?`)
      .bind(JSON.stringify(change.photos), ...scope),
    db.prepare(`UPDATE events SET recap_posted_at = COALESCE(recap_posted_at, datetime('now')),
        tea_table_at = COALESCE(tea_table_at, datetime('now')), tea_table_by = COALESCE(tea_table_by, ?)
      WHERE id = ? AND account_id = ? AND tea_table_hidden_at IS NULL`).bind(userId, ...scope),
  ]);
  return { ok: true };
}

const POSTED = `p.event_id = ? AND p.account_id = ? AND p.posted_at IS NOT NULL AND ${MAY_POST}`;

/** The chosen photographs, for a recap that has already passed the public rule. A guest is named by first name. */
export async function postedPhotos(db: D1Database, event: EventRef & { slug: string; title: string }) {
  const { results } = await db.prepare(
    `SELECT p.id, p.guest_id, g.name FROM table_photos p LEFT JOIN table_thanks_guests g ON g.id = p.guest_id
      WHERE ${POSTED} ORDER BY p.guest_id IS NOT NULL, p.position, p.created_at, p.id`,
  ).bind(event.id, event.account_id).all<{ id: string; guest_id: string | null; name: string | null }>();
  return results.map(row => ({
    src: `/api/public/sit-recaps/${encodeURIComponent(event.slug)}/table-photos/${row.id}`,
    alt: `Photo from ${event.title}`,
    by: row.guest_id && firstName(row.name) ? { name: firstName(row.name), part: 'guest' as const } : null,
  }));
}

export async function postedPhotoKey(db: D1Database, event: EventRef, photoId: string): Promise<string | null> {
  return (await db.prepare(`SELECT p.object_key FROM table_photos p WHERE ${POSTED} AND p.id = ?`)
    .bind(event.id, event.account_id, photoId).first<{ object_key: string }>())?.object_key ?? null;
}
