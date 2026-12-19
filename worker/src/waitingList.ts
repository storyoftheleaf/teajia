// The waiting list and a released seat (Launch 3, slice J9:
// https://github.com/storyoftheleaf/teajia/blob/4eb502f99c40509176472e9fede440243d23e3ef/todo/plans/guests-and-tea-masters.md; the audit is
// guests-build/j9-waiting-list-audit.md).
//
// The contract, and where each part of it is held:
//
// - Never more confirmed guests than seats. An offer is a seat: every count
//   (seatsTakenSql, and capacityGuard in eventDomain.ts) counts a live offer
//   as taken, and an offer is only made by offerFreedSeats, whose UPDATE
//   carries "a seat is free" in its own WHERE. Two releases at once cannot
//   offer the same seat twice.
// - A released seat goes to the longest-waiting guest, for the session's
//   claim window, then to the next. Order is waitlist_position, then when
//   they asked, then id, so two guests can never tie.
// - Nobody is offered twice at once: the UPDATE only touches a guest with no
//   offer at all (claim_expires_at IS NULL), so a second release finds the
//   next guest instead of renewing the first one's deadline.
// - A lapsed offer moves the queue on. lapseExpiredOffers clears only an
//   offer whose deadline has passed, in the same statement that checks it, so
//   a stale cleanup cannot wipe a deadline that was renewed in between. The
//   lapsed guest is marked (offer_lapsed_at) and is not offered again by
//   itself; in Manage the host can put them back at the end of the queue,
//   which clears the mark. The scheduled worker runs it. Only an offer this
//   code made (it has an 'offered' notice) is ever lapsed, so no row from
//   before Launch 3 is rewritten in bulk (A3; OFFER_MADE_HERE_SQL).
// - Nobody loses a seat through someone else's action. releaseSeats is the
//   only way a seat is given back: by the guest themself (cancel), or by the
//   host on their own table (release). Each is guarded on the guest's status
//   in the same transaction, and gives back every seat the party holds: the
//   guest's own and any companion invitation nobody has claimed yet. A
//   companion who already claimed holds a seat of their own and keeps it.
// - At a table where every seat needs the host's yes (a person's by-request
//   or open table; Launch 3, J13 finding 1), a freed seat is never offered.
//   A guest who asked while it was full waits on its list (handleRSVP puts
//   them there), and when a seat frees the longest-waiting guest goes back
//   to asking: returnWaitingToAsking. The host then says yes or no as to any
//   guest who asked. Only as many go back as there are free seats nobody is
//   already asking for, so the host is never asked about more guests than
//   the seats can take. The notice is an 'offered' row with no seat (the
//   kinds are fixed by 0134's CHECK), read out as 'returned'.
// - The host is told, in the app: event_seat_notices, read on the host's table
//   page and in Manage. Nothing here sends anything to anyone, and no offer is
//   made once a session has begun.
//
// Every deadline is written to the whole second. SQLite's datetime() drops
// fractions, so a deadline with milliseconds reads as expired in SQL up to a
// second before it reads as expired in JavaScript; whole seconds make the two
// agree. Liveness is still decided in SQL wherever a write depends on it.

import { hostDoorSql, hostingStoppedSql } from './hostApproval';
import { seatsTakenSql, sqlNow } from './hostTableGuests';
import { sessionInstant } from './sessionWalkthrough';

type Db = Pick<D1Database, 'prepare' | 'batch'>;

export type SeatNoticeKind = 'cancelled' | 'released' | 'offered' | 'offer_lapsed' | 'claimed';
/** What the host reads: a stored 'offered' with no seat is a guest gone back to asking. */
export type SeatNoticeShown = SeatNoticeKind | 'returned';

export const LIVE_OFFER_SQL = (alias: string) =>
  `${alias}.claim_expires_at IS NOT NULL AND datetime(${alias}.claim_expires_at) > datetime('now')`;
const EXPIRED_OFFER_SQL = (now?: number) => `claim_expires_at IS NOT NULL AND datetime(claim_expires_at) <= ${sqlNow(now)}`;

/**
 * An offer this code made: offerFreedSeats writes an 'offered' notice with a
 * seat for every offer, and no row from before Launch 3 has one (0134 made
 * the table empty). Only such an offer is ever lapsed, so neither the
 * scheduled run nor a cancel rewrites an old waiting-list row on live: an
 * offer main's cascade made and left behind stays as it was, and that guest
 * is offered again on the next freed seat, as main did (A3).
 */
