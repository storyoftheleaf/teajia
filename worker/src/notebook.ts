/**
 * The notebook: one place that keeps whatever a person shares, whole.
 *
 * Adrian, 2026-12-16: "the content creation machine and preservation of what it
 * is I'm sharing, organization, visually depicting the cloud chats
 * automatically, then working with the photos, the images, the videos." Before
 * this, his words sat in eight places and a talk with Claude reached the site
 * only when a thread happened to turn it into a tea note. Now any assistant he
 * talks to keeps what he shared here (`keep_this`, mcpTools/notebook.ts) with
 * what it is about, and his notebook page (/account/notebook) shows it all,
 * newest first. Later steps shape entries into pieces on the pages that already
 * exist; `became_*` records what an entry turned into.
 *
 * Private to the person who kept it: every read and write is by their own user
 * id. Nothing here is shown to anyone else, sends anything or asks anything.
 */

export const NOTEBOOK_KINDS = ['words', 'chat', 'photo', 'film', 'link'] as const;
export type NotebookKind = typeof NOTEBOOK_KINDS[number];
export const NOTEBOOK_SOURCES = ['assistant', 'voice', 'phone', 'site'] as const;
export type NotebookSource = typeof NOTEBOOK_SOURCES[number];
export const ABOUT_KINDS = ['tea', 'person', 'space', 'sit', 'place', 'teaware', 'idea'] as const;
export type AboutKind = typeof ABOUT_KINDS[number];

export interface NotebookAbout { kind: AboutKind; label: string; ref?: string }

export interface NotebookEntryInput {
  kind: NotebookKind;
  words?: string | null;
  mediaUrl?: string | null;
  source?: NotebookSource;
  sourceLabel?: string | null;
  sourceUrl?: string | null;
  about?: NotebookAbout[];
  saidAt?: string | null;
}

export interface NotebookEntry {
  id: string;
  kind: NotebookKind;
  words: string | null;
  media_url: string | null;
  source: NotebookSource;
  source_label: string | null;
  source_url: string | null;
  about: NotebookAbout[];
  said_at: string | null;
  became: { kind: string; ref: string | null; at: string | null } | null;
  kept_at: string;
}

/** His words are kept whole: a long talk is a long entry. Past this it is a second entry. */
export const MAX_WORDS = 40_000;
const MAX_ABOUT = 12;

const text = (value: unknown, max: number) => {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, max) : null;
};

const httpsUrl = (value: unknown) => {
  const raw = text(value, 2000);
  if (!raw) return null;
  try {
    const url = new URL(raw);
    return url.protocol === 'https:' ? url.toString() : null;
  } catch { return null; }
};

/** A date or time as given, if it reads as one. */
const when = (value: unknown) => {
  const raw = text(value, 40);
  return raw && !Number.isNaN(Date.parse(raw)) ? raw : null;
};

/** Turn what a caller sent into an entry, or say plainly what is wrong. */
export function readNotebookInput(body: Record<string, unknown> | null | undefined):
  { entry: NotebookEntryInput } | { error: string; message: string } {
  const kind = (typeof body?.kind === 'string' ? body.kind : 'words') as NotebookKind;
  if (!NOTEBOOK_KINDS.includes(kind)) return { error: 'invalid_kind', message: `kind is one of ${NOTEBOOK_KINDS.join(', ')}.` };
  const rawWords = typeof body?.words === 'string' ? body.words.trim() : '';
  if (rawWords.length > MAX_WORDS) {
    return { error: 'too_long', message: `Keep up to ${MAX_WORDS.toLocaleString('en')} characters in one entry; split a longer talk into parts.` };
  }
  const words = rawWords || null;
  const mediaUrl = httpsUrl(body?.media_url);
  if (body?.media_url != null && body.media_url !== '' && !mediaUrl) {
    return { error: 'invalid_media_url', message: 'media_url must be an https link.' };
  }
  if ((kind === 'photo' || kind === 'film' || kind === 'link') && !mediaUrl) {
    return { error: 'media_url_required', message: `A ${kind} is kept by its https link in media_url.` };
  }
  if ((kind === 'words' || kind === 'chat') && !words) {
    return { error: 'words_required', message: 'words holds what was said, exactly as said.' };
  }
  const source = (typeof body?.source === 'string' ? body.source : 'assistant') as NotebookSource;
  if (!NOTEBOOK_SOURCES.includes(source)) return { error: 'invalid_source', message: `source is one of ${NOTEBOOK_SOURCES.join(', ')}.` };
  const about: NotebookAbout[] = [];
  const rawAbout = Array.isArray(body?.about) ? body.about : [];
  for (const item of rawAbout.slice(0, MAX_ABOUT)) {
    const a = item as Record<string, unknown>;
    const aboutKind = (typeof a?.kind === 'string' ? a.kind : '') as AboutKind;
    const label = text(a?.label, 160);
    if (!ABOUT_KINDS.includes(aboutKind) || !label) {
      return { error: 'invalid_about', message: `Each about is { kind: ${ABOUT_KINDS.join('|')}, label, ref? }.` };
    }
    const ref = text(a?.ref, 160);
    about.push(ref ? { kind: aboutKind, label, ref } : { kind: aboutKind, label });
  }
  return {
    entry: {
      kind, words, mediaUrl, source, about,
      sourceLabel: text(body?.source_label, 200),
      sourceUrl: httpsUrl(body?.source_url),
      saidAt: when(body?.said_at),
    },
  };
}

