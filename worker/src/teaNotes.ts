import { ID_LIST } from './idList';
import { recordingAudioUrl } from './privateRecordingMedia';
import { marksOn, parseMarks } from '../../src/lib/wordMarks';

// The notes someone leaves on a tea, by voice or typed, and whether their words
// have gone into the tea's writing yet (Adrian, 2026-12-22: "How does it know
// that I left a note and it needs to be integrated?"). A note waits until it is
// marked used; changing its words makes it wait again. A practical request ("give
// me the numbers") is not words about the tea, so it never waits. A note is its writer's
// alone, so every read here is for one person.
//
// A tea in Stock keeps its notes under tea_key = the product's id; a sample
// keeps them under its Curate record, and they follow it into Stock through
// that record's draft_product_id.

type Env = { DB: D1Database };

/** The notes that count as his words on a tea: spoken or typed, not a tasting's copy or a supplier's line. */
export const HIS_WORDS = "n.source_type IN ('voice', 'manual') AND COALESCE(n.deleted, 0) = 0";

/** A note's tea: its Curate record as e, and the tea in Stock as p. */
export const NOTE_TEA = `LEFT JOIN tea_compass_entries e ON e.id = n.compass_entry_id AND e.account_id = n.account_id AND e.deleted_at IS NULL
    LEFT JOIN products p ON p.account_id = n.account_id AND p.id = COALESCE(e.draft_product_id, n.tea_key)`;

export interface WaitingNote { note_id: string; words: string; how: 'voice' | 'typed'; left_at: string; audio_url: string | null; highlighted: string[] }
export interface TeaWithNotes {
  /** The tea in Stock, or null while it is only a sample. */
  product_id: string | null;
  curate_tea_id: string | null;
  name: string;
  notes: WaitingNote[];
}

/** Every tea with a note not used yet, newest note first. */
export async function readWaitingTeaNotes(env: Env, accountId: string, userId: string): Promise<TeaWithNotes[]> {
  const { results } = await env.DB.prepare(`SELECT n.id, n.text, n.source_type, n.created_at,
      p.id AS product_id, e.id AS entry_id, h.marks,
      COALESCE(NULLIF(p.given_name, ''), NULLIF(p.product_name, ''), NULLIF(e.name, ''), NULLIF(e.chinese_name, ''), 'Unnamed tea') AS name
    FROM notes n ${NOTE_TEA}
    LEFT JOIN word_highlights h ON h.account_id = n.account_id AND h.user_id = n.author_id AND h.piece_id = 'note:' || n.id
    WHERE n.account_id = ? AND n.author_id = ? AND n.used_at IS NULL AND COALESCE(n.practical, 0) = 0 AND ${HIS_WORDS}
      AND (e.id IS NOT NULL OR p.id IS NOT NULL)
    ORDER BY n.created_at DESC`).bind(accountId, userId)
    .all<{ id: string; text: string; source_type: string; created_at: string; product_id: string | null; entry_id: string | null; name: string; marks: string | null }>();
  const teas = new Map<string, TeaWithNotes>();
  for (const row of results) {
    const key = row.product_id ?? `curate:${row.entry_id}`;
    const tea = teas.get(key) ?? { product_id: row.product_id, curate_tea_id: row.entry_id, name: row.name, notes: [] };
    tea.curate_tea_id ??= row.entry_id;
    tea.notes.push({
      note_id: row.id, words: row.text, how: row.source_type === 'voice' ? 'voice' : 'typed', left_at: row.created_at,
      audio_url: row.id.startsWith('recording-') ? recordingAudioUrl(row.id.slice('recording-'.length)) : null,
      highlighted: marksOn(row.text, parseMarks(row.marks)).map(mark => mark.quote),
    });
    teas.set(key, tea);
  }
  return [...teas.values()];
}

/** Mark the writer's own notes used, or waiting again. Answers with the ones that changed. */
export async function setNotesUsed(env: Env, accountId: string, userId: string, noteIds: readonly string[], used: boolean): Promise<string[]> {
  if (!noteIds.length) return [];
  const { results } = await env.DB.prepare(`UPDATE notes AS n SET used_at = ${used ? "strftime('%Y-%m-%dT%H:%M:%fZ', 'now')" : 'NULL'}
    WHERE n.account_id = ? AND n.author_id = ? AND ${HIS_WORDS} AND n.used_at IS ${used ? '' : 'NOT '}NULL
      AND n.id IN ${ID_LIST} RETURNING id`)
    .bind(accountId, userId, JSON.stringify(noteIds)).all<{ id: string }>();
  return results.map(row => row.id);
}

/** A finished recording becomes a private note on a tea in Stock. The note's id
 *  comes from the recording, so a retry lands on the same note. */
export async function keepRecordingOnProduct(env: Env, scope: { accountId: string; userId: string; name: string }, recordingId: string, words: string, productId: string) {
  const product = await env.DB.prepare('SELECT id FROM products WHERE id = ? AND account_id = ?').bind(productId, scope.accountId).first();
  if (!product) return { error: 'missing' as const };
  await env.DB.prepare(`INSERT INTO notes (id, account_id, tea_key, compass_entry_id, text, source_type, author_id, author_name, visibility, created_at)
    VALUES (?, ?, ?, (SELECT id FROM tea_compass_entries WHERE account_id = ? AND user_id = ? AND draft_product_id = ? AND deleted_at IS NULL AND archived_at IS NULL AND merged_into_id IS NULL ORDER BY updated_at DESC LIMIT 1),
      ?, 'voice', ?, ?, 'private', ?) ON CONFLICT(id) DO NOTHING`)
    .bind(`recording-${recordingId}`, scope.accountId, productId, scope.accountId, scope.userId, productId, words, scope.userId, scope.name, new Date().toISOString()).run();
  const note = await env.DB.prepare('SELECT * FROM notes WHERE id = ? AND account_id = ? AND author_id = ?')
    .bind(`recording-${recordingId}`, scope.accountId, scope.userId).first<Record<string, unknown>>();
  return note?.tea_key === productId ? { note } : { error: 'elsewhere' as const };
}
