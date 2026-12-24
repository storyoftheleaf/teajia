// What a guest does on the table's thank-you link (tableThanks.ts): says they
// would come again, keeps the table in their account, adds photographs. Anyone
// with the link may, with no account (Adrian, 2026-12-24), so each guest is one
// row whose id their own device holds and nobody else is told. The host reads
// who would come again and says which photographs show. The site sends nothing.
import { readGuestPhone } from './hostTableGuests';
import { firstName } from './sitTablePhotos';
import type { MySeat } from '../../src/lib/mySeatsTypes';

type TableRef = { id: string; account_id: string };
type Refusal = { refused: { status: number; code: string; error: string } };
const refuse = (status: number, code: string, error: string): Refusal => ({ refused: { status, code, error } });

export const GUEST_ID = /^[a-f0-9]{32}$/;
/** The link goes to a group, so one table is bounded whoever holds it. */
export const THANKS_GUESTS_MAX = 80;
export const GUEST_PHOTOS_MAX = 8;
export const TABLE_GUEST_PHOTOS_MAX = 60;

export type ThanksGuest = { id: string; user_id: string | null; name: string | null; phone: string | null; come_again: number; kept_at: string | null };
const COLUMNS = 'id, user_id, name, phone, come_again, kept_at';
export const newSecret = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, '0')).join('');

/**
 * The guest asking: by account when signed in, else by the id on their device.
 * A row that belongs to an account answers only that account, so the id left on
 * a shared phone opens nothing of theirs.
 */
export async function findThanksGuest(db: D1Database, table: TableRef, who: { userId: string | null; guestId: string | null }): Promise<ThanksGuest | null> {
  if (who.userId) {
    const own = await db.prepare(`SELECT ${COLUMNS} FROM table_thanks_guests WHERE event_id = ? AND account_id = ? AND user_id = ?`)
      .bind(table.id, table.account_id, who.userId).first<ThanksGuest>();
    if (own) return own;
  }
  if (!who.guestId || !GUEST_ID.test(who.guestId)) return null;
  return db.prepare(`SELECT ${COLUMNS} FROM table_thanks_guests WHERE id = ? AND event_id = ? AND account_id = ? AND user_id IS NULL`)
    .bind(who.guestId, table.id, table.account_id).first<ThanksGuest>();
}

/** What the guest themselves is told. */
export async function thanksGuestView(db: D1Database, table: TableRef, guest: ThanksGuest | null, photoPath: (id: string) => string) {
  if (!guest) return { guest: null, name: null, come_again: false, kept: false, photos: [] };
  const photos = (await db.prepare('SELECT id, shown_at FROM table_photos WHERE event_id = ? AND guest_id = ? ORDER BY position, created_at, id')
    .bind(table.id, guest.id).all<{ id: string; shown_at: string | null }>()).results;
  return {
    guest: guest.id, name: guest.name, come_again: guest.come_again === 1, kept: Boolean(guest.kept_at),
    photos: photos.map(photo => ({ id: photo.id, src: photoPath(photo.id), shown: Boolean(photo.shown_at) })),
  };
}

export type ThanksGuestChange = { name?: string; phone?: string; come_again?: boolean; keep?: true };

export function readThanksGuestChange(body: unknown): ThanksGuestChange | Refusal {
  const value = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
  const change: ThanksGuestChange = {};
  if (value.name !== undefined) {
    const name = typeof value.name === 'string' ? value.name.replace(/\s+/g, ' ').trim() : '';
    if (!name || name.length > 80) return refuse(400, 'table_thanks_name', 'Write your name.');
    change.name = name;
  }
  if (value.phone !== undefined) {
    const phone = readGuestPhone(value.phone);
    if (!phone) return refuse(400, 'table_thanks_phone', 'Write your WhatsApp number with its country code.');
    change.phone = phone;
  }
  if (typeof value.come_again === 'boolean') change.come_again = value.come_again;
  if (value.keep === true) change.keep = true;
  return change;
}