const OFFER_MADE_HERE_SQL = (alias: string) => `EXISTS (SELECT 1 FROM event_seat_notices made
    WHERE made.event_id = ${alias}.event_id AND made.account_id = ${alias}.account_id
      AND made.attendee_id = ${alias}.id AND made.kind = 'offered' AND made.seats > 0)`;
/** A waiting guest with no offer to wait on: none yet, or only an old one of main's that ran out. */
const WAITING_WITH_NO_LIVE_OFFER_SQL = (alias: string, now?: number) => `(${alias}.claim_expires_at IS NULL
    OR (datetime(${alias}.claim_expires_at) <= ${sqlNow(now)} AND NOT ${OFFER_MADE_HERE_SQL(alias)}))`;

/**
 * An offer's deadline: the claim window from now, rounded up to the whole
 * second, and never past the session's start (review A9-6): once tea has
 * begun nobody is asked to claim a seat.
 */
export function offerDeadline(now: number, minutes: number, startsAt?: number | null): string {
  const window = Number.isFinite(minutes) && minutes > 0 ? minutes : 60;
  const until = Math.ceil((now + window * 60_000) / 1000) * 1000;
  const start = typeof startsAt === 'number' && Number.isFinite(startsAt) ? Math.floor(startsAt / 1000) * 1000 : null;
  return new Date(start !== null && start < until ? start : until).toISOString();
}

/**
 * The deadline a guest is shown on their own page: the stored one, capped at
 * the start, and none at all once the session has begun, so an offer made
 * before this rule existed stops asking too (review A9-6).
 */
export function offerShownUntil(claimExpiresAt: unknown, session: { event_date?: unknown; timezone?: unknown }, now = Date.now()): string | null {
  if (typeof claimExpiresAt !== 'string' || !claimExpiresAt) return null;
  const start = sessionInstant(session.event_date, session.timezone);
  if (start && start.at <= now) return null;
  const deadline = Date.parse(claimExpiresAt.includes('T') || /Z$/.test(claimExpiresAt) ? claimExpiresAt : claimExpiresAt.replace(' ', 'T') + 'Z');
  if (!Number.isFinite(deadline)) return claimExpiresAt;
  return start && start.at < deadline ? new Date(Math.floor(start.at / 1000) * 1000).toISOString() : claimExpiresAt;
}

/** Whether a session has begun, by its start in its own zone. */
export function sessionHasBegun(session: { event_date?: unknown; timezone?: unknown }, now = Date.now()): boolean {
  const start = sessionInstant(session.event_date, session.timezone);
  return Boolean(start && start.at <= now);
}

const noticeId = () => `seat-notice-${crypto.randomUUID()}`;

/** Write one notice for the host. A notice is a record only; a failure never fails the seat change. */
export async function recordSeatNotice(db: Db, notice: {
  accountId: string; eventId: string; attendeeId: string | null; kind: SeatNoticeKind; seats?: number;
}): Promise<void> {
  try {
    await db.prepare(
      `INSERT INTO event_seat_notices (id, account_id, event_id, attendee_id, kind, seats) VALUES (?, ?, ?, ?, ?, ?)`
    ).bind(noticeId(), notice.accountId, notice.eventId, notice.attendeeId, notice.kind, notice.seats ?? 0).run();
  } catch (error) {
    console.error('Seat notice not recorded', error instanceof Error ? error.message : String(error));
  }
}

export type ReleaseSeatsInput = {
  accountId: string;
  eventId: string;
  attendeeId: string;
  /** The statuses the guest may be in for this release to happen. */
  from: ReadonlyArray<'confirmed' | 'requested' | 'waitlist' | 'denied'>;
  /** 'cancelled' when the guest gave the seat up, 'released' when the host did. */
  kind: 'cancelled' | 'released';
  cancellationNote?: string;
  userId?: string;
  /**
   * While Launch 3 is closed (ANYONE_HOSTS_OPEN off): no seat notice is
   * written, as before PR 560, and the freed seat goes on by main's cascade
   * (offerNextAsMain). Queue cases 8, 12 (todo/review/fixes/queue-cases.md).
   */
  asMain?: boolean;
  /** While Launch 3 is closed the guest's pending invitations stay as they were, as on main (launch-5 flags-off audit). */
  keepInvitations?: boolean;
};

