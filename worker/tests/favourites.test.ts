import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import worker from '../src/index';
import { favouritesRoutes } from '../src/favourites';
import { SqliteD1, seedIdentity, signedToken } from './helpers/sqliteD1';

// Launch 4, favourites in three kinds. Each person sees and changes only what
// they marked; a draft article cannot be kept; closed, every route is 404.

let database: SqliteD1;
beforeEach(() => {
  database = new SqliteD1('migrations');
  seedIdentity(database, { userId: 'reader', accountId: 'shop' });
  seedIdentity(database, { userId: 'other', accountId: 'shop' });
  database.exec(`
    INSERT INTO articles (id, account_id, title, slug, status) VALUES
      ('art-open', 'shop', 'Water and stone', 'water-and-stone', 'published'),
      ('art-other', 'shop', 'Old trees', 'old-trees', 'published'),
      ('art-draft', 'shop', 'Not yet', 'not-yet', 'draft');
    INSERT INTO products (id, account_id, product_name, slug, type, status, is_public, shown_in_shop) VALUES
      ('tea-shown', 'shop', 'Old Tree Red', 'old-tree-red', 'Red', 'Active', 1, 1),
      ('tea-hidden', 'shop', 'Hidden Green', 'hidden-green', 'Green', 'Active', 0, 1);
    INSERT INTO user_favorites (user_id, account_id, item_id) VALUES
      ('reader', 'shop', 'tea-shown'), ('reader', 'shop', 'tea-hidden'), ('other', 'shop', 'tea-shown');
    INSERT INTO personal_cellar_items (id, owner_user_id, name, grams) VALUES
      ('chest-mine', 'reader', 'My Liu Bao', 100),
      ('chest-theirs', 'other', 'Their Dancong', 50);
  `);
});
afterEach(() => database.close());

const env = (open = true) => ({ DB: database as unknown as D1Database, FAVOURITES_OPEN: open ? 'true' : 'false' });

function call(method: string, path: string, user: string | null, body?: unknown, open = true) {
  const routes = favouritesRoutes({
    requireUser: async request => {
      const id = request.headers.get('x-user');
      return id ? { userId: id } : { error: Response.json({ error: 'Unauthorized' }, { status: 401 }) };
    },
  });
  for (const [routeMethod, pattern, handler] of routes) {
    if (routeMethod !== method) continue;
    const want = pattern.split('/');
    const have = path.split('/');
    if (want.length !== have.length) continue;
    const params: Record<string, string> = {};
    if (!want.every((part, i) => part.startsWith(':') ? (params[part.slice(1)] = have[i], true) : part === have[i])) continue;
    const headers: Record<string, string> = { 'content-type': 'application/json' };
    if (user) headers['x-user'] = user;
    return handler(new Request('https://worker.test' + path, {
      method, headers, body: body === undefined ? undefined : JSON.stringify(body),
    }), env(open), params);
  }
  throw new Error('no route ' + method + ' ' + path);
}

async function favourites(user: string) {
  const response = await call('GET', '/api/me/favourites', user);
  expect(response.status).toBe(200);
  return response.json() as Promise<{
    articles: Array<{ id: string; path: string }>;
    shop_teas: Array<{ id: string; path: string; name?: string }>;
    chest_teas: Array<{ id: string }>;
  }>;
}

