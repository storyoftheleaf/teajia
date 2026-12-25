import { afterEach, describe, expect, it } from 'vitest';
import worker from '../src/index';
import { mcpFetch } from '../src/mcp';
import { SqliteD1, seedIdentity, signedToken } from './helpers/sqliteD1';

/**
 * Your agent's "what's waiting" reads the same list as the Library's Waiting
 * (the Curate and Waiting plan, slice 7; Adrian, 2026-11-28, question 10):
 * orders and payments first, then the teas by group.
 */

const ACCOUNT = 'account-w';
const WITH_ENTRY = 'eafe9534-659a-47d5-bf71-8ab5cf9312d0';
const OWNER = 'owner-w';
const TOKEN = 'waiting-token-00000000000000000000001';
const SALES_ONLY = 'waiting-token-00000000000000000000002';
const databases: SqliteD1[] = [];
afterEach(() => { while (databases.length) databases.pop()!.close(); });

async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
}

function asyncDb(db: SqliteD1) {
  return {
    prepare(sql: string) {
      const inner = db.prepare(sql);
      const statement = {
        inner,
        bind: (...values: unknown[]) => { inner.bind(...values); return statement; },
        first: async () => inner.first(),
        all: async () => inner.all(),
        run: async () => inner.run(),
      };
      return statement;
    },
    batch(statements: any[]) { return Promise.resolve(db.batch(statements.map(statement => statement.inner))); },
  };
}

async function seed() {
  const db = new SqliteD1();
  databases.push(db);
  seedIdentity(db, { userId: OWNER, accountId: ACCOUNT, role: 'owner', bundles: ['catalog', 'gather', 'stock', 'sell'] });
  for (const [id, token, scopes] of [['t-all', TOKEN, '["sales:read","inventory:read"]'], ['t-sales', SALES_ONLY, '["sales:read"]']]) {
    db.sqlite.prepare(
      `INSERT INTO mcp_tokens (id, account_id, user_id, user_email, label, token_hash, token_prefix, scopes, creator_tier)
       VALUES (?, ?, ?, ?, 'waiting', ?, ?, ?, 'account_owner')`
    ).run(id, ACCOUNT, OWNER, `${OWNER}@test.dev`, await sha256Hex(token), token.slice(0, 8), scopes);
  }
  const insert = db.sqlite.prepare(`INSERT INTO tea_compass_entries (id, user_id, account_id, name, category, status, sample_state) VALUES (?, ?, ?, ?, 'tea', 'noted', ?)`);
  for (let i = 1; i <= 10; i += 1) insert.run(`sample-${i}`, OWNER, ACCOUNT, `Sample ${i}`, 'received');
  insert.run('rejected', OWNER, ACCOUNT, 'Rejected one', 'received');
  db.sqlite.prepare(`UPDATE tea_compass_entries SET status = 'pass', decision = 'passed_on' WHERE id = 'rejected'`).run();
  // A Stock tea with no Library card and no cost.
  db.sqlite.prepare(`INSERT INTO products (id, account_id, product_name, given_name, type, status, stock_grams, cost_amount, quantity_purchased, inventory_purpose) VALUES ('bulk', ?, 'Bulk Oolong', 'Bulk Oolong', 'Oolong', 'Draft', 500, NULL, 0, 'working')`).run(ACCOUNT);
  // A tea on the site with no Tea Wisdom entry, and one that has its entry.
  const onSite = db.sqlite.prepare(`INSERT INTO products (id, account_id, product_name, given_name, type, status, is_public, shown_in_shop, stock_grams, cost_amount, cost_currency, quantity_purchased, inventory_purpose, description) VALUES (?, ?, ?, ?, 'Oolong', 'Active', 1, 1, 500, 10, 'Yuan', 500, 'working', 'Written')`);
  onSite.run('new-on-site', ACCOUNT, 'New Oolong', 'New Oolong');
  onSite.run(WITH_ENTRY, ACCOUNT, 'Shuixian Dancong', 'Shuixian Dancong');
  return db;
}

