// The host's page for one table (Launch 2, slice H4:
// https://github.com/storyoftheleaf/teajia/blob/4eb502f99c40509176472e9fede440243d23e3ef/todo/plans/guests-and-tea-masters-launch-2-run.md, "Sol, H4").
//
// Everything here starts from ownHostedTable: the session must sit in the
// caller's own personal account and name the caller as its host_user_id.
// Anything else, another host's table, a shop's session, the shop owner
// looking in, is the same "not found". Saying yes to a guest is not here: the
// route reuses the admin approval's own reservation (buildApprovalReservation
// and the guarded allocator reservePartySeats), so capacity is checked in the
// same transaction as the seat is taken.

import { ID_LIST, idList } from './idList';
import { sessionMoment } from './sessionWalkthrough';
import { approvedSeatSourceSql } from './seatRequest';
import { serveGuestBookReview } from './sessionGuestBook';
import { reviewGuestBookPhotos } from './sessionGuestBookPhotos';
import { isAreaRefusal, readTableArea } from './hostTableArea';
import { tableInstant } from './hostTable';

export type HostedTableDoor = 'request' | 'link' | 'open';

export type OwnHostedTable = {
  id: string;
  account_id: string;
  slug: string;
  title: string;
  event_date: string;
  event_end_date?: string | null;
  timezone: string | null;
  door: HostedTableDoor | 'open' | null;
  total_capacity: number;
  lifecycle_status: string;
};

/**
 * One of the caller's own tables, or null. The account must be the caller's
 * own personal account (owner and personal_inventory_user_id both the caller,
 * active), and the session must name the caller as its host.
 */
export async function ownHostedTable(db: D1Database, { hostUserId, eventId }: { hostUserId: string; eventId: string }) {
  if (!hostUserId || !eventId) return null;
  return db.prepare(`
    SELECT e.id, e.account_id, e.slug, e.title, e.event_date, e.event_end_date, e.timezone, e.door, e.total_capacity, e.lifecycle_status
      FROM events e
      JOIN accounts a ON a.id = e.account_id
     WHERE e.id = ? AND e.host_user_id = ?
       AND a.personal_inventory_user_id = ? AND a.owner_user_id = a.personal_inventory_user_id
       AND a.status = 'active'
  `).bind(eventId, hostUserId, hostUserId).first<OwnHostedTable>();
}

/** Review a contribution using the session and account resolved by the ownership guard. */
export function reviewHostedTableGuestBook(
  request: Request, db: D1Database, bucket: R2Bucket | undefined, table: OwnHostedTable,
  kind: 'notes' | 'photos', contributionId?: string,
) {
  return kind === 'photos'
    ? reviewGuestBookPhotos(request, db, bucket, table.account_id, table.id, contributionId, 'host')
    : serveGuestBookReview(request, db, table.account_id, table.id, contributionId);
}

/**
 * A party seat counts only while its guest is still coming. A guest who
 * cancelled or was said no to before J9 could leave their seat rows held or
 * confirmed; those never count, so no seat stays lost.
 */
export const SEAT_OF_A_GUEST_STILL_COMING = (seat: string) => `NOT EXISTS (SELECT 1 FROM event_attendees gone
  WHERE gone.id = ${seat}.participation_id AND gone.event_id = ${seat}.event_id AND gone.account_id = ${seat}.account_id
    AND gone.status IN ('cancelled', 'denied'))`;

/**
 * The SQL clock a seat count reads: SQLite's own now, or one operation time
 * (a whole instant in milliseconds) so a scheduled run that is handed a clock
 * reads every deadline at that same instant (review A9-14). The literal is
 * built from a number by toISOString, never from text a person typed.
 */
export function sqlNow(now?: number): string {
  return now === undefined || !Number.isFinite(now) ? "datetime('now')" : `datetime('${new Date(now).toISOString()}')`;
}

/**
 * A confirmed guest from before party seats existed: no party seat row
 * stands for them, so they are counted once by their own row (review A9-1).
 */
export const OLDER_CONFIRMED_SEATS_SQL = (event: string) => `(SELECT COUNT(*) FROM event_attendees older
      WHERE older.event_id = ${event}.id AND older.account_id = ${event}.account_id AND older.status = 'confirmed'
        AND ${approvedSeatSourceSql(event, 'older')}
        AND NOT EXISTS (SELECT 1 FROM event_party_members seat
          WHERE seat.participation_id = older.id AND seat.event_id = older.event_id AND seat.account_id = older.account_id))`;

