// The thank-you for a whole table (Adrian, 2026-12-24: "we need to build this
// and work it out"). At his table on 15 December the guests came through a
// WhatsApp group: nobody took a seat on the site and nobody had an account. So
// after a table the host says who came, what was poured and a word for them;
// reads over what the guests will see; and says yes. Only then does one link
// open it, for anyone it is sent to, with no account. The site sends nothing:
// the host drops the link in the group, or sends each guest their own.
//
// Two steps, never joined: saving what the host said (saveTableThanks) and
// opening the link (setThanksOpen). `planTableThanks` reads only, and says
// what is unsure, so the page and the assistant show the same thing to check.
import { privateResponse, thanksRefFor } from './afterSitAccess';
import { editDistance } from '../../shared/editDistance';
import { broughtTeasFor } from './gatheringPourers';
import { shownReadingFor } from './eventDomain';
import { addGuestWhoCame, guestNumberHeld, hostTableGuests, markWhoCame, readGuestPhone, type HostTableGuest, type OwnHostedTable } from './hostTableGuests';
import { readHostTableRecap, RECAP_WORDS_MAX, saveHostTableRecap } from './hostTableRecap';
import {
  chestTeaSql, crossShopTeaSql, hostTableTeas, readTableTeas, saveTableTeas, TABLE_TEA_NAME_MAX, TABLE_TEAS_MAX, teaName,
  type HostTableTea, type TableTeaMatch,
} from './hostTableTeas';
import { privatePhotoResponse, readPrivatePhotoUpload, servePrivatePhotoObject, validatePrivatePhotoBytes } from './privatePhotoUpload';
import { servedTeasOf } from './publicSessions';
import type { PublicProductReader } from './sessionTeas';
import { sitDoors } from './sitDoors';
import { mayPostTables, readTablePost, readTablePostChange, saveTablePost } from './tablePost';
import { firstName } from './sitTablePhotos';
import {
  findThanksGuest, GUEST_PHOTOS_MAX, newSecret, offeredPhotos, readThanksGuestChange, saveThanksGuest, TABLE_GUEST_PHOTOS_MAX,
  thanksGuestView, whoWouldComeAgain,
} from './tableThanksGuests';
import { sessionMoment } from '../../shared/sessionEnd';

export const THANKS_CODE = /^[a-f0-9]{32}$/;
export const TABLE_PHOTOS_MAX = 24;
const GUESTS_MAX = 40;
const FINISHED = `e.lifecycle_status IN ('completed', 'archived')`;

