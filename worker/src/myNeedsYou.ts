// What waits on a person that nothing else tells them about, for Your Table's
// "Needs you" (Adrian, 2026-12-15: "there might be a handful of notifications
// people may miss"). One read, three kinds, each only the person's own:
//
//  - a seat offered to them from a waiting list, live until its deadline
//    (waitingList.ts makes the offer and tells nobody);
//  - photographs guests offered to a table they host, still to include or pass
//    (sessionGuestBookPhotos.ts);
//  - teas guests asked for at a table they host, still unanswered
//    (teaRequests.ts);
//  - a guest's photograph they were tagged in, until they look at it
//    (sitTablePhotos.ts writes the tag; seen_at is set by the seen route);
//  - a table they hosted that has ended, with confirmed guests and nobody
//    saved as come or not yet: guests reach the after-sit page only once the
//    host saves who came (afterSitAccess.ts), so it waits on the host;
//  - for a shop they own: members asking for a tea back (restock_requests,
//    familyRoutes.ts) and article offers from hosts (hostArticleOffers.ts);
//  - what a buyer wrote about a tea on their invoice's link, until the shop's
//    owner looks (buyerWords.ts);
//  - someone asking to connect with them (connection_invites);
//  - a table they hold a seat at whose host changed its day or hour, until
//    they look at it (tableMoved.ts);
//  - small questions about a shop's records only its owner can answer
//    (recordQuestions.ts). These wait quietly: they do not light the dot.
//
// Asks to host at one of their tea spaces have their own read already
// (GET /api/me/space-asks), which Your Table calls beside this one; `waiting`
// counts them, and seats asked for at their tables, so the dot on the person
// icon lights for anything that waits (Adrian, 2026-12-15: "inside the app you
// should get alerts right away"). Nothing
// here writes or sends anything. Only the public face of a sit is answered.
import { publishedSitRecap } from './publicSitConnections';
import { attendeeIdentitySql } from './seatRequest';
import { MOVED_UNSEEN } from './tableMoved';
import { readMyRecordQuestions } from './recordQuestions';
import { markBuyerWordsSeen, readMyBuyerWords } from './buyerWords';
import { shopOwners } from './shopOwners';
import { sessionHasEnded } from '../../shared/sessionEnd';
import type { MyNeedsYou } from '../../src/lib/myNeedsYouTypes';

type Handler<E> = (request: Request, env: E, params: Record<string, string>) => Promise<Response>;
type Authorization<E, Scope> = (request: Request, env: E) => Promise<Scope | { error: Response }>;

const privateJson = (value: unknown) => {
  const response = Response.json(value);
  response.headers.set('Cache-Control', 'private, no-store');
  return response;
};

/** A table the person hosts, that has not been called off. */
const HOSTED = `e.host_user_id = ? AND COALESCE(e.lifecycle_status, '') NOT IN ('cancelled', 'archived')`;

/**
 * A person tag (`a` is the tagged guest, `pp` the photograph, `e` the table)
 * on a photograph the sit's public page really shows, not yet looked at.
 * The batched email (needsYouMail.ts) reads the same words, so the note and
 * Needs you never disagree.
 */
export const TAGGED_SHOWN = `FROM sit_photo_tags t
         JOIN sit_photo_public_permissions pp ON pp.id = t.permission_id AND pp.account_id = t.account_id AND pp.event_id = t.event_id
         JOIN event_attendees a ON a.id = t.ref AND a.event_id = t.event_id AND a.account_id = t.account_id
         JOIN events e ON e.id = t.event_id AND e.account_id = t.account_id
         JOIN session_guest_book_photos g ON g.account_id = pp.account_id AND g.user_id = pp.user_id
           AND g.event_id = pp.event_id AND g.photo_id = pp.photo_id AND g.status = 'included' AND g.revoked_at IS NULL
         JOIN event_attendees taker ON taker.id = g.attendee_id AND taker.account_id = g.account_id
           AND taker.event_id = g.event_id AND taker.status = 'confirmed' AND taker.attended = 1
        WHERE t.kind = 'person' AND t.seen_at IS NULL AND pp.revoked_at IS NULL AND pp.audience = 'public_recap'
          AND a.status = 'confirmed' AND a.attended = 1
          AND e.id IN (SELECT e.id FROM events e JOIN accounts a ON a.id = e.account_id WHERE ${publishedSitRecap})`;

