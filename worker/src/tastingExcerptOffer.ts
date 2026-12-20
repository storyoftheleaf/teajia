import { candidateToApi, journalContainsExcerpt, journalHasExactNote } from './tastingNoteCuration';
import { CONTRIBUTOR_EFFECTIVELY_PUBLISHED_SQL } from './sessionHost';

export const TASTING_LOT_IS_PUBLIC = `
  p.is_public = 1 AND p.shown_in_shop = 1 AND p.status IN ('Active', 'Sold Out')
  AND a.status = 'active' AND a.public_enabled = 1
`;

type Author = { userId: string; email: string };
type Selection = { journalId: string; noteKey: string; excerpt: string };
type AuthorPage = { id: string; display_name: string };
type LinkedOffer = Selection & { authorPage: AuthorPage; accountId: string; productId: string };

function loadAuthorJournal(db: D1Database, user: Author, journalId: string) {
  // The saved product ID identifies the exact lot and its shop. Guests may
  // taste a public lot while their journal is scoped to another account.
  return db.prepare(`
    SELECT j.id, p.account_id, j.product_id, j.note, j.tasting, j.personal_note, j.tastings
    FROM customer_tasting_journal j
    JOIN products p ON p.id = j.product_id
    JOIN accounts a ON a.id = p.account_id
    WHERE j.id = ? AND j.user_id = ? AND COALESCE(j.archived, 0) = 0
      AND (j.account_id = p.account_id OR (${TASTING_LOT_IS_PUBLIC}))
  `).bind(journalId, user.email).first<Record<string, any>>();
}

function authorPage(db: D1Database, userId: string) {
  return db.prepare(`SELECT c.id, c.display_name FROM contributors c
    WHERE c.user_id = ? AND length(trim(c.display_name)) > 0 AND ${CONTRIBUTOR_EFFECTIVELY_PUBLISHED_SQL}
    ORDER BY c.id LIMIT 1`).bind(userId).first<AuthorPage>();
}

/** MCP offers the exact saved note under its author's public profile name. */
export async function previewLinkedTastingExcerpt(db: D1Database, user: Author, accountId: string, selection: Selection) {
  const journal = await loadAuthorJournal(db, user, selection.journalId);
  if (!journal || journal.account_id !== accountId) return { error: 'journal_entry_not_found' } as const;
  if (!journalHasExactNote(journal, selection.noteKey, selection.excerpt)) return { error: 'saved_words_do_not_match' } as const;
  const page = await authorPage(db, user.userId);
  if (!page) return { error: 'published_author_profile_required' } as const;
  return { ...selection, authorPage: page, accountId, productId: String(journal.product_id) };
}

/** One author-owned offer path for the website and the signed-in MCP. */
export async function submitTastingExcerptOffer(
  db: D1Database, user: Author, input: Selection & { byline: string }, linked?: LinkedOffer,
) {
  const journal = await loadAuthorJournal(db, user, input.journalId);
  if (!journal || (linked && (journal.account_id !== linked.accountId || journal.product_id !== linked.productId))) {
    return { status: 404, body: { error: 'Exact-lot journal entry not found' } };
  }
  const matches = linked ? journalHasExactNote : journalContainsExcerpt;
  if (!matches(journal, input.noteKey, input.excerpt)) return { status: 422, body: { error: 'Select an excerpt from the saved note' } };

  const now = new Date().toISOString();
  await db.prepare(`
    INSERT INTO tasting_note_candidates
      (id, account_id, journal_entry_id, note_key, product_id, author_user_id,
       source_text, status, attribution_name, offered_at, created_at, updated_at)
    SELECT ?, p.account_id, j.id, ?, j.product_id, ?, ?, 'starred', ?, ?, ?, ?
    FROM customer_tasting_journal j
    JOIN products p ON p.id = j.product_id
    JOIN accounts a ON a.id = p.account_id
    WHERE j.id = ? AND j.user_id = ? AND p.account_id = ? AND j.product_id = ?
      AND COALESCE(j.archived, 0) = 0
      AND (j.account_id = p.account_id OR (${TASTING_LOT_IS_PUBLIC}))
      AND j.note IS ? AND j.tasting IS ? AND j.personal_note IS ? AND j.tastings IS ?
      AND (? IS NULL OR EXISTS (
        SELECT 1 FROM contributors c WHERE c.id = ? AND c.user_id = ? AND c.display_name = ?
        AND ${CONTRIBUTOR_EFFECTIVELY_PUBLISHED_SQL}
      ))
    ON CONFLICT(author_user_id, journal_entry_id, note_key) DO UPDATE SET
      product_id = excluded.product_id, account_id = excluded.account_id,
      source_text = excluded.source_text, source_tasting = NULL, status = 'starred',
      edited_text = NULL, attribution_name = excluded.attribution_name, attribution_detail = NULL,
      offered_at = excluded.offered_at, updated_at = excluded.updated_at,
      promoted_at = NULL, promoted_by = NULL, dismissed_at = NULL, dismissed_by = NULL
    WHERE tasting_note_candidates.offered_at IS NULL
  `).bind(crypto.randomUUID(), input.noteKey, user.userId, input.excerpt, input.byline, now, now, now,
    journal.id, user.email, journal.account_id, journal.product_id,
    journal.note, journal.tasting, journal.personal_note, journal.tastings,
    linked?.authorPage.id ?? null, linked?.authorPage.id ?? null, user.userId, input.byline).run();

  const offer = await db.prepare(`
    SELECT * FROM tasting_note_candidates
    WHERE account_id = ? AND product_id = ? AND journal_entry_id = ? AND note_key = ?
      AND author_user_id = ? AND offered_at IS NOT NULL
  `).bind(journal.account_id, journal.product_id, journal.id, input.noteKey, user.userId).first<Record<string, any>>();
  if (!offer || offer.source_text !== input.excerpt || offer.attribution_name !== input.byline) {
    return { status: 409, body: { error: 'The note changed or already has an offer. Withdraw an existing offer before replacing it.' } };
  }
  return { status: 200, body: candidateToApi(offer) };
}
