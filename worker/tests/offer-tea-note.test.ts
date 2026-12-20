import { afterEach, describe, expect, it, vi } from 'vitest';
import worker from '../src/index';
import { SqliteD1, seedIdentity } from './helpers/sqliteD1';
import { mergePushedJournal } from '../src/tastingJournalPush';

/*
 * offer_tea_note (Adrian, 2026-12-16): a person's words on a tea, handed over
 * by AR Create or any assistant, land in their own journal for it, seen by
 * them alone, and survive a phone pushing an older copy of that journal.
 */

const SHOP = 'acc-note';
const TOKEN = 'tjmcp_offer_note_test';
const databases: SqliteD1[] = [];
afterEach(() => { while (databases.length) databases.pop()!.close(); vi.unstubAllGlobals(); });

class AsyncD1 {
  constructor(readonly inner: SqliteD1) {}
  prepare(sql: string) {
    const inner = this.inner.prepare(sql);
    const statement: any = {
      inner,
      bind: (...values: unknown[]) => { inner.bind(...values); return statement; },
      first: async () => inner.first(),
      all: async () => inner.all(),
      run: async () => inner.run(),
    };
    return statement;
  }
  batch(statements: any[]) { return this.inner.batch(statements.map(s => s.inner)); }
}

const tokenHash = async (token: string) =>
  [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token)))]
    .map(value => value.toString(16).padStart(2, '0')).join('');

async function makeDb() {
  const db = new SqliteD1('migrations');
  databases.push(db);
  seedIdentity(db, { userId: 'adrian', accountId: SHOP, role: 'owner' });
  db.sqlite.prepare(`INSERT INTO mcp_tokens (id,account_id,user_id,user_email,label,token_hash,token_prefix,scopes,creator_tier)
    VALUES ('tok-note',?,?,?,'offer',?,?,?,'account_owner')`)
    .run(SHOP, 'adrian', 'adrian@test.dev', await tokenHash(TOKEN), TOKEN.slice(0, 8), JSON.stringify(['inventory:read']));
  db.sqlite.prepare(`INSERT INTO products (id, account_id, type, product_name, given_name, stock_grams, status, is_public, shown_in_shop)
    VALUES ('tea-1', ?, 'Red', 'Bulang', 'Bulang', 100, 'Active', 1, 1)`).run(SHOP);
  return db;
}

async function call(db: SqliteD1, args: Record<string, unknown>, name = 'offer_tea_note', token = TOKEN) {
  const response = await worker.fetch(new Request('https://worker.test/mcp', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }),
  }), { DB: new AsyncD1(db), APP_URL: 'https://www.teajia.com' } as any, { waitUntil() {}, passThroughOnException() {} } as any);
  const body = await response.json() as any;
  return JSON.parse(body.result?.content?.[0]?.text ?? '{}');
}

const journal = (db: SqliteD1) => db.sqlite.prepare(
  "SELECT id, user_id, product_id, note, tastings FROM customer_tasting_journal WHERE product_id = 'tea-1'",
).get() as { id: string; user_id: string; product_id: string; note: string; tastings: string } | undefined;