/**
 * Seats taken, counted the way the guarded allocator counts them (held and
 * confirmed party seats, and a live offer to someone waiting), plus a
 * confirmed guest from before party seats existed, who has no seat row.
 * The allocator (eventDomain.ts reservePartySeats) reads the same three parts.
 */
export function seatsTakenSql(event: string, now?: number): string {
  return `(
    (SELECT COUNT(*) FROM event_party_members pm
      WHERE pm.event_id = ${event}.id AND pm.account_id = ${event}.account_id AND pm.seat_status IN ('held', 'confirmed')
        AND ${SEAT_OF_A_GUEST_STILL_COMING('pm')})
    + (SELECT COUNT(*) FROM event_attendees offer
      WHERE offer.event_id = ${event}.id AND offer.account_id = ${event}.account_id AND offer.status = 'waitlist'
        AND offer.claim_expires_at IS NOT NULL AND datetime(offer.claim_expires_at) > ${sqlNow(now)})
    + ${OLDER_CONFIRMED_SEATS_SQL(event)}
  )`;
}

export async function seatsTaken(db: D1Database, table: Pick<OwnHostedTable, 'id' | 'account_id'>): Promise<number> {
  const row = await db.prepare(`SELECT ${seatsTakenSql('e')} AS taken FROM events e WHERE e.id = ? AND e.account_id = ?`)
    .bind(table.id, table.account_id).first<{ taken: number }>();
  return Number(row?.taken ?? 0);
}

export type HostTableGuest = {
  id: string;
  full_name: string;
  status: 'confirmed' | 'waitlist' | 'cancelled' | 'requested' | 'denied';
  plus_one: number | null;
  attended: number | null;
  created_at: string | null;
  /** What the guest wrote when they asked for a seat. */
  note: string | null;
  /** The phone number the guest gave, for the host's own WhatsApp. Null when none. */
  phone: string | null;
  /** The guest asked not to be photographed (photo_consent 0; NULL means they said nothing). */
  no_photographs: boolean;
  /** A waiting guest offered a freed seat: until when they may take it (J9). Null when no live offer. */
  offer_until: string | null;
  /** A waiting guest whose offer of a seat ran out unclaimed (J9). */
  offer_lapsed: boolean;
  /** The host said no and the guest asked once more, "I really should be there" (seatAskAgain.ts). */
  asked_again: boolean;
  /** The line the guest wrote with that second ask. Null when none. */
  asked_again_note: string | null;
};

const PHONE_KEPT_FOR = new Set(['confirmed', 'requested', 'waitlist']);

/** The guests of one of the host's tables, for the host only. Never the guest's private link. */
export async function hostTableGuests(db: D1Database, table: Pick<OwnHostedTable, 'id' | 'account_id'>): Promise<HostTableGuest[]> {
  const { results } = await db.prepare(`
    SELECT id, full_name, status, plus_one, attended, created_at, notes, phone_number, photo_consent, source,
           CASE WHEN status = 'waitlist' AND claim_expires_at IS NOT NULL AND datetime(claim_expires_at) > datetime('now')
                THEN claim_expires_at END AS offer_until,
           offer_lapsed_at, asked_again_at, asked_again_note
      FROM event_attendees WHERE event_id = ? AND account_id = ?
     ORDER BY created_at ASC, id ASC
  `).bind(table.id, table.account_id).all<Record<string, unknown>>();
  return results.map(row => ({
    id: String(row.id),
    full_name: String(row.full_name ?? ''),
    status: row.status as HostTableGuest['status'],
    plus_one: row.plus_one as number | null,
    attended: row.attended as number | null,
    created_at: row.created_at as string | null,
    note: typeof row.notes === 'string' && row.notes.trim() ? row.notes.trim() : null,
    // A host keeps a guest's phone only while that guest is coming or still
    // asking. Once the host said no or the seat was given back, it goes (A3).
    phone: PHONE_KEPT_FOR.has(String(row.status)) && typeof row.phone_number === 'string' && row.phone_number.trim()
      ? row.phone_number.trim() : null,
    // The seat form's "Please, no photographs of me" (H10) sends photo_consent
    // false, stored as 0; a guest who said nothing is stored NULL since H5
    // (seatRequest.photoConsentValue), so only a real no reads as one. Seats
    // taken before H5 kept 0 for silence and were not rewritten. A
    // guest the host added by hand was never asked: the column's own 0 is not a no.
    no_photographs: row.photo_consent === 0 && row.source !== 'host_added',
    offer_until: typeof row.offer_until === 'string' ? row.offer_until : null,
    offer_lapsed: row.status === 'waitlist' && typeof row.offer_lapsed_at === 'string',
    asked_again: typeof row.asked_again_at === 'string',
    asked_again_note: typeof row.asked_again_note === 'string' && row.asked_again_note.trim() ? row.asked_again_note.trim() : null,
  }));
}