describe('favourites', () => {
  it('lists the three kinds, the caller\'s own only, and no counts', async () => {
    await call('PUT', '/api/me/favourites/articles/art-open', 'reader');
    await call('PUT', '/api/me/favourites/articles/art-other', 'other');
    await call('PUT', '/api/me/cellar/chest-mine/favourite', 'reader', { favourite: true });
    await call('PUT', '/api/me/cellar/chest-theirs/favourite', 'other', { favourite: true });

    const mine = await favourites('reader');
    expect(mine.articles.map(a => a.id)).toEqual(['art-open']);
    expect(mine.articles[0].path).toBe('/article/water-and-stone');
    expect(mine.shop_teas.map(t => t.id)).toEqual(['tea-shown']);
    // The link names the tea's own shop, whichever shop was visited last (A6-2).
    expect(mine.shop_teas[0].path).toBe('/shop/product/old-tree-red?store=shop');
    expect(mine.chest_teas.map(t => t.id)).toEqual(['chest-mine']);
    const keys = JSON.stringify(mine).match(/"[a-z_]+":/g) ?? [];
    expect(keys.filter(key => /count|total|number|keeps/i.test(key))).toEqual([]);
    expect(Object.keys(mine).sort()).toEqual(['articles', 'chest_teas', 'shop_teas']);
  });

  it('shows a public tea kept from the buyer’s own table and follows the seller’s visibility', async () => {
    seedIdentity(database, { userId: 'buyer', accountId: 'buyer-table' });
    database.exec(`INSERT INTO user_favorites (user_id, account_id, item_id)
      VALUES ('buyer', 'buyer-table', 'tea-shown'), ('buyer', 'buyer-table', 'tea-hidden')`);
    const saved = (await favourites('buyer')).shop_teas;
    expect(saved).toEqual([expect.objectContaining({ id: 'tea-shown', path: '/shop/product/old-tree-red?store=shop' })]);

    database.exec("UPDATE accounts SET public_enabled = 0 WHERE id = 'shop'");
    expect((await favourites('buyer')).shop_teas).toEqual([]);
    database.exec("UPDATE accounts SET public_enabled = 1 WHERE id = 'shop'");
    await call('DELETE', '/api/me/favourites/shop-teas/tea-shown', 'buyer');
    expect((await favourites('buyer')).shop_teas).toEqual([]);
    expect((await favourites('reader')).shop_teas.map(tea => tea.id)).toEqual(['tea-shown']);
  });

  it('takes one shop tea off the person’s list across old and shop-scoped rows', async () => {
    database.exec(`INSERT INTO user_favorites (user_id, account_id, item_id)
      VALUES ('reader', NULL, 'tea-shown'), ('reader', 'different-shop', 'tea-shown')`);
    const path = '/api/me/favourites/shop-teas/tea-shown';
    expect((await call('DELETE', path, null)).status).toBe(401);
    expect((await call('DELETE', path, 'reader', undefined, false)).status).toBe(404);
    expect((await favourites('reader')).shop_teas.map(tea => tea.id)).toEqual(['tea-shown']);
    for (let i = 0; i < 2; i++) expect((await call('DELETE', path, 'reader')).status).toBe(200);
    expect((await favourites('reader')).shop_teas).toEqual([]);
    expect((await favourites('other')).shop_teas.map(tea => tea.id)).toEqual(['tea-shown']);
    expect(database.sqlite.prepare('SELECT user_id, item_id FROM user_favorites ORDER BY user_id').all())
      .toEqual([{ user_id: 'other', item_id: 'tea-shown' }, { user_id: 'reader', item_id: 'tea-hidden' }]);
  });

  it('calls a kept tea by the name the shop shows', async () => {
    database.exec("UPDATE products SET given_name = 'Quiet Cliff' WHERE id = 'tea-shown'");
    expect((await favourites('reader')).shop_teas[0].name).toBe('Quiet Cliff');
  });

  it('keeps and takes off an article, both idempotent', async () => {
    for (let i = 0; i < 2; i++) expect((await call('PUT', '/api/me/favourites/articles/art-open', 'reader')).status).toBe(200);
    expect((await favourites('reader')).articles).toHaveLength(1);
    for (let i = 0; i < 2; i++) expect((await call('DELETE', '/api/me/favourites/articles/art-open', 'reader')).status).toBe(200);
    expect((await favourites('reader')).articles).toHaveLength(0);
  });

  it('refuses a draft article and an unknown one', async () => {
    expect((await call('PUT', '/api/me/favourites/articles/art-draft', 'reader')).status).toBe(404);
    expect((await call('PUT', '/api/me/favourites/articles/nothing', 'reader')).status).toBe(404);
    expect(database.sqlite.prepare('SELECT COUNT(*) AS n FROM favourite_articles').get()).toEqual({ n: 0 });
  });

  it('hides an article kept before it went back to draft', async () => {
    await call('PUT', '/api/me/favourites/articles/art-open', 'reader');
    database.exec(`UPDATE articles SET status = 'draft' WHERE id = 'art-open'`);
    expect((await favourites('reader')).articles).toEqual([]);
  });

  it('never marks or unmarks another person\'s chest tea', async () => {
    const response = await call('PUT', '/api/me/cellar/chest-theirs/favourite', 'reader', { favourite: true });
    expect(response.status).toBe(404);
    expect(database.sqlite.prepare(`SELECT favourite FROM personal_cellar_items WHERE id = 'chest-theirs'`).get())
      .toEqual({ favourite: 0 });
    await call('PUT', '/api/me/cellar/chest-theirs/favourite', 'other', { favourite: true });
    expect((await call('PUT', '/api/me/cellar/chest-theirs/favourite', 'reader', { favourite: false })).status).toBe(404);
    expect(database.sqlite.prepare(`SELECT favourite FROM personal_cellar_items WHERE id = 'chest-theirs'`).get())
      .toEqual({ favourite: 1 });
  });

  it('marks and unmarks the caller\'s own chest tea, and asks for a plain yes or no', async () => {
    expect((await call('PUT', '/api/me/cellar/chest-mine/favourite', 'reader', { favourite: true })).status).toBe(200);
    expect((await favourites('reader')).chest_teas).toHaveLength(1);
    expect((await call('PUT', '/api/me/cellar/chest-mine/favourite', 'reader', { favourite: false })).status).toBe(200);
    expect((await favourites('reader')).chest_teas).toHaveLength(0);
    expect((await call('PUT', '/api/me/cellar/chest-mine/favourite', 'reader', { favourite: 1 })).status).toBe(400);
  });

  it('links an old account-less heart with its source shop, and a slugless tea by its id', async () => {
    // The older heart wrote rows without account_id; write that shape first.
    seedIdentity(database, { userId: 'seller', accountId: 'other-house' });
    database.exec(`
      INSERT INTO products (id, account_id, product_name, slug, type, status, is_public, shown_in_shop) VALUES
        ('tea-away', 'other-house', 'Far Oolong', NULL, 'Oolong', 'Active', 1, 1);
      INSERT INTO user_favorites (user_id, account_id, item_id) VALUES ('reader', NULL, 'tea-away');
    `);
    const teas = (await favourites('reader')).shop_teas;
    expect(teas.find(tea => tea.id === 'tea-away')?.path).toBe('/shop/product/tea-away?store=other-house');
  });

  it('hides a saved offer while its seller has no approval, keeps the heart, and shows it again on approval (A6-1)', async () => {
    seedIdentity(database, { userId: 'maker', accountId: 'maker-home' });
    database.exec(`
      UPDATE accounts SET personal_inventory_user_id = 'maker', owner_user_id = 'maker',
        personal_seller_approved_at = '2026-11-01T00:00:00Z' WHERE id = 'maker-home';
      INSERT INTO products (id, account_id, product_name, slug, type, status, is_public, shown_in_shop) VALUES
        ('tea-maker', 'maker-home', 'Maker Pack', 'maker-pack', 'Puer', 'Active', 1, 1);
      INSERT INTO user_favorites (user_id, account_id, item_id) VALUES ('reader', 'maker-home', 'tea-maker');
    `);
    expect((await favourites('reader')).shop_teas.map(t => t.id)).toContain('tea-maker');
    database.exec(`UPDATE accounts SET personal_seller_approved_at = NULL WHERE id = 'maker-home';
      UPDATE products SET product_name = 'Changed after withdrawal' WHERE id = 'tea-maker';`);
    const hidden = await favourites('reader');
    expect(hidden.shop_teas.map(t => t.id)).not.toContain('tea-maker');
    expect(JSON.stringify(hidden)).not.toContain('Changed after withdrawal');
    // The saved heart itself stays.
    expect(database.sqlite.prepare(`SELECT COUNT(*) AS n FROM user_favorites WHERE item_id = 'tea-maker'`).get()).toEqual({ n: 1 });
    database.exec(`UPDATE accounts SET personal_seller_approved_at = '2026-11-20T00:00:00Z' WHERE id = 'maker-home'`);
    expect((await favourites('reader')).shop_teas.find(t => t.id === 'tea-maker')?.path).toBe('/shop/product/maker-pack?store=maker-home');
  });

  it('asks a signed-out caller to sign in', async () => {
    expect((await call('GET', '/api/me/favourites', null)).status).toBe(401);
  });

  it('answers 404 on every route while closed', async () => {
    for (const [method, path, body] of [
      ['GET', '/api/me/favourites', undefined],
      ['PUT', '/api/me/favourites/articles/art-open', undefined],
      ['DELETE', '/api/me/favourites/articles/art-open', undefined],
      ['PUT', '/api/me/cellar/chest-mine/favourite', { favourite: true }],
    ] as const) {
      expect((await call(method, path, 'reader', body, false)).status).toBe(404);
    }
    expect(database.sqlite.prepare('SELECT COUNT(*) AS n FROM favourite_articles').get()).toEqual({ n: 0 });
  });

  it('is wired into the worker and closed there when set to false', async () => {
    const response = await worker.fetch(
      new Request('https://worker.test/api/me/favourites'),
      { DB: database, FAVOURITES_OPEN: 'false' } as unknown as Parameters<typeof worker.fetch>[1],
    );
    expect(response.status).toBe(404);
    const opened = await worker.fetch(
      new Request('https://worker.test/api/me/favourites'),
      { DB: database, FAVOURITES_OPEN: 'true' } as unknown as Parameters<typeof worker.fetch>[1],
    );
    expect(opened.status).toBe(401);
  });

  it('leaves favourite off the owner\'s Tea Chest answer while closed, as main answers', async () => {
    database.exec(`UPDATE personal_cellar_items SET favourite = 1 WHERE id = 'chest-mine'`);
    const token = await signedToken('fav-secret', { sub: 'reader', email: 'reader@test.dev', active_account_id: 'shop', role: 'owner' });
    const chest = async (open?: string) => {
      const response = await worker.fetch(
        new Request('https://worker.test/api/me/cellar', { headers: { Authorization: `Bearer ${token}` } }),
        { DB: database, JWT_SECRET: 'fav-secret', ...(open ? { FAVOURITES_OPEN: open } : {}) } as unknown as Parameters<typeof worker.fetch>[1],
      );
      expect(response.status, await response.clone().text()).toBe(200);
      return ((await response.json()) as { items: Array<Record<string, unknown>> }).items.find(item => item.id === 'chest-mine')!;
    };
    expect(await chest('false')).not.toHaveProperty('favourite');
    expect((await chest('true')).favourite).toBe(true);
  });
});
