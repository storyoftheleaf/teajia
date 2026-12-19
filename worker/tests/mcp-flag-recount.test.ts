import { afterEach, describe, expect, it } from 'vitest';
import worker from '../src/index';
import { SqliteD1, seedIdentity } from './helpers/sqliteD1';

/*
 * Adrian, 2026-12-17: published teas whose stock is a purchase weight or a
 * made-up number stay live but read "needs a count" until he weighs them.
 * flag_recount sets the tea's recheck_stock mark through the real /mcp route.
 */

const SHOP = 'acc-recheck';
const OTHER = 'acc-elsewhere';
const TOKEN = 'tjmcp_flag_recount_test';
const databases: SqliteD1[] = [];
afterEach(() => { while (databases.length) databases.pop()!.close(); });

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

async function makeDb(scopes = ['inventory:read', 'stock:write']) {
  const db = new SqliteD1();
  databases.push(db);
  seedIdentity(db, { userId: 'adrian', accountId: SHOP, role: 'owner' });
  seedIdentity(db, { userId: 'other', accountId: OTHER, role: 'owner' });
  db.sqlite.prepare(`INSERT INTO mcp_tokens
    (id,account_id,user_id,user_email,label,token_hash,token_prefix,scopes,creator_tier)
    VALUES ('tok-recheck',?,?,?,'recheck',?,?,?,'account_owner')`)
    .run(SHOP, 'adrian', 'adrian@test.dev', await tokenHash(TOKEN), TOKEN.slice(0, 8), JSON.stringify(scopes));
  return db;
}

function seedTea(db: SqliteD1, id: string, account = SHOP, recheck = 0) {
  db.sqlite.prepare(`INSERT INTO products (id, account_id, type, product_name, given_name, stock_grams, status, recheck_stock)
    VALUES (?, ?, 'Red', ?, ?, 250, 'Active', ?)`).run(id, account, id, id, recheck);
}

async function call(db: SqliteD1, args: Record<string, unknown>) {
  const response = await worker.fetch(new Request('https://worker.test/mcp', {
    method: 'POST',
    headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'flag_recount', arguments: args } }),
  }), { DB: new AsyncD1(db) } as any, { waitUntil() {}, passThroughOnException() {} } as any);
  const body = await response.json() as any;
  if (body.error) return { rpcError: body.error } as any;
  return JSON.parse(body.result?.content?.[0]?.text ?? '{}');
}

const mark = (db: SqliteD1, id: string) => (db.sqlite.prepare('SELECT recheck_stock, stock_grams, status FROM products WHERE id = ?').get(id) as any);

describe('flag_recount', () => {
  it('previews without writing, then marks only this shop\'s teas, leaving stock and status alone', async () => {
    const db = await makeDb();
    seedTea(db, 'ya-bao'); seedTea(db, 'softly'); seedTea(db, 'theirs', OTHER);
    const preview = await call(db, { product_ids: ['ya-bao', 'softly', 'theirs'] });
    expect(preview.confirmation_token).toBeTruthy();
    expect(preview.preview.teas.map((t: any) => t.id).sort()).toEqual(['softly', 'ya-bao']);
    expect(preview.preview.not_found).toEqual(['theirs']);
    expect(mark(db, 'ya-bao').recheck_stock).toBe(0);

    const done = await call(db, { confirm: preview.confirmation_token });
    expect(done).toMatchObject({ committed: true, needs_count: true });
    expect(mark(db, 'ya-bao')).toMatchObject({ recheck_stock: 1, stock_grams: 250, status: 'Active' });
    expect(mark(db, 'softly').recheck_stock).toBe(1);
    expect(mark(db, 'theirs').recheck_stock).toBe(0);
  });

  it('clear:true takes the mark off', async () => {
    const db = await makeDb();
    seedTea(db, 'ya-bao', SHOP, 1);
    const preview = await call(db, { product_ids: ['ya-bao'], clear: true });
    await call(db, { confirm: preview.confirmation_token });
    expect(mark(db, 'ya-bao').recheck_stock).toBe(0);
  });

  it('is refused to a token that cannot write stock', async () => {
    const db = await makeDb(['inventory:read']);
    seedTea(db, 'ya-bao');
    const refused = await call(db, { product_ids: ['ya-bao'] });
    expect(JSON.stringify(refused)).toMatch(/stock:write|scope/i);
    expect(mark(db, 'ya-bao').recheck_stock).toBe(0);
  });

  it('has nothing to confirm when every tea already has the mark', async () => {
    const db = await makeDb();
    seedTea(db, 'ya-bao', SHOP, 1);
    const preview = await call(db, { product_ids: ['ya-bao'] });
    expect(preview.nothing_to_change).toBe(true);
    expect(preview.confirmation_token).toBeUndefined();
  });
});
