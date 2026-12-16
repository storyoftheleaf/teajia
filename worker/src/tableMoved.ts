// A table's day or hour changed, and every guest holding a seat is told
// (Adrian, 2026-12-16: "Yes, changing the time can be possible and can be
// good. It should notify everyone if you do change the time.").
//
// The host's change (hostTableGuests.ts changeHostedTable) stamps
// events.moved_at. From there the guest hears through what already reaches
// guests:
//
//  - a guest with an account: Your Table's Needs you shows the table with its
//    new day and hour until they look (myNeedsYou.ts reads MOVED_UNSEEN), and
//    the Needs you email and phone alert carry it (needsYouMail.ts, kind
//    'moved'): batched, never while they sit at a table, none for "never";
//  - a guest who gave an email and has no account: one email from here, on the
//    same five-minute tick, once per change, never while a table they hold a
//    seat at is under way, and none if they turned the table's messages off.
//
// A guest who left only a phone number cannot be written to by the site: the
// host has their number on the table's page. The message says the table, the
// new day and hour on the table's own clock, and links to the invitation.
// Guard: worker/tests/table-moved.test.ts.
import { dayWords, hourWords, tableClock } from '../../src/lib/tableWords';
import { zoneName } from '../../shared/sessionClock';
import { sessionEndsAt, sessionInstant } from '../../shared/sessionEnd';
import { escape } from './hostSeatEmail';

type Send = (to: string, subject: string, html: string) => Promise<boolean>;

/**
 * A seat (`a`) still held at a table (`e`) whose day or hour changed after the
 * seat was asked for, the table still ahead at `?` (an instant).
 */
export const MOVED_SEAT = (a: string, e: string) => `(${e}.moved_at IS NOT NULL AND ${e}.lifecycle_status = 'published'
  AND datetime(${e}.event_date) > datetime(?) AND ${a}.status IN ('confirmed', 'requested', 'waitlist')
  AND datetime(${a}.created_at) <= datetime(${e}.moved_at))`;

/** That seat, while its guest has not yet looked at the change. Both stamps are ISO instants, compared as written. */
export const MOVED_UNSEEN = (a: string, e: string) => `(${MOVED_SEAT(a, e)}
  AND (${a}.move_seen_at IS NULL OR ${a}.move_seen_at < ${e}.moved_at))`;

/** "Saturday, 26 December at 4:00 in the afternoon, Bali time": the table's own clock, never the reader's. */
export function movedWhenWords(eventDate: string, timezone: string | null): string {
  const zone = timezone || 'UTC';
  const clock = tableClock(eventDate, zone);
  const at = sessionInstant(eventDate, zone)?.at;
  return `${dayWords(clock.date)} at ${hourWords(clock.time)}, ${zoneName(zone, at ?? Date.now())}`;
}

const oneLine = (text: string | null) => (text ?? '').replace(/\s+/g, ' ').trim();

/** The one sentence every channel says. */
export function movedLine(table: string | null, eventDate: string, timezone: string | null): string {
  return `${oneLine(table) || 'Your table'} has moved to ${movedWhenWords(eventDate, timezone)}.`;
}

export const invitationLink = (appUrl: string, slug: string) => `${appUrl.replace(/\/$/, '')}/event/${encodeURIComponent(slug)}`;

/** The email a guest without an account gets: the sentence, and the way to the invitation. */
export function tableMovedEmail(row: { title: string | null; slug: string; event_date: string; timezone: string | null; status?: string }, appUrl: string) {
  const says = movedLine(row.title, row.event_date, row.timezone);
  const html = `
    <div style="font-family:serif;max-width:480px;margin:0 auto;padding:32px 24px;color:#2a2a2a">
      <p style="font-size:18px;margin:0 0 14px">${escape(says)}</p>${row.status === 'confirmed' ? '\n      <p style="font-size:16px;margin:0 0 24px">Your seat is kept.</p>' : ''}
      <a href="${escape(invitationLink(appUrl, row.slug))}" style="display:inline-block;padding:12px 24px;background:#b8924e;color:#fff;text-decoration:none;border-radius:6px;font-size:14px">See the invitation</a>
    </div>`;
  return { subject: says.replace(/\.$/, ''), html };
}

/** Whether a table this email holds a confirmed seat at is under way right now. */
async function emailSittingNow(db: D1Database, email: string, now: number): Promise<boolean> {
  const at = new Date(now).toISOString();
  const { results } = await db.prepare(
    `SELECT e.event_date, e.event_end_date, e.timezone FROM events e
       JOIN event_attendees a ON a.event_id = e.id AND a.account_id = e.account_id
      WHERE lower(trim(a.email)) = lower(trim(?)) AND a.status = 'confirmed'
        AND COALESCE(e.lifecycle_status, '') NOT IN ('cancelled', 'archived', 'draft')
        AND substr(e.event_date, 1, 10) BETWEEN date(?, '-1 day') AND date(?, '+1 day')
      LIMIT 10`,
  ).bind(email, at, at).all<{ event_date: string; event_end_date: string | null; timezone: string | null }>();
  return (results ?? []).some(row => {
    const start = sessionInstant(row.event_date, row.timezone);
    if (!start || start.dateOnly) return false;
    const end = sessionEndsAt(row);
    return start.at <= now && end !== null && now < end;
  });
}

/** How many guests one tick writes to, at most; the rest go on the next. */
const GUESTS_PER_TICK = 40;

/**
 * One tick for guests with no account: each seat with an email, not yet told
 * of the latest change. A guest whose email is an account's own verified
 * email, or whose seat names an account, hears through Needs you instead.
 * A failed send is tried again on the next tick.
 */
export async function sendTableMovedMail(db: D1Database, send: Send, appUrl: string, now = new Date()): Promise<{ sent: number }> {
  const { results } = await db.prepare(
    `SELECT a.id, a.email, a.status, e.title, e.slug, e.event_date, e.timezone, e.moved_at
       FROM event_attendees a JOIN events e ON e.id = a.event_id AND e.account_id = a.account_id
      WHERE ${MOVED_SEAT('a', 'e')}
        AND a.user_id IS NULL AND trim(COALESCE(a.email, '')) <> ''
        AND (a.move_told_at IS NULL OR a.move_told_at < e.moved_at)
        AND NOT EXISTS (SELECT 1 FROM users u WHERE u.email_verified_at IS NOT NULL AND lower(trim(u.email)) = lower(trim(a.email)))
        AND NOT EXISTS (SELECT 1 FROM event_consents c WHERE c.event_id = a.event_id AND c.attendee_id = a.id AND c.operational_messages = 0)
      ORDER BY e.moved_at, a.id
      LIMIT ${GUESTS_PER_TICK}`,
  ).bind(now.toISOString()).all<{ id: string; email: string; status: string; title: string | null; slug: string; event_date: string; timezone: string | null; moved_at: string }>();
  let sent = 0;
  for (const seat of results ?? []) {
    const to = seat.email.trim();
    if (await emailSittingNow(db, to, now.getTime())) continue;
    const mail = tableMovedEmail(seat, appUrl);
    if (!await send(to, mail.subject, mail.html)) continue;
    sent += 1;
    await db.prepare(`UPDATE event_attendees SET move_told_at = ? WHERE id = ?`).bind(now.toISOString(), seat.id).run();
  }
  return { sent };
}
