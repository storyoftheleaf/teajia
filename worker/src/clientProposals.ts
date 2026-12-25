// A proposal for one client's tea space, drafted from a talk with them.
//
// Adrian prices from the conversation and never from a package (settled
// 2026-11-26), so a proposal holds only what the talk held: the client's own
// words, what the space is for, what they already have and keep, what Teajia
// brings, how it unfolds, what comes after, and a price only when the owner
// has said one. Nothing here fills a gap; what is missing is named in
// `stillOpen` so it is asked for.
//
// The client's quotes are checked against the talk before they are saved, and
// the talk is then dropped: a private conversation is never stored here.
// The client reads it at /proposal/<token>, a private link that ends when the
// owner closes it. Guard: worker/tests/client-proposals.test.ts.

import { isUnrecordedCurrency, knownCurrency } from '../../src/lib/currency';
import { isSiteOwn, MEDIA_ORIGIN, readShownSpace } from './teaSpacePages';

const SITE_PHOTO = /^\/photos\/[a-z0-9/_-]+\.(webp|jpg|jpeg|png)$/;

export interface ProposalPiece { title: string; words: string | null; photo: string | null }
export interface ProposalStep { when: string | null; title: string; words: string | null }
export interface ProposalPrice { amount: number; currency: string; covers: string | null }
export interface ProposalBody {
  talked_on: string | null;
  cover: string | null;
  /** The client's own words, exactly as they said them. */
  heard: string[];
  purpose: string | null;
  kept: string[];
  brings: ProposalPiece[];
  steps: ProposalStep[];
  after: string[];
  price: ProposalPrice | null;
  /** A tea space Teajia set up to show beside it, by its id. */
  like_space_id: string | null;
}
export interface Proposal extends ProposalBody {
  id: string; client_name: string; title: string; version: number;
  link_token: string | null; shared_at: string | null; updated_at: string;
}
export type ProposalDraft = Pick<Proposal, 'client_name' | 'title'> & ProposalBody;
export type ProposalRefusal = { error: string; message: string };

const EMPTY: ProposalBody = {
  talked_on: null, cover: null, heard: [], purpose: null, kept: [], brings: [], steps: [], after: [], price: null, like_space_id: null,
};

export class ProposalInputError extends Error {
  constructor(readonly code: string, message: string) { super(message); }
}
const refuse = (code: string, message: string): never => { throw new ProposalInputError(code, message); };

