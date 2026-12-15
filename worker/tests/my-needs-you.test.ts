import { afterEach, beforeEach, expect, it } from 'vitest';
import { myNeedsYouRoutes } from '../src/myNeedsYou';
import { seedIdentity, SqliteD1 } from './helpers/sqliteD1';

let db: SqliteD1;
const [[, , read]] = myNeedsYouRoutes<{ DB: D1Database }>({
  requireUser: async request => {
    const userId = request.headers.get('Test-User');
    return userId ? { userId } : { error: new Response(null, { status: 401 }) };
  },
  now: () => new Date('2026-12-15T09:00:00Z'),
});
const call = async (user?: string) => {
  const response = await read(new Request('https://teajia.test/api/me/needs-you', { headers: user ? { 'Test-User': user } : {} }), { DB: db as unknown as D1Database }, {});
  return { status: response.status, body: response.status === 200 ? await response.json() as Record<string, Array<Record<string, unknown>>> : null };
};

beforeEach(() => {
  db = new SqliteD1('migrations');
  seedIdentity(db, { userId: 'maya', accountId: 'shop-a' });
  seedIdentity(db, { userId: 'ana', accountId: 'shop-b' });
  db.exec(`
    INSERT INTO events (id, account_id, slug, title, event_date, lifecycle_status, host_user_id) VALUES
      ('bonsai', 'shop-a', 'bonsai', 'Bonsai Heart', '2026-12-19', 'published', 'maya'),
      ('anas', 'shop-b', 'anas', 'Ana''s next table', '2026-12-16', 'published', 'ana'),
      ('gone', 'shop-b', 'gone', 'Called off', '2026-12-20', 'cancelled', 'ana');
    INSERT INTO event_attendees (id, account_id, event_id, full_name, magic_token, status, user_id, claim_expires_at) VALUES
      ('offer', 'shop-a', 'bonsai', 'Ana', 't1', 'waitlist', 'ana', '2026-12-15T11:00:00Z'),
      ('lapsed', 'shop-b', 'anas', 'Maya', 't2', 'waitlist', 'maya', '2026-12-15T08:00:00Z'),
      ('guest', 'shop-b', 'anas', 'Mei', 't3', 'confirmed', NULL, NULL),
      ('guest2', 'shop-b', 'gone', 'Mei', 't4', 'confirmed', NULL, NULL),
      ('asker', 'shop-b', 'anas', 'Lin', 't5', 'requested', NULL, NULL);
    INSERT INTO event_tea_requests (id, account_id, event_id, attendee_id, tea_name, status) VALUES
      ('r1', 'shop-b', 'anas', 'guest', 'Rolled oolong', 'asked'),
      ('r2', 'shop-b', 'anas', 'guest', 'Liu Bao', 'asked'),
      ('r3', 'shop-b', 'anas', 'guest', 'White tea', 'declined'),
      ('r4', 'shop-b', 'gone', 'guest2', 'Liu Bao', 'asked');
  `);
});
afterEach(() => db.close());

it('answers only to a signed-in person', async () => {
  expect((await call()).status).toBe(401);
});

it('gives a guest the seat offered to them while it is still theirs', async () => {
  const { body } = await call('ana');
  expect(body!.seat_offers).toEqual([expect.objectContaining({ id: 'offer', title: 'Bonsai Heart', until: '2026-12-15T11:00:00Z' })]);
  expect((await call('maya')).body!.seat_offers).toEqual([]);
});

it('gives a host the teas guests asked for at their live tables, unanswered only', async () => {
  const { body } = await call('ana');
  expect(body!.tea_asks).toEqual([expect.objectContaining({ table_id: 'anas', count: 2 })]);
  expect((await call('maya')).body!.tea_asks).toEqual([]);
  expect(body!.guest_photos).toEqual([]);
});

it('counts everything that waits, seats asked for included, for the dot on the person icon', async () => {
  expect((await call('ana')).body!.waiting).toBe(3);
  expect((await call('maya')).body!.waiting).toBe(0);
});