/**
 * Give back every seat a party holds, and mark the guest cancelled, in one
 * transaction guarded on the guest's status. Returns the seats given back,
 * or null when the guest was not in one of the `from` statuses (already
 * cancelled, denied, or changed in the meantime), in which case nothing was
 * written.
 */
export async function releaseSeats(db: Db, input: ReleaseSeatsInput): Promise<{ seats: number } | null> {
  if (input.from.length === 0) return null;
  const statuses = input.from.map(() => '?').join(', ');
  const ownerGuard = input.userId === undefined ? '' : ' AND user_id = ?';
  const ownerValues = input.userId === undefined ? [] : [input.userId];
  const stillThere = `EXISTS (SELECT 1 FROM event_attendees guest
      WHERE guest.id = ? AND guest.event_id = ? AND guest.account_id = ? AND guest.status IN (${statuses})${ownerGuard})`;
  const stillThereValues = [input.attendeeId, input.eventId, input.accountId, ...input.from, ...ownerValues];
  // Seats given back: the party's own held and confirmed seats, or one seat
  // for a confirmed guest from before party seats existed.
  const seatsSql = `(
    SELECT CASE
      WHEN EXISTS (SELECT 1 FROM event_party_members pm
        WHERE pm.participation_id = ? AND pm.event_id = ? AND pm.account_id = ?)
      THEN (SELECT COUNT(*) FROM event_party_members pm
        WHERE pm.participation_id = ? AND pm.event_id = ? AND pm.account_id = ? AND pm.seat_status IN ('held', 'confirmed'))
      ELSE (SELECT COUNT(*) FROM event_attendees older
        WHERE older.id = ? AND older.event_id = ? AND older.account_id = ? AND older.status = 'confirmed')
    END)`;
  const party = [input.attendeeId, input.eventId, input.accountId];
  const id = noticeId();
  // Closed, no notice is written (main wrote none); the seats are read first instead.
  const quietSeats = input.asMain
    ? await db.prepare(`SELECT ${seatsSql} AS seats`).bind(...party, ...party, ...party).first<{ seats: number }>()
    : null;
  const results = await db.batch([
    ...(input.asMain ? [] : [db.prepare(
      `INSERT INTO event_seat_notices (id, account_id, event_id, attendee_id, kind, seats)
       SELECT ?, ?, ?, ?, ?, ${seatsSql} WHERE ${stillThere}`
    ).bind(id, input.accountId, input.eventId, input.attendeeId, input.kind, ...party, ...party, ...party, ...stillThereValues)]),
    db.prepare(
      `UPDATE event_party_members SET seat_status = 'cancelled'
        WHERE participation_id = ? AND event_id = ? AND account_id = ?
          AND seat_status IN ('requested', 'held', 'confirmed') AND ${stillThere}`
    ).bind(...party, ...stillThereValues),
    ...(input.keepInvitations ? [] : [db.prepare(
      `UPDATE guest_invites SET status = 'expired'
        WHERE parent_attendee_id = ? AND event_id = ? AND status = 'pending' AND ${stillThere}`
    ).bind(input.attendeeId, input.eventId, ...stillThereValues)]),
    db.prepare(
      `UPDATE event_attendees SET status = 'cancelled', claim_expires_at = NULL${input.cancellationNote !== undefined ? ', cancellation_note = ?' : ''}
        WHERE id = ? AND event_id = ? AND account_id = ? AND status IN (${statuses})${ownerGuard}`
    ).bind(...(input.cancellationNote !== undefined ? [input.cancellationNote] : []), ...party, ...input.from, ...ownerValues),
  ]);
  if (!Number(results[results.length - 1]?.meta?.changes || 0)) return null;
  if (quietSeats) return { seats: Number(quietSeats.seats ?? 0) };
  const row = await db.prepare(`SELECT seats FROM event_seat_notices WHERE id = ?`).bind(id).first<{ seats: number }>();
  return { seats: Number(row?.seats ?? 0) };
}

/**
 * Guest cancellation, shared by the private guest link and the signed-in agent.
 * A guest said no to may still cancel, as on main: they hold no seat, and any
 * seat row left from before J9 is given back with it.
 */
