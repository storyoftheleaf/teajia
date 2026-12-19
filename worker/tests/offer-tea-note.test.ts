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

async function call(db: SqliteD1, args: Record<string, unknown>) {
  const response = await worker.fetch(new Request('https://worker.test/mcp', {
    method: 'POST',
    headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'offer_tea_note', arguments: args } }),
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