/** A guest of this table who is waiting for the host's yes, with what the approval needs. */
export async function waitingGuest(db: D1Database, table: Pick<OwnHostedTable, 'id' | 'account_id'>, attendeeId: string) {
  return db.prepare(`
    SELECT ea.*, e.title AS event_title, e.slug AS event_slug,
           (SELECT COUNT(*) FROM event_party_members pm
             WHERE pm.participation_id = ea.id AND pm.event_id = ea.event_id AND pm.account_id = ea.account_id
               AND pm.is_primary = 0 AND pm.seat_status = 'requested') AS requested_guests
      FROM event_attendees ea
      JOIN events e ON e.id = ea.event_id AND e.account_id = ea.account_id
     WHERE ea.id = ? AND ea.event_id = ? AND ea.account_id = ?
  `).bind(attendeeId, table.id, table.account_id).first<Record<string, unknown> & {
    id: string; account_id: string; event_id: string; full_name: string; status: string; requested_guests: number;
    guest_requests: string | null; phone_number: string | null; email: string | null; customer_id: string | null;
    magic_token: string;
  }>();
}

/**
 * The host says no to a guest who is still waiting. Guarded on the waiting
 * state, so a guest who was said yes to in the meantime is not undone here.
 * A waiting guest holds no seat, so nothing is freed.
 */
export async function sayNoToGuest(db: D1Database, table: Pick<OwnHostedTable, 'id' | 'account_id'>, attendeeId: string) {
  const result = await db.prepare(`
    UPDATE event_attendees SET status = 'denied'
     WHERE id = ? AND event_id = ? AND account_id = ? AND status IN ('requested', 'waitlist')
       AND (status = 'requested' OR claim_expires_at IS NULL OR datetime(claim_expires_at) <= datetime('now'))
  `).bind(attendeeId, table.id, table.account_id).run();
  return Boolean(result.meta?.changes);
}

/** area: the public line naming where the table is (hostTableArea.ts); null clears it. */
/** `when` is the new day and hour, on the table's own clock (guest walk, 2026-12-16, C12). */
export type TableChange = { door?: HostedTableDoor; seats?: number; area?: string | null; when?: { date: string; time: string } };
export type TableChangeResult =
  | { ok: true }
  | { refused: { status: number; code: string; error: string } };

const refuse = (status: number, code: string, error: string) => ({ refused: { status, code, error } });
export const HOST_TABLE_MAX_SEATS = 40;

/**
 * Read a change of door or seats from a request body. `doors` is what
 * hostDoorsFor gives this host now: 'open' only with the Launch 3 switch on
 * and reach above invitation (J10). A host not offered 'open' is refused it
 * exactly as before, with nothing that names reach.
 */
export function readTableChange(body: Record<string, unknown> | null, doors: HostedTableDoor[]): TableChange | Extract<TableChangeResult, { refused: unknown }> {
  if (!body) return refuse(400, 'hosted_table_change', 'Say what to change.');
  const change: TableChange = {};
  if (body.door !== undefined) {
    const offered = body.door === 'request' || body.door === 'link' || (body.door === 'open' && doors.includes('open'));
    if (!offered) return refuse(400, 'hosted_table_door', 'A table opens by request or by link.');
    if (!doors.includes(body.door as HostedTableDoor)) {
      return refuse(403, 'hosted_table_door_needs_approval', 'A table by link opens once Teajia has approved you as a host.');
    }
    change.door = body.door as HostedTableDoor;
  }
  if (body.seats !== undefined) {
    if (typeof body.seats !== 'number' || !Number.isInteger(body.seats) || body.seats < 1 || body.seats > HOST_TABLE_MAX_SEATS) {
      return refuse(400, 'hosted_table_seats', `Seats are a whole number from 1 to ${HOST_TABLE_MAX_SEATS}.`);
    }
    change.seats = body.seats;
  }
  const area = readTableArea(body);
  if (isAreaRefusal(area)) return area;
  if (area !== undefined) change.area = area;
  if (body.date !== undefined || body.time !== undefined) {
    const date = typeof body.date === 'string' ? body.date.trim() : '';
    const time = typeof body.time === 'string' ? body.time.trim() : '';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return refuse(400, 'hosted_table_date', 'Give the day as a date.');
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return refuse(400, 'hosted_table_time', 'Give the time as hours and minutes.');
    change.when = { date, time };
  }
  if (change.door === undefined && change.seats === undefined && change.area === undefined && !change.when) {
    return refuse(400, 'hosted_table_change', 'Say what to change.');
  }
  return change;
}

