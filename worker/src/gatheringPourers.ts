// The pour invite (Adrian, 2026-12-13): a host asks someone to share their
// teas at a gathering. "You're invited to share your teas with us. Will you
// join?" The invite only confirms; the account is set up afterwards, in Your
// place on Your Table. A pourer always locks in when they will be there
// ("I'll be there sometime from 3 to 6"), never only "when I'm free".
//
// One row per person asked (gathering_pourers, migration 0178), reached by
// its own link. The link shows the gathering as a guest sees it before a
// seat: its name, words, day, timing and area, never the address or the way
// in. A yes needs a signed-in person (an email and a code, which makes the
// account); not this time needs nothing.
//
// Guard: worker/tests/gathering-pourers.test.ts.

import { ID_LIST, idList } from './idList';
import { ensureFamilyPage } from './familyPages';
import { tableWallTime } from './hostTable';
import { readShownSpace } from './teaSpacePages';
import { CONTRIBUTOR_EFFECTIVELY_PUBLISHED_SQL } from './sessionHost';
import { publishedPageOf } from './sitDoors';
import { readPersonalTeaMoney } from '../../src/lib/personalTeaMoney';
import type { PublicSessionTea } from '../../shared/sessionTea';

type Refused = { refused: { status: number; code: string; error: string } };
const refuse = (code: string, error: string, status = 400): Refused => ({ refused: { status, code, error } });

export type PourerStatus = 'invited' | 'yes' | 'no' | 'withdrawn';
export type PourerForHost = {
  id: string; token: string; name: string | null; status: PourerStatus;
  arrive_from: string | null; arrive_until: string | null; needs: string | null;
};
export type PourInvite = {
  status: PourerStatus;
  over: boolean;
  invited_name: string | null;
  host: string | null;
  /** The host's own page, only when it is published. */
  host_slug: string | null;
  /** The gathering's own page, only for a table people can find without being sent its link. */
  slug: string | null;
  title: string;
  words: string | null;
  date: string;
  start: string;
  timezone: string;
  timing_kind: 'timetable' | 'free_flow' | null;
  until: string | null;
  moments: Array<{ at: string; words: string }>;
  pourers_by: string | null;
  area: string | null;
  space: { id: string; name: string } | null;
  photo: string | null;
  answer: { arrive_from: string | null; arrive_until: string | null; needs: string | null } | null;
  answered_by_you: boolean;
};

const CLOCK = /^([01]\d|2[0-3]):[0-5]\d$/;
const NAME_MAX = 80;
const NEEDS_MAX = 300;
const minutes = (clock: string) => Number(clock.slice(0, 2)) * 60 + Number(clock.slice(3, 5));
const clean = (value: unknown, max: number) =>
  typeof value === 'string' ? value.trim().replace(/\s+/g, ' ').slice(0, max) : '';

function newToken(): string {
  const bytes = new Uint8Array(18);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
}

type Table = { id: string; account_id: string };

/** The host asks one person, by the name they know them by (or none). */
export async function invitePourer(db: D1Database, table: Table, hostUserId: string, rawName: unknown): Promise<PourerForHost> {
  const name = clean(rawName, NAME_MAX) || null;
  const row: PourerForHost = { id: crypto.randomUUID(), token: newToken(), name, status: 'invited', arrive_from: null, arrive_until: null, needs: null };
  await db.prepare(`INSERT INTO gathering_pourers (id, event_id, event_account_id, token, invited_by_user_id, invited_name)
      VALUES (?, ?, ?, ?, ?, ?)`).bind(row.id, table.id, table.account_id, row.token, hostUserId, name).run();
  return row;
}

/** Everyone the host has asked to pour at this gathering, newest last; taken-back invites left out. */
export async function listPourers(db: D1Database, table: Table): Promise<PourerForHost[]> {
  const rows = (await db.prepare(`
    SELECT p.id, p.token, p.status, p.arrive_from, p.arrive_until, p.needs,
           COALESCE(NULLIF(TRIM(u.name), ''), p.invited_name) AS name
      FROM gathering_pourers p LEFT JOIN users u ON u.id = p.user_id
     WHERE p.event_id = ? AND p.event_account_id = ? AND p.status != 'withdrawn'
     ORDER BY p.created_at ASC`).bind(table.id, table.account_id)
    .all<PourerForHost>()).results;
  return rows.map(row => ({ ...row, name: row.name ?? null }));
}

