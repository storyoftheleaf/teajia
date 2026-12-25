import { afterEach, expect, it } from 'vitest';
import worker from '../src/index';
import { seedIdentity, SqliteD1 } from './helpers/sqliteD1';

let database: SqliteD1 | undefined;
afterEach(() => { database?.close(); database = undefined; });

it('keeps public sold-out links scoped to their shop while browse shows stock for sale', async () => {
  const db = database = new SqliteD1('schema');
  seedIdentity(db, { accountId: 'shop', accountSlug: 'stock-test' });
  seedIdentity(db, { accountId: 'acc_teajia_bali', accountSlug: 'teajia-bali', userId: 'bali-owner' });
  db.exec(`INSERT INTO products (id, slug, account_id, product_name, type, fixed_retail_price_usd,
    stock_grams, quantity_units, status, is_public, shown_in_shop) VALUES
    ('sold', 'sold-tea', 'shop', 'Sold tea', 'Oolong', 1, 10, NULL, 'Sold Out', 1, 1),
    ('zero', 'zero-tea', 'shop', 'Zero tea', 'Oolong', 1, 0, NULL, 'Active', 1, 1),
    ('wares', 'wares', 'shop', 'Teaware with units', 'Teaware', 10, 0, 3, 'Active', 1, 1),
    ('zero-ware', 'zero-ware', 'shop', 'Teaware without units', 'Teaware', 10, 100, 0, 'Active', 1, 1),
    ('hidden', 'hidden-tea', 'shop', 'Hidden tea', 'Oolong', 1, 0, NULL, 'Sold Out', 1, 0),
    ('private', 'private-tea', 'shop', 'Private tea', 'Oolong', 1, 0, NULL, 'Sold Out', 0, 1),
    ('bali-sold', 'bali-tea', 'acc_teajia_bali', 'Bali tea', 'Oolong', 1, 0, NULL, 'Sold Out', 1, 1)`);

  async function request(path: string) {
    const response = await worker.fetch(new Request('https://demo.test' + path),
      { DB: db } as never, { waitUntil() {} } as never);
    return { status: response.status, body: await response.json() };
  }

  const shop = '/api/s/stock-test/products';
  expect(await request(shop)).toMatchObject({ status: 200, body: [{ id: 'wares' }] });
  expect(await request(shop + '/sold-tea')).toMatchObject({ status: 200, body: { id: 'sold', status: 'Sold Out' } });
  expect(await request(shop + '/sold')).toMatchObject({ status: 200, body: { id: 'sold' } });
  expect(await request(shop + '/zero-tea')).toMatchObject({ status: 200, body: { id: 'zero', stock_grams: 0 } });
  for (const address of ['hidden-tea', 'private-tea', 'bali-tea']) {
    expect(await request(shop + '/' + address)).toMatchObject({ status: 404 });
  }
  expect(await request('/api/products/public/bali-tea')).toMatchObject({ status: 200, body: { id: 'bali-sold' } });
  expect(await request('/api/products/public/sold-tea')).toMatchObject({ status: 404 });
  // One set of publication rules serves both product categories and both URL forms.
  const publicShop = '/api/products/public';
  for (const type of ['Oolong', 'Teaware']) {
    db.sqlite.prepare(`UPDATE products SET type = ?, status = 'Active', is_public = 1,
      shown_in_shop = 1, stock_grams = 10, quantity_units = 1, teaware_details = ? WHERE id = 'bali-sold'`)
      .run(type, JSON.stringify({ mark: 'Stamped base', supplierInvoice: 'private' }));
    for (const prefix of [publicShop, '/api/s/teajia-bali/products']) {
      for (const key of ['bali-sold', 'bali-tea']) {
        const { status, body } = await request(prefix + '/' + key);
        expect(status).toBe(200);
        expect(body.teaware_details).toEqual(type === 'Teaware' ? { mark: 'Stamped base' } : undefined);
      }
      expect(await request(prefix)).toMatchObject({ status: 200, body: [{ id: 'bali-sold' }] });
    }
    for (const [status, isPublic, shown] of [['Draft', 1, 1], ['Active', 0, 1], ['Active', 1, 0]] as const) {
      db.sqlite.prepare('UPDATE products SET status = ?, is_public = ?, shown_in_shop = ? WHERE id = ?')
        .run(status, isPublic, shown, 'bali-sold');
      for (const prefix of [publicShop, '/api/s/teajia-bali/products']) {
        expect((await request(prefix)).body).toEqual([]);
        for (const key of ['bali-sold', 'bali-tea']) {
          expect((await request(prefix + '/' + key)).status).toBe(404);
        }
      }
    }
  }
  db.exec("UPDATE products SET is_public = 1, shown_in_shop = 1 WHERE id = 'bali-sold'");
  db.exec("UPDATE accounts SET public_enabled = 0 WHERE id = 'acc_teajia_bali'");
  expect((await request(publicShop)).body).toEqual([]);
  expect((await request(publicShop + '/bali-tea')).status).toBe(404);

});

it('opens an old address whose name holds a "#", and answers a broken one with not found', async () => {
  const db = database = new SqliteD1('schema');
  seedIdentity(db, { accountId: 'acc_teajia_bali', accountSlug: 'teajia-bali', userId: 'bali-owner' });
  db.exec(`INSERT INTO products (id, slug, account_id, product_name, type, fixed_retail_price_usd,
    quantity_units, status, is_public, shown_in_shop) VALUES
    ('jade', 'jade-square-#15', 'acc_teajia_bali', 'Jade Square #15', 'Teaware', 10, 1, 'Active', 1, 1)`);
  const status = async (key: string) => (await worker.fetch(new Request('https://demo.test' + key),
    { DB: db } as never, { waitUntil() {} } as never)).status;
  for (const prefix of ['/api/products/public', '/api/s/teajia-bali/products']) {
    expect(await status(prefix + '/jade-square-%2315')).toBe(200);
    expect(await status(prefix + '/jade-square-%')).toBe(404);
  }
});