function toEntry(row: Record<string, unknown>): NotebookEntry {
  let about: NotebookAbout[] = [];
  try { const parsed = JSON.parse(String(row.about_json ?? '[]')); if (Array.isArray(parsed)) about = parsed; } catch { about = []; }
  return {
    id: String(row.id),
    kind: row.kind as NotebookKind,
    words: (row.words as string | null) ?? null,
    media_url: (row.media_url as string | null) ?? null,
    source: row.source as NotebookSource,
    source_label: (row.source_label as string | null) ?? null,
    source_url: (row.source_url as string | null) ?? null,
    about,
    said_at: (row.said_at as string | null) ?? null,
    became: row.became_kind ? { kind: String(row.became_kind), ref: (row.became_ref as string | null) ?? null, at: (row.became_at as string | null) ?? null } : null,
    kept_at: String(row.created_at),
  };
}

export async function keepInNotebook(
  db: D1Database,
  owner: { userId: string; accountId?: string | null; tokenId?: string | null },
  entry: NotebookEntryInput,
): Promise<NotebookEntry> {
  const id = `nb_${crypto.randomUUID()}`;
  await db.prepare(
    `INSERT INTO notebook_entries
       (id, user_id, account_id, kind, words, media_url, source, source_label, source_url, about_json, said_at, kept_by_token)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).bind(
    id, owner.userId, owner.accountId ?? null, entry.kind, entry.words ?? null, entry.mediaUrl ?? null,
    entry.source ?? 'assistant', entry.sourceLabel ?? null, entry.sourceUrl ?? null,
    JSON.stringify(entry.about ?? []), entry.saidAt ?? null, owner.tokenId ?? null,
  ).run();
  const row = await db.prepare('SELECT * FROM notebook_entries WHERE id = ?').bind(id).first<Record<string, unknown>>();
  return toEntry(row ?? {});
}

export interface NotebookFilter { about?: string | null; kind?: string | null; limit?: number; before?: string | null }

/** A person's own entries, newest first, optionally only those about one thing or of one kind. */
export async function listNotebook(db: D1Database, userId: string, filter: NotebookFilter = {}): Promise<NotebookEntry[]> {
  const limit = Math.min(Math.max(Math.trunc(Number(filter.limit) || 100), 1), 500);
  const where = ['user_id = ?'];
  const values: unknown[] = [userId];
  const kind = filter.kind && (NOTEBOOK_KINDS as readonly string[]).includes(filter.kind) ? filter.kind : null;
  if (kind) { where.push('kind = ?'); values.push(kind); }
  const about = text(filter.about, 160);
  if (about) {
    // Matches a tag's label or ref, or the words themselves, case-insensitively.
    where.push(`(LOWER(about_json) LIKE ? OR LOWER(COALESCE(words, '')) LIKE ?)`);
    const like = `%${about.toLowerCase().replace(/[%_]/g, '')}%`;
    values.push(like, like);
  }
  const before = when(filter.before);
  if (before) { where.push('created_at < ?'); values.push(before); }
  const { results } = await db.prepare(
    `SELECT * FROM notebook_entries WHERE ${where.join(' AND ')} ORDER BY created_at DESC, id DESC LIMIT ?`,
  ).bind(...values, limit).all<Record<string, unknown>>();
  return (results ?? []).map(toEntry);
}

type Handler<E> = (request: Request, env: E, params: Record<string, string>) => Promise<Response>;
type Authorization<E> = (request: Request, env: E) => Promise<{ userId: string } | { error: Response }>;

/**
 * GET /api/me/notebook: the signed-in person's own notebook.
 * POST /api/me/notebook: keep something from the page itself (typed or spoken there).
 */
export function notebookRoutes<E extends { DB: D1Database }>(deps: { requireUser: Authorization<E> }): [string, string, Handler<E>][] {
  const list: Handler<E> = async (request, env) => {
    const user = await deps.requireUser(request, env);
    if ('error' in user) return user.error;
    const url = new URL(request.url);
    const entries = await listNotebook(env.DB, user.userId, {
      about: url.searchParams.get('about'),
      kind: url.searchParams.get('kind'),
      before: url.searchParams.get('before'),
      limit: Number(url.searchParams.get('limit')) || 200,
    });
    return Response.json({ entries });
  };
  const keep: Handler<E> = async (request, env) => {
    const user = await deps.requireUser(request, env);
    if ('error' in user) return user.error;
    const body = await request.json().catch(() => null) as Record<string, unknown> | null;
    // The page may only say it was typed there or spoken there.
    const read = readNotebookInput({ ...(body ?? {}), source: body?.source === 'voice' ? 'voice' : 'site' });
    if ('error' in read) return Response.json(read, { status: 400 });
    const entry = await keepInNotebook(env.DB, { userId: user.userId }, read.entry);
    return Response.json({ entry });
  };
  return [['GET', '/api/me/notebook', list], ['POST', '/api/me/notebook', keep]];
}