/** The host takes an invite back; its link then opens to nothing. */
export async function withdrawPourer(db: D1Database, table: Table, pourerId: string): Promise<{ ok: true } | Refused> {
  const result = await db.prepare(`UPDATE gathering_pourers SET status = 'withdrawn', answered_at = datetime('now')
      WHERE id = ? AND event_id = ? AND event_account_id = ? AND status != 'withdrawn'`)
    .bind(pourerId, table.id, table.account_id).run();
  if (!result.meta?.changes) return refuse('pourer_missing', 'That invite is not open.', 404);
  return { ok: true };
}

type InviteRow = {
  id: string; status: PourerStatus; invited_name: string | null; user_id: string | null; invited_by_user_id: string;
  arrive_from: string | null; arrive_until: string | null; needs: string | null;
  title: string; subtitle: string | null; description: string | null; event_date: string; event_end_date: string | null;
  timezone: string | null; timing_kind: string | null; session_flow: string | null; pourers_by: string | null;
  area_hint: string | null; location_id: string | null; flyer_image_url: string | null;
  lifecycle_status: string | null; ev_status: string | null; host: string | null;
  slug: string | null; public_visibility: string | null; door: string | null;
};

async function inviteRow(db: D1Database, token: string): Promise<InviteRow | null> {
  if (!/^[0-9a-f]{20,64}$/.test(token)) return null;
  return db.prepare(`
    SELECT p.id, p.status, p.invited_name, p.user_id, p.invited_by_user_id, p.arrive_from, p.arrive_until, p.needs,
           e.title, e.subtitle, e.description, e.event_date, e.event_end_date, e.timezone, e.timing_kind,
           e.session_flow, e.pourers_by, e.area_hint, e.location_id, e.flyer_image_url,
           e.lifecycle_status, e.status AS ev_status, NULLIF(TRIM(u.name), '') AS host,
           e.slug, e.public_visibility, e.door
      FROM gathering_pourers p
      JOIN events e ON e.id = p.event_id AND e.account_id = p.event_account_id
      LEFT JOIN users u ON u.id = p.invited_by_user_id
     WHERE p.token = ?`).bind(token).first<InviteRow>();
}

function momentsOf(raw: string | null): Array<{ at: string; words: string }> {
  try {
    const list = JSON.parse(raw ?? '[]');
    if (!Array.isArray(list)) return [];
    return list
      .filter(step => step && typeof step.at === 'string' && CLOCK.test(step.at))
      .map(step => ({ at: String(step.at), words: String(step.title ?? '').trim() }));
  } catch {
    return [];
  }
}

const isOver = (row: InviteRow, now: number) => {
  if (row.lifecycle_status === 'cancelled' || row.lifecycle_status === 'completed' || row.ev_status === 'cancelled') return true;
  const ends = Date.parse(row.event_end_date ?? row.event_date);
  return Number.isFinite(ends) && ends < now;
};

/** What the link shows: the gathering as a guest sees it before a seat, and this person's answer. */
export async function readPourInvite(db: D1Database, token: string, viewerUserId: string | null, now = Date.now()): Promise<PourInvite | null> {
  const row = await inviteRow(db, token);
  if (!row || row.status === 'withdrawn') return null;
  const timezone = row.timezone || 'UTC';
  const wall = tableWallTime(row.event_date, timezone);
  if (!wall) return null;
  const close = row.event_end_date ? tableWallTime(row.event_end_date, timezone) : null;
  const space = row.location_id ? await readShownSpace(db, row.location_id).catch(() => null) : null;
  const timingKind = row.timing_kind === 'timetable' || row.timing_kind === 'free_flow' ? row.timing_kind : null;
  const answered = row.status === 'yes' || row.status === 'no';
  const photo = (space?.photos ?? []).map(String).find(url => !/\.(mp4|mov|webm)(\?|$)/i.test(url)) ?? row.flyer_image_url ?? null;
  const hostPage = await publishedPageOf(db, row.invited_by_user_id);
  // A table reached only by the link its host sends keeps that link: the invite never hands it on.
  const findable = row.ev_status === 'active' && row.lifecycle_status === 'published'
    && (row.public_visibility === 'public' || row.door === 'open');
  return {
    status: row.status,
    over: isOver(row, now),
    invited_name: row.invited_name,
    host: row.host,
    host_slug: hostPage?.slug ?? null,
    slug: findable && row.slug ? row.slug : null,
    title: row.title,
    words: (row.subtitle ?? '').trim() || (row.description ?? '').trim() || null,
    date: wall.date,
    start: wall.time,
    timezone,
    timing_kind: timingKind,
    until: close && close.date === wall.date ? close.time : null,
    moments: timingKind === 'timetable' ? momentsOf(row.session_flow) : [],
    pourers_by: row.pourers_by,
    area: (row.area_hint ?? '').trim() || null,
    space: space ? { id: space.id, name: space.name } : null,
    photo,
    answer: answered ? { arrive_from: row.arrive_from, arrive_until: row.arrive_until, needs: row.needs } : null,
    answered_by_you: Boolean(viewerUserId && row.user_id === viewerUserId),
  };
}

