import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import worker from '../src/index';
import { seedIdentity, signedToken, SqliteD1 } from './helpers/sqliteD1';

const secret = 'saved-teas-secret';
const path = '/api/user/favorites';
let db: SqliteD1;

beforeEach(() => {
  db = new SqliteD1();
  seedIdentity(db, { userId: 'first-buyer', accountId: 'shop-a' });
  seedIdentity(db, { userId: 'second-buyer', accountId: 'shop-b' });
});
afterEach(() => db.close());

async function actor(userId: string, accountId: string | null) {
  const token = await signedToken(secret, { sub: userId, active_account_id: accountId, role: 'user' });
  return token;
}

async function call(token: string | null, suffix = '', data?: unknown) {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = 'Bearer ' + token;
  const response = await worker.fetch(new Request('https://teajia.test' + path + suffix, {
    headers,
    method: data === undefined ? 'GET' : 'PUT',
    body: data === undefined ? undefined : JSON.stringify(data),
  }), { DB: db, JWT_SECRET: secret } as never, {} as never);
  return { status: response.status, body: await response.json() };
}

describe('user favorite teas', () => {
  it('keeps the last accepted edit per tea without erasing simultaneous edits to different teas', async () => {
    const token = await actor('first-buyer', 'shop-a');
    const writes = await Promise.all([
      call(token, '/red', { saved: true }),
      call(token, '/white', { saved: true }),
      call(token, '/red', { saved: true }),
    ]);
    expect(writes).toEqual(Array(3).fill({ status: 200, body: { ok: true } }));
    expect((await call(token)).body).toEqual({ favorites: expect.arrayContaining(['red', 'white']) });
    const saved = db.sqlite.prepare('SELECT item_id FROM user_favorites ORDER BY item_id').all();
    expect(saved).toEqual([{ item_id: 'red' }, { item_id: 'white' }]);

    expect((await call(token, '/red', { saved: false })).status).toBe(200);
    expect((await call(token, '/red', { saved: false })).status).toBe(200);
    expect((await call(token)).body).toEqual({ favorites: ['white'] });
  });

  it('requires authentication and keeps the same tea separate by person and by selected table', async () => {
    const first = await actor('first-buyer', 'shop-a');
    const alternate = await actor('first-buyer', 'shop-b');
    const second = await actor('second-buyer', 'shop-b');
    expect((await call(null, '/red', { saved: true })).status).toBe(401);
    expect((await call(first, '/red', { saved: 'yes' })).status).toBe(400);
    expect((await call(first, '/red', { saved: true })).status).toBe(200);
    expect((await call(alternate)).body).toEqual({ favorites: [] });
    expect((await call(alternate, '/red', { saved: true })).status).toBe(200);
    expect((await call(second)).body).toEqual({ favorites: [] });
    expect((await call(alternate, '/red', { saved: false })).status).toBe(200);
    expect((await call(first)).body).toEqual({ favorites: ['red'] });
  });

  it('keeps accountless favorites private to that scope and tolerates prior duplicate rows', async () => {
    const personal = await actor('first-buyer', null);
    const shop = await actor('first-buyer', 'shop-a');
    db.sqlite.exec(`INSERT INTO user_favorites (user_id, account_id, item_id)
      VALUES ('first-buyer', 'shop-a', 'shop-red'), ('first-buyer', NULL, 'white'), ('first-buyer', NULL, 'white')`);
    expect((await call(personal)).body).toEqual({ favorites: ['white'] });
    expect((await call(personal, '/white', { saved: true })).status).toBe(200);
    const count = db.sqlite.prepare("SELECT COUNT(*) AS count FROM user_favorites WHERE account_id IS NULL").get();
    expect(count).toEqual({ count: 2 });
    expect((await call(personal, '/white', { saved: false })).status).toBe(200);
    expect((await call(personal)).body).toEqual({ favorites: [] });
    expect((await call(shop)).body).toEqual({ favorites: ['shop-red'] });
  });
});
