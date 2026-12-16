// "I really should be there" (Adrian, 2026-12-16): "The private host, it should
// have a little explanation and also a button that says I really should be
// there and it reaches out to the host directly for some reason. Like for
// example you could be a close friend."
//
// A guest a person declined at their own table may ask that host once more,
// with an optional line. It reuses the channel a first ask already has: the
// seat goes back to waiting for the host's yes, so it shows among the guests on
// the host's own table page with the guest's line, counts in Your Table's
// Needs you, and goes out in the host's Needs you email and phone alert
// (needsYouMail.ts keys it apart from the first ask). Nobody but that host is
// told or shown anything. Asking needs only the guest's own seat link.
//
// Once per seat: a second no is the host's answer. Only a person's own table
// (never a shop's session), only before it begins, and not while the host is
// stopped from hosting. Guard: worker/tests/seat-ask-again.test.ts.
import { hostingStoppedSql, personalAccountSql } from './hostApproval';

type Handler<E> = (request: Request, env: E, params: Record<string, string>) => Promise<Response>;

export const ASK_AGAIN_NOTE_MAX = 280;

const privateJson = (value: unknown, status = 200) => {
  const response = Response.json(value, { status });
  response.headers.set('Cache-Control', 'private, no-store');
  response.headers.set('Referrer-Policy', 'no-referrer');
  return response;
};

/**
 * A declined seat (`ea`) that may still ask its host again: a person's own
 * table (`e` in account `a`), still ahead at `?` (an instant), never asked
 * again before. The guest's page reads the same words to offer the button.
 */
export const mayAskAgainSql = (ea: string, e: string, a: string) => `(${ea}.status = 'denied' AND ${ea}.asked_again_at IS NULL
  AND ${e}.host_user_id IS NOT NULL AND ${personalAccountSql(a)} AND NOT ${hostingStoppedSql(a)}
  AND ${e}.lifecycle_status = 'published' AND datetime(${e}.event_date) > datetime(?))`;

export type AskAgainResult = { ok: true } | { refused: { status: number; code: string; error: string } };

/** The guest's optional line: trimmed, one paragraph, or null for none. */
export function readAskAgainNote(body: unknown): string | null | { refused: { status: number; code: string; error: string } } {
  const raw = (body as { note?: unknown } | null)?.note;
  if (raw === undefined || raw === null) return null;
  if (typeof raw !== 'string') return { refused: { status: 400, code: 'ask_again_note_invalid', error: 'Write the line as words.' } };
  const note = raw.replace(/\s+/g, ' ').trim();
  if (note.length > ASK_AGAIN_NOTE_MAX) {
    return { refused: { status: 400, code: 'ask_again_note_too_long', error: `Keep it to ${ASK_AGAIN_NOTE_MAX} characters.` } };
  }
  return note || null;
}

/** Put a declined seat back in front of its host, once, with the guest's line. */
export async function askHostAgain(db: D1Database, token: string, note: string | null, now = new Date()): Promise<AskAgainResult> {
  if (!token) return { refused: { status: 404, code: 'seat_not_found', error: 'Seat not found.' } };
  const at = now.toISOString();
  const result = await db.prepare(
    `UPDATE event_attendees SET status = 'requested', asked_again_at = ?, asked_again_note = ?
      WHERE magic_token = ?
        AND EXISTS (SELECT 1 FROM events e JOIN accounts a ON a.id = e.account_id
                     WHERE e.id = event_attendees.event_id AND e.account_id = event_attendees.account_id
                       AND ${mayAskAgainSql('event_attendees', 'e', 'a')})`,
  ).bind(at, note, token, at).run();
  if (result.meta?.changes) return { ok: true };
  return { refused: { status: 409, code: 'ask_again_closed', error: 'This table is no longer taking a second ask.' } };
}

export function seatAskAgainRoutes<E extends { DB: D1Database }>(deps: { now?: () => Date } = {}): [string, string, Handler<E>][] {
  const ask: Handler<E> = async (request, env, params) => {
    const note = readAskAgainNote(await request.json().catch(() => null));
    if (note && typeof note === 'object') return privateJson({ error: note.refused.error, code: note.refused.code }, note.refused.status);
    const result = await askHostAgain(env.DB, params.token, note as string | null, deps.now?.() ?? new Date());
    if ('refused' in result) return privateJson({ error: result.refused.error, code: result.refused.code }, result.refused.status);
    return privateJson({ ok: true, status: 'requested' });
  };
  return [['POST', '/api/rsvp/:token/ask-again', ask]];
}
