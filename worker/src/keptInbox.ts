/**
 * The kept inbox: what a person shares in talks with Claude, held in transit
 * until AR Create takes it, and the trace of every piece AR Create hands back.
 *
 * Adrian, 2026-12-16: Teajia should be "the content creation machine and
 * preservation of what it is I'm sharing ... visually depicting the cloud
 * chats", and then: "This actually needs to connect to AR Create. AR Create's
 * role is to do this ... so don't build it all here." AR Create keeps and
 * shapes; Teajia shows (docs/agents/AR-CREATE-CONTENT-MACHINE.md). AR Create
 * runs on his Mac, which a cloud thread cannot reach, so a thread leaves his
 * words, a passage of the talk, or a photo or film link here (`keep_this`);
 * AR Create pulls what is waiting (`list_kept`) and marks each taken
 * (`mark_kept_taken`), after which Teajia keeps only the trace: the entry, the
 * AR source id and when it was taken. An untaken entry is never deleted.
 * Pull, never push: Teajia sends nothing anywhere.
 *
 * Private to the person who kept it: every read and write is by their own user id.
 */

export const KEPT_KINDS = ['words', 'chat', 'photo', 'film', 'link'] as const;
export type KeptKind = typeof KEPT_KINDS[number];
export const ABOUT_TYPES = ['tea', 'person', 'space', 'sit', 'place', 'teaware', 'idea'] as const;
export type AboutType = typeof ABOUT_TYPES[number];

export interface KeptAbout { type: AboutType; name: string; id?: string }

export interface KeptInput {
  kind: KeptKind;
  words: string | null;
  mediaUrl: string | null;
  about: KeptAbout[];
  saidWhere: string | null;
  saidAt: string | null;
}