/**
 * The person answers. Yes needs who they are and the window they will be
 * there; not this time needs neither. A link answered by one person stays
 * theirs: they may change their window or their answer, nobody else may.
 */
export async function answerPourInvite(
  db: D1Database, token: string, viewerUserId: string | null, body: Record<string, unknown> | null, now = Date.now(),
): Promise<{ ok: true; status: 'yes' | 'no' } | Refused> {
  const row = await inviteRow(db, token);
  if (!row || row.status === 'withdrawn') return refuse('pour_invite_missing', 'This invite is no longer open.', 404);
  if (isOver(row, now)) return refuse('pour_invite_over', 'This gathering has passed.', 409);
  if (row.user_id && row.user_id !== viewerUserId) return refuse('pour_invite_taken', 'Someone else has answered this invite.', 409);
  if (viewerUserId && viewerUserId === row.invited_by_user_id) return refuse('pour_invite_own', 'This is your own gathering.', 409);
  const answer = body?.answer;

  if (answer === 'no') {
    await db.prepare(`UPDATE gathering_pourers SET status = 'no', arrive_from = NULL, arrive_until = NULL,
        answered_at = datetime('now') WHERE id = ?`).bind(row.id).run();
    return { ok: true, status: 'no' };
  }
  if (answer !== 'yes') return refuse('pour_invite_answer', 'Say yes or not this time.');
  if (!viewerUserId) return refuse('pour_invite_sign_in', 'Sign in with your email to say yes.', 401);

  const from = clean(body?.arrive_from, 5);
  const until = clean(body?.arrive_until, 5);
  if (!CLOCK.test(from) || !CLOCK.test(until)) return refuse('pour_invite_window', 'Say when you will be there, from and until.');
  if (minutes(until) <= minutes(from)) return refuse('pour_invite_window', 'You leave after you arrive.');
  const timezone = row.timezone || 'UTC';
  const close = row.event_end_date ? tableWallTime(row.event_end_date, timezone) : null;
  const wall = tableWallTime(row.event_date, timezone);
  if (close && wall && close.date === wall.date && minutes(from) >= minutes(close.time)) {
    return refuse('pour_invite_window', `The gathering closes at ${close.time}.`);
  }
  const needs = clean(body?.needs, NEEDS_MAX) || null;
  const name = clean(body?.name, NAME_MAX);

  const statements = [
    db.prepare(`UPDATE gathering_pourers SET status = 'yes', user_id = ?, arrive_from = ?, arrive_until = ?, needs = ?,
        answered_at = datetime('now') WHERE id = ?`).bind(viewerUserId, from, until, needs, row.id),
  ];
  // The name they give is theirs from now on, only where the account has none yet.
  if (name) statements.push(db.prepare(`UPDATE users SET name = ? WHERE id = ? AND TRIM(COALESCE(name, '')) = ''`).bind(name, viewerUserId));
  await db.batch(statements);
  // Their page shows to everyone right away (Adrian, 2026-12-16): a yes makes
  // or puts back their own family page, live without review, as a share does.
  await ensureFamilyPage(db, { userId: viewerUserId, email: '', name: name || '' });
  return { ok: true, status: 'yes' };
}

/** Those who said yes, for the gathering's public page: a name, and their page when they have a shown one. */
export async function publicPourers(db: D1Database, eventId: string): Promise<Array<{ name: string; path: string | null }>> {
  const rows = (await db.prepare(`
    SELECT COALESCE(NULLIF(TRIM(u.name), ''), p.invited_name) AS name,
           (SELECT c.id FROM contributors c WHERE c.user_id = p.user_id AND ${CONTRIBUTOR_EFFECTIVELY_PUBLISHED_SQL} LIMIT 1) AS slug
      FROM gathering_pourers p LEFT JOIN users u ON u.id = p.user_id
     WHERE p.event_id = ? AND p.status = 'yes'
     ORDER BY p.answered_at ASC`).bind(eventId).all<{ name: string | null; slug: string | null }>()).results;
  return rows
    .filter(row => (row.name ?? '').trim())
    .map(row => ({ name: String(row.name).trim(), path: row.slug ? `/people/${encodeURIComponent(row.slug)}` : null }));
}