/** Open restock asks (`r`) at a shop the person owns; the email reads the same words. */
export const RESTOCK_OPEN = `FROM restock_requests r ${shopOwners('r.account_id')}
        JOIN products p ON p.id = r.product_id AND p.account_id = r.account_id
       WHERE r.status = 'open'`;

/** Article offers (`h`) to a shop the person owns, not yet published or declined. */
export const ARTICLE_OFFERED = `FROM host_article_offers h ${shopOwners('h.account_id')}
       WHERE h.status = 'offered'`;

/** Connection asks (`c`) still pending, from someone who still has an account. */
export const CONNECT_PENDING = `FROM connection_invites c JOIN users f ON f.id = c.from_user_id
       WHERE c.status = 'pending'`;

/** A table (`e`) with confirmed guests and nobody saved as come or not yet; the email reads it too. */
export const NOBODY_SAVED = `COALESCE(e.status, '') <> 'cancelled'
          AND EXISTS (SELECT 1 FROM event_attendees a WHERE a.event_id = e.id AND a.account_id = e.account_id AND a.status = 'confirmed')
          AND NOT EXISTS (SELECT 1 FROM event_attendees a WHERE a.event_id = e.id AND a.account_id = e.account_id
                            AND a.status = 'confirmed' AND a.attended IS NOT NULL)`;