type Refusal = { refused: { status: number; code: string; error: string } };
const refuse = (status: number, code: string, error: string): Refusal => ({ refused: { status, code, error } });
const words = (value: unknown) => (typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '');
const fold = (value: string) => value.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/[’'`]/g, '');
const tokens = (value: string) => fold(value).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
const digits = (value: string | null | undefined) => (value ?? '').replace(/\D/g, '');

// ── What the host said ──────────────────────────────────────────────────────

export type ThanksInput = {
  came: Array<{ name: string; phone: string | null }>;
  teas: Array<{ said: string; product_id: string | null; as_typed: boolean }>;
  /** Undefined leaves the words already written. */
  words?: string;
};

export function readThanksInput(body: unknown): ThanksInput | Refusal {
  const value = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
  const cameList = value.came ?? [];
  const teaList = value.teas ?? [];
  if (!Array.isArray(cameList) || cameList.length > GUESTS_MAX) return refuse(400, 'table_thanks_came', `Name up to ${GUESTS_MAX} guests.`);
  if (!Array.isArray(teaList) || teaList.length > TABLE_TEAS_MAX) return refuse(400, 'table_thanks_teas', `A table lists up to ${TABLE_TEAS_MAX} teas.`);
  const came: ThanksInput['came'] = [];
  for (const raw of cameList) {
    const item = (typeof raw === 'string' ? { name: raw } : raw ?? {}) as Record<string, unknown>;
    const name = words(item.name);
    if (!name || name.length > 80) return refuse(400, 'table_thanks_came', 'Each guest needs a name.');
    const phone = readGuestPhone(words(item.phone));
    if (phone === false) {
      return refuse(400, 'hosted_table_guest_phone', `Write ${name}’s number with its country code, or leave it out.`);
    }
    came.push({ name, phone });
  }
  const teas: ThanksInput['teas'] = [];
  for (const raw of teaList) {
    const item = (typeof raw === 'string' ? { name: raw } : raw ?? {}) as Record<string, unknown>;
    const said = words(item.name);
    const productId = words(item.product_id) || null;
    if ((!said && !productId) || said.length > TABLE_TEA_NAME_MAX) return refuse(400, 'table_thanks_teas', 'Each tea needs a name.');
    teas.push({ said, product_id: productId, as_typed: item.as_typed === true });
  }
  if (value.words !== undefined && value.words !== null && typeof value.words !== 'string') return refuse(400, 'table_thanks_words', 'Write the words as text.');
  const said = typeof value.words === 'string' ? value.words.trim() : '';
  if (said.length > RECAP_WORDS_MAX) return refuse(400, 'table_thanks_words', 'Keep the words under 12,000 characters.');
  return { came, teas, ...(said ? { words: said } : {}) };
}

// ── Reading it over ─────────────────────────────────────────────────────────

export type PlannedGuest = { name: string; phone: string | null; attendee_id: string | null };
export type PlannedTea = { said: string; name: string; source: 'shop' | 'chest' | 'name'; product_id: string | null; already: boolean; others: TableTeaMatch[] };
/** One thing for the host to look at before saying yes. */
export type ThanksCheck =
  | { kind: 'tea_unsure'; said: string; chosen: string; others: TableTeaMatch[] }
  | { kind: 'tea_by_name'; said: string; others: TableTeaMatch[] }
  | { kind: 'guest_unsure'; said: string; people: string[] }
  | { kind: 'guest_no_number'; name: string }
  | { kind: 'not_named'; name: string }
  | { kind: 'no_photographs'; name: string }
  | { kind: 'no_words' } | { kind: 'no_teas' };
export type ThanksPlan = { guests: PlannedGuest[]; absent: string[]; teas: PlannedTea[]; words: string; words_changed: boolean; recap_public: boolean; check: ThanksCheck[] };

type Candidate = TableTeaMatch & { words: Set<string>; chinese: string };

async function teaCandidates(db: D1Database, table: Pick<OwnHostedTable, 'account_id'>): Promise<Candidate[]> {
  const columns = (p: string) => `${p}.id, ${teaName(p)} AS name, ${p}.product_name, ${p}.chinese_name, ${p}.type, ${p}.year`;
  const [shop, chest] = await db.batch([
    db.prepare(`SELECT ${columns('p')} FROM products p WHERE p.account_id <> ? AND ${crossShopTeaSql('p')} AND ${teaName('p')} IS NOT NULL ORDER BY p.id LIMIT 1000`).bind(table.account_id),
    db.prepare(`SELECT ${columns('p')} FROM products p WHERE p.account_id = ? AND ${chestTeaSql('p')} AND ${teaName('p')} IS NOT NULL ORDER BY p.id LIMIT 1000`).bind(table.account_id),
  ]);
  type Row = { id: string; name: string; product_name: string | null; chinese_name: string | null; type: string | null; year: number | string | null };
  const read = (source: 'shop' | 'chest') => (row: Row): Candidate => ({
    source, id: row.id, name: row.name, type: row.type || null, year: row.year == null || row.year === '' ? null : String(row.year),
    words: new Set(tokens(`${row.name} ${row.product_name ?? ''} ${row.year ?? ''}`)), chinese: (row.chinese_name ?? '').replace(/\s/g, ''),
  });
  return [...(shop.results as Row[]).map(read('shop')), ...(chest.results as Row[]).map(read('chest'))];
}

// Words that say a tea was drunk, not which tea it was.
const SAID_AROUND = new Set(['the', 'a', 'an', 'some', 'that', 'this', 'of', 'and', 'my', 'our', 'we', 'had', 'old', 'aged', 'tea', 'teas', 'from', 'brought', 'by']);

/** One letter off, for a word long enough that one letter does not make another word. */
const near = (a: string, b: string) => a === b || (Math.min(a.length, b.length) >= 5 && editDistance(a, b, 1) <= 1);

/**
 * The teas a few spoken words could mean, best first. Adrian (2026-12-04):
 * one shared word, or a likely misspelling, makes a tea a candidate. It is
 * chosen only when at least half of what was said fits (`fits`); otherwise the
 * host's own words stay and the candidates are offered beside them.
 */
export function rankTeas(said: string, candidates: Candidate[]): Array<TableTeaMatch & { fits: boolean }> {
  const exact = fold(said);
  const chinese = said.replace(/[^\p{Script=Han}]/gu, '');
  const all = tokens(said);
  const telling = all.filter(word => !SAID_AROUND.has(word) && !/^\p{Script=Han}+$/u.test(word));
  return candidates.map(tea => {
    const hits = telling.filter(word => tea.words.has(word) || [...tea.words].some(own => near(word, own))).length;
    const score = fold(tea.name) === exact ? 100
      : (chinese.length >= 2 && tea.chinese.includes(chinese) ? 50 : 0) + (telling.length ? (hits / telling.length) * 10 : 0)
        + (hits ? hits / Math.max(tea.words.size, 1) : 0)
        + (hits ? all.filter(word => SAID_AROUND.has(word) && tea.words.has(word)).length * 0.5 : 0);
    return { tea, score };
  }).filter(entry => entry.score > 0)
    .sort((a, b) => b.score - a.score || a.tea.name.localeCompare(b.tea.name) || a.tea.id.localeCompare(b.tea.id))
    .map(({ tea, score }) => ({ source: tea.source, id: tea.id, name: tea.name, type: tea.type, year: tea.year, fits: score >= 5 }));
}

const firstWord = (name: string) => fold(name).trim().split(/\s+/)[0] ?? '';

/** Reads only. Words left out stay as they are; nothing already on the table is taken off. */
export async function planTableThanks(db: D1Database, table: OwnHostedTable, input: ThanksInput, now = new Date()): Promise<ThanksPlan | Refusal> {
  if (sessionMoment({ event_date: table.event_date, event_end_date: table.event_end_date, timezone: table.timezone }, now.getTime()) !== 'after') {
    return refuse(409, 'hosted_table_not_ended', 'The thank-you opens once the table has ended.');
  }
  if (!['published', 'registration_closed', 'completed'].includes(table.lifecycle_status)) {
    return refuse(409, 'hosted_table_closed', 'This table can no longer be changed.');
  }
  const [everyone, current, recap, candidates] = await Promise.all([
    hostTableGuests(db, table), hostTableTeas(db, table), readHostTableRecap(db, table),
    input.teas.length ? teaCandidates(db, table) : Promise.resolve([]),
  ]);
  const seated = everyone.filter(guest => guest.status === 'confirmed');
  const check: ThanksCheck[] = [];

  // Who came: a name said again is the same guest, by whole name first, then by first name when only one fits.
  const guests: PlannedGuest[] = seated.filter(guest => guest.attended === 1)
    .map(guest => ({ name: guest.full_name, phone: guest.phone, attendee_id: guest.id }));
  const taken = new Set<string>();
  const matchOf = (one: ThanksInput['came'][number]): HostTableGuest | HostTableGuest[] | null => {
    const free = seated.filter(guest => !taken.has(guest.id));
    const byNumber = one.phone ? free.filter(guest => digits(guest.phone) === digits(one.phone)) : [];
    if (byNumber.length === 1) return byNumber[0];
    const whole = free.filter(guest => fold(guest.full_name) === fold(one.name));
    if (whole.length === 1) return whole[0];
    const first = whole.length ? whole : one.name.includes(' ') ? [] : free.filter(guest => firstWord(guest.full_name) === firstWord(one.name));
    return first.length === 1 ? first[0] : first.length ? first : null;
  };
  for (const one of input.came) {
    const match = matchOf(one);
    if (Array.isArray(match)) {
      check.push({ kind: 'guest_unsure', said: one.name, people: match.map(guest => guest.full_name) });
      continue;
    }
    if (match) {
      taken.add(match.id);
      const listed = guests.find(guest => guest.attendee_id === match.id);
      if (listed) listed.phone ??= one.phone;
      else guests.push({ name: match.full_name, phone: match.phone ?? one.phone, attendee_id: match.id });
    } else if (!guests.some(guest => guest.attendee_id === null && fold(guest.name) === fold(one.name) && digits(guest.phone) === digits(one.phone))) {
      guests.push({ name: one.name, phone: one.phone, attendee_id: null });
    }
  }
  const numbers = new Set<string>();
  for (const guest of guests) {
    const number = digits(guest.phone);
    if (!number) { check.push({ kind: 'guest_no_number', name: guest.name }); continue; }
    if (numbers.has(number)) return refuse(409, 'hosted_table_guest_known', `Someone at this table already has ${guest.name}’s number.`);
    numbers.add(number);
    // A number held by someone not seated (still asking, said no, cancelled) would stop the save halfway.
    if (!guest.attendee_id && await guestNumberHeld(db, table.id, guest.phone!)) {
      return refuse(409, 'hosted_table_guest_known', `Someone on this table’s list already has ${guest.name}’s number.`);
    }
  }
  const came = new Set(guests.map(guest => guest.attendee_id));
  const absent = seated.filter(guest => !came.has(guest.id));
  for (const guest of absent) if (guest.attended === null) check.push({ kind: 'not_named', name: guest.full_name });
  for (const guest of seated) if (guest.no_photographs && came.has(guest.id)) check.push({ kind: 'no_photographs', name: guest.full_name });

  // The teas: those already on the table stay, in their order, and the ones said now follow.
  const teas: PlannedTea[] = current.map(tea => ({ said: tea.name, name: tea.name, source: tea.source, product_id: tea.product_id, already: true, others: [] }));
  for (const one of input.teas) {
    let chosen: Omit<PlannedTea, 'already' | 'said'>;
    if (one.product_id) {
      const found = candidates.find(tea => tea.id === one.product_id);
      if (!found) return refuse(404, 'tea_not_found', 'That is not a tea of Teajia’s shop or of your Tea Chest. Give the tea’s name instead.');
      chosen = { name: found.name, source: found.source, product_id: found.id, others: [] };
    } else {
      const ranked = one.as_typed ? [] : rankTeas(one.said, candidates).slice(0, 5);
      const others = ranked.map(({ fits: _fits, ...tea }) => tea);
      chosen = ranked[0]?.fits
        ? { name: ranked[0].name, source: ranked[0].source, product_id: ranked[0].id, others: others.slice(1) }
        : { name: one.said, source: 'name', product_id: null, others };
    }
    // Words already kept on the table as a plain name are that tea, unless the host picks one by id.
    const same = teas.some(tea => (chosen.product_id ? tea.product_id === chosen.product_id : fold(tea.name) === fold(chosen.name))
      || (!one.product_id && tea.source === 'name' && fold(tea.name) === fold(one.said)));
    if (same) continue;
    teas.push({ said: one.said || chosen.name, ...chosen, already: false });
    if (chosen.source === 'name') { if (!one.as_typed) check.push({ kind: 'tea_by_name', said: one.said, others: chosen.others }); }
    else if (!one.product_id && fold(chosen.name) !== fold(one.said)) check.push({ kind: 'tea_unsure', said: one.said, chosen: chosen.name, others: chosen.others });
  }
  if (teas.length > TABLE_TEAS_MAX) return refuse(400, 'table_thanks_teas', `A table lists up to ${TABLE_TEAS_MAX} teas.`);

  const text = input.words ?? recap.words;
  if (!text) check.push({ kind: 'no_words' });
  if (!teas.length) check.push({ kind: 'no_teas' });
  return { guests, absent: absent.map(guest => guest.full_name), teas, words: text, words_changed: text !== recap.words, recap_public: recap.shown, check };
}

/** Save what the plan says. The link stays as it was: saving never opens it. */
export async function saveTableThanks(db: D1Database, table: OwnHostedTable, input: ThanksInput, now = new Date()) {
  const plan = await planTableThanks(db, table, input, now);
  if ('refused' in plan) return plan;
  const unsure = plan.check.find(item => item.kind === 'guest_unsure');
  if (unsure && unsure.kind === 'guest_unsure') {
    return refuse(409, 'table_thanks_guest_unsure', `Which ${unsure.said}? ${unsure.people.join(' or ')}.`);
  }
  // Teas first: a tea that cannot be saved leaves the guests and the table as they were.
  if (plan.teas.some(tea => !tea.already)) {
    const current: HostTableTea[] = await hostTableTeas(db, table);
    const list = readTableTeas(table, {
      teas: [
        ...current.map(tea => ({ id: tea.id, source: tea.source, product_id: tea.product_id, name: tea.name, from: tea.from, photo_url: tea.photo_url })),
        ...plan.teas.filter(tea => !tea.already).map(tea => ({ source: tea.source, product_id: tea.product_id, name: tea.name })),
      ],
    });
    if ('refused' in list) return list;
    const saved = await saveTableTeas(db, table, list);
    if ('refused' in saved) return saved;
  }
  const ids: string[] = [];
  for (const guest of plan.guests) {
    if (guest.attendee_id) {
      ids.push(guest.attendee_id);
      if (guest.phone) {
        await db.prepare(`UPDATE OR IGNORE event_attendees SET phone_number = ? WHERE id = ? AND event_id = ? AND account_id = ? AND NULLIF(trim(phone_number), '') IS NULL`)
          .bind(guest.phone, guest.attendee_id, table.id, table.account_id).run();
      }
      continue;
    }
    const added = await addGuestWhoCame(db, table, { name: guest.name, phone: guest.phone ?? undefined }, now);
    if ('refused' in added) return added;
    ids.push(added.attendee_id);
  }
  const marked = await markWhoCame(db, table, ids, now);
  if ('refused' in marked) return marked;
  if (plan.words && plan.words_changed) {
    const recap = await readHostTableRecap(db, table);
    const written = await saveHostTableRecap(db, table, { words: plan.words, publish: recap.published });
    if ('refused' in written) return written;
  }
  return { ok: true as const };
}

// ── The host's yes, and the link ────────────────────────────────────────────

/** Open the link, or close it. Closing keeps the code, so opening again brings the same link back. */
export async function setThanksOpen(db: D1Database, table: OwnHostedTable, open: boolean) {
  if (!open) {
    await db.prepare(`UPDATE table_thanks SET approved_at = NULL, updated_at = datetime('now') WHERE event_id = ? AND account_id = ?`)
      .bind(table.id, table.account_id).run();
    return { ok: true as const };
  }
  const result = await db.prepare(
    `INSERT INTO table_thanks (event_id, account_id, code, approved_at)
     SELECT e.id, e.account_id, ?, datetime('now') FROM events e WHERE e.id = ? AND e.account_id = ? AND ${FINISHED}
     ON CONFLICT(event_id) DO UPDATE SET approved_at = COALESCE(table_thanks.approved_at, excluded.approved_at), updated_at = datetime('now')`,
  ).bind(newSecret(), table.id, table.account_id).run();
  return result.meta?.changes ? { ok: true as const }
    : refuse(409, 'table_thanks_early', 'Say who came and what you poured first.');
}

type Photo = { id: string; object_key: string };
/** The host's own, and a guest's once the host has said it shows. */
const SHOWN = '(p.guest_id IS NULL OR p.shown_at IS NOT NULL)';
const photosOf = async (db: D1Database, event: { id: string; account_id: string }) => (await db.prepare(
  `SELECT p.id, p.object_key, g.name AS by_name, p.guest_id FROM table_photos p LEFT JOIN table_thanks_guests g ON g.id = p.guest_id
    WHERE p.event_id = ? AND p.account_id = ? AND ${SHOWN} ORDER BY p.guest_id IS NOT NULL, p.position, p.created_at, p.id`,
).bind(event.id, event.account_id).all<Photo & { by_name: string | null; guest_id: string | null }>()).results;

/**
 * What guests see: the table, the host's words, teas, photographs and where it
 * leads. Never who else came. A pourer's price and WhatsApp number are for the
 * seated guests only (gatheringPourers.ts offerTea), so a link anyone can be
 * sent carries neither.
 */
async function thanksBody(db: D1Database, readPublic: PublicProductReader, event: { id: string; account_id: string }, photoPath: (id: string) => string) {
  const [row, teas, brought, doors, photos, ref] = await Promise.all([
    db.prepare(
      `SELECT e.title, e.event_date, e.timezone, e.reading_article_id, s.session_notes AS note,
              COALESCE(NULLIF(trim(ps.playlist_url), ''), NULLIF(trim(e.playlist_url), '')) AS playlist_url,
              (SELECT NULLIF(trim(u.name), '') FROM users u WHERE u.id = e.host_user_id) AS host_name
         FROM events e
         LEFT JOIN event_attendee_recaps s ON s.event_id = e.id AND s.account_id = e.account_id
         LEFT JOIN event_post_session ps ON ps.event_id = e.id AND ps.account_id = e.account_id
        WHERE e.id = ? AND e.account_id = ?`,
    ).bind(event.id, event.account_id).first<{
      title: string; event_date: string; timezone: string | null; reading_article_id: string | null; note: string | null; playlist_url: string | null; host_name: string | null;
    }>(),
    servedTeasOf(db, readPublic, event), broughtTeasFor(db, event.id), sitDoors(db, event), photosOf(db, event),
    thanksRefFor(db, event.id, event.account_id),
  ]);
  const reading = row?.reading_article_id ? await shownReadingFor(db, event.account_id, row.reading_article_id) : null;
  return {
    title: row?.title ?? '', date: row?.event_date ?? '', timezone: row?.timezone ?? null, note: row?.note ?? null,
    // Signed as the host signs: a first name.
    from: firstName(doors.host?.name ?? row?.host_name) || null,
    // Anyone holding the link reads this, so whoever brought a tea is a first name too.
    teas: [...teas, ...brought.map(({ ask: _ask, price: _price, by, ...tea }) => ({ ...tea, ...(firstName(by) ? { by: firstName(by) } : {}) }))],
    photos: photos.map(photo => ({ id: photo.id, src: photoPath(photo.id), ...(photo.guest_id && firstName(photo.by_name) ? { by: firstName(photo.by_name) } : {}) })),
    reading: reading ? { slug: reading.slug, title: reading.title } : null, playlist_url: row?.playlist_url ?? null,
    thanks_ref: ref, ...doors,
  };
}

/** The host's own view: whether the link is open, the link, and exactly what a guest sees. */
export async function readTableThanks(db: D1Database, readPublic: PublicProductReader, table: OwnHostedTable, origin: string, userId: string) {
  const thanks = await db.prepare('SELECT code, approved_at FROM table_thanks WHERE event_id = ? AND account_id = ?')
    .bind(table.id, table.account_id).first<{ code: string; approved_at: string | null }>();
  const open = Boolean(thanks?.approved_at);
  const photoPath = (id: string) => `/api/me/tables/${encodeURIComponent(table.id)}/thanks/photos/${id}`;
  const [page, offered, comeAgain, post, mayPost] = await Promise.all([
    thanksBody(db, readPublic, table, photoPath), offeredPhotos(db, table, photoPath), whoWouldComeAgain(db, table),
    readTablePost(db, table), mayPostTables(db, userId),
  ]);
  return {
    open, link: open ? `${origin}/thanks/${thanks!.code}` : null,
    page, offered, come_again: comeAgain,
    // Shown to a host who may put an evening on the Tea table, or has one there to take off.
    ...(mayPost || post.on ? { post } : {}),
  };
}

const openThanks = (db: D1Database, code: string) => THANKS_CODE.test(code)
  ? db.prepare(
    `SELECT e.id, e.account_id FROM table_thanks t JOIN events e ON e.id = t.event_id AND e.account_id = t.account_id
       JOIN accounts a ON a.id = e.account_id AND a.status = 'active'
      WHERE t.code = ? AND t.approved_at IS NOT NULL AND ${FINISHED}`,
  ).bind(code).first<{ id: string; account_id: string }>()
  : Promise.resolve(null);

// ── Routes ──────────────────────────────────────────────────────────────────

type Env = { DB: D1Database; ATLAS_BUCKET?: R2Bucket };
type Handler<E> = (request: Request, env: E, params: Record<string, string>) => Promise<Response>;
type Deps<E> = {
  requireOwnTable: (request: Request, env: E, tableId: string) => Promise<{ table: OwnHostedTable; host: { userId: string } } | { error: Response }>;
  limit: (request: Request, env: E, key: string) => Promise<Response | null>;
  readPublic: (env: E) => PublicProductReader;
  appOrigin: (env: E) => string;
  /** The signed-in caller, or null. Never refuses. */
  optionalUser: (request: Request, env: E) => Promise<{ userId: string; name: string | null } | null>;
};

const reply = (value: unknown, status = 200) => privateResponse(Response.json(value, { status }));
const refusal = ({ refused }: Refusal) => reply({ error: refused.error, code: refused.code }, refused.status);
const gone = () => reply({ error: 'This page is not open. Ask your host to send the link again.', code: 'table_thanks_closed' }, 404);

export function tableThanksRoutes<E extends Env>(deps: Deps<E>): [string, string, Handler<E>][] {
  type Own = { table: OwnHostedTable; host: { userId: string } };
  const forHost = (run: (own: Own, request: Request, env: E, params: Record<string, string>) => Promise<Response>): Handler<E> =>
    async (request, env, params) => {
      const own = await deps.requireOwnTable(request, env, params.id);
      return 'error' in own ? own.error : run(own, request, env, params);
    };
  const view = async (env: E, { table, host }: Own, status = 200) =>
    reply(await readTableThanks(env.DB, deps.readPublic(env), table, deps.appOrigin(env), host.userId), status);

  const read = forHost(async ({ table, host }, _request, env) => view(env, { table, host }));

  // POST .../thanks/plan and PUT .../thanks {came, teas, words}: the same input, read over or saved.
  const plan = forHost(async ({ table }, request, env) => {
    const input = readThanksInput(await request.json().catch(() => null));
    if ('refused' in input) return refusal(input);
    const planned = await planTableThanks(env.DB, table, input);
    return 'refused' in planned ? refusal(planned) : reply(planned);
  });
  const save = forHost(async ({ table, host }, request, env) => {
    const input = readThanksInput(await request.json().catch(() => null));
    if ('refused' in input) return refusal(input);
    const saved = await saveTableThanks(env.DB, table, input);
    return 'refused' in saved ? refusal(saved) : view(env, { table, host });
  });

  // PUT .../thanks/open {open}: the host's yes, and taking it back.
  const open = forHost(async ({ table, host }, request, env) => {
    const body = await request.json().catch(() => null) as { open?: unknown } | null;
    if (typeof body?.open !== 'boolean') return refusal(refuse(400, 'table_thanks_open', 'Say whether the link is open.'));
    const set = await setThanksOpen(env.DB, table, body.open);
    return 'refused' in set ? refusal(set) : view(env, { table, host });
  });

  // POST .../thanks/photos (multipart, one photograph already framed in the
  // shared photo editor, camera details removed), GET and DELETE for one.
  // With `by` it is a guest's, counted apart from the host's, and waits for the host's yes.
  const storePhoto = async (request: Request, env: E, table: { id: string; account_id: string }, by: { guestId: string; mayPost: boolean } | null): Promise<Response | null> => {
    if (!env.ATLAS_BUCKET) return privatePhotoResponse({ error: 'Private photo storage is unavailable.' }, 503);
    const upload = await readPrivatePhotoUpload(request);
    if ('error' in upload) return upload.error!;
    const valid = await validatePrivatePhotoBytes(upload.image);
    if ('error' in valid) return valid.error!;
    const id = crypto.randomUUID();
    const key = `accounts/${table.account_id}/table-photos/${table.id}/${id}.jpg`;
    await env.ATLAS_BUCKET.put(key, valid.bytes, { httpMetadata: { contentType: 'image/jpeg' } });
    const added = await env.DB.prepare(
      `INSERT INTO table_photos (id, event_id, account_id, object_key, guest_id, may_post, position)
       SELECT ?1, ?2, ?3, ?4, ?5, ?6, COALESCE((SELECT MAX(position) FROM table_photos WHERE event_id = ?2), 0) + 1
        WHERE (SELECT COUNT(*) FROM table_photos WHERE event_id = ?2 AND (guest_id IS NULL) = (?5 IS NULL)) < ?7
          AND (?5 IS NULL OR (SELECT COUNT(*) FROM table_photos WHERE guest_id = ?5) < ${GUEST_PHOTOS_MAX})`,
    ).bind(id, table.id, table.account_id, key, by?.guestId ?? null, by?.mayPost ? 1 : 0, by ? TABLE_GUEST_PHOTOS_MAX : TABLE_PHOTOS_MAX)
      .run().catch(async error => { await env.ATLAS_BUCKET!.delete(key); throw error; });
    if (added.meta?.changes) return null;
    await env.ATLAS_BUCKET.delete(key);
    return refusal(refuse(409, 'table_photos_full', by ? `You can add up to ${GUEST_PHOTOS_MAX} photographs.` : `A table keeps up to ${TABLE_PHOTOS_MAX} photographs.`));
  };
  // PUT .../thanks/post {on, photos}: the evening on the Tea table, and off it again (tablePost.ts).
  const post = forHost(async ({ table, host }, request, env) => {
    const change = readTablePostChange(await request.json().catch(() => null));
    if ('refused' in change) return refusal(change);
    const saved = await saveTablePost(env.DB, table, host.userId, change);
    return 'refused' in saved ? refusal(saved) : view(env, { table, host });
  });
  const addPhoto = forHost(async ({ table, host }, request, env) => {
    const limited = await deps.limit(request, env, `table-photo:${host.userId}`);
    return limited ?? await storePhoto(request, env, table, null) ?? view(env, { table, host }, 201);
  });
  const photoOf = (env: E, event: { id: string; account_id: string }, id: string) => env.DB.prepare(
    'SELECT id, object_key FROM table_photos WHERE id = ? AND event_id = ? AND account_id = ?',
  ).bind(id, event.id, event.account_id).first<Photo>();
  const noPhoto = () => privatePhotoResponse({ error: 'Photo not found.' }, 404);
  const hostPhoto = forHost(async ({ table }, _request, env, { photoId }) => {
    const photo = await photoOf(env, table, photoId);
    return photo ? servePrivatePhotoObject(env.ATLAS_BUCKET, photo.object_key) : noPhoto();
  });
  const erasePhoto = async (env: E, photo: Photo): Promise<Response | null> => {
    if (!env.ATLAS_BUCKET) return privatePhotoResponse({ error: 'Private photo storage is unavailable.' }, 503);
    // The bytes go first: a row left behind can be taken off again, bytes left behind cannot be found.
    await env.ATLAS_BUCKET.delete(photo.object_key);
    await env.DB.prepare('DELETE FROM table_photos WHERE id = ?').bind(photo.id).run();
    return null;
  };
  const removePhoto = forHost(async ({ table, host }, _request, env, { photoId }) => {
    const photo = await photoOf(env, table, photoId);
    return photo ? await erasePhoto(env, photo) ?? view(env, { table, host }) : noPhoto();
  });
  // PUT .../thanks/photos/:photoId {shown}: a guest's photograph joins the page on the host's yes, and leaves it on his no.
  const showPhoto = forHost(async ({ table, host }, request, env, { photoId }) => {
    const body = await request.json().catch(() => null) as { shown?: unknown } | null;
    if (typeof body?.shown !== 'boolean') return refusal(refuse(400, 'table_photo_shown', 'Say whether the photograph shows.'));
    const set = await env.DB.prepare(
      `UPDATE table_photos SET shown_at = CASE WHEN ? THEN COALESCE(shown_at, datetime('now')) END WHERE id = ? AND event_id = ? AND account_id = ? AND guest_id IS NOT NULL`,
    ).bind(body.shown ? 1 : 0, photoId, table.id, table.account_id).run();
    return set.meta?.changes ? view(env, { table, host }) : noPhoto();
  });

  // GET /api/thanks/:code, and its photographs: anyone with the link, no
  // account, and only while the host's yes stands (asked again each time).
  const guest = (run: (event: { id: string; account_id: string }, env: E, params: Record<string, string>, request: Request) => Promise<Response>): Handler<E> =>
    async (request, env, params) => {
      // Counted per photograph: a whole table may open the link from one Wi-Fi.
      const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
      const limited = await deps.limit(request, env, `thanks:${ip}:${params.photoId ?? ''}`);
      if (limited) return limited;
      const event = await openThanks(env.DB, params.code ?? '');
      return event ? run(event, env, params, request) : gone();
    };
  const guestPage = guest(async (event, env, { code }) =>
    reply(await thanksBody(env.DB, deps.readPublic(env), event, id => `/api/thanks/${code}/photos/${id}`)));
  // A photograph on the page, or the guest's own that still waits (?guest= is the id their device holds).
  const guestPhoto = guest(async (event, env, { photoId }, request) => {
    const own = new URL(request.url).searchParams.get('guest') ?? '';
    const photo = await env.DB.prepare(
      `SELECT p.id, p.object_key FROM table_photos p WHERE p.id = ? AND p.event_id = ? AND p.account_id = ? AND (${SHOWN} OR p.guest_id = ?)`,
    ).bind(photoId, event.id, event.account_id, own).first<Photo>();
    return photo ? servePrivatePhotoObject(env.ATLAS_BUCKET, photo.object_key) : noPhoto();
  });

  // GET and PUT /api/thanks/:code/me: what this guest has said here (tableThanksGuests.ts).
  // The device's id travels in a header, so it is in no address but a photograph's own.
  const whoOf = async (request: Request, env: E) => {
    const user = await deps.optionalUser(request, env);
    return { userId: user?.userId ?? null, name: user?.name ?? null, guestId: request.headers.get('X-Teajia-Thanks-Guest') };
  };
  const mine = (env: E, event: { id: string; account_id: string }, code: string, row: Awaited<ReturnType<typeof findThanksGuest>>) =>
    thanksGuestView(env.DB, event, row, id => `/api/thanks/${code}/photos/${id}?guest=${row?.id ?? ''}`);
  const readMe = guest(async (event, env, { code }, request) =>
    reply(await mine(env, event, code, await findThanksGuest(env.DB, event, await whoOf(request, env)))));
  const saveMe = guest(async (event, env, { code }, request) => {
    const change = readThanksGuestChange(await request.json().catch(() => null));
    if ('refused' in change) return refusal(change);
    const saved = await saveThanksGuest(env.DB, event, await whoOf(request, env), change);
    return 'refused' in saved ? refusal(saved) : reply(await mine(env, event, code, saved));
  });
  const addMine = guest(async (event, env, { code }, request) => {
    const row = await findThanksGuest(env.DB, event, await whoOf(request, env));
    if (!row?.name) return refusal(refuse(400, 'table_thanks_name', 'Write your name first.'));
    const mayPost = new URL(request.url).searchParams.get('may_post') === '1';
    return await storePhoto(request, env, event, { guestId: row.id, mayPost }) ?? reply(await mine(env, event, code, row), 201);
  });
  const removeMine = guest(async (event, env, { code, photoId }, request) => {
    const row = await findThanksGuest(env.DB, event, await whoOf(request, env));
    const photo = row && await env.DB.prepare('SELECT id, object_key FROM table_photos WHERE id = ? AND event_id = ? AND guest_id = ?')
      .bind(photoId, event.id, row.id).first<Photo>();
    return photo ? await erasePhoto(env, photo) ?? reply(await mine(env, event, code, row)) : noPhoto();
  });

  return [
    ['GET', '/api/me/tables/:id/thanks', read],
    ['PUT', '/api/me/tables/:id/thanks', save],
    ['POST', '/api/me/tables/:id/thanks/plan', plan],
    ['PUT', '/api/me/tables/:id/thanks/open', open],
    ['PUT', '/api/me/tables/:id/thanks/post', post],
    ['POST', '/api/me/tables/:id/thanks/photos', addPhoto],
    ['GET', '/api/me/tables/:id/thanks/photos/:photoId', hostPhoto],
    ['DELETE', '/api/me/tables/:id/thanks/photos/:photoId', removePhoto],
    ['PUT', '/api/me/tables/:id/thanks/photos/:photoId', showPhoto],
    ['GET', '/api/thanks/:code', guestPage],
    ['GET', '/api/thanks/:code/me', readMe],
    ['PUT', '/api/thanks/:code/me', saveMe],
    ['POST', '/api/thanks/:code/photos', addMine],
    ['GET', '/api/thanks/:code/photos/:photoId', guestPhoto],
    ['DELETE', '/api/thanks/:code/photos/:photoId', removeMine],
  ];
}