function words(value: unknown, field: string, max: number): string | null {
  if (value === null || value === undefined) return null;
  if (typeof value !== 'string') return refuse('words_are_text', `${field} is text.`);
  const text = value.trim().replace(/\s+/g, ' ');
  if (text.length > max) refuse('too_long', `Keep ${field} under ${max} characters.`);
  if (text.includes('\u2014')) refuse('no_em_dash', `Take the em dash out of ${field}.`);
  if (/https?:\/\//i.test(text)) refuse('no_links', `Leave links out of ${field}.`);
  return text || null;
}

function list<T>(value: unknown, field: string, max: number, read: (item: unknown) => T | null): T[] {
  if (value === null) return [];
  if (!Array.isArray(value)) return refuse('list_expected', `${field} is a list.`);
  if (value.length > max) refuse('too_many', `Up to ${max} in ${field}.`);
  return value.map(read).filter((item): item is T => item !== null);
}

function photo(value: unknown, field: string, accountId: string): string | null {
  if (value === null || value === undefined || value === '') return null;
  const own = typeof value === 'string' && value.startsWith(`${MEDIA_ORIGIN}accounts/${accountId}/`) && !value.includes('..');
  return typeof value === 'string' && (own || SITE_PHOTO.test(value))
    ? value : refuse('photo_not_ours', `${field} is one of the site's photographs or this shop's own.`);
}

const record = (item: unknown, field: string): Record<string, unknown> =>
  item && typeof item === 'object' && !Array.isArray(item) ? item as Record<string, unknown> : refuse('list_expected', `Each of ${field} has a title.`);

function price(value: unknown): ProposalPrice | null {
  if (value === null) return null;
  const given = record(value, 'price');
  if (given.said_by_owner !== true) refuse('price_not_said', 'A price goes in only when the owner has said it. Ask, then set said_by_owner.');
  const { amount } = given;
  if (typeof amount !== 'number' || !Number.isFinite(amount) || amount < 0) return refuse('price_amount', 'Give the price as a number.');
  const currency = knownCurrency(typeof given.currency === 'string' ? given.currency : null);
  if (!currency || isUnrecordedCurrency(currency)) return refuse('price_currency', 'Say which currency the price is in.');
  return { amount, currency, covers: words(given.covers, 'what the price covers', 200) };
}

/** Speech written down twice rarely agrees on commas and quote marks; the words themselves must. */
const spoken = (text: string) => text.toLowerCase().normalize('NFKC').replace(/[\u2018\u2019']/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

function heard(value: unknown, talk: unknown): string[] {
  const quotes = list(value, 'heard', 4, item => words(item, 'what they said', 300));
  if (!quotes.length) return quotes;
  if (typeof talk !== 'string' || !talk.trim()) return refuse('talk_required', 'Send the talk with their words, so each quote can be checked against it.');
  const said = ` ${spoken(talk)} `;
  for (const quote of quotes) {
    if (!spoken(quote) || !said.includes(` ${spoken(quote)} `)) refuse('not_their_words', `They did not say this in the talk: "${quote}"`);
  }
  return quotes;
}

/** Lay what was given over what is there. A part left out stays; null clears it. */
export function readProposal(input: Record<string, unknown>, current: ProposalDraft | null, accountId: string): ProposalDraft {
  const has = (key: string) => input[key] !== undefined;
  const base: ProposalDraft = current ?? { client_name: '', title: '', ...EMPTY };
  const clientName = has('client_name') ? words(input.client_name, 'the client name', 80) : base.client_name;
  const title = has('title') ? words(input.title, 'the title', 80) : base.title;
  if (!clientName) return refuse('client_name_required', 'Say who it is for.');
  if (!title) return refuse('title_required', 'Name the space, such as "A courtyard in Fremantle".');
  const talkedOn = has('talked_on') ? words(input.talked_on, 'the day you talked', 10) : base.talked_on;
  if (talkedOn && (!/^\d{4}-\d{2}-\d{2}$/.test(talkedOn) || new Date(`${talkedOn}T00:00:00Z`).toJSON()?.slice(0, 10) !== talkedOn)) {
    refuse('talked_on', 'Write the day as YYYY-MM-DD.');
  }
  return {
    client_name: clientName,
    title,
    talked_on: talkedOn,
    cover: has('cover') ? photo(input.cover, 'the cover', accountId) : base.cover,
    heard: has('heard') ? heard(input.heard, input.talk) : base.heard,
    purpose: has('purpose') ? words(input.purpose, 'what it is for', 400) : base.purpose,
    kept: has('kept') ? list(input.kept, 'kept', 8, item => words(item, 'what they keep', 120)) : base.kept,
    brings: has('brings') ? list(input.brings, 'brings', 8, item => {
      const given = record(item, 'brings');
      return {
        title: words(given.title, 'what Teajia brings', 60) ?? refuse('title_required', 'Each of brings has a title.'),
        words: words(given.words, 'what Teajia brings', 240),
        photo: photo(given.photo, 'the photo', accountId),
      };
    }) : base.brings,
    steps: has('steps') ? list(input.steps, 'steps', 8, item => {
      const given = record(item, 'steps');
      return {
        when: words(given.when, 'when', 40),
        title: words(given.title, 'the step', 60) ?? refuse('title_required', 'Each of steps has a title.'),
        words: words(given.words, 'the step', 200),
      };
    }) : base.steps,
    after: has('after') ? list(input.after, 'after', 6, item => words(item, 'what comes after', 160)) : base.after,
    price: has('price') ? price(input.price) : base.price,
    like_space_id: has('like_space_id') ? words(input.like_space_id, 'the space', 100) : base.like_space_id,
  };
}

/** What the talk did not answer, in the order the page reads. */
export function stillOpen(draft: ProposalDraft): string[] {
  return [
    !draft.heard.length && 'heard', !draft.purpose && 'purpose', !draft.kept.length && 'kept', !draft.brings.length && 'brings',
    !draft.steps.length && 'steps', !draft.after.length && 'after', !draft.price && 'price',
  ].filter((part): part is string => Boolean(part));
}

type Row = {
  id: string; client_name: string; title: string; body_json: string; version: number;
  link_token: string | null; shared_at: string | null; updated_at: string;
};
const COLUMNS = 'id, client_name, title, body_json, version, link_token, shared_at, updated_at';
const proposalOf = ({ body_json, ...row }: Row): Proposal => ({ ...EMPTY, ...JSON.parse(body_json) as ProposalBody, ...row });
const bodyJson = ({ client_name: _name, title: _title, ...body }: ProposalDraft) => JSON.stringify(body);

export async function getProposal(db: D1Database, accountId: string, id: string): Promise<Proposal | null> {
  const row = await db.prepare(`SELECT ${COLUMNS} FROM client_proposals WHERE id = ? AND account_id = ?`).bind(id, accountId).first<Row>();
  return row ? proposalOf(row) : null;
}

export async function listProposals(db: D1Database, accountId: string): Promise<Omit<Row, 'body_json' | 'version'>[]> {
  return (await db.prepare(
    `SELECT id, client_name, title, link_token, shared_at, updated_at FROM client_proposals
      WHERE account_id = ? ORDER BY updated_at DESC, id LIMIT 100`,
  ).bind(accountId).all<Omit<Row, 'body_json' | 'version'>>()).results;
}

/**
 * A space Teajia set up that anyone can already see: one of the site's own
 * people's, and a house of its own (it names its keeper), as the space's page
 * decides it (isTeajiaWork in src/lib/teaHousesApi.ts).
 */
export async function spaceToShow(db: D1Database, spaceId: string) {
  const owner = await db.prepare(`SELECT u.platform_role AS role FROM saved_locations sl JOIN accounts a ON a.id = sl.account_id
      JOIN users u ON u.id = a.personal_inventory_user_id WHERE sl.id = ?`).bind(spaceId).first<{ role: string | null }>();
  const space = isSiteOwn(owner?.role) ? await readShownSpace(db, spaceId) : null;
  return space?.keeper ? space : null;
}

export async function createProposal(db: D1Database, accountId: string, userId: string, draft: ProposalDraft): Promise<string> {
  const id = crypto.randomUUID();
  await db.prepare(
    'INSERT INTO client_proposals (id, account_id, created_by_user_id, client_name, title, body_json) VALUES (?, ?, ?, ?, ?, ?)',
  ).bind(id, accountId, userId, draft.client_name, draft.title, bodyJson(draft)).run();
  return id;
}

/** Save over the version that was read; false when someone changed it since. */
export async function changeProposal(db: D1Database, accountId: string, id: string, version: number, draft: ProposalDraft): Promise<boolean> {
  const done = await db.prepare(
    `UPDATE client_proposals SET client_name = ?, title = ?, body_json = ?, version = version + 1, updated_at = datetime('now')
      WHERE id = ? AND account_id = ? AND version = ?`,
  ).bind(draft.client_name, draft.title, bodyJson(draft), id, accountId, version).run();
  return Number(done.meta?.changes ?? 0) > 0;
}

/** Open the private link, or keep the one already open. Null when the proposal changed since it was read. */
export async function openProposalLink(db: D1Database, accountId: string, id: string, version: number): Promise<string | null> {
  const row = await db.prepare(
    `UPDATE client_proposals SET link_token = COALESCE(link_token, ?), shared_at = COALESCE(shared_at, datetime('now'))
      WHERE id = ? AND account_id = ? AND version = ? RETURNING link_token`,
  ).bind(crypto.randomUUID().replace(/-/g, ''), id, accountId, version).first<{ link_token: string }>();
  return row?.link_token ?? null;
}

/** End the private link. Opening it again makes a new one, so an old link never comes back. */
export async function closeProposalLink(db: D1Database, accountId: string, id: string): Promise<boolean> {
  const done = await db.prepare('UPDATE client_proposals SET link_token = NULL, shared_at = NULL WHERE id = ? AND account_id = ? AND link_token IS NOT NULL')
    .bind(id, accountId).run();
  return Number(done.meta?.changes ?? 0) > 0;
}

/** What the client reads: the proposal's own words, the number the shop answers on, and nothing else of the shop's. */
export async function readProposalByLink(db: D1Database, token: string) {
  if (!/^[0-9a-f]{32}$/.test(token)) return null;
  const row = await db.prepare(`SELECT ${COLUMNS}, account_id, (SELECT whatsapp_number FROM accounts WHERE id = account_id) AS whatsapp
     FROM client_proposals WHERE link_token = ?`).bind(token).first<Row & { account_id: string; whatsapp: string | null }>();
  if (!row) return null;
  const { client_name, title, talked_on, cover, heard: said, purpose, kept, brings, steps, after, price: cost, like_space_id } = proposalOf(row);
  const space = like_space_id ? await spaceToShow(db, like_space_id) : null;
  return {
    client_name, title, talked_on, cover, heard: said, purpose, kept, brings, steps, after, price: cost, whatsapp: row.whatsapp,
    like: space && { id: space.id, name: space.name, line: space.line, photo: space.photos[0] ?? null },
  };
}
