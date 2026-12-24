/**
 * What a buyer found in a tea, in their own words, written on their invoice's
 * own link after the parcel was sent (Adrian, 2026-12-24). It is for the shop
 * alone: the link shows it back to whoever holds it, the shop reads it with
 * the invoice (sendRecords.ts) and in Needs you, and nothing publishes it.
 */
import type { MyNeedsYou } from '../../src/lib/myNeedsYouTypes';
import { orderTeaKey } from '../../shared/orderAgain';
import { loadPayLinkTeaLines } from './publicLinkTea';
import { shopOwners } from './shopOwners';

type Db = { DB: D1Database };

export const BUYER_WORDS_MAX = 1000;

/** The words on one invoice, by the tea's key (orderTeaKey). */
export async function readBuyerWords(env: Db, invoiceId: string): Promise<Record<string, string>> {
  const { results } = await env.DB.prepare('SELECT tea, words FROM buyer_words WHERE invoice_id = ?')
    .bind(invoiceId).all<{ tea: string; words: string }>();
  return Object.fromEntries((results ?? []).map(row => [row.tea, row.words]));
}

type Saved = { ok: true } | { ok: false; status: 400 | 404 | 409; error: string };

/** Keeps the buyer's words about one tea; empty words take them back. The caller has said this person holds the link. */
export async function saveBuyerWords(env: Db, accountId: string, invoiceId: string, tea: unknown, said: unknown): Promise<Saved> {
  if (typeof tea !== 'string' || typeof said !== 'string') return { ok: false, status: 400, error: 'Say which tea, and what you found.' };
  const words = said.trim();
  if (words.length > BUYER_WORDS_MAX) return { ok: false, status: 400, error: `Keep it under ${BUYER_WORDS_MAX} letters.` };
  const invoice = await env.DB.prepare(
    `SELECT status, fulfilled_at FROM invoices WHERE id = ? AND account_id = ? AND deleted_at IS NULL`,
  ).bind(invoiceId, accountId).first<{ status: string | null; fulfilled_at: string | null }>();
  if (!invoice) return { ok: false, status: 404, error: 'Order not found' };
  if (invoice.status === 'Void' || !invoice.fulfilled_at) return { ok: false, status: 409, error: 'This order has not been sent yet.' };
  const lines = await loadPayLinkTeaLines(env, invoiceId, accountId);
  if (!lines.some(line => orderTeaKey(line) === tea)) return { ok: false, status: 404, error: 'That tea is not on this invoice.' };
  if (!words) {
    await env.DB.prepare('DELETE FROM buyer_words WHERE invoice_id = ? AND tea = ?').bind(invoiceId, tea).run();
    return { ok: true };
  }
  await env.DB.prepare(
    `INSERT INTO buyer_words (invoice_id, tea, account_id, words, said_at) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(invoice_id, tea) DO UPDATE SET words = excluded.words, said_at = excluded.said_at, seen_at = NULL
      WHERE buyer_words.words <> excluded.words`,
  ).bind(invoiceId, tea, accountId, words, new Date().toISOString()).run();
  return { ok: true };
}

/** Invoices with words their shop's owner has not looked at yet, for Needs you. */
export async function readMyBuyerWords(db: D1Database, userId: string): Promise<MyNeedsYou['buyer_words']> {
  const { results } = await db.prepare(
    `SELECT w.invoice_id, i.invoice_number, NULLIF(TRIM(i.customer_name), '') AS name, count(*) AS count, min(w.said_at) AS since
       FROM buyer_words w ${shopOwners('w.account_id')}
       JOIN invoices i ON i.id = w.invoice_id AND i.deleted_at IS NULL
      WHERE w.seen_at IS NULL AND m.user_id = ?
      GROUP BY w.invoice_id
      ORDER BY min(w.said_at)
      LIMIT 6`,
  ).bind(userId).all<MyNeedsYou['buyer_words'][number]>();
  return (results ?? []).map(row => ({ ...row, count: Number(row.count) }));
}

/** The owner looked: this invoice's words leave Needs you until the buyer writes again. */
export async function markBuyerWordsSeen(db: D1Database, userId: string, invoiceId: string, now: Date): Promise<void> {
  await db.prepare(
    `UPDATE buyer_words SET seen_at = ? WHERE invoice_id = ? AND seen_at IS NULL
        AND EXISTS (SELECT 1 FROM buyer_words w ${shopOwners('w.account_id')} WHERE w.invoice_id = buyer_words.invoice_id AND m.user_id = ?)`,
  ).bind(now.toISOString(), invoiceId, userId).run();
}