async function ask(db: SqliteD1, token: string, args: Record<string, unknown> = {}) {
  const response = await mcpFetch(new Request('https://worker.test/mcp', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'whats_waiting', arguments: args } }),
  }), { DB: asyncDb(db) as any, JWT_SECRET: 'secret', APP_URL: 'https://www.teajia.com' } as any);
  const rpc = await response.json() as any;
  expect(rpc.error).toBeUndefined();
  return rpc.result.structuredContent as any;
}

describe('whats_waiting hears the teas', () => {
  it('ten untasted samples and a Stock tea with no cost are said after the orders', async () => {
    const db = await seed();
    const answer = await ask(db, TOKEN);
    expect(answer.spoken).toContain('No orders or payments are waiting on you');
    expect(answer.spoken).toContain('In Curate:');
    expect(answer.spoken).toMatch(/Samples to taste: ten teas/);
    expect(answer.spoken).toMatch(/In stock, what did it cost\?: one tea, Bulk Oolong/i);
    expect(answer.teas.groups.find((g: any) => g.id === 'taste').items).toHaveLength(10);
    expect(JSON.stringify(answer.teas)).not.toContain('Rejected one');
    expect(answer.spoken.indexOf('No orders')).toBeLessThan(answer.spoken.indexOf('In Curate'));
  });

  it('a tea the shelf prices from its cost is not asked for a price; one with no price is', async () => {
    const db = await seed();
    db.sqlite.prepare(`INSERT OR REPLACE INTO exchange_rates (currency, rate_to_usd) VALUES ('Yuan', 0.14)`).run();
    const waitsIn = async (group: string) =>
      ((await ask(db, TOKEN, { kind: 'teas' })).teas.groups.find((g: any) => g.id === group)?.items ?? []).map((item: any) => item.name);
    expect(await waitsIn('priced')).not.toContain('Shuixian Dancong');
    expect(await waitsIn('photo')).toContain('Shuixian Dancong');

    // A cost in a currency with no rate prints a dash on the shelf, so it still needs a price.
    db.sqlite.prepare(`UPDATE products SET cost_currency = 'XXX' WHERE id = ?`).run(WITH_ENTRY);
    expect(await waitsIn('priced')).toContain('Shuixian Dancong');
  });

  it('kind teas reads the Curate half alone; a sales-only key never hears the teas', async () => {
    const db = await seed();
    expect((await ask(db, TOKEN, { kind: 'teas' })).spoken).toMatch(/^In Curate:/);
    const sales = await ask(db, SALES_ONLY);
    expect(sales.spoken).not.toContain('In Curate');
    expect(sales.teas).toBeUndefined();
    expect((await ask(db, SALES_ONLY, { kind: 'teas' })).spoken).toContain('only for someone who manages Curate');
  });

  it('Today gets the same groups from /api/attention, one line a group, names and how many (Adrian, 2026-12-03: "14 to taste"); staff without Curate get none', async () => {
    const db = await seed();
    const today = async (user: string) => {
      const token = await signedToken('secret', { sub: user, email: `${user}@test.dev`, name: user, active_account_id: ACCOUNT, platform_role: null });
      const response = await worker.fetch(new Request('https://worker.test/api/attention', {
        headers: { Authorization: `Bearer ${token}`, 'X-Teajia-Account': ACCOUNT },
      }), { DB: asyncDb(db) as any, JWT_SECRET: 'secret', APP_URL: 'https://www.teajia.com' } as any);
      expect(response.status).toBe(200);
      return await response.json() as any;
    };
    const owner = await today(OWNER);
    const taste = owner.teas.find((row: any) => row.id === 'taste');
    expect(taste).toEqual({ id: 'taste', title: 'Samples to taste', names: ['Sample 1', 'Sample 2', 'Sample 3'], more: true, count: 10 });
    expect(owner.teas.find((row: any) => row.id === 'cost')).toMatchObject({ names: ['Bulk Oolong'], more: false });
    expect(JSON.stringify(owner.teas)).not.toContain('Rejected one');
    // Adrian, 2026-12-03: a tea added to the site without its entry waits on Today.
    expect(owner.teas.find((row: any) => row.id === 'entry')).toMatchObject({ names: ['New Oolong'] });

    seedIdentity(db, { userId: 'staff-w', accountId: ACCOUNT, role: 'staff', bundles: ['sell'] });
    expect((await today('staff-w')).teas).toBeNull();
  });
});
