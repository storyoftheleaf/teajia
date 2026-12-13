// A seat asked for without an account becomes the account's when its holder
// signs in and keeps it from the pass ("Keep this sit in your account"). The
// seat link is the proof: only someone holding it can keep the seat. Once kept,
// the seat shows wherever the account looks (the invitation, Journey) on every
// device. A seat already kept by another account is never moved.
import { hasApprovedSeatSourceSql } from './seatRequest';

type Handler<E> = (request: Request, env: E, params: Record<string, string>) => Promise<Response>;
type Authorization<E, Scope> = (request: Request, env: E) => Promise<Scope | { error: Response }>;

const privateJson = (value: unknown, status = 200) => {
  const response = Response.json(value, { status });
  response.headers.set('Cache-Control', 'private, no-store');
  return response;
};

/**
 * A seat kept into an account brings what the guest gave for it: her name and
 * the number she asked with (Adrian, 2026-12-12: "their phone number should
 * carry to their account"). Only into an empty field, never over what she saved.
 */
export function carrySeatContact(db: D1Database, attendeeId: string, userId: string): D1PreparedStatement[] {
  const from = (column: string) => `(SELECT trim(coalesce(${column}, '')) FROM event_attendees WHERE id = ?)`;
  return [
    db.prepare(`UPDATE users SET name = ${from('full_name')} WHERE id = ? AND trim(coalesce(name, '')) = '' AND ${from('full_name')} <> ''`)
      .bind(attendeeId, userId, attendeeId),
    db.prepare(`UPDATE users SET phone = ${from('phone_number')} WHERE id = ? AND trim(coalesce(phone, '')) = '' AND ${from('phone_number')} <> ''`)
      .bind(attendeeId, userId, attendeeId),
  ];
}

export function seatKeepRoutes<E extends { DB: D1Database }>(deps: {
  requireUser: Authorization<E, { userId: string }>;
}): [string, string, Handler<E>][] {
  const keep: Handler<E> = async (request, env, params) => {
    const user = await deps.requireUser(request, env);
    if ('error' in user) return user.error;
    const seat = await env.DB.prepare(
      `SELECT a.id, a.event_id, a.account_id, a.user_id FROM event_attendees a
        WHERE a.magic_token = ? AND a.status IN ('confirmed', 'requested', 'waitlist') AND ${hasApprovedSeatSourceSql('a')}`,
    ).bind(params.token).first<{ id: string; event_id: string; account_id: string; user_id: string | null }>();
    if (!seat) return privateJson({ error: 'This seat is not here.' }, 404);
    if (seat.user_id === user.userId) return privateJson({ kept: true });
    if (seat.user_id) return privateJson({ error: 'This seat is kept by another account.' }, 409);
    // One live seat a person at a sit: an account that already holds one keeps that one.
    const other = await env.DB.prepare(
      `SELECT 1 FROM event_attendees WHERE event_id = ? AND account_id = ? AND user_id = ? AND id <> ?
         AND status IN ('confirmed', 'requested', 'waitlist')`,
    ).bind(seat.event_id, seat.account_id, user.userId, seat.id).first();
    if (other) return privateJson({ error: 'Your account already has a seat at this sit.' }, 409);
    const changed = await env.DB.prepare(
      `UPDATE event_attendees SET user_id = ? WHERE id = ? AND user_id IS NULL`,
    ).bind(user.userId, seat.id).run();
    if (!changed.meta.changes) return privateJson({ error: 'This seat is kept by another account.' }, 409);
    await env.DB.batch(carrySeatContact(env.DB, seat.id, user.userId));
    return privateJson({ kept: true });
  };
  return [['POST', '/api/rsvp/:token/keep', keep]];
}
