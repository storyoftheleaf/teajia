import { afterEach, describe, expect, it } from 'vitest';
import worker from '../src/index';
import { SqliteD1, seedIdentity, signedToken } from './helpers/sqliteD1';

/**
 * What a member of a shop may read follows the work they do there. A viewer
 * reads the stock; contacts, subscribers, sourcing and costs belong to the
 * people whose permission covers them (safety check, 2026-12-24).
 */

const JWT = 'staff-reads-secret';
const databases: SqliteD1[] = [];
afterEach(() => { while (databases.length) databases.pop()!.close(); });

function shop() {
  const db = new SqliteD1('migrations');
  databases.push(db);
  seedIdentity(db, { userId: 'owner', accountId: 'acc-shop' });
  seedIdentity(db, { userId: 'seller', accountId: 'acc-shop', role: 'staff', bundles: ['sell'] });
  seedIdentity(db, { userId: 'gatherer', accountId: 'acc-shop', role: 'staff', bundles: ['gather'] });
  seedIdentity(db, { userId: 'stockist', accountId: 'acc-shop', role: 'staff', bundles: ['stock'] });
  seedIdentity(db, { userId: 'viewer', accountId: 'acc-shop', role: 'viewer', bundles: [] });
  seedIdentity(db, { userId: 'curator', accountId: 'acc-shop', role: 'staff', bundles: [] });
  seedIdentity(db, { userId: 'other', accountId: 'acc-other' });
  db.sqlite.exec(`
    UPDATE account_members SET permissions = '{"curate_manage":true}' WHERE user_id = 'curator';
    INSERT INTO customers (id, account_id, name, phone) VALUES ('c-buyer', 'acc-shop', 'Buyer', '555-0101'), ('c-maker', 'acc-shop', 'Maker', '555-0102'), ('c-foreign', 'acc-other', 'Foreign', '555-0103');
    INSERT INTO customer_tags (id, customer_id, account_id, tag) VALUES ('t1', 'c-buyer', 'acc-shop', 'friend'), ('t2', 'c-maker', 'acc-shop', 'vendor'), ('t3', 'c-maker', 'acc-shop', 'friend');
    INSERT INTO products (id, account_id, product_name, type, status, stock_grams, cost_amount, cost_currency) VALUES ('p1', 'acc-shop', 'Yiwu', 'Sheng', 'Active', 100, 380, 'Yuan');
  `);
  return db;
}