export async function readMyNeedsYou(db: D1Database, userId: string, now: Date): Promise<MyNeedsYou> {
  const at = now.toISOString();
  const [offers, photos, teas, counts, unsaved, tagged, restock, articles, connects, moves, questions, words] = await Promise.all([
    db.prepare(
      `SELECT a.id, e.title, e.slug, e.event_date, e.timezone, e.flyer_image_url AS photo, a.claim_expires_at AS until
         FROM event_attendees a
         JOIN events e ON e.id = a.event_id AND e.account_id = a.account_id
        WHERE ${attendeeIdentitySql('a')}
          AND a.status = 'waitlist' AND a.claim_expires_at IS NOT NULL
          AND datetime(a.claim_expires_at) > datetime(?)
          AND e.lifecycle_status = 'published'
        ORDER BY a.claim_expires_at
        LIMIT 6`,
    ).bind(userId, userId, at).all<MyNeedsYou['seat_offers'][number]>(),
    db.prepare(
      `SELECT e.id AS table_id, e.title, e.event_date, e.timezone, count(*) AS count
         FROM session_guest_book_photos g
         JOIN events e ON e.id = g.event_id AND e.account_id = g.account_id
        WHERE ${HOSTED} AND g.status = 'pending' AND g.revoked_at IS NULL
        GROUP BY e.id
        ORDER BY min(g.offered_at)
        LIMIT 6`,
    ).bind(userId).all<MyNeedsYou['guest_photos'][number]>(),
    db.prepare(
      `SELECT e.id AS table_id, e.title, e.event_date, e.timezone, count(*) AS count
         FROM event_tea_requests r
         JOIN events e ON e.id = r.event_id AND e.account_id = r.account_id
        WHERE ${HOSTED} AND r.status = 'asked'
          AND substr(COALESCE(e.event_end_date, e.event_date), 1, 10) >= substr(?, 1, 10)
        GROUP BY e.id
        ORDER BY min(r.created_at)
        LIMIT 6`,
    ).bind(userId, at).all<MyNeedsYou['tea_asks'][number]>(),
    db.prepare(
      `SELECT
         (SELECT count(*) FROM event_attendees a JOIN events e ON e.id = a.event_id AND e.account_id = a.account_id
           WHERE ${HOSTED} AND a.status = 'requested'
             AND substr(COALESCE(e.event_end_date, e.event_date), 1, 10) >= substr(?, 1, 10)) AS seat_asks,
         (SELECT count(*) FROM tea_space_asks s
            JOIN accounts o ON o.id = s.space_account_id
            JOIN events se ON se.id = s.event_id AND se.account_id = s.event_account_id
           WHERE o.personal_inventory_user_id = ? AND o.owner_user_id = o.personal_inventory_user_id AND o.status = 'active'
             AND s.status = 'asked' AND datetime(se.event_date) >= datetime('now', '-1 day')) AS space_asks`,
    ).bind(userId, at, userId).first<{ seat_asks: number; space_asks: number }>(),
    // Ended within the last month: an older table no longer asks.
    db.prepare(
      `SELECT e.id AS table_id, e.title, e.event_date, e.event_end_date, e.timezone,
              (SELECT count(*) FROM event_attendees a WHERE a.event_id = e.id AND a.account_id = e.account_id AND a.status = 'confirmed') AS count
         FROM events e
        WHERE ${HOSTED} AND e.lifecycle_status IN ('published', 'registration_closed', 'completed')
          AND substr(e.event_date, 1, 10) BETWEEN date(?, '-30 days') AND substr(?, 1, 10)
          AND ${NOBODY_SAVED}
        ORDER BY e.event_date DESC
        LIMIT 6`,
    ).bind(userId, at, at).all<MyNeedsYou['who_came'][number] & { event_end_date: string | null }>(),
    db.prepare(
      `SELECT t.permission_id AS id, pp.credit AS by, e.title, e.slug, e.event_date, e.timezone
         ${TAGGED_SHOWN}
          AND pp.user_id <> ? AND ${attendeeIdentitySql('a')}
          AND t.created_at >= datetime(?, '-60 days')
        ORDER BY t.created_at DESC
        LIMIT 6`,
    ).bind(userId, userId, userId, at).all<MyNeedsYou['tagged'][number]>(),
    db.prepare(
      `SELECT r.product_id, COALESCE(NULLIF(p.given_name, ''), p.product_name, 'A tea') AS name, count(*) AS count, strftime('%Y-%m-%dT%H:%M:%SZ', min(r.created_at)) AS since
         ${RESTOCK_OPEN} AND m.user_id = ?
        GROUP BY r.product_id
        ORDER BY min(r.created_at)
        LIMIT 6`,
    ).bind(userId).all<MyNeedsYou['restock'][number]>(),
    db.prepare(
      `SELECT h.id, h.title, CASE WHEN h.credit = 1 THEN h.author_name END AS by, strftime('%Y-%m-%dT%H:%M:%SZ', h.created_at) AS since
         ${ARTICLE_OFFERED} AND m.user_id = ?
        ORDER BY h.created_at
        LIMIT 6`,
    ).bind(userId).all<MyNeedsYou['article_offers'][number]>(),
    db.prepare(
      `SELECT c.id, COALESCE(NULLIF(f.name, ''), f.username, 'Someone') AS name, strftime('%Y-%m-%dT%H:%M:%SZ', c.created_at) AS since
         ${CONNECT_PENDING} AND c.to_user_id = ?
        ORDER BY c.created_at DESC
        LIMIT 6`,
    ).bind(userId).all<MyNeedsYou['connect_asks'][number]>(),
    db.prepare(
      `SELECT a.id, e.title, e.slug, e.event_date, e.timezone
         FROM event_attendees a JOIN events e ON e.id = a.event_id AND e.account_id = a.account_id
        WHERE ${MOVED_UNSEEN('a', 'e')} AND ${attendeeIdentitySql('a')}
        ORDER BY e.event_date
        LIMIT 6`,
    ).bind(at, userId, userId).all<MyNeedsYou['table_moves'][number]>(),
    readMyRecordQuestions(db, userId),
    readMyBuyerWords(db, userId),
  ]);
  const whoCame = (unsaved.results ?? [])
    .filter(row => sessionHasEnded(row, now.getTime()))
    .map(({ event_end_date: _end, ...row }) => ({ ...row, count: Number(row.count) }));
  const others = Number(counts?.seat_asks ?? 0) + Number(counts?.space_asks ?? 0);
  return {
    waiting: (offers.results?.length ?? 0) + (photos.results?.length ?? 0) + (teas.results?.length ?? 0) + whoCame.length + (tagged.results?.length ?? 0)
      + (restock.results?.length ?? 0) + (articles.results?.length ?? 0) + (connects.results?.length ?? 0) + (moves.results?.length ?? 0) + words.length + others,
    seat_offers: offers.results ?? [],
    table_moves: moves.results ?? [],
    guest_photos: (photos.results ?? []).map(row => ({ ...row, count: Number(row.count) })),
    tea_asks: (teas.results ?? []).map(row => ({ ...row, count: Number(row.count) })),
    who_came: whoCame,
    tagged: tagged.results ?? [],
    restock: (restock.results ?? []).map(row => ({ ...row, count: Number(row.count) })),
    article_offers: articles.results ?? [],
    connect_asks: connects.results ?? [],
    questions,
    buyer_words: words,
  };
}

