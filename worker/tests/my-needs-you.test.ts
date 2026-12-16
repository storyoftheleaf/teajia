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

it('asks a host to save who came once a table with guests has ended, until it is saved', async () => {
  db.exec(`
    INSERT INTO events (id, account_id, slug, title, event_date, event_end_date, timezone, lifecycle_status, host_user_id) VALUES
      ('ended', 'shop-a', 'ended', 'Rain tea', '2026-12-14T16:00:00Z', '2026-12-14T18:00:00Z', 'UTC', 'published', 'maya'),
      ('empty', 'shop-a', 'empty', 'Nobody came', '2026-12-13T16:00:00Z', '2026-12-13T18:00:00Z', 'UTC', 'published', 'maya'),
      ('done', 'shop-a', 'done', 'Closed by hand', '2026-12-12T16:00:00Z', '2026-12-12T18:00:00Z', 'UTC', 'completed', 'maya'),
      ('later', 'shop-a', 'later', 'Tonight', '2026-12-15T16:00:00Z', '2026-12-15T18:00:00Z', 'UTC', 'published', 'maya');
    INSERT INTO event_attendees (id, account_id, event_id, full_name, magic_token, status) VALUES
      ('e1', 'shop-a', 'ended', 'Mei', 't6', 'confirmed'),
      ('e2', 'shop-a', 'ended', 'Lin', 't7', 'confirmed'),
      ('d1', 'shop-a', 'done', 'Kay', 't9', 'confirmed'),
      ('l1', 'shop-a', 'later', 'Jo', 't8', 'confirmed');
  `);
  const { body } = await call('maya');
  expect(body!.who_came).toEqual([expect.objectContaining({ table_id: 'ended', title: 'Rain tea', count: 2 }), expect.objectContaining({ table_id: 'done', count: 1 })]);
  expect(body!.waiting).toBe(2);
  db.exec(`UPDATE event_attendees SET attended = 1 WHERE id = 'e1'; UPDATE event_attendees SET attended = 0 WHERE id = 'e2';`);
  expect((await call('maya')).body!.who_came.map(t => t.table_id)).toEqual(['done']);
});

it('tells a person they were tagged in a guest photo until they look', async () => {
  db.exec(`
    PRAGMA foreign_keys = OFF;
    INSERT INTO event_attendees (id, account_id, event_id, full_name, magic_token, status, user_id) VALUES
      ('ana-seat', 'shop-a', 'bonsai', 'Ana', 't9', 'confirmed', 'ana'),
      ('maya-seat', 'shop-a', 'bonsai', 'Maya', 't10', 'confirmed', 'maya');
    UPDATE event_attendees SET attended = 1 WHERE id IN ('ana-seat', 'maya-seat');
    UPDATE events SET lifecycle_status = 'completed', recap_status = 'published', public_visibility = 'public' WHERE id = 'bonsai';
    UPDATE accounts SET status = 'active', public_enabled = 1 WHERE id = 'shop-a';
    INSERT INTO event_post_session (id, account_id, event_id) VALUES ('ps1', 'shop-a', 'bonsai');
    INSERT INTO sit_photo_public_permissions (id, account_id, user_id, event_id, photo_id, attendee_id, audience, credit, offered_at) VALUES
      ('pp1', 'shop-a', 'maya', 'bonsai', 'ph1', 'maya-seat', 'public_recap', 'Maya', '2026-12-15T08:00:00Z'),
      ('pp2', 'shop-a', 'maya', 'bonsai', 'ph2', 'maya-seat', 'public_recap', 'Maya', '2026-12-15T08:00:00Z');
    INSERT INTO sit_photo_tags (account_id, event_id, permission_id, kind, ref, created_at) VALUES
      ('shop-a', 'bonsai', 'pp1', 'person', 'ana-seat', '2026-12-15T08:00:00Z'),
      ('shop-a', 'bonsai', 'pp1', 'person', 'maya-seat', '2026-12-15T08:00:00Z'),
      ('shop-a', 'bonsai', 'pp2', 'tea', 'ana-seat', '2026-12-15T08:00:00Z');
    INSERT INTO session_guest_book_photos (id, account_id, event_id, attendee_id, user_id, photo_id, alt_text, status, offered_at, show_name) VALUES
      ('g1', 'shop-a', 'bonsai', 'maya-seat', 'maya', 'ph1', 'x', 'included', '2026-12-15T08:00:00Z', 1),
      ('g2', 'shop-a', 'bonsai', 'maya-seat', 'maya', 'ph2', 'x', 'included', '2026-12-15T08:00:00Z', 1);
  `);
  db.exec(`UPDATE events SET recap_status = 'draft' WHERE id = 'bonsai'`);
  expect((await call('ana')).body!.tagged, 'nothing to look at until the recap is published').toEqual([]);
  db.exec(`UPDATE events SET recap_status = 'published' WHERE id = 'bonsai'`);
  const ana = await call('ana');
  expect(ana.body!.tagged).toEqual([expect.objectContaining({ id: 'pp1', by: 'Maya', title: 'Bonsai Heart', slug: 'bonsai' })]);
  expect((await call('maya')).body!.tagged, 'never for the one who took it').toEqual([]);

  const [, [, , seen]] = myNeedsYouRoutes<{ DB: D1Database }>({
    requireUser: async request => ({ userId: request.headers.get('Test-User')! }),
    now: () => new Date('2026-12-15T09:00:00Z'),
  });
  await seen(new Request('https://teajia.test/api/me/tagged/pp1/seen', { method: 'POST', headers: { 'Test-User': 'maya' } }), { DB: db as unknown as D1Database }, { permissionId: 'pp1' });
  expect((await call('ana')).body!.tagged, 'someone else cannot mark it seen').toHaveLength(1);
  await seen(new Request('https://teajia.test/api/me/tagged/pp1/seen', { method: 'POST', headers: { 'Test-User': 'ana' } }), { DB: db as unknown as D1Database }, { permissionId: 'pp1' });
  expect((await call('ana')).body!.tagged).toEqual([]);
});