export async function cancelGuestSeat(db: Db, input: Omit<ReleaseSeatsInput, 'from' | 'kind'>) {
  const released = await releaseSeats(db, { ...input, from: ['confirmed', 'requested', 'waitlist', 'denied'], kind: 'cancelled' });
  if (!released) {
    const now = await db.prepare(`SELECT status FROM event_attendees WHERE id = ? AND event_id = ? AND account_id = ?
      ${input.userId === undefined ? '' : 'AND user_id = ?'}`)
      .bind(input.attendeeId, input.eventId, input.accountId, ...(input.userId === undefined ? [] : [input.userId]))
      .first<{ status: string }>();
    if (now?.status !== 'cancelled') return null;
    // Closed, main ran its cascade after every cancel, a repeated one too (queue case 13).
    if (input.asMain) await offerNextAsMain(db, input);
    return { success: true, status: 'cancelled' } as const;
  }
  // Always offered on, as main's cascade was: a waiting guest who held a live
  // offer gives back a seat that has no seat row, so seats can read 0 here.
  // offerFreedSeats offers only a seat that is truly free (A3).
  if (input.asMain) await offerNextAsMain(db, input);
  else await offerFreedSeats(db, input);
  return {
    success: true, status: 'cancelled',
    ...(input.cancellationNote !== undefined ? { cancellation_note: input.cancellationNote } : {}),
  } as const;
}

/**
 * Clear offers whose deadline has passed, and tell the host. One event, or
 * (from the scheduled worker) every event, a page at a time. Returns the
 * events whose queue may now move on.
 */
export async function lapseExpiredOffers(db: Db, scope: { eventId: string; accountId: string } | { limit: number }, now?: number) {
  const one = 'eventId' in scope;
  // One operation time for the read, the guard and the mark (review A9-14);
  // SQLite's own now when none is handed in.
  const at = sqlNow(now);
  const { results } = await db.prepare(
    `UPDATE event_attendees SET claim_expires_at = NULL, offer_lapsed_at = ${at}
      WHERE status = 'waitlist' AND ${EXPIRED_OFFER_SQL(now)}
        AND id IN (SELECT queued.id FROM event_attendees queued
          WHERE queued.status = 'waitlist' AND queued.claim_expires_at IS NOT NULL
            AND datetime(queued.claim_expires_at) <= ${at}
            AND ${OFFER_MADE_HERE_SQL('queued')}${one ? ' AND queued.event_id = ? AND queued.account_id = ?' : ''}
          LIMIT ?)
      RETURNING id, event_id, account_id`
  ).bind(...(one ? [scope.eventId, scope.accountId, 100] : [scope.limit])).all<{ id: string; event_id: string; account_id: string }>();
  for (const row of results) {
    await recordSeatNotice(db, { accountId: row.account_id, eventId: row.event_id, attendeeId: row.id, kind: 'offer_lapsed', seats: 1 });
  }
  const events = new Map<string, { eventId: string; accountId: string }>();
  for (const row of results) events.set(`${row.account_id}:${row.event_id}`, { eventId: row.event_id, accountId: row.account_id });
  return [...events.values()];
}

/**
 * Offer every free seat to the guests waiting longest, one seat each, for the
 * session's claim window. Expired offers are cleared first, so their seats
 * move on too. Nothing is offered on a session that is not open for seats or
 * has already begun. Returns the guests offered a seat, in order.
 */
