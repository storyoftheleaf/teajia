import { afterEach, beforeEach, expect, it } from 'vitest';
import { seatKeepRoutes } from '../src/seatKeep';
import { seedIdentity, SqliteD1 } from './helpers/sqliteD1';

let db: SqliteD1;
const [[, , keep]] = seatKeepRoutes<{ DB: D1Database }>({
  requireUser: async request => {
    const userId = request.headers.get('Test-User');
    return userId ? { userId } : { error: new Response(null, { status: 401 }) };
  },
});
const call = (token: string, user?: string) =>
  keep(new Request('https://teajia.test/x', { method: 'POST', headers: user ? { 'Test-User': user } : {} }), { DB: db as unknown as D1Database }, { token });
const owner = (id: string) => db.sqlite.prepare('SELECT user_id FROM event_attendees WHERE id = ?').get(id);

beforeEach(() => {
  db = new SqliteD1('migrations');
  seedIdentity(db, { userId: 'sophie', accountId: 'shop-a' });
  seedIdentity(db, { userId: 'someone', accountId: 'shop-b' });
  db.exec(`
    INSERT INTO events (id, account_id, slug, title, event_date, lifecycle_status) VALUES ('sit', 'shop-a', 'sit', 'New teas', '2099-12-12', 'published');
    INSERT INTO event_attendees (id, account_id, event_id, full_name, magic_token, status, user_id) VALUES
      ('asked', 'shop-a', 'sit', 'Sophie', 'asked-token', 'requested', NULL),
      ('second', 'shop-a', 'sit', 'Sophie again', 'second-token', 'requested', NULL),
      ('cancelled', 'shop-a', 'sit', 'Gone', 'gone-token', 'cancelled', NULL);
  `);
});
afterEach(() => db.close());

it('keeps a seat asked for without an account, once, for the account holding its link', async () => {
  expect((await call('asked-token')).status).toBe(401);
  expect((await call('asked-token', 'sophie')).status).toBe(200);
  expect(owner('asked')).toEqual({ user_id: 'sophie' });
  expect((await call('asked-token', 'sophie')).status).toBe(200);
  expect((await call('asked-token', 'someone')).status).toBe(409);
  expect(owner('asked')).toEqual({ user_id: 'sophie' });
});

it('never gives an account two seats at one sit, and keeps no cancelled seat', async () => {
  await call('asked-token', 'sophie');
  expect((await call('second-token', 'sophie')).status).toBe(409);
  expect(owner('second')).toEqual({ user_id: null });
  expect((await call('gone-token', 'someone')).status).toBe(404);
  expect((await call('nobody', 'sophie')).status).toBe(404);
});

it('carries the name and WhatsApp number the seat was asked with into an account that has none', async () => {
  db.exec(`
    UPDATE users SET name = '', phone = NULL WHERE id = 'sophie';
    UPDATE users SET phone = '+6281111' WHERE id = 'someone';
    UPDATE event_attendees SET phone_number = '+6282222' WHERE id = 'asked';
    UPDATE event_attendees SET phone_number = '+6283333' WHERE id = 'second';
  `);
  expect((await call('asked-token', 'sophie')).status).toBe(200);
  expect(db.sqlite.prepare(`SELECT name, phone FROM users WHERE id = 'sophie'`).get()).toEqual({ name: 'Sophie', phone: '+6282222' });
  // A number the account already saved stays.
  db.exec(`UPDATE event_attendees SET user_id = NULL WHERE id = 'asked'`);
  db.exec(`DELETE FROM event_attendees WHERE id = 'asked'`);
  expect((await call('second-token', 'someone')).status).toBe(200);
  expect(db.sqlite.prepare(`SELECT phone FROM users WHERE id = 'someone'`).get()).toEqual({ phone: '+6281111' });
});