/**
 * Change the door or the seats of a table that has not happened yet. Seats
 * never go below the seats already taken: the guard is in the same statement
 * as the write, so a yes that lands at the same moment cannot slip under it.
 * A new day or hour is read on the table's own clock, never on a day already
 * past, and the end moves with the start so the table keeps its length.
 * A new day or hour is told to every guest holding a seat (tableMoved.ts);
 * nothing else here is sent to anyone.
 */
export async function changeHostedTable(db: D1Database, table: OwnHostedTable, change: TableChange): Promise<TableChangeResult> {
  if (table.lifecycle_status !== 'published') {
    return refuse(409, 'hosted_table_closed', 'This table has already happened, so its door and seats stay as they were.');
  }
  const sets: string[] = [];
  const values: unknown[] = [];
  if (change.door) {
    sets.push('door = ?', 'requires_approval = ?');
    // Only the by-link door seats a guest without the host's yes.
    values.push(change.door, change.door === 'link' ? 0 : 1);
  }
  if (change.seats !== undefined) {
    sets.push('total_capacity = ?');
    values.push(change.seats);
  }
  if (change.area !== undefined) {
    sets.push('area_hint = ?');
    values.push(change.area);
  }
  if (change.when) {
    const instant = tableInstant(change.when.date, change.when.time, table.timezone || 'UTC');
    if ('refused' in instant) return refuse(400, instant.refused.code, instant.refused.error);
    const was = Date.parse(table.event_date);
    const end = table.event_end_date ? Date.parse(table.event_end_date) : NaN;
    sets.push('event_date = ?');
    values.push(instant.toISOString());
    // A real change of day or hour is stamped, so every guest holding a seat is told (tableMoved.ts).
    if (instant.getTime() !== was) {
      sets.push('moved_at = ?');
      values.push(new Date().toISOString());
    }
    if (Number.isFinite(was) && Number.isFinite(end)) {
      sets.push('event_end_date = ?');
      values.push(new Date(end + instant.getTime() - was).toISOString());
    }
  }
  const result = await db.prepare(`
    UPDATE events SET ${sets.join(', ')}, updated_at = datetime('now')
     WHERE id = ? AND account_id = ? AND lifecycle_status = 'published'
       AND (? IS NULL OR ? >= ${seatsTakenSql('events')})
  `).bind(...values, table.id, table.account_id, change.seats ?? null, change.seats ?? null).run();
  if (result.meta?.changes) return { ok: true };
  const taken = await seatsTaken(db, table);
  if (change.seats !== undefined && change.seats < taken) {
    return refuse(409, 'hosted_table_seats_below_taken',
      `${taken} ${taken === 1 ? 'seat is' : 'seats are'} already taken, so the table needs at least ${taken}.`);
  }
  return refuse(409, 'hosted_table_changed', 'The table changed while you were looking. Open it again.');
}

/**
 * The host marks who came, once the table has ended (review A9-4: the shared
 * end, shared/sessionEnd.ts, never its start). Every confirmed
 * guest named is marked as came and every other confirmed guest as not, and a
 * table still open is finished (published, then registration closed, then
 * completed, the steps the lifecycle allows), so each guest who came can be
 * given their thank-you link.
 */
