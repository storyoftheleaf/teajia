import { ID_LIST } from './idList';
import { hasWisdomEntry, publishWithoutEntryRefusal } from './wisdomEntryPrompt';

// List in Shop waits for a tea's About this tea (its Tea Wisdom entry), but the
// writing starts in one tap (Adrian, 2026-12-16: "it needs to be easy to
// activate and write it out rather than waiting forever"). "Write it now" on
// the Stock page leaves a request; the writing agents read the open ones, write
// and ship the entry, and list the tea when he asked them to. "List anyway"
// (without_entry) is his own way through. Teaware has no entry.

type Env = { DB: D1Database };

export interface WisdomEntryRequest {
  product_id: string;
  requested_at: string;
  list_when_ready: boolean;
}

/** The answer the site's listing buttons get for a tea with no entry. */
export async function listingNeedsEntryRefusal(
  env: Env, accountId: string, productId: string,
  patch: { isPublic?: boolean; shownInShop?: boolean; status?: unknown }, withoutEntry: boolean,
): Promise<{ error: string; code: string; details: { requested: boolean } } | null> {
  const activating = patch.status === 'Active' || patch.status === 'Sold Out';
  if (withoutEntry || (patch.isPublic !== true && patch.shownInShop !== true && !activating) || hasWisdomEntry(productId)) return null;
  const product = await env.DB.prepare('SELECT type, status, is_public, shown_in_shop FROM products WHERE id = ? AND account_id = ?')
    .bind(productId, accountId).first<{ type: string | null; status: string; is_public: number; shown_in_shop: number }>();
  if (!product || publishWithoutEntryRefusal(productId, product.type, true, false) === null) return null;
  // Only the step that puts it in front of buyers asks: a switch already on is not a new listing.
  const isPublic = patch.isPublic ?? !!product.is_public;
  const shown = patch.shownInShop ?? !!product.shown_in_shop;
  const live = (status: string, pub: boolean, inShop: boolean) => (status === 'Active' || status === 'Sold Out') && pub && inShop;
  const turningOn = !live(product.status, !!product.is_public, !!product.shown_in_shop)
    && live(activating ? String(patch.status) : product.status, isPublic, shown);
  if (!turningOn) return null;
  const requested = !!(await openRequest(env, accountId, productId));
  return {
    code: 'no_wisdom_entry',
    error: requested
      ? 'About this tea is being written. It goes on the shop once it is ready, or list it anyway.'
      : 'About this tea is not written yet. Write it now, or list it anyway.',
    details: { requested },
  };
}

export async function openRequest(env: Env, accountId: string, productId: string): Promise<WisdomEntryRequest | null> {
  const row = await env.DB.prepare(`SELECT product_id, requested_at, list_when_ready FROM wisdom_entry_requests
    WHERE account_id = ? AND product_id = ? AND done_at IS NULL`).bind(accountId, productId)
    .first<{ product_id: string; requested_at: string; list_when_ready: number }>();
  return row ? { ...row, list_when_ready: !!row.list_when_ready } : null;
}

/** Ask for the tea's About this tea to be written; asking again keeps one request. */
export async function requestWisdomEntry(env: Env, accountId: string, productId: string, by: string | null, listWhenReady: boolean): Promise<WisdomEntryRequest> {
  await env.DB.prepare(`INSERT INTO wisdom_entry_requests (account_id, product_id, requested_by, list_when_ready)
    VALUES (?, ?, ?, ?)
    ON CONFLICT(account_id, product_id) DO UPDATE SET requested_by = excluded.requested_by,
      list_when_ready = excluded.list_when_ready, rewrite = 0, requested_at = datetime('now'), done_at = NULL`)
    .bind(accountId, productId, by, listWhenReady ? 1 : 0).run();
  return (await openRequest(env, accountId, productId))!;
}

/** "Rewrite" on a tea in Stock (Adrian, 2026-12-22): onto the same writing list,
 *  without changing whether the tea is on the shop. A tea with no About this tea
 *  yet is a first writing, and keeps a listing already asked for with it. */
export async function requestRewrite(env: Env, accountId: string, productId: string, by: string | null): Promise<WisdomEntryRequest> {
  const written = hasWisdomEntry(productId);
  const open = written ? null : await openRequest(env, accountId, productId);
  await requestWisdomEntry(env, accountId, productId, by, open?.list_when_ready ?? false);
  if (written) await env.DB.prepare('UPDATE wisdom_entry_requests SET rewrite = 1 WHERE account_id = ? AND product_id = ?').bind(accountId, productId).run();
  return (await openRequest(env, accountId, productId))!;
}

/** Take teas off the writing list: he changed his mind, or their rewrites are live. */
export async function closeWisdomEntryRequests(env: Env, accountId: string, productIds: readonly string[]): Promise<void> {
  if (!productIds.length) return;
  await env.DB.prepare(`UPDATE wisdom_entry_requests SET done_at = datetime('now')
    WHERE account_id = ? AND done_at IS NULL AND product_id IN ${ID_LIST}`)
    .bind(accountId, JSON.stringify(productIds)).run();
}

/** The open requests: those still to write, and those written and waiting to be listed. */
export async function readWisdomEntryRequests(env: Env, accountId: string) {
  const { results } = await env.DB.prepare(`SELECT r.product_id, r.requested_at, r.list_when_ready, r.rewrite,
      p.given_name, p.product_name, p.chinese_name, p.type, p.status, p.is_public, p.shown_in_shop
      FROM wisdom_entry_requests r JOIN products p ON p.id = r.product_id AND p.account_id = r.account_id
     WHERE r.account_id = ? AND r.done_at IS NULL ORDER BY r.requested_at`).bind(accountId)
    .all<Record<string, any>>();
  const rows = results.map(row => ({
    product_id: row.product_id as string,
    name: (row.given_name || row.product_name || 'Unnamed tea') as string,
    chinese_name: row.chinese_name ?? null,
    type: row.type ?? null,
    requested_at: row.requested_at as string,
    list_when_ready: !!row.list_when_ready,
    rewrite: !!row.rewrite,
    on_the_shop: row.status === 'Active' && !!row.is_public && !!row.shown_in_shop,
    entry_written: hasWisdomEntry(row.product_id),
  }));
  // A first writing is finished once its entry is written and, when he asked, the tea is on the
  // shop. A rewrite already has an entry, so it stays until it is taken off the list.
  return {
    to_write: rows.filter(row => !row.entry_written || row.rewrite),
    ready_to_list: rows.filter(row => row.entry_written && !row.rewrite && row.list_when_ready && !row.on_the_shop),
  };
}