it("tells a shop's owner of teas asked back and article offers, and anyone of a connection ask", async () => {
  db.exec(`
    PRAGMA foreign_keys = OFF;
    UPDATE account_members SET role = 'owner' WHERE account_id = 'shop-b' AND user_id = 'ana';
    UPDATE account_members SET role = 'staff' WHERE account_id = 'shop-a' AND user_id = 'maya';
    INSERT INTO products (id, account_id, product_name, given_name, type) VALUES ('liubao', 'shop-b', 'Liu Bao 2008', 'Old Liu Bao', 'Dark');
    INSERT INTO restock_requests (id, account_id, product_id, requester_user_id, status, created_at) VALUES
      ('rs1', 'shop-b', 'liubao', 'maya', 'open', '2026-12-14 08:00:00'),
      ('rs2', 'shop-b', 'liubao', 'ana', 'open', '2026-12-14 09:00:00');
    INSERT INTO host_article_offers (id, account_id, writer_user_id, submission_id, title, body, photo_ids, credit, author_name, status) VALUES
      ('ao1', 'shop-b', 'maya', 's1', 'Rain on the roof', 'x', '[]', 1, 'Maya', 'offered'),
      ('ao2', 'shop-b', 'maya', 's2', 'Old news', 'x', '[]', 0, NULL, 'declined');
    INSERT INTO connection_invites (id, from_user_id, to_user_id, status, created_at) VALUES
      ('ci1', 'ana', 'maya', 'pending', '2026-12-15T08:00:00Z'),
      ('ci2', 'ana', 'maya', 'accepted', '2026-12-14T08:00:00Z');
  `);
  const ana = (await call('ana')).body!;
  expect(ana.restock).toEqual([expect.objectContaining({ product_id: 'liubao', name: 'Old Liu Bao', count: 2 })]);
  expect(ana.article_offers).toEqual([expect.objectContaining({ id: 'ao1', title: 'Rain on the roof', by: 'Maya' })]);
  expect(ana.connect_asks).toEqual([]);
  const maya = (await call('maya')).body!;
  expect(maya.restock, 'staff are not the owner').toEqual([]);
  expect(maya.connect_asks).toEqual([expect.objectContaining({ id: 'ci1', name: 'ana' })]);
  expect(maya.waiting).toBe(1);
});
