// The recap of a hosted table, written on the table's own page by its host
// (Adrian, 2026-12-15: a host outside a shop had no editor; the only one sat in
// Manage). One piece of writing does two jobs the shop's editor already does in
// two steps: the guests who came read it on their after-sit page, and, when the
// host publishes it, it is the table's public recap. Who may see a published
// recap is not decided here: publicSitConnections.ts `publishedSitRecap` and
// the Tea Table's own rule (teaTable.ts) still decide that.
import type { OwnHostedTable } from './hostTableGuests';
import { publishedSitRecap, RECAP_NOT_HIDDEN } from './publicSitConnections';

export const RECAP_WORDS_MAX = 12000;

export type HostTableRecap = {
  words: string;
  published: boolean;
  /** Published and open to anyone at its own address (publishedSitRecap): only then is there a recap page to link to. */
  shown: boolean;
  /** Publishing would give the recap a page: false for a table that goes by its link, which then offers Save alone. */
  has_page: boolean;
  /** The table is finished (who came is saved), so a recap can be written. */
  finished: boolean;
  slug: string;
};

const FINISHED = ['completed', 'archived'];

export async function readHostTableRecap(db: D1Database, table: OwnHostedTable): Promise<HostTableRecap> {
  const row = await db.prepare(
    `SELECT e.recap_status, e.lifecycle_status, ps.session_notes AS words,
            CASE WHEN ${publishedSitRecap} THEN 1 ELSE 0 END AS shown,
            CASE WHEN e.public_visibility = 'public' AND a.status = 'active' AND a.public_enabled = 1
                  AND ${RECAP_NOT_HIDDEN} THEN 1 ELSE 0 END AS has_page
       FROM events e
       JOIN accounts a ON a.id = e.account_id
       LEFT JOIN event_post_session ps ON ps.event_id = e.id AND ps.account_id = e.account_id
      WHERE e.id = ? AND e.account_id = ?`,
  ).bind(table.id, table.account_id).first<{ recap_status: string | null; lifecycle_status: string | null; words: string | null; shown: number | null; has_page: number | null }>();
  return {
    words: row?.words ?? '',
    published: row?.recap_status === 'published',
    shown: Number(row?.shown) === 1,
    has_page: Number(row?.has_page) === 1,
    finished: FINISHED.includes(row?.lifecycle_status ?? ''),
    slug: table.slug,
  };
}

export type RecapRefusal = { refused: { status: number; error: string; code: string } };

export function readRecapChange(body: unknown): { words: string; publish: boolean } | RecapRefusal {
  const value = body as { words?: unknown; publish?: unknown } | null;
  const words = typeof value?.words === 'string' ? value.words.trim() : '';
  if (!words) return { refused: { status: 400, error: 'Write a few words first.', code: 'hosted_table_recap_words' } };
  if (words.length > RECAP_WORDS_MAX) return { refused: { status: 400, error: 'Keep the recap under 12,000 characters.', code: 'hosted_table_recap_words' } };
  return { words, publish: value?.publish === true };
}

/**
 * Save the host's words, and publish or take back the recap. Refused until the
 * table is finished, as the shop's editor refuses. The words reach the guests
 * who came at once (event_attendee_recaps is what their after-sit page reads).
 */
export async function saveHostTableRecap(
  db: D1Database, table: OwnHostedTable, change: { words: string; publish: boolean },
): Promise<HostTableRecap | RecapRefusal> {
  const scope = [table.id, table.account_id];
  const status = change.publish ? 'published' : 'draft';
  const results = await db.batch([
    db.prepare(
      `INSERT INTO event_post_session (id, account_id, event_id, session_notes)
       SELECT ?, e.account_id, e.id, ? FROM events e
        WHERE e.id = ? AND e.account_id = ? AND e.lifecycle_status IN ('completed', 'archived')
       ON CONFLICT(event_id) DO UPDATE SET session_notes = excluded.session_notes
        WHERE event_post_session.account_id = excluded.account_id`,
    ).bind(crypto.randomUUID(), change.words, ...scope),
    db.prepare(
      `INSERT INTO event_attendee_recaps (event_id, account_id, session_notes)
       SELECT e.id, e.account_id, ? FROM events e
        WHERE e.id = ? AND e.account_id = ? AND e.lifecycle_status IN ('completed', 'archived')
       ON CONFLICT(event_id) DO UPDATE SET session_notes = excluded.session_notes
        WHERE event_attendee_recaps.account_id = excluded.account_id`,
    ).bind(change.words, ...scope),
    db.prepare(
      `UPDATE events SET recap_status = ?, updated_at = datetime('now')
        WHERE id = ? AND account_id = ? AND lifecycle_status IN ('completed', 'archived')`,
    ).bind(status, ...scope),
  ]);
  if (!results[0].meta?.changes) {
    return { refused: { status: 409, error: 'Save who came first. The recap opens once the table is finished.', code: 'hosted_table_recap_early' } };
  }
  return readHostTableRecap(db, table);
}