async function call(db: SqliteD1, path: string, sub: string, method = 'GET', body?: unknown) {
  const account = sub === 'other' ? 'acc-other' : 'acc-shop';
  const token = await signedToken(JWT, { sub, email: `${sub}@test.dev`, name: sub, active_account_id: account, session_version: 0 });
  return worker.fetch(new Request(`https://worker.test${path}`, {
    method, headers: { Authorization: `Bearer ${token}`, 'X-Teajia-Account': account, 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  }), { DB: db as any, JWT_SECRET: JWT } as any);
}
const status = async (db: SqliteD1, path: string, sub: string) => (await call(db, path, sub)).status;

describe('staff read what their work covers', () => {
  it('keeps contact lists from someone who does not work with contacts', async () => {
    const db = shop();
    for (const path of ['/api/customer-tags', '/api/customer-tags/friend/customers', '/api/customers/c-buyer/relationships', '/api/customers/c-buyer/tags']) {
      expect(await status(db, path, 'viewer'), path).toBe(403);
      expect(await status(db, path, 'owner'), path).toBe(200);
    }
  });

  it('holds each contact in a tag list to the reader, as the People list does', async () => {
    const db = shop();
    const names = async (who: string) => (await (await call(db, '/api/customer-tags/friend/customers', who)).json() as any[]).map(c => c.name).sort();
    expect(await names('owner')).toEqual(['Buyer', 'Maker']);
    expect(await names('seller')).not.toContain('Maker');
  });

  it('renames, merges and clears a tag in both places a person carries one, and never touches vendor', async () => {
    const db = shop();
    db.sqlite.exec(`
      UPDATE customers SET tags = '["VIP","friend"]' WHERE id = 'c-buyer';
      UPDATE customers SET tags = '["vendor","friendly"]' WHERE id = 'c-maker';
      UPDATE customers SET tags = '["friend"]' WHERE id = 'c-foreign';
    `);
    const change = async (tag: string, to: string) => (await call(db, `/api/customer-tags/${tag}`, 'owner', 'PUT', { rename_to: to })).status;
    const read = (id: string) => ({
      form: JSON.parse((db.sqlite.prepare('SELECT tags FROM customers WHERE id = ?').get(id) as any).tags),
      added: (db.sqlite.prepare('SELECT tag FROM customer_tags WHERE customer_id = ? ORDER BY tag').all(id) as any[]).map(r => r.tag),
    });
    db.sqlite.exec(`UPDATE customers SET archived_at = '2026-12-01' WHERE id = 'c-maker'`);
    const counted = (await (await call(db, '/api/customer-tags?on=everyone', 'owner')).json()) as { tag: string; count: number }[];
    expect(counted.find(word => word.tag === 'friend')?.count).toBe(2);
    expect(counted.find(word => word.tag === 'vip')?.count).toBe(1);
    expect(await change('friend', 'close friend')).toBe(200);
    expect(read('c-buyer')).toEqual({ form: ['VIP', 'close friend'], added: ['close friend'] });
    expect(read('c-maker')).toEqual({ form: ['vendor', 'friendly'], added: ['close friend', 'vendor'] });
    expect(read('c-foreign').form).toEqual(['friend']);
    expect(await change('close%20friend', 'vip')).toBe(200);
    expect(read('c-buyer')).toEqual({ form: ['VIP', 'vip'], added: ['vip'] });
    expect(await change('vip', '')).toBe(200);
    expect(read('c-buyer')).toEqual({ form: [], added: [] });
    expect(await change('vendor', 'maker')).toBe(200);
    expect(read('c-maker').form).toEqual(['vendor', 'friendly']);
  });

  it('keeps newsletter addresses for whoever publishes', async () => {
    const db = shop();
    expect(await status(db, '/api/newsletter/subscribers', 'seller')).toBe(403);
    expect(await status(db, '/api/newsletter/subscribers', 'owner')).toBe(200);
  });

  it('keeps sourcing trips and imports for the people who source', async () => {
    const db = shop();
    for (const path of ['/api/curate/journeys', '/api/curate/visits', '/api/curate/imports']) {
      for (const who of ['viewer', 'seller']) expect(await status(db, path, who), `${path} ${who}`).toBe(403);
      for (const who of ['owner', 'gatherer', 'curator']) expect(await status(db, path, who), `${path} ${who}`).toBe(200);
    }
  });

  it('still opens an import for whoever keeps the purchases', async () => {
    const db = shop();
    // 404, not 403: there is no such import, and the door let them look.
    expect(await status(db, '/api/curate/imports/none', 'stockist')).toBe(404);
    expect(await status(db, '/api/curate/imports/none', 'seller')).toBe(403);
  });

  it('holds recent recipients to the reader too', async () => {
    const db = shop();
    db.sqlite.exec(`
      INSERT INTO collections (id, account_id, title, status) VALUES ('col', 'acc-shop', 'Spring', 'active');
      INSERT INTO collection_publications (id, collection_id, target_type, slug, recipients_json, created_by_user_id)
        VALUES ('pub', 'col', 'person', 'spring', '[{"customer_id":"c-buyer","name":"Buyer","phone":"555-0101"}]', 'owner');
    `);
    const count = async (who: string) => (await (await call(db, '/api/collection-publications/recent-recipients', who)).json() as unknown[]).length;
    expect(await count('owner')).toBe(1);
    expect(await count('gatherer')).toBe(0);
  });

  it('shows a viewer the stock and the price, never what was paid', async () => {
    const db = shop();
    const row = async (who: string) => (await (await call(db, '/api/products', who)).json() as any[]).find(p => p.id === 'p1');
    const seen = await row('viewer');
    expect(seen.product_name).toBe('Yiwu');
    expect(Object.keys(seen).filter(key => /cost|markup|margin/i.test(key))).toEqual([]);
    expect((await row('seller')).cost_amount).toBe(380);
  });

  it("does not tie a tea to another shop's contact", async () => {
    const db = shop();
    const refused = await call(db, '/api/customers/c-foreign/products', 'owner', 'POST', { product_id: 'p1' });
    expect(refused.status).toBe(404);
  });
});
