import { afterEach, describe, expect, it } from 'vitest';
import worker from '../src/index';
import { mcpFetch } from '../src/mcp';
import { SqliteD1, seedIdentity, signedToken } from './helpers/sqliteD1';

// Filling an invoice takes a teapot off the shelf as a teapot: whole pieces
// from quantity_units, never grams from stock_grams (worker/src/stockUnit.ts).
// Before this, a pot with pieces on the shelf and 0 grams was refused as out
// of stock by both fill doors. Voiding already returned pieces
// (void-returns-teaware-pieces.test.ts); this is the other half.
const SECRET = 'fill-teaware-secret';
const TOKEN = 'mcp_fill_teaware_token_0123456789';
const databases: SqliteD1[] = [];
afterEach(() => { while (databases.length) databases.pop()!.close(); });

const tokenHash = async (token: string) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token)))]
  .map(value => value.toString(16).padStart(2, '0')).join('');

async function seeded() {
  const db = new SqliteD1('migrations'); databases.push(db);
  seedIdentity(db, { userId: 'owner', accountId: 'acc', role: 'owner', bundles: ['sell', 'stock'] });
  db.sqlite.prepare(`INSERT INTO products (id, account_id, type, product_name, stock_grams, quantity_units, status)
    VALUES ('pot','acc','Teaware','Clay Pot',0,2,'Active'), ('tea','acc','Oolong','Rougui',100,NULL,'Active')`).run();
  db.sqlite.prepare(`INSERT INTO invoices (id, invoice_number, customer_name, status, inventory_deducted, account_id, sold_by_user_id)
    VALUES ('inv','TJB-1','Guest','Draft',0,'acc','owner')`).run();
  db.sqlite.prepare(`INSERT INTO invoice_line_items (id, invoice_id, product_id, quantity, price_at_sale, account_id)
    VALUES ('l1','inv','pot',1,120,'acc'), ('l2','inv','tea',20,0.5,'acc')`).run();
  return db;
}

function asyncD1(db: SqliteD1) {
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
    batch: (statements: any[]) => Promise.resolve(db.batch(statements.map(statement => statement.inner))),
  };
}

function expectTaken(db: SqliteD1) {
  expect(db.sqlite.prepare(`SELECT stock_grams, quantity_units FROM products WHERE id='pot'`).get())
    .toEqual({ stock_grams: 0, quantity_units: 1 });
  expect(db.sqlite.prepare(`SELECT stock_grams FROM products WHERE id='tea'`).get()).toEqual({ stock_grams: 80 });
  expect(db.sqlite.prepare(`SELECT product_id, delta, balance_after, movement_unit FROM stock_ledger WHERE reason='FULFILLMENT' ORDER BY product_id`).all())
    .toEqual([
      { product_id: 'pot', delta: -1, balance_after: 1, movement_unit: 'unit' },
      { product_id: 'tea', delta: -20, balance_after: 80, movement_unit: 'gram' },
    ]);
  expect(db.sqlite.prepare(`SELECT status, inventory_deducted FROM invoices WHERE id='inv'`).get())
    .toEqual({ status: 'Filled', inventory_deducted: 1 });
}

describe('filling an invoice with teaware on it', () => {
  it('takes pieces on the Orders screen', async () => {
    const db = await seeded();
    const token = await signedToken(SECRET, {
      sub: 'owner', email: 'owner@test.dev', name: 'owner', active_account_id: 'acc', platform_role: null,
    });
    const response = await worker.fetch(new Request('https://worker.test/api/rpc/fulfill-invoice', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'X-Teajia-Account': 'acc', 'Content-Type': 'application/json' },
      body: JSON.stringify({ invoice_id: 'inv' }),
    }), { DB: db as any, JWT_SECRET: SECRET } as any);
    expect(response.status, await response.clone().text()).toBe(200);
    expectTaken(db);
  });

  it('still refuses a third pot when two are on the shelf', async () => {
    const db = await seeded();
    db.sqlite.prepare(`UPDATE invoice_line_items SET quantity = 3 WHERE id='l1'`).run();
    const token = await signedToken(SECRET, {
      sub: 'owner', email: 'owner@test.dev', name: 'owner', active_account_id: 'acc', platform_role: null,
    });
    const response = await worker.fetch(new Request('https://worker.test/api/rpc/fulfill-invoice', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'X-Teajia-Account': 'acc', 'Content-Type': 'application/json' },
      body: JSON.stringify({ invoice_id: 'inv' }),
    }), { DB: db as any, JWT_SECRET: SECRET } as any);
    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ error: 'insufficient_stock', product_id: 'pot', available: 2 });
  });

  it('takes pieces through the agent fulfill_invoice', async () => {
    const db = await seeded();
    db.sqlite.prepare(`INSERT INTO mcp_tokens (id, account_id, user_id, user_email, label, token_hash, token_prefix, scopes, creator_tier)
      VALUES ('t1','acc','owner','owner@test.dev','fill',?,?,'["inventory:read","stock:write","sales:read","sales:write"]','account_owner')`)
      .run(await tokenHash(TOKEN), TOKEN.slice(0, 8));
    const call = async (args: Record<string, unknown>) => {
      const response = await mcpFetch(new Request('https://worker.test/mcp', {
        method: 'POST',
        headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'fulfill_invoice', arguments: args } }),
      }), { DB: asyncD1(db) } as any);
      const body = await response.json() as any;
      if (body.error) throw new Error(JSON.stringify(body.error));
      return JSON.parse(body.result.content[0].text);
    };
    const preview = await call({ invoice_id: 'inv' });
    expect(preview.error, JSON.stringify(preview)).toBeUndefined();
    const ticket = preview.confirm ?? preview.confirmation_token ?? preview.confirm_token;
    expect(ticket, JSON.stringify(preview)).toBeTruthy();
    const done = await call({ invoice_id: 'inv', confirm: ticket });
    expect(done.error, JSON.stringify(done)).toBeUndefined();
    expectTaken(db);
  });
});