export async function offerFreedSeats(db: Db, scope: { eventId: string; accountId: string }, now = Date.now()): Promise<string[]> {
  await lapseExpiredOffers(db, scope, now);
  const event = await db.prepare(
    `SELECT e.total_capacity, e.claim_window_minutes, e.lifecycle_status, e.event_date, e.timezone,
            ${hostDoorSql('a', 'e', { anyoneHosts: true })} AS door, ${hostingStoppedSql('a')} AS host_stopped
       FROM events e JOIN accounts a ON a.id = e.account_id WHERE e.id = ? AND e.account_id = ?`
  ).bind(scope.eventId, scope.accountId).first<{
    total_capacity: number; claim_window_minutes: number | null; lifecycle_status: string; event_date: string; timezone: string | null;
    door: string | null; host_stopped: number | null;
  }>();
  if (!event || event.lifecycle_status !== 'published') return [];
  // A stopped host's table takes no one new (J2), so no seat is offered or
  // asked for there: an offer the claim route would refuse is no offer (A3).
  if (Number(event.host_stopped) === 1) return [];
  const start = sessionInstant(event.event_date, event.timezone);
  if (start && start.at <= now) return [];
  if (event.door === 'request') {
    await returnWaitingToAsking(db, scope, Number(event.total_capacity) || 0);
    return [];
  }

  const offered: string[] = [];
  const deadline = offerDeadline(now, Number(event.claim_window_minutes) || 60, start?.at);
  for (let round = 0; round < Math.max(1, Number(event.total_capacity) || 0); round += 1) {
    const row = await db.prepare(
      `UPDATE event_attendees SET claim_expires_at = ?
        WHERE id = (SELECT queued.id FROM event_attendees queued
            WHERE queued.event_id = ? AND queued.account_id = ? AND queued.status = 'waitlist'
              AND ${WAITING_WITH_NO_LIVE_OFFER_SQL('queued', now)} AND queued.offer_lapsed_at IS NULL
            ORDER BY queued.waitlist_position IS NULL, queued.waitlist_position, queued.created_at, queued.id
            LIMIT 1)
          AND status = 'waitlist' AND ${WAITING_WITH_NO_LIVE_OFFER_SQL('event_attendees', now)} AND offer_lapsed_at IS NULL
          AND EXISTS (SELECT 1 FROM events e
            WHERE e.id = ? AND e.account_id = ? AND e.lifecycle_status = 'published'
              AND ${seatsTakenSql('e', now)} < e.total_capacity)
        RETURNING id`
    ).bind(deadline, scope.eventId, scope.accountId, scope.eventId, scope.accountId).first<{ id: string }>();
    if (!row) break;
    offered.push(row.id);
    await recordSeatNotice(db, { ...scope, attendeeId: row.id, kind: 'offered', seats: 1 });
    // The record the shop's Notifications list already shows. It is never
    // sent by the worker: the guest sees the offer on their own page.
    try {
      await db.prepare(
        `INSERT INTO event_notifications (id, account_id, event_id, attendee_id, type, message_template, status)
         VALUES (?, ?, ?, ?, 'waitlist_promotion', 'A seat has opened. Take it before the offer ends.', 'pending')`
      ).bind(crypto.randomUUID(), scope.accountId, scope.eventId, row.id).run();
    } catch (error) {
      console.error('Waiting list record not written', error instanceof Error ? error.message : String(error));
    }
  }
  return offered;
}

/**
 * Main's cascade, as it ran before PR 560, for while Launch 3 is closed
 * (ANYONE_HOSTS_OPEN off; todo/review/fixes/queue-cases.md). One call offers
 * the first guest on the waiting list a claim window, whatever the door, and
 * whether or not a seat is free or they already hold an offer (whose deadline
 * is then renewed), and writes main's waitlist_promotion record. No seat
 * notice is written and nothing is lapsed. Kept from the review run's seat
 * fixes (A9-6, A9-3): nothing is offered once tea has begun, the deadline
 * never runs past the start, and a session that is not published (a
 * cancelled one says so) offers nothing. Returns the guest offered, if any.
 */
export async function offerNextAsMain(db: Db, scope: { eventId: string; accountId: string }, now = Date.now()): Promise<string[]> {
  const event = await db.prepare(
    `SELECT e.claim_window_minutes, e.lifecycle_status, e.event_date, e.timezone
       FROM events e WHERE e.id = ? AND e.account_id = ?`
  ).bind(scope.eventId, scope.accountId).first<{
    claim_window_minutes: number | null; lifecycle_status: string; event_date: string; timezone: string | null;
  }>();
  if (!event || event.lifecycle_status !== 'published') return [];
  const start = sessionInstant(event.event_date, event.timezone);
  if (start && start.at <= now) return [];
  // Main's order: position ascending (SQLite puts an empty position first), then when they asked.
  const next = await db.prepare(
    `SELECT id FROM event_attendees WHERE event_id = ? AND account_id = ? AND status = 'waitlist'
      ORDER BY waitlist_position ASC, created_at ASC, id ASC LIMIT 1`
  ).bind(scope.eventId, scope.accountId).first<{ id: string }>();
  if (!next) return [];
  const deadline = offerDeadline(now, Number(event.claim_window_minutes) || 60, start?.at);
  await db.prepare(`UPDATE event_attendees SET claim_expires_at = ? WHERE id = ? AND status = 'waitlist'`).bind(deadline, next.id).run();
  try {
    await db.prepare(
      `INSERT INTO event_notifications (id, account_id, event_id, attendee_id, type, message_template, status)
       VALUES (?, ?, ?, ?, 'waitlist_promotion', 'A spot has opened up! Claim it before it expires.', 'pending')`
    ).bind(crypto.randomUUID(), scope.accountId, scope.eventId, next.id).run();
  } catch (error) {
    console.error('Waiting list record not written', error instanceof Error ? error.message : String(error));
  }
  return [next.id];
}