describe('offer_tea_note', () => {
  it('previews, then keeps the words as a sitting in the caller\'s own private journal', async () => {
    const db = await makeDb();
    const args = { product_id: 'tea-1', words: 'Stone fruit, then a long quiet sweetness.' };
    const preview = await call(db, args);
    expect(preview.preview).toMatchObject({ action: 'offer_tea_note', product: { id: 'tea-1', name: 'Bulang' }, words: args.words });
    expect(journal(db)).toBeUndefined();

    const done = await call(db, { ...args, confirm: preview.confirmation_token });
    expect(done).toMatchObject({ committed: true, product: { id: 'tea-1' } });
    const row = journal(db)!;
    expect(row.user_id).toBe('adrian@test.dev');
    const sittings = JSON.parse(row.tastings);
    expect(sittings).toHaveLength(1);
    expect(sittings[0]).toMatchObject({ id: done.sitting_id, tasting: { notes: [args.words] }, sourceType: 'product' });
    expect(sittings[0].reason).toBeUndefined();
    expect(db.sqlite.prepare('SELECT COUNT(*) AS n FROM member_tasting_shares').get()).toEqual({ n: 0 });
  });

  it('adds a later sitting with its reason, and a phone pushing an older copy keeps it', async () => {
    const db = await makeDb();
    const first = { product_id: 'tea-1', words: 'First words.' };
    await call(db, { ...first, confirm: (await call(db, first)).confirmation_token });
    const before = journal(db)!;
    const second = { product_id: 'tea-1', words: 'Second words.' };
    const done = await call(db, { ...second, confirm: (await call(db, second)).confirmation_token });
    const after = journal(db)!;
    const sittings = JSON.parse(after.tastings);
    expect(sittings.map((s: any) => s.tasting.notes[0])).toEqual(['First words.', 'Second words.']);
    expect(sittings[1].reason).toBeTruthy();

    const merged = mergePushedJournal({ note: after.note, tastings: after.tastings }, { note: before.note, tastings: before.tastings });
    expect(JSON.parse(merged.tastings).map((s: any) => s.id)).toContain(done.sitting_id);
  });

  it('refuses changed words at confirm, empty words, and a tea that is not in the shop', async () => {
    const db = await makeDb();
    const preview = await call(db, { product_id: 'tea-1', words: 'One thing.' });
    expect(await call(db, { product_id: 'tea-1', words: 'Another thing.', confirm: preview.confirmation_token })).toMatchObject({ error: expect.any(String) });
    expect(await call(db, { product_id: 'tea-1', words: '  ' })).toMatchObject({ error: 'words_required' });
    expect(await call(db, { product_id: 'nope', words: 'x' })).toMatchObject({ error: 'product_not_found' });
    expect(journal(db)).toBeUndefined();
  });

  it('remembers which AR Create source the words came from', async () => {
    const db = await makeDb();
    const args = { product_id: 'tea-1', words: 'Said at the table.', ar_source_id: 'src_9', ar_source_hash: 'h9' };
    const done = await call(db, { ...args, confirm: (await call(db, args)).confirmation_token });
    expect(db.sqlite.prepare('SELECT teajia_kind, teajia_id, ar_source_id, ar_source_hash FROM ar_handoffs').get())
      .toEqual({ teajia_kind: 'tea_note', teajia_id: done.sitting_id, ar_source_id: 'src_9', ar_source_hash: 'h9' });
  });
});

