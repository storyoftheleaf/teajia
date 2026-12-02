// A guest asks the host for a tea; the host accepts it onto the sit's teas if
// there is time and space (Adrian, 2026-12-02). Asking needs only the guest's
// own seat link (the magic token), so a guest without an account can ask. An
// accepted request becomes an ordinary event_tea_menu row; the request keeps
// who asked and the answer. Nothing is sent to anyone: the host sees the
// requests on the session, the guest sees the answer on their own pass.
import { crossShopTeaSql } from './hostTableTeas';

type Handler<E> = (request: Request, env: E, params: Record<string, string>) => Promise<Response>;
type Authorization<E, Scope> = (request: Request, env: E) => Promise<Scope | { error: Response }>;
type TeaRequestEnv = { DB: D1Database };

type Deps<E> = {
  /** The host's shop, with the right to change a session's teas. */
  requireHost: Authorization<E, { accountId: string }>;
};

/** A guest may hold this many open requests on one sit. */
export const OPEN_TEA_REQUESTS_PER_GUEST = 3;
const SEARCH_LIMIT = 6;
const NAME_LIMIT = 120;

type Seat = { id: string; account_id: string; event_id: string; status: string; lifecycle_status: string | null };
type RequestRow = { id: string; product_id: string | null; tea_name: string; status: string; created_at: string };

const privateJson = (value: unknown, status = 200) => {
  const response = Response.json(value, { status });
  response.headers.set('Cache-Control', 'private, no-store');
  response.headers.set('Referrer-Policy', 'no-referrer');
  return response;
};

const teaName = (p: string) => `COALESCE(NULLIF(trim(${p}.given_name), ''), ${p}.product_name)`;

/** A tea the guest may ask for: one the host's own shop shows, or Teajia's shop. */
const askableTeaSql = (p: string) => `(COALESCE(${p}.type, '') NOT IN ('Teaware', 'Misc') AND (
  (${p}.account_id = ? AND ${p}.status = 'Active' AND ${p}.is_public = 1 AND ${p}.shown_in_shop = 1)
  OR ${crossShopTeaSql(p)}))`;

/** The seat a link opens, while its sit is still ahead. A cancelled or turned-down seat asks nothing. */
async function openSeat(db: D1Database, token: string): Promise<Seat | null> {
  if (!token) return null;
  const seat = await db.prepare(
    `SELECT a.id, a.account_id, a.event_id, a.status, e.lifecycle_status
       FROM event_attendees a JOIN events e ON e.id = a.event_id AND e.account_id = a.account_id
      WHERE a.magic_token = ?`,
  ).bind(token).first<Seat>();
  if (!seat) return null;
  if (!['confirmed', 'requested', 'waitlist'].includes(seat.status)) return null;
  if (['completed', 'archived', 'cancelled'].includes(seat.lifecycle_status ?? '')) return null;
  return seat;
}

function cleanName(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const name = value.replace(/\s+/g, ' ').trim().slice(0, NAME_LIMIT);
  return name.length >= 2 ? name : null;
}

async function ownRequests(db: D1Database, seat: Seat) {
  const { results } = await db.prepare(
    `SELECT id, product_id, tea_name, status, created_at FROM event_tea_requests
      WHERE attendee_id = ? AND event_id = ? AND account_id = ? AND status <> 'withdrawn'
      ORDER BY created_at, rowid`,
  ).bind(seat.id, seat.event_id, seat.account_id).all<RequestRow>();
  return results.map(row => ({ id: row.id, name: row.tea_name, product_id: row.product_id, status: row.status }));
}