/** The freed-seat step for the switch's state: Launch 3's offerFreedSeats open, main's cascade closed. */
export function offerOn(open: boolean, db: Db, scope: { eventId: string; accountId: string }, now = Date.now()): Promise<string[]> {
  return open ? offerFreedSeats(db, scope, now) : offerNextAsMain(db, scope, now);
}

/**
 * At a table where every seat needs the host's yes: move the longest-waiting
 * guests back to asking, one for each free seat nobody is already asking for.
 * Each move is guarded in its own WHERE, so two releases at once cannot move
 * more guests than that. Returns the guests moved, in order.
 */
export async function returnWaitingToAsking(db: Db, scope: { eventId: string; accountId: string }, capacity: number): Promise<string[]> {
  const returned: string[] = [];
  for (let round = 0; round < Math.max(1, capacity); round += 1) {
    const row = await db.prepare(
      `UPDATE event_attendees SET status = 'requested', claim_expires_at = NULL
        WHERE id = (SELECT queued.id FROM event_attendees queued
            WHERE queued.event_id = ? AND queued.account_id = ? AND queued.status = 'waitlist'
            ORDER BY queued.waitlist_position IS NULL, queued.waitlist_position, queued.created_at, queued.id
            LIMIT 1)
          AND status = 'waitlist'
          AND EXISTS (SELECT 1 FROM events e
            WHERE e.id = ? AND e.account_id = ? AND e.lifecycle_status = 'published'
              AND ${seatsTakenSql('e')} + ${ASKING_SEATS_SQL('e')} < e.total_capacity)
        RETURNING id`
    ).bind(scope.eventId, scope.accountId, scope.eventId, scope.accountId).first<{ id: string }>();
    if (!row) break;
    returned.push(row.id);
    await recordSeatNotice(db, { ...scope, attendeeId: row.id, kind: 'offered', seats: 0 });
  }
  return returned;
}

/** The seats the guests still asking at a table would take, if the host said yes to each. */
const ASKING_SEATS_SQL = (event: string) => `(SELECT COUNT(*) FROM event_attendees asking
    WHERE asking.event_id = ${event}.id AND asking.account_id = ${event}.account_id AND asking.status = 'requested')`;

/**
 * The scheduled worker's part: lapse expired offers everywhere and move each
 * queue on. It touches only offers this code made (lapseExpiredOffers), never
 * an old row of main's, so it needs no switch and no preview (A3).
 */
export async function advanceWaitingLists(db: Db, now = Date.now()): Promise<{ lapsed: number; offered: number }> {
  let lapsed = 0;
  let offered = 0;
  for (let page = 0; page < 5; page += 1) {
    const events = await lapseExpiredOffers(db, { limit: 100 }, now);
    if (events.length === 0) break;
    lapsed += events.length;
    for (const event of events) offered += (await offerFreedSeats(db, event, now)).length;
  }
  return { lapsed, offered };
}

/** Where a guest goes on the waiting list: after everyone already on it. Used inside the write that puts them there. */
export const NEXT_WAITLIST_POSITION_SQL = `(SELECT COALESCE(MAX(queue.waitlist_position), 0) + 1 FROM event_attendees queue
  WHERE queue.event_id = event_attendees.event_id AND queue.account_id = event_attendees.account_id AND queue.status = 'waitlist')`;

export type SeatNotice = {
  id: string;
  kind: SeatNoticeShown;
  seats: number;
  guest_name: string | null;
  created_at: string;
};

/** What happened to the seats of one session, newest first, for its host. */
export async function seatNoticesFor(db: Db, scope: { eventId: string; accountId: string }, limit = 30): Promise<SeatNotice[]> {
  const { results } = await db.prepare(
    `SELECT n.id, n.kind, n.seats, n.created_at, ea.full_name AS guest_name
       FROM event_seat_notices n
       LEFT JOIN event_attendees ea ON ea.id = n.attendee_id AND ea.event_id = n.event_id AND ea.account_id = n.account_id
      WHERE n.event_id = ? AND n.account_id = ?
      ORDER BY n.created_at DESC, n.rowid DESC
      LIMIT ?`
  ).bind(scope.eventId, scope.accountId, limit).all<SeatNotice>();
  return results.map(row => {
    const seats = Number(row.seats) || 0;
    return { ...row, kind: row.kind === 'offered' && seats === 0 ? 'returned' : row.kind, seats };
  });
}