/** Save what the guest said. A guest who signs in takes the row their device made with them. */
export async function saveThanksGuest(
  db: D1Database, table: TableRef, who: { userId: string | null; name?: string | null; guestId: string | null }, change: ThanksGuestChange, again = true,
): Promise<ThanksGuest | Refusal> {
  if (change.keep && !who.userId) return refuse(401, 'table_thanks_sign_in', 'Sign in to keep this table.');
  const known = await findThanksGuest(db, table, who);
  const accountName = who.name?.trim() || null;
  // The host writes to them himself, so a yes needs a name and a number to write to.
  if (change.come_again && (!(change.name ?? known?.name ?? accountName) || !(change.phone ?? known?.phone))) {
    return refuse(400, 'table_thanks_reach', 'Leave your name and WhatsApp number, so your host can write to you.');
  }
  if (!known && change.name === undefined && change.phone === undefined && change.come_again === undefined && !change.keep) {
    return refuse(400, 'table_thanks_guest', 'Nothing to save.');
  }
  const id = known?.id ?? newSecret();
  const comeAgain = change.come_again === undefined ? null : change.come_again ? 1 : 0;
  // Only what this request says is written over what is there, so two taps at once both stay.
  const saved = known
    ? await db.prepare(
      `UPDATE OR IGNORE table_thanks_guests SET user_id = COALESCE(user_id, ?1), name = COALESCE(?2, name, ?3), phone = COALESCE(?4, phone),
              come_again = COALESCE(?5, come_again), kept_at = COALESCE(kept_at, CASE WHEN ?6 THEN datetime('now') END), updated_at = datetime('now')
        WHERE id = ?7 AND event_id = ?8 AND (user_id IS NULL OR user_id = ?1)`,
    ).bind(who.userId, change.name ?? null, accountName, change.phone ?? null, comeAgain, change.keep ? 1 : 0, id, table.id).run()
    : await db.prepare(
      `INSERT OR IGNORE INTO table_thanks_guests (id, event_id, account_id, user_id, name, phone, come_again, kept_at)
       SELECT ?1, ?2, ?3, ?4, ?5, ?6, COALESCE(?7, 0), CASE WHEN ?8 THEN datetime('now') END
        WHERE (SELECT COUNT(*) FROM table_thanks_guests WHERE event_id = ?2) < ${THANKS_GUESTS_MAX}`,
    ).bind(id, table.id, table.account_id, who.userId, change.name ?? accountName, change.phone ?? null, comeAgain, change.keep ? 1 : 0).run();
  if (saved.meta?.changes) {
    const guest = await findThanksGuest(db, table, { userId: who.userId, guestId: id });
    if (guest) return guest;
  }
  // Nothing written: another request from this guest got there first, so save onto the row it made. Otherwise the table is full.
  if (again) return saveThanksGuest(db, table, who, change, false);
  return refuse(409, 'table_thanks_full', 'This page cannot take any more names. Write to your host.');
}

// ── The host's side ─────────────────────────────────────────────────────────

/** Who would come again, newest first, each number once. Read by the host alone. */
export async function whoWouldComeAgain(db: D1Database, table: TableRef): Promise<Array<{ name: string; phone: string | null }>> {
  const { results } = await db.prepare(
    `SELECT name, phone FROM table_thanks_guests WHERE event_id = ? AND account_id = ? AND come_again = 1 AND name IS NOT NULL ORDER BY updated_at DESC, id`,
  ).bind(table.id, table.account_id).all<{ name: string; phone: string | null }>();
  const seen = new Set<string>();
  return results.filter(row => !row.phone || (!seen.has(row.phone) && seen.add(row.phone)));
}

/** The photographs guests added, for the host to show or leave out. */
export async function offeredPhotos(db: D1Database, table: TableRef, photoPath: (id: string) => string) {
  const { results } = await db.prepare(
    `SELECT p.id, p.shown_at, p.may_post, g.name FROM table_photos p JOIN table_thanks_guests g ON g.id = p.guest_id
      WHERE p.event_id = ? AND p.account_id = ? ORDER BY p.position, p.created_at, p.id`,
  ).bind(table.id, table.account_id).all<{ id: string; shown_at: string | null; may_post: number; name: string | null }>();
  return results.map(row => ({ id: row.id, src: photoPath(row.id), by: firstName(row.name) || null, shown: Boolean(row.shown_at), may_post: row.may_post === 1 }));
}

// ── Their account ───────────────────────────────────────────────────────────

/** Tables this person keeps from a thank-you link, for "Where you sat" (mySeats.ts). Gone from there while the host has the link closed. */
export async function keptTables(db: D1Database, userId: string, limit: number): Promise<MySeat[]> {
  const { results } = await db.prepare(
    `SELECT e.id, e.title, e.slug, e.event_date, e.timezone, e.area_hint, e.flyer_image_url, t.code,
            (SELECT NULLIF(trim(u.name), '') FROM users u WHERE u.id = e.host_user_id) AS host
       FROM table_thanks_guests g
       JOIN events e ON e.id = g.event_id AND e.account_id = g.account_id
       JOIN table_thanks t ON t.event_id = e.id AND t.account_id = e.account_id AND t.approved_at IS NOT NULL
      WHERE g.user_id = ? AND g.kept_at IS NOT NULL AND e.lifecycle_status IN ('completed', 'archived')
      ORDER BY e.event_date DESC LIMIT ?`,
  ).bind(userId, limit).all<{
    id: string; title: string; slug: string; event_date: string; timezone: string | null; area_hint: string | null;
    flyer_image_url: string | null; code: string; host: string | null;
  }>();
  return results.map(row => ({
    id: `kept-${row.id}`, status: 'confirmed', attended: true, title: row.title, slug: row.slug, event_date: row.event_date,
    timezone: row.timezone, area: row.area_hint, photo: row.flyer_image_url, host: row.host, thanks: row.code,
  }));
}

/** Before a person's user row goes: what they did on these pages goes with them, their photographs' files queued for removal. */
export function thanksGuestErasureStatements(db: D1Database, userId: string): D1PreparedStatement[] {
  const theirs = 'SELECT id FROM table_thanks_guests WHERE user_id = ?';
  return [
    db.prepare(`INSERT OR IGNORE INTO private_kept_photo_cleanup (object_key) SELECT object_key FROM table_photos WHERE guest_id IN (${theirs})`).bind(userId),
    db.prepare(`DELETE FROM table_photos WHERE guest_id IN (${theirs})`).bind(userId),
    db.prepare('DELETE FROM table_thanks_guests WHERE user_id = ?').bind(userId),
  ];
}