export type BroughtTea = {
  id: string; name: string; cellar_item_id: string | null; offered: boolean;
  price_amount: number | null; price_currency: string | null; price_grams: number | null;
};
export type MyPouring = {
  id: string; title: string; slug: string; event_date: string; timezone: string | null; area: string | null;
  arrive_from: string | null; arrive_until: string | null; host: string | null; whatsapp: string | null;
  teas: BroughtTea[];
};

/** The gatherings someone said yes to pour at, still to come, soonest first: the head of their place on Your Table. */
export async function readMyPourings(db: D1Database, userId: string): Promise<MyPouring[]> {
  const rows = (await db.prepare(`
    SELECT p.id, e.title, e.slug, e.event_date, e.timezone, NULLIF(TRIM(e.area_hint), '') AS area,
           p.arrive_from, p.arrive_until, NULLIF(TRIM(u.name), '') AS host,
           COALESCE(p.whatsapp, (SELECT NULLIF(TRIM(me.phone), '') FROM users me WHERE me.id = p.user_id)) AS whatsapp
      FROM gathering_pourers p
      JOIN events e ON e.id = p.event_id AND e.account_id = p.event_account_id
      LEFT JOIN users u ON u.id = p.invited_by_user_id
     WHERE p.user_id = ? AND p.status = 'yes'
       AND COALESCE(e.lifecycle_status, '') NOT IN ('cancelled', 'completed') AND COALESCE(e.status, '') != 'cancelled'
       AND datetime(COALESCE(e.event_end_date, e.event_date)) >= datetime('now', '-1 day')
     ORDER BY e.event_date ASC LIMIT 5`).bind(userId).all<Omit<MyPouring, 'teas'>>()).results;
  if (rows.length === 0) return [];
  const teas = (await db.prepare(`SELECT id, pourer_id, name, cellar_item_id, offered, price_amount, price_currency, price_grams
      FROM gathering_pourer_teas WHERE pourer_id IN ${ID_LIST} ORDER BY created_at ASC`)
    .bind(idList(rows.map(row => row.id))).all<Omit<BroughtTea, 'offered'> & { pourer_id: string; offered: number }>()).results;
  return rows.map(row => ({
    ...row,
    teas: teas.filter(tea => tea.pourer_id === row.id).map(({ pourer_id: _p, ...tea }) => ({ ...tea, offered: Number(tea.offered) === 1 })),
  }));
}

/** The caller's own yes to pour, for a change to the teas they bring. */
async function ownPouring(db: D1Database, userId: string, pourerId: string) {
  return db.prepare(`SELECT p.id, p.event_id FROM gathering_pourers p
      JOIN events e ON e.id = p.event_id AND e.account_id = p.event_account_id
     WHERE p.id = ? AND p.user_id = ? AND p.status = 'yes'`).bind(pourerId, userId).first<{ id: string; event_id: string }>();
}

const TEA_NAME_MAX = 120;
const TEAS_MAX = 12;

/** A pourer says a tea they are bringing: by its name, and its Tea Chest entry when it has one of theirs. */
export async function bringTea(db: D1Database, userId: string, pourerId: string, body: Record<string, unknown> | null): Promise<{ ok: true } | Refused> {
  const pouring = await ownPouring(db, userId, pourerId);
  if (!pouring) return refuse('pouring_missing', 'That gathering is not one you pour at.', 404);
  const name = clean(body?.name, TEA_NAME_MAX);
  if (!name) return refuse('pourer_tea_name', 'Give the tea a name.');
  const count = await db.prepare('SELECT COUNT(*) AS n FROM gathering_pourer_teas WHERE pourer_id = ?').bind(pourerId).first<{ n: number }>();
  if (Number(count?.n) >= TEAS_MAX) return refuse('pourer_tea_many', `Keep it to ${TEAS_MAX} teas.`);
  const chestId = typeof body?.cellar_item_id === 'string' ? body.cellar_item_id : null;
  const chest = chestId
    ? await db.prepare('SELECT id FROM personal_cellar_items WHERE id = ? AND owner_user_id = ?').bind(chestId, userId).first<{ id: string }>()
    : null;
  await db.prepare(`INSERT INTO gathering_pourer_teas (id, pourer_id, event_id, cellar_item_id, name) VALUES (?, ?, ?, ?, ?)`)
    .bind(crypto.randomUUID(), pourerId, pouring.event_id, chest?.id ?? null, name).run();
  return { ok: true };
}

