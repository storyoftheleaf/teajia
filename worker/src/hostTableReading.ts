// The piece a host asks guests to read before coming, chosen on the table's
// own page (Adrian, 2026-12-15: it could only be set in Manage). The invitation
// already shows a session's reading; this lets a host outside a shop set one.
import { publishedArticleFor, type SessionReading } from './eventDomain';
import type { OwnHostedTable } from './hostTableGuests';

export type HostTableReading = {
  reading: SessionReading | null;
  /** What can be chosen: published pieces, newest first. */
  pieces: { id: string; title: string }[];
};

export async function readHostTableReading(db: D1Database, table: OwnHostedTable): Promise<HostTableReading> {
  const [row, pieces] = await Promise.all([
    db.prepare(`SELECT reading_article_id FROM events WHERE id = ? AND account_id = ?`)
      .bind(table.id, table.account_id).first<{ reading_article_id: string | null }>(),
    db.prepare(`SELECT id, title FROM articles WHERE status = 'published' ORDER BY published_at DESC LIMIT 40`)
      .all<{ id: string; title: string }>(),
  ]);
  return {
    reading: row?.reading_article_id ? await publishedArticleFor(db, row.reading_article_id) : null,
    pieces: pieces.results ?? [],
  };
}

/** False when the piece asked for is not a published one; null takes the reading off. */
export async function setHostTableReading(db: D1Database, table: OwnHostedTable, articleId: string | null): Promise<boolean> {
  const article = articleId === null ? null : await publishedArticleFor(db, articleId);
  if (articleId !== null && !article) return false;
  await db.prepare(`UPDATE events SET reading_article_id = ?, updated_at = datetime('now') WHERE id = ? AND account_id = ?`)
    .bind(article?.id ?? null, table.id, table.account_id).run();
  return true;
}
