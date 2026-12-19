import { afterEach, beforeEach, expect, it } from 'vitest';
import { mySeatsRoutes } from '../src/mySeats';
import { seedIdentity, SqliteD1 } from './helpers/sqliteD1';

let db: SqliteD1;
const [[, , list]] = mySeatsRoutes<{ DB: D1Database }>({
  requireUser: async request => {
    const userId = request.headers.get('Test-User');
    return userId ? { userId } : { error: new Response(null, { status: 401 }) };
  },
  now: () => new Date('2026-12-02T09:00:00Z'),
});
const call = async (user?: string) => {
  const response = await list(new Request('https://teajia.test/api/me/seats', { headers: user ? { 'Test-User': user } : {} }), { DB: db as unknown as D1Database }, {});
  return { status: response.status, body: response.status === 200 ? await response.json() as { next: Array<Record<string, unknown>>; past: Array<Record<string, unknown>> } : null };
};

beforeEach(() => {
  db = new SqliteD1('migrations');
  seedIdentity(db, { userId: 'maya', accountId: 'shop-a' });
  seedIdentity(db, { userId: 'jonas', accountId: 'shop-b' });
  db.exec(`
    INSERT INTO events (id, account_id, slug, title, event_date, lifecycle_status, area_hint, location_name) VALUES
      ('sunday', 'shop-a', 'sunday', 'Sunday tea', '2026-12-06', 'published', 'Ubud', 'Jalan Rahasia 12'),
      ('today', 'shop-a', 'today', 'Morning greens', '2026-12-02', 'published', NULL, NULL),
      ('lamplight', 'shop-a', 'lamplight', 'Aged oolongs by lamplight', '2026-11-21', 'completed', 'Sanur', NULL),
      ('gone', 'shop-a', 'gone', 'Called off', '2026-12-09', 'cancelled', NULL, NULL);
    INSERT INTO event_attendees (id, account_id, event_id, full_name, magic_token, status, user_id, attended) VALUES
      ('s1', 'shop-a', 'sunday', 'Maya', 't1', 'requested', 'maya', NULL),
      ('s2', 'shop-a', 'today', 'Maya', 't2', 'confirmed', 'maya', NULL),
      ('s3', 'shop-a', 'lamplight', 'Maya', 't3', 'confirmed', 'maya', 1),
      ('s4', 'shop-a', 'gone', 'Maya', 't4', 'confirmed', 'maya', NULL),
      ('j1', 'shop-a', 'sunday', 'Jonas', 't5', 'confirmed', 'jonas', NULL);
  `);
});
afterEach(() => db.close());

it('answers only to a signed-in person', async () => {
  expect((await call()).status).toBe(401);
});

it('gives a person their next seats soonest first, today included, and their past sits newest first', async () => {
  const { body } = await call('maya');
  expect(body!.next.map(seat => seat.slug)).toEqual(['today', 'sunday']);
  expect(body!.next[1]).toMatchObject({ status: 'requested', area: 'Ubud', title: 'Sunday tea' });
  expect(body!.past.map(seat => seat.slug)).toEqual(['lamplight']);
  expect(body!.past[0]).toMatchObject({ attended: true });
});

it('never answers a cancelled sit, an address, or another person\'s seat', async () => {
  const { body } = await call('maya');
  const all = [...body!.next, ...body!.past];
  expect(all.map(seat => seat.slug)).not.toContain('gone');
  expect(JSON.stringify(all)).not.toContain('Jalan Rahasia');
  expect(all.map(seat => seat.id)).not.toContain('j1');
  expect((await call('jonas')).body!.next.map(seat => seat.id)).toEqual(['j1']);
});

it('counts a table its host finished today as a sit the person was at, not a next seat', async () => {
  db.exec(`UPDATE events SET lifecycle_status = 'completed' WHERE id = 'today'; UPDATE event_attendees SET attended = 1 WHERE id = 's2';`);
  const { body } = await call('maya');
  expect(body!.next.map(seat => seat.slug)).toEqual(['sunday']);
  expect(body!.past.map(seat => seat.slug)).toEqual(['today', 'lamplight']);
});

it('gives a guest who came their own seat link for a finished sit, so the past table opens the after page', async () => {
  db.exec(`INSERT INTO events (id, account_id, slug, title, event_date, lifecycle_status) VALUES
      ('missed', 'shop-a', 'missed', 'A table she missed', '2026-11-10', 'completed');
    INSERT INTO event_attendees (id, account_id, event_id, full_name, magic_token, status, user_id, attended) VALUES
      ('s5', 'shop-a', 'missed', 'Maya', 't6', 'confirmed', 'maya', 0);`);
  const { body } = await call('maya');
  expect(body!.past.map(seat => [seat.slug, seat.after])).toEqual([['lamplight', 't3'], ['missed', undefined]]);
  // A seat still to come carries no link here, and nobody is handed another person's.
  expect(body!.next.every(seat => seat.after === undefined)).toBe(true);
  expect(JSON.stringify((await call('jonas')).body)).not.toContain('t3');
});