describe('offer_tasting_excerpt', () => {
  const words = 'Ginseng comes first.\n\nThe finish is smooth.';
  const save = async (db: SqliteD1, text: string) => {
    const args = { product_id: 'tea-1', words: text };
    return call(db, { ...args, confirm: (await call(db, args)).confirmation_token });
  };
  const candidates = (db: SqliteD1) => db.sqlite.prepare('SELECT source_text, author_user_id, attribution_name FROM tasting_note_candidates').all();
  const profile = (db: SqliteD1, user: string, id: string, published: number) => db.sqlite.prepare(
    "INSERT INTO contributors (id, account_id, user_id, display_name, is_published, links) VALUES (?,?,?,'Tea Author',?,'[]')",
  ).run(id, SHOP, user, published);

  it('takes an exact later sitting from the author through review to a signed listing quote', async () => {
    const db = await makeDb();
    db.sqlite.prepare('UPDATE mcp_tokens SET scopes = ?').run(JSON.stringify(['inventory:read', 'catalog:write']));
    profile(db, 'adrian', 'tea-author', 1);
    const first = await save(db, 'This earlier note stays private.');
    const later = await save(db, words);
    expect(later.journal_entry_id).toBe(first.journal_entry_id);
    const offer = { journal_entry_id: later.journal_entry_id, note_key: later.sitting_id, excerpt: words };
    const preview = await call(db, offer, 'offer_tasting_excerpt');
    expect(preview.preview).toMatchObject({ product_id: 'tea-1', byline: 'Tea Author', author_profile: '/people/tea-author', excerpt: words });
    expect(candidates(db)).toEqual([]);

    const committed = await call(db, { ...offer, confirm: preview.confirmation_token }, 'offer_tasting_excerpt');
    expect(committed).toMatchObject({ committed: true, offer: { productId: 'tea-1', sourceText: words, attributionName: 'Tea Author' } });
    expect(candidates(db)).toEqual([{ source_text: words, author_user_id: 'adrian', attribution_name: 'Tea Author' }]);
    const publicListing = async () => {
      const res = await worker.fetch(new Request('https://worker.test/api/products/tea-1/impressions'),
        { DB: new AsyncD1(db) } as never, { waitUntil() {} } as never);
      return res.json();
    };
    expect(await publicListing()).toEqual([]);
    const approve = { excerpt_id: committed.offer.id };
    const ap = await call(db, approve, 'approve_tasting_excerpt');
    const review = await call(db, { ...approve, confirm: ap.confirmation_token }, 'approve_tasting_excerpt');
    expect(review).toMatchObject({ committed: true });
    expect(await publicListing()).toEqual([]);
    const place = { impression_id: review.id, show_on_listing: true };
    const pp = await call(db, place, 'set_tasting_excerpt_placement');
    const placement = await call(db, { ...place, confirm: pp.confirmation_token }, 'set_tasting_excerpt_placement');
    expect(placement).toMatchObject({ committed: true });
    expect(await publicListing()).toEqual([
      expect.objectContaining({ text: words, attributionName: 'Tea Author', attributionSlug: 'tea-author' }),
    ]);
  });

  it('refuses other authors, invented or shortened words, and a profile that no longer permits a public byline', async () => {
    const db = await makeDb();
    const saved = await save(db, words);
    const args = { journal_entry_id: saved.journal_entry_id, note_key: saved.sitting_id, excerpt: words };
    expect(await call(db, args, 'offer_tasting_excerpt')).toMatchObject({ error: 'published_author_profile_required' });
    profile(db, 'adrian', 'tea-author', 1);
    expect(await call(db, { ...args, excerpt: 'Ginseng comes first.' }, 'offer_tasting_excerpt'))
      .toMatchObject({ error: 'saved_words_do_not_match' });
    expect(await call(db, { ...args, excerpt: 'Something else.' }, 'offer_tasting_excerpt'))
      .toMatchObject({ error: 'saved_words_do_not_match' });

    const otherToken = 'tjmcp_offer_other';
    seedIdentity(db, { userId: 'other', accountId: SHOP, role: 'staff', bundles: ['catalog'] });
    db.sqlite.prepare(`INSERT INTO mcp_tokens (id,account_id,user_id,user_email,label,token_hash,token_prefix,scopes,creator_tier)
      VALUES ('tok-other',?,?,?,'offer',?,?,?,'operator')`)
      .run(SHOP, 'other', 'other@test.dev', await tokenHash(otherToken), otherToken.slice(0, 8), JSON.stringify(['inventory:read']));
    expect(await call(db, args, 'offer_tasting_excerpt', otherToken)).toMatchObject({ error: 'journal_entry_not_found' });

    const preview = await call(db, args, 'offer_tasting_excerpt');
    expect(await call(db, { ...args, confirm: preview.confirmation_token }, 'offer_tasting_excerpt', otherToken))
      .toMatchObject({ error: 'invalid_or_expired_confirmation_token' });
    expect(await call(db, { ...args, excerpt: 'Something else.', confirm: preview.confirmation_token }, 'offer_tasting_excerpt'))
      .toMatchObject({ error: 'invalid_or_expired_confirmation_token' });
    const second = await call(db, args, 'offer_tasting_excerpt');
    db.exec("UPDATE contributors SET is_published = 0 WHERE id = 'tea-author'");
    expect(await call(db, { ...args, confirm: second.confirmation_token }, 'offer_tasting_excerpt'))
      .toMatchObject({ error: expect.any(String) });
    expect(candidates(db)).toEqual([]);
  });
});