export function myNeedsYouRoutes<E extends { DB: D1Database }>(deps: {
  requireUser: Authorization<E, { userId: string }>;
  now?: () => Date;
}): [string, string, Handler<E>][] {
  const read: Handler<E> = async (request, env) => {
    const user = await deps.requireUser(request, env);
    if ('error' in user) return user.error;
    return privateJson(await readMyNeedsYou(env.DB, user.userId, deps.now?.() ?? new Date()));
  };
  // The tagged person looked: every person tag of theirs on that photograph is seen.
  const seen: Handler<E> = async (request, env, params) => {
    const user = await deps.requireUser(request, env);
    if ('error' in user) return user.error;
    await env.DB.prepare(
      `UPDATE sit_photo_tags SET seen_at = ?
        WHERE permission_id = ? AND kind = 'person' AND seen_at IS NULL
          AND EXISTS (SELECT 1 FROM event_attendees a WHERE a.id = sit_photo_tags.ref
                        AND a.event_id = sit_photo_tags.event_id AND a.account_id = sit_photo_tags.account_id
                        AND ${attendeeIdentitySql('a')})`,
    ).bind((deps.now?.() ?? new Date()).toISOString(), params.permissionId, user.userId, user.userId).run();
    return privateJson({ ok: true });
  };
  // The guest looked at a table's new day and hour: it leaves Needs you until the table moves again.
  const movedSeen: Handler<E> = async (request, env, params) => {
    const user = await deps.requireUser(request, env);
    if ('error' in user) return user.error;
    await env.DB.prepare(
      `UPDATE event_attendees SET move_seen_at = ? WHERE id = ? AND ${attendeeIdentitySql('event_attendees')}`,
    ).bind((deps.now?.() ?? new Date()).toISOString(), params.attendeeId, user.userId, user.userId).run();
    return privateJson({ ok: true });
  };
  const wordsSeen: Handler<E> = async (request, env, params) => {
    const user = await deps.requireUser(request, env);
    if ('error' in user) return user.error;
    await markBuyerWordsSeen(env.DB, user.userId, params.invoiceId, deps.now?.() ?? new Date());
    return privateJson({ ok: true });
  };
  return [['GET', '/api/me/needs-you', read], ['POST', '/api/me/tagged/:permissionId/seen', seen], ['POST', '/api/me/moved/:attendeeId/seen', movedSeen], ['POST', '/api/me/buyer-words/:invoiceId/seen', wordsSeen]];
}