export function teaRequestRoutes<E extends TeaRequestEnv>(deps: Deps<E>): [string, string, Handler<E>][] {
  const listOwn: Handler<E> = async (_request, env, params) => {
    const seat = await openSeat(env.DB, params.token);
    if (!seat) return privateJson({ error: 'This seat cannot ask for a tea.' }, 404);
    return privateJson({ requests: await ownRequests(env.DB, seat), open_limit: OPEN_TEA_REQUESTS_PER_GUEST });
  };

  const search: Handler<E> = async (request, env, params) => {
    const seat = await openSeat(env.DB, params.token);
    if (!seat) return privateJson({ error: 'This seat cannot ask for a tea.' }, 404);
    const words = (new URL(request.url).searchParams.get('q') ?? '').trim().slice(0, 80);
    if (words.length < 2) return privateJson({ teas: [] });
    const like = `%${words.replace(/[\\%_]/g, char => `\\${char}`)}%`;
    const { results } = await env.DB.prepare(
      `SELECT p.id, ${teaName('p')} AS name, p.type, p.year FROM products p
        WHERE ${askableTeaSql('p')} AND ${teaName('p')} IS NOT NULL
          AND (${teaName('p')} LIKE ? ESCAPE '\\' OR p.chinese_name LIKE ? ESCAPE '\\')
        ORDER BY (p.account_id = ?) DESC, ${teaName('p')} COLLATE NOCASE, p.id LIMIT ${SEARCH_LIMIT}`,
    ).bind(seat.account_id, like, like, seat.account_id).all<{ id: string; name: string; type: string | null; year: string | number | null }>();
    return privateJson({
      teas: results.map(row => ({ id: row.id, name: row.name, type: row.type || null, year: row.year == null || row.year === '' ? null : String(row.year) })),
    });
  };

  const ask: Handler<E> = async (request, env, params) => {
    const seat = await openSeat(env.DB, params.token);
    if (!seat) return privateJson({ error: 'This seat cannot ask for a tea.' }, 404);
    const body = await request.json().catch(() => null) as { product_id?: unknown; name?: unknown } | null;
    let productId: string | null = null;
    let name = cleanName(body?.name);
    if (typeof body?.product_id === 'string' && body.product_id) {
      const tea = await env.DB.prepare(
        `SELECT p.id, ${teaName('p')} AS name FROM products p WHERE p.id = ? AND ${askableTeaSql('p')}`,
      ).bind(body.product_id, seat.account_id).first<{ id: string; name: string | null }>();
      if (!tea?.name) return privateJson({ error: 'That tea cannot be asked for.' }, 400);
      productId = tea.id;
      name = tea.name;
    }
    if (!name) return privateJson({ error: 'Name the tea you would like.' }, 400);

    const existing = await ownRequests(env.DB, seat);
    const same = existing.find(row => row.status !== 'declined'
      && (productId ? row.product_id === productId : row.name.toLowerCase() === name!.toLowerCase()));
    if (same) return privateJson({ request: same, requests: existing });
    if (existing.filter(row => row.status === 'asked').length >= OPEN_TEA_REQUESTS_PER_GUEST) {
      return privateJson({ error: `You can ask for ${OPEN_TEA_REQUESTS_PER_GUEST} teas at a time.` }, 409);
    }
    const id = crypto.randomUUID();
    await env.DB.prepare(
      `INSERT INTO event_tea_requests (id, account_id, event_id, attendee_id, product_id, tea_name, status)
       VALUES (?, ?, ?, ?, ?, ?, 'asked')`,
    ).bind(id, seat.account_id, seat.event_id, seat.id, productId, name).run();
    const requests = await ownRequests(env.DB, seat);
    return privateJson({ request: requests.find(row => row.id === id), requests }, 201);
  };

  const withdraw: Handler<E> = async (_request, env, params) => {
    const seat = await openSeat(env.DB, params.token);
    if (!seat) return privateJson({ error: 'This seat cannot ask for a tea.' }, 404);
    await env.DB.prepare(
      `UPDATE event_tea_requests SET status = 'withdrawn', answered_at = datetime('now')
        WHERE id = ? AND attendee_id = ? AND account_id = ? AND status = 'asked'`,
    ).bind(params.requestId, seat.id, seat.account_id).run();
    return privateJson({ requests: await ownRequests(env.DB, seat) });
  };

  const hostList: Handler<E> = async (request, env, params) => {
    const host = await deps.requireHost(request, env);
    if ('error' in host) return host.error;
    const { results } = await env.DB.prepare(
      `SELECT r.id, r.product_id, r.tea_name, r.status, r.created_at, a.full_name
         FROM event_tea_requests r
         JOIN event_attendees a ON a.id = r.attendee_id AND a.account_id = r.account_id AND a.event_id = r.event_id
        WHERE r.event_id = ? AND r.account_id = ? AND r.status <> 'withdrawn'
        ORDER BY CASE r.status WHEN 'asked' THEN 0 ELSE 1 END, r.created_at, r.rowid`,
    ).bind(params.id, host.accountId).all<RequestRow & { full_name: string | null }>();
    return privateJson({
      requests: results.map(row => ({
        id: row.id, name: row.tea_name, product_id: row.product_id, status: row.status, asked_at: row.created_at,
        asked_by: (row.full_name ?? '').trim().split(/\s+/)[0] || null,
      })),
    });
  };

  const hostAnswer: Handler<E> = async (request, env, params) => {
    const host = await deps.requireHost(request, env);
    if ('error' in host) return host.error;
    const body = await request.json().catch(() => null) as { answer?: unknown } | null;
    const answer = body?.answer;
    if (answer !== 'accept' && answer !== 'decline') return privateJson({ error: 'Answer accept or decline.' }, 400);
    const row = await env.DB.prepare(
      `SELECT id, product_id, tea_name, status, created_at FROM event_tea_requests
        WHERE id = ? AND event_id = ? AND account_id = ?`,
    ).bind(params.requestId, params.id, host.accountId).first<RequestRow>();
    if (!row || row.status === 'withdrawn') return privateJson({ error: 'This request is not here.' }, 404);
    if (row.status !== 'asked') return privateJson({ id: row.id, status: row.status });
    if (answer === 'decline') {
      await env.DB.prepare(
        `UPDATE event_tea_requests SET status = 'declined', answered_at = datetime('now') WHERE id = ? AND status = 'asked'`,
      ).bind(row.id).run();
      return privateJson({ id: row.id, status: 'declined' });
    }
    const menuId = crypto.randomUUID();
    // The tea joins the end of the pouring order, as the host would add it by hand.
    const [inserted] = await env.DB.batch([
      env.DB.prepare(
        `INSERT INTO event_tea_menu (id, account_id, event_id, product_id, custom_name, brew_order)
         SELECT ?, ?, ?, ?, ?, COALESCE((SELECT MAX(brew_order) FROM event_tea_menu WHERE event_id = ? AND account_id = ?), 0) + 1
          WHERE EXISTS (SELECT 1 FROM event_tea_requests WHERE id = ? AND status = 'asked')`,
      ).bind(menuId, host.accountId, params.id, row.product_id, row.product_id ? null : row.tea_name,
        params.id, host.accountId, row.id),
      env.DB.prepare(
        `UPDATE event_tea_requests SET status = 'accepted', tea_menu_id = ?, answered_at = datetime('now')
          WHERE id = ? AND status = 'asked'`,
      ).bind(menuId, row.id),
    ]);
    if (!inserted.meta.changes) return privateJson({ id: row.id, status: 'accepted' });
    return privateJson({ id: row.id, status: 'accepted', tea_menu_id: menuId });
  };

  return [
    ['GET', '/api/rsvp/:token/tea-requests', listOwn],
    ['GET', '/api/rsvp/:token/tea-requests/search', search],
    ['POST', '/api/rsvp/:token/tea-requests', ask],
    ['DELETE', '/api/rsvp/:token/tea-requests/:requestId', withdraw],
    ['GET', '/api/admin/events/:id/tea-requests', hostList],
    ['POST', '/api/admin/events/:id/tea-requests/:requestId', hostAnswer],
  ];
}