export async function markWhoCame(db: D1Database, table: OwnHostedTable, attendeeIds: string[], now = new Date()) {
  // A table completes only after its end. Ending tea early would be its own
  // decision, never a side effect of saving who came.
  if (sessionMoment({ event_date: table.event_date, event_end_date: table.event_end_date, timezone: table.timezone }, now.getTime()) !== 'after') {
    return refuse(409, 'hosted_table_not_ended', 'Mark who came once the table has ended.');
  }
  if (!['published', 'registration_closed', 'completed'].includes(table.lifecycle_status)) {
    return refuse(409, 'hosted_table_closed', 'This table can no longer be marked.');
  }
  const ids = [...new Set(attendeeIds.filter(id => typeof id === 'string' && id))];
  const came = ids.length ? `id IN ${ID_LIST}` : '0';
  await db.batch([
    db.prepare(`UPDATE event_attendees SET attended = CASE WHEN ${came} THEN 1 ELSE 0 END
      WHERE event_id = ? AND account_id = ? AND status = 'confirmed'`).bind(idList(ids), table.id, table.account_id),
    db.prepare(`UPDATE events SET lifecycle_status = 'registration_closed', status = 'closed', updated_at = datetime('now')
      WHERE id = ? AND account_id = ? AND lifecycle_status = 'published'`).bind(table.id, table.account_id),
    db.prepare(`UPDATE events SET lifecycle_status = 'completed', status = 'closed', updated_at = datetime('now')
      WHERE id = ? AND account_id = ? AND lifecycle_status = 'registration_closed'`).bind(table.id, table.account_id),
  ]);
  return { ok: true } as const;
}

/**
 * A phone number a host typed for a guest, in the one form that is stored and
 * compared (spaces and dashes are not a different number). Null when left out,
 * false when it is not a number.
 */
export function readGuestPhone(value: unknown): string | null | false {
  const typed = typeof value === 'string' ? value.trim().slice(0, 32) : '';
  if (!typed) return null;
  if (!/^\+?[0-9 ()-]{6,32}$/.test(typed) || typed.replace(/\D/g, '').length < 6) return false;
  return typed.replace(/[ ()-]/g, '');
}

/** Whether anyone on this table's list, whatever their seat, already has the number. */
export async function guestNumberHeld(db: D1Database, eventId: string, phone: string): Promise<boolean> {
  return Boolean(await db.prepare(
    `SELECT 1 FROM event_attendees WHERE event_id = ? AND REPLACE(REPLACE(REPLACE(REPLACE(phone_number, ' ', ''), '-', ''), '(', ''), ')', '') = ?`,
  ).bind(eventId, phone).first());
}

/**
 * Someone came who never took a seat through the link (asked on WhatsApp, a
 * friend at the door). Once the table has ended the host adds them by name,
 * with the number they use, as a guest who came, so they get the same
 * thank-you link as everyone else (Adrian, 2026-12-15: "it's not giving me an
 * option as the creator to be then sending this to people"). The number is
 * only for the host's own send; a second guest with the same number is refused.
 */
export async function addGuestWhoCame(db: D1Database, table: OwnHostedTable, input: { name?: unknown; phone?: unknown }, now = new Date()) {
  if (sessionMoment({ event_date: table.event_date, event_end_date: table.event_end_date, timezone: table.timezone }, now.getTime()) !== 'after') {
    return refuse(409, 'hosted_table_not_ended', 'Add who came once the table has ended.');
  }
  if (!['published', 'registration_closed', 'completed'].includes(table.lifecycle_status)) {
    return refuse(409, 'hosted_table_closed', 'This table can no longer be marked.');
  }
  const name = typeof input.name === 'string' ? input.name.trim().slice(0, 80) : '';
  if (!name) return refuse(400, 'hosted_table_guest_name', 'Write their name.');
  const phone = readGuestPhone(input.phone);
  if (phone === false) return refuse(400, 'hosted_table_guest_phone', 'Write the number with its country code, or leave it out.');
  if (phone && await guestNumberHeld(db, table.id, phone)) {
    return refuse(409, 'hosted_table_guest_known', 'Someone at this table already has that number.');
  }
  const id = crypto.randomUUID();
  const token = [...crypto.getRandomValues(new Uint8Array(24))].map(byte => byte.toString(16).padStart(2, '0')).join('');
  // INSERT OR IGNORE: a second tap with the same number lands on the unique
  // (event, number) and is told so, never a failure.
  const inserted = await db.prepare(
    `INSERT OR IGNORE INTO event_attendees (id, event_id, account_id, full_name, phone_number, status, attended, magic_token, source)
     VALUES (?, ?, ?, ?, ?, 'confirmed', 1, ?, 'host_added')`,
  ).bind(id, table.id, table.account_id, name, phone, token).run();
  if (!inserted.meta?.changes) return refuse(409, 'hosted_table_guest_known', 'Someone at this table already has that number.');
  return { ok: true as const, attendee_id: id };
}
