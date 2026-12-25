// A person's own seats, across every table that seated them: the next ones
// they asked for or hold, and the sits they were at. Your Table reads it for
// "Your next seat" and "Your sits" (Adrian, 2026-12-02, the Ledger look).
//
// A seat is the person's when its row carries their account, or, unlinked,
// when its email is their verified email and no other seat at that sit shares
// it (attendeeIdentitySql, the same rule the after-sit page uses). Only the
// public face of a sit is answered: its title, day, area, flyer and host. No
// address, no guest list, no other person's name. A sit on today's date is
// still a next seat until the day is over, unless its host has finished it.
// A sit the person came to, once its host has finished it, also carries their
// own seat link (`after`): it opens the after page with the teas, words and
// photographs, where the invitation would only say the table is over.
import { attendeeIdentitySql, hasApprovedSeatSourceSql } from './seatRequest';
import { publicLeadHostSql } from './sessionHost';
import { keptTables } from './tableThanksGuests';
import type { MySeat } from '../../src/lib/mySeatsTypes';

type Handler<E> = (request: Request, env: E, params: Record<string, string>) => Promise<Response>;
type Authorization<E, Scope> = (request: Request, env: E) => Promise<Scope | { error: Response }>;

const LIMIT = 12;
// A table its host has finished (who came is saved) is a sit the person was
// at from that moment, the same day included: the thank-you arrives that
// evening, and Your sits must already hold it.
const FINISHED = `COALESCE(e.lifecycle_status, '') IN ('completed', 'archived')`;

const privateJson = (value: unknown, status = 200) => {
  const response = Response.json(value, { status });
  response.headers.set('Cache-Control', 'private, no-store');
  return response;
};

interface SeatRow {
  id: string;
  status: MySeat['status'];
  attended: number | null;
  title: string;
  slug: string;
  event_date: string;
  timezone: string | null;
  area_hint: string | null;
  flyer_image_url: string | null;
  host: string | null;
  after: string | null;
}

const toSeat = (row: SeatRow): MySeat => ({
  id: row.id,
  status: row.status,
  attended: row.attended === 1,
  title: row.title,
  slug: row.slug,
  event_date: row.event_date,
  timezone: row.timezone,
  area: row.area_hint,
  photo: row.flyer_image_url,
  host: row.host,
  ...(row.after ? { after: row.after } : {}),
});

export function mySeatsRoutes<E extends { DB: D1Database }>(deps: {
  requireUser: Authorization<E, { userId: string }>;
  /** Today, for tests; the worker's own clock otherwise. */
  now?: () => Date;
}): [string, string, Handler<E>][] {
  const list: Handler<E> = async (request, env) => {
    const user = await deps.requireUser(request, env);
    if ('error' in user) return user.error;
    const now = (deps.now?.() ?? new Date()).toISOString();
    const select = (when: 'next' | 'past') => env.DB.prepare(
      `SELECT a.id, a.status, a.attended, e.title, e.slug, e.event_date, e.timezone, e.area_hint, e.flyer_image_url,
              COALESCE(${publicLeadHostSql('e', 'c.display_name')},
                (SELECT NULLIF(trim(u.name), '') FROM users u WHERE u.id = e.host_user_id)) AS host,
              ${when === 'past' ? `CASE WHEN a.attended = 1 AND ${FINISHED} THEN a.magic_token END` : 'NULL'} AS after
         FROM event_attendees a
         JOIN events e ON e.id = a.event_id AND e.account_id = a.account_id
        WHERE ${attendeeIdentitySql('a')}
          AND ${hasApprovedSeatSourceSql('a')}
          AND COALESCE(e.lifecycle_status, '') NOT IN ('cancelled', 'draft')
          AND ${when === 'next'
            ? `a.status IN ('confirmed', 'requested', 'waitlist') AND NOT ${FINISHED} AND substr(COALESCE(e.event_end_date, e.event_date), 1, 10) >= substr(?, 1, 10)`
            : `(a.status = 'confirmed' OR a.attended = 1) AND (${FINISHED} OR substr(COALESCE(e.event_end_date, e.event_date), 1, 10) < substr(?, 1, 10))`}
        ORDER BY e.event_date ${when === 'next' ? 'ASC' : 'DESC'}
        LIMIT ${LIMIT}`,
    ).bind(user.userId, user.userId, now).all<SeatRow>();
    const [next, past, kept] = await Promise.all([select('next'), select('past'), keptTables(env.DB, user.userId, LIMIT)]);
    // A table kept from its thank-you link joins the seats; the person's own seat there wins.
    const seats = past.results.map(toSeat);
    const sat = new Set(seats.map(seat => seat.slug));
    const all = [...seats, ...kept.filter(table => !sat.has(table.slug))]
      .sort((a, b) => b.event_date.localeCompare(a.event_date)).slice(0, LIMIT);
    return privateJson({ next: next.results.map(toSeat), past: all });
  };
  return [['GET', '/api/me/seats', list]];
}