/** A pourer takes a tea off what they bring. */
export async function dropTea(db: D1Database, userId: string, pourerId: string, teaId: string): Promise<{ ok: true } | Refused> {
  if (!await ownPouring(db, userId, pourerId)) return refuse('pouring_missing', 'That gathering is not one you pour at.', 404);
  await db.prepare('DELETE FROM gathering_pourer_teas WHERE id = ? AND pourer_id = ?').bind(teaId, pourerId).run();
  return { ok: true };
}

/**
 * The door on a tea (Adrian, 2026-12-15): "Would you like guests to be able
 * to buy this?" Offered, it needs a price with its currency, the grams that
 * price is for, and a WhatsApp number guests write to. Only this gathering's
 * guests see it, after the sit; they pay the pourer directly. Not offered
 * clears the price.
 */
export async function offerTea(db: D1Database, userId: string, pourerId: string, teaId: string, body: Record<string, unknown> | null): Promise<{ ok: true } | Refused> {
  if (!await ownPouring(db, userId, pourerId)) return refuse('pouring_missing', 'That gathering is not one you pour at.', 404);
  const tea = await db.prepare('SELECT id FROM gathering_pourer_teas WHERE id = ? AND pourer_id = ?').bind(teaId, pourerId).first();
  if (!tea) return refuse('pourer_tea_missing', 'That tea is not one you are bringing.', 404);
  if (body?.offered !== true) {
    await db.prepare(`UPDATE gathering_pourer_teas SET offered = 0, price_amount = NULL, price_currency = NULL, price_grams = NULL WHERE id = ?`).bind(teaId).run();
    return { ok: true };
  }
  const money = readPersonalTeaMoney(body.price_amount, body.price_currency);
  if (!money || money.amount <= 0) return refuse('pourer_tea_price', 'Give a price above zero, in a currency the site knows.');
  const { amount, currency } = money;
  const grams = typeof body.price_grams === 'number' && Number.isFinite(body.price_grams) && body.price_grams > 0 && body.price_grams <= 10_000 ? body.price_grams : null;
  if (grams === null) return refuse('pourer_tea_grams', 'Say how many grams the price is for.');
  const whatsapp = clean(body.whatsapp, 32).replace(/[^\d+]/g, '');
  if (whatsapp.replace(/\D/g, '').length < 7) return refuse('pourer_tea_whatsapp', 'Give the WhatsApp number guests can write to.');
  await db.batch([
    db.prepare(`UPDATE gathering_pourer_teas SET offered = 1, price_amount = ?, price_currency = ?, price_grams = ? WHERE id = ?`)
      .bind(amount, currency, grams, teaId),
    db.prepare('UPDATE gathering_pourers SET whatsapp = ? WHERE id = ?').bind(whatsapp, pourerId),
  ]);
  return { ok: true };
}

/**
 * The teas pourers brought, for this gathering's after-sit page (its guests
 * only): each tea by name with who brought it, and for an offered tea its
 * price and the pourer's WhatsApp, so a guest asks them for it.
 */
export async function broughtTeasFor(db: D1Database, eventId: string): Promise<PublicSessionTea[]> {
  const rows = (await db.prepare(`
    SELECT t.id, t.name, t.offered, t.price_amount, t.price_currency, t.price_grams, p.whatsapp,
           COALESCE(NULLIF(TRIM(u.name), ''), p.invited_name) AS by_name,
           c.year, c.type, c.origin
      FROM gathering_pourer_teas t
      JOIN gathering_pourers p ON p.id = t.pourer_id AND p.status = 'yes'
      LEFT JOIN users u ON u.id = p.user_id
      LEFT JOIN personal_cellar_items c ON c.id = t.cellar_item_id AND c.owner_user_id = p.user_id
     WHERE t.event_id = ?
     ORDER BY p.answered_at ASC, t.created_at ASC`).bind(eventId).all<{
      id: string; name: string; offered: number; price_amount: number | null; price_currency: string | null; price_grams: number | null;
      whatsapp: string | null; by_name: string | null; year: number | null; type: string | null; origin: string | null;
    }>()).results;
  return rows.map(row => {
    const offered = Number(row.offered) === 1 && row.price_amount != null && row.price_currency && row.price_grams && (row.whatsapp ?? '').replace(/\D/g, '').length >= 7;
    return {
      kind: 'tea' as const, id: `brought-${row.id}`, name: row.name, href: null,
      year: row.year == null ? null : String(row.year), type: row.type?.trim() || null, place: row.origin?.trim() || null,
      ...(row.by_name ? { by: row.by_name } : {}),
      ...(offered ? { ask: String(row.whatsapp).replace(/\D/g, ''), price: { amount: Number(row.price_amount), currency: String(row.price_currency), grams: Number(row.price_grams) } } : {}),
    };
  });
}
