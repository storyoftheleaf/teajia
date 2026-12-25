import { afterEach, describe, expect, it } from 'vitest';
import worker from '../src/index';
import { SqliteD1, seedIdentity, signedToken } from './helpers/sqliteD1';

/*
 * A shop puts its own teas in a collection, and any tea on public sale. A tea
 * another shop keeps to itself is not found. A tea copied in from a collection
 * brings its writing and none of the other shop's stock.
 */

const SECRET = 'collection-teas-secret';
const databases: SqliteD1[] = [];
afterEach(() => { databases.splice(0).forEach(db => db.close()); });

function shop() {
  const db = new SqliteD1();
  databases.push(db);
  seedIdentity(db, { userId: 'owner', accountId: 'shop', role: 'owner' });
  seedIdentity(db, { userId: 'owner2', accountId: 'other', role: 'owner' });
  db.sqlite.exec(`
    INSERT INTO products (id, account_id, type, product_name, form, stock_grams, quantity_units, is_public, shown_in_shop, status)
    VALUES ('mine', 'shop', 'Oolong', 'Rougui', 'Loose', 500, NULL, 0, 0, 'Draft'),
           ('theirs-on-sale', 'other', 'Green', 'Long Jing', 'Loose', 500, NULL, 1, 1, 'Active'),
           ('theirs-private', 'other', 'Red', 'Private Red', 'Loose', 500, NULL, 0, 0, 'Draft'),
           ('their-pot', 'other', 'Teaware', 'Clay Pot', NULL, 0, 7, 1, 1, 'Active');
  `);
  const call = async (path: string, body: unknown) => {
    const token = await signedToken(SECRET, { sub: 'owner', email: 'owner@test.dev', name: 'owner', active_account_id: 'shop', platform_role: null });
    const response = await worker.fetch(new Request(`https://worker.test${path}`, {
      method: 'POST', headers: { Authorization: `Bearer ${token}`, 'X-Teajia-Account': 'shop', 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }), { DB: db, JWT_SECRET: SECRET } as never, { waitUntil() {}, passThroughOnException() {} } as never);
    return { status: response.status, body: await response.json() as any };
  };
  const teas = (id: string) => (db.sqlite.prepare('SELECT product_id FROM collection_items WHERE collection_id = ? ORDER BY position').all(id) as Array<{ product_id: string }>).map(row => row.product_id);
  return { db, call, teas };
}

const ASKED = ['mine', 'theirs-private', 'theirs-on-sale', 'mine'];

describe('the teas in a shop’s collection', () => {
  it('starts with its own teas and teas on public sale, each once', async () => {
    const { call, teas } = shop();
    const made = await call('/api/collections', { title: 'For Mia', initial_product_ids: ASKED });
    expect(made.status).toBe(201);
    expect(teas(made.body.id)).toEqual(['mine', 'theirs-on-sale']);
  });

  it('takes no tea another shop keeps to itself when more are added', async () => {
    const { call, teas } = shop();
    const { body: { id } } = await call('/api/collections', { title: 'For Mia' });
    const added = await call(`/api/collections/${id}/items`, { product_ids: ASKED });
    expect(added.body).toEqual({ added: 2, skipped: 2 });
    expect(teas(id)).toEqual(['mine', 'theirs-on-sale']);
  });

  it('copies a piece in with none of the other shop’s stock', async () => {
    const { db, call } = shop();
    db.sqlite.exec(`
      INSERT INTO collections (id, account_id, title, status, created_by_user_id) VALUES ('sent', 'other', 'Pots', 'active', 'owner2');
      INSERT INTO collection_items (id, collection_id, product_id, position) VALUES ('i1', 'sent', 'their-pot', 1), ('i2', 'sent', 'theirs-on-sale', 2);
      INSERT INTO collection_publications (id, collection_id, target_type, target_id, slug) VALUES ('pub', 'sent', 'store', 'shop', 'pots');
    `);
    const copied = await call('/api/collections/inbound/pub/import', { product_ids: ['their-pot', 'theirs-on-sale'] });
    expect(copied.body.imported).toHaveLength(2);
    expect(db.sqlite.prepare("SELECT type, stock_grams, quantity_units, status FROM products WHERE account_id='shop' AND imported_from_product_id IS NOT NULL ORDER BY type").all()).toEqual([
      { type: 'Green', stock_grams: 0, quantity_units: null, status: 'Draft' },
      { type: 'Teaware', stock_grams: 0, quantity_units: 0, status: 'Draft' },
    ]);
  });
});