export interface KeptEntry {
  kept_id: string;
  kind: KeptKind;
  words: string | null;
  media_url: string | null;
  about: KeptAbout[];
  said_where: string | null;
  said_at: string | null;
  kept_at: string;
  taken_at: string | null;
  ar_source_id: string | null;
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

const when = (value: unknown) => {
  const raw = text(value, 40);
  return raw && !Number.isNaN(Date.parse(raw)) ? raw : null;
};

/** An AR Create source id or hash: plain, short, no paths. */
export const arRef = (value: unknown) => {
  const raw = text(value, 160);
  return raw && /^[A-Za-z0-9:_.-]{1,160}$/.test(raw) ? raw : null;
};

/** Turn what a caller sent into an entry, or say plainly what is wrong. */
export function readKeptInput(body: Record<string, unknown> | null | undefined):
  { entry: KeptInput } | { error: string; message: string } {
  const kind = (typeof body?.kind === 'string' ? body.kind : 'words') as KeptKind;
  if (!KEPT_KINDS.includes(kind)) return { error: 'invalid_kind', message: `kind is one of ${KEPT_KINDS.join(', ')}.` };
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
  const about: KeptAbout[] = [];
  const rawAbout = Array.isArray(body?.about) ? body.about : [];
  for (const item of rawAbout.slice(0, MAX_ABOUT)) {
    const a = item as Record<string, unknown>;
    const type = (typeof a?.type === 'string' ? a.type : '') as AboutType;
    const name = text(a?.name, 160);
    if (!ABOUT_TYPES.includes(type) || !name) {
      return { error: 'invalid_about', message: `Each about is { type: ${ABOUT_TYPES.join('|')}, name, id? }.` };
    }
    const id = text(a?.id, 160);
    about.push(id ? { type, name, id } : { type, name });
  }
  return { entry: { kind, words, mediaUrl, about, saidWhere: text(body?.said_where, 200), saidAt: when(body?.said_at) } };
}

function toEntry(row: Record<string, unknown>): KeptEntry {
  let about: KeptAbout[] = [];
  try { const parsed = JSON.parse(String(row.about_json ?? '[]')); if (Array.isArray(parsed)) about = parsed; } catch { about = []; }
  return {
    kept_id: String(row.id),
    kind: row.kind as KeptKind,
    words: (row.words as string | null) ?? null,
    media_url: (row.media_url as string | null) ?? null,
    about,
    said_where: (row.said_where as string | null) ?? null,
    said_at: (row.said_at as string | null) ?? null,
    kept_at: String(row.created_at),
    taken_at: (row.taken_at as string | null) ?? null,
    ar_source_id: (row.ar_source_id as string | null) ?? null,
  };
}

export async function keepInInbox(
  db: D1Database,
  owner: { userId: string; accountId?: string | null; tokenId?: string | null },
  entry: KeptInput,
): Promise<KeptEntry> {
  const id = `kept_${crypto.randomUUID()}`;
  await db.prepare(
    `INSERT INTO kept_inbox (id, user_id, account_id, kind, words, media_url, about_json, said_where, said_at, kept_by_token)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).bind(
    id, owner.userId, owner.accountId ?? null, entry.kind, entry.words, entry.mediaUrl,
    JSON.stringify(entry.about), entry.saidWhere, entry.saidAt, owner.tokenId ?? null,
  ).run();
  const row = await db.prepare('SELECT * FROM kept_inbox WHERE id = ?').bind(id).first<Record<string, unknown>>();
  return toEntry(row ?? {});
}

/** Waiting entries oldest first (for AR Create's pickup); otherwise everything, newest first. */
export async function listKept(db: D1Database, userId: string, filter: { waiting?: boolean; limit?: number } = {}): Promise<KeptEntry[]> {
  const limit = Math.min(Math.max(Math.trunc(Number(filter.limit) || 50), 1), 200);
  const waiting = filter.waiting !== false;
  const { results } = await db.prepare(
    waiting
      ? 'SELECT * FROM kept_inbox WHERE user_id = ? AND taken_at IS NULL ORDER BY created_at ASC, rowid ASC LIMIT ?'
      : 'SELECT * FROM kept_inbox WHERE user_id = ? ORDER BY created_at DESC, rowid DESC LIMIT ?',
  ).bind(userId, limit).all<Record<string, unknown>>();
  return (results ?? []).map(toEntry);
}

export async function keptEntry(db: D1Database, userId: string, keptId: string): Promise<KeptEntry | null> {
  const row = await db.prepare('SELECT * FROM kept_inbox WHERE id = ? AND user_id = ?').bind(keptId, userId).first<Record<string, unknown>>();
  return row ? toEntry(row) : null;
}

/**
 * AR Create has it: drop the words and the link, keep the trace. Guarded on
 * the entry still waiting, so two pickups cannot both take it.
 */
export async function markKeptTaken(db: D1Database, userId: string, keptId: string, arSourceId: string, arSourceHash: string | null): Promise<boolean> {
  const result = await db.prepare(
    `UPDATE kept_inbox SET words = NULL, media_url = NULL, taken_at = datetime('now'), ar_source_id = ?, ar_source_hash = ?
      WHERE id = ? AND user_id = ? AND taken_at IS NULL`,
  ).bind(arSourceId, arSourceHash, keptId, userId).run();
  return Number(result.meta?.changes ?? 0) > 0;
}

/** Prepare the source trace so a draft can save it with the receiving record. */
export function insertArHandoff(
  db: D1Database,
  owner: { accountId: string; userId: string },
  piece: { kind: string; id: string },
  source: { id: string; hash: string | null },
): D1PreparedStatement {
  return db.prepare(
    `INSERT INTO ar_handoffs (id, account_id, user_id, teajia_kind, teajia_id, ar_source_id, ar_source_hash)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  ).bind(`arh_${crypto.randomUUID()}`, owner.accountId, owner.userId, piece.kind, piece.id, source.id, source.hash);
}

export async function recordArHandoff(
  ...args: Parameters<typeof insertArHandoff>
): Promise<void> {
  await insertArHandoff(...args).run();
}
