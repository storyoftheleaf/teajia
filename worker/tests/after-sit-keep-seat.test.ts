import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { afterSitRoutes } from '../src/afterSitAccess';
import { seedIdentity, SqliteD1 } from './helpers/sqliteD1';

// A guest who asked for her seat with a name and a WhatsApp number has no
// account behind it. Her thank-you link proves the seat: from the after page
// she keeps the sit in the account she signs into, and then the setup, a
// photo and a word work for her as for any linked guest.

type Env = { DB: D1Database };
let db: SqliteD1;
const photoId = '9dc818e0-c31e-44c5-94ec-c8014694fc1d';
const grantId = '17478d56-6370-44c1-ac4b-9bcd7068b14a';

const routes = afterSitRoutes<Env>({
  requireHost: async request => {
    const accountId = request.headers.get('Test-Host');
    return accountId ? { accountId } : { error: new Response(null, { status: 403 }) };
  },
  requireUser: async request => {
    const userId = request.headers.get('Test-User');
    return userId ? { userId } : { error: new Response(null, { status: 401 }) };
  },
  limit: async () => null,
  optionalUser: async request => request.headers.get('Test-User'),
});

async function call(path: string, user: string | null, body: unknown, params: Record<string, string> = {}, host?: string) {
  const route = routes.find(([verb, pattern]) => verb === 'POST' && pattern === path)!;
  const headers: Record<string, string> = { ...(user ? { 'Test-User': user } : {}), ...(host ? { 'Test-Host': host } : {}) };
  const request = new Request(`https://teajia.test${path}`, { method: 'POST', headers, body: body === undefined ? undefined : JSON.stringify(body) });
  return route[2](request, { DB: db as unknown as D1Database, FIRST_TABLE_OPEN: 'false' } as never, params);
}

async function linkFor(attendeeId: string) {
  const response = await call('/api/admin/events/:eventId/after-sit/:attendeeId', null, undefined, { attendeeId, eventId: 'sit' }, 'shop');
  expect(response.status).toBe(200);
  return (await response.json() as { credential: string }).credential;
}

const keepSit = (user: string | null, credential: string) => call('/api/after-sit/claim', user, { credential });
const recap = (user: string | null, credential: string) => call('/api/after-sit/recap', user, { credential });
const setup = (user: string, credential: string) => call('/api/after-sit/setup', user, { credential, action: 'save' });
const book = (user: string, credential: string, action: string, input: object = {}) =>
  call('/api/after-sit/guest-book', user, { credential, action, ...input });
const seatUser = (id: string) => (db.sqlite.prepare('SELECT user_id FROM event_attendees WHERE id = ?').get(id) as { user_id: string | null }).user_id;
const linkLog = () => db.sqlite.prepare(
  `SELECT action, entity_type, entity_id, account_id, user_email FROM activity_logs WHERE action = 'AFTER_SIT_SEAT_LINKED'`,
).all();

beforeEach(() => {
  db = new SqliteD1('migrations');
  seedIdentity(db, { userId: 'host', accountId: 'shop' });
  seedIdentity(db, { userId: 'aiko', accountId: 'aiko-home' });
  seedIdentity(db, { userId: 'bo', accountId: 'bo-home' });
  seedIdentity(db, { userId: 'held', accountId: 'held-home' });
  db.exec(`
    UPDATE users SET email_verified_at = '2026-12-01' WHERE id IN ('aiko', 'bo', 'held');
    UPDATE users SET name = '' WHERE id = 'aiko';
    INSERT INTO events (id, account_id, slug, title, event_date, lifecycle_status)
    VALUES ('sit', 'shop', 'sit', 'Saturday tea', '2026-12-11', 'completed');
    INSERT INTO event_attendees (id, account_id, event_id, full_name, email, phone_number, user_id, magic_token, status, attended) VALUES
      ('seat-phone', 'shop', 'sit', 'Aiko Tanaka', NULL, '+81900000000', NULL, 'phone-token', 'confirmed', 1),
      ('seat-linked', 'shop', 'sit', 'Bo', 'bo@test.dev', '+15550000001', 'bo', 'bo-token', 'confirmed', 1),
      ('seat-mail', 'shop', 'sit', 'Held', 'held@test.dev', NULL, NULL, 'held-token', 'confirmed', 1);
    INSERT INTO event_tea_menu (id, account_id, event_id, custom_name, brew_order) VALUES
      ('white', 'shop', 'sit', 'Old tree white', 1);
  `);
});

afterEach(() => db.close());

describe('keeping a sit from the thank-you link', () => {
  it('links an unlinked seat to the account she signs into, records it, and opens setup, photo and word', async () => {
    const credential = await linkFor('seat-phone');
    expect(await (await recap(null, credential)).json()).toMatchObject({ seat: 'open' });
    // Before she keeps the sit, the account she signed into is not hers to the seat.
    expect((await setup('aiko', credential)).status).toBe(403);
    expect((await keepSit(null, credential)).status).toBe(401);

    const kept = await keepSit('aiko', credential);
    expect(kept.status).toBe(200);
    expect(await kept.json()).toEqual({ seat: 'yours' });
    expect(seatUser('seat-phone')).toBe('aiko');
    expect(linkLog()).toEqual([{
      action: 'AFTER_SIT_SEAT_LINKED', entity_type: 'event_attendee', entity_id: 'seat-phone', account_id: 'shop', user_email: 'aiko@test.dev',
    }]);
    // A new account from an email code takes the name she gave for her seat.
    expect(db.sqlite.prepare(`SELECT name FROM users WHERE id = 'aiko'`).get()).toEqual({ name: 'Aiko Tanaka' });
    // And the WhatsApp number she gave for it (Adrian, 2026-12-12).
    expect(db.sqlite.prepare(`SELECT phone FROM users WHERE id = 'aiko'`).get()).toEqual({ phone: '+81900000000' });
    expect(await (await recap('aiko', credential)).json()).toMatchObject({ seat: 'yours' });

    // Keep the setup, then a photo with a word, through the same link.
    expect((await setup('aiko', credential)).status).toBe(200);
    db.exec(`INSERT INTO private_kept_setup_photos (account_id, user_id, event_id, id, tea_id, object_key, created_at)
      VALUES ('shop', 'aiko', 'sit', '${photoId}', NULL, 'private-kept-setups/${photoId}.jpg', '2026-12-11')`);
    const withPhoto = await book('aiko', credential, 'entry-save', {
      note: 'The white opened slowly.', photo: { photoId, grantId, description: 'Two cups' },
    });
    expect(withPhoto.status).toBe(201);
    expect(db.sqlite.prepare('SELECT attendee_id, user_id, status FROM session_guest_book_photos').get())
      .toEqual({ attendee_id: 'seat-phone', user_id: 'aiko', status: 'pending' });
    expect(db.sqlite.prepare('SELECT attendee_id, note FROM session_guest_book').get())
      .toEqual({ attendee_id: 'seat-phone', note: 'The white opened slowly.' });

    // A word alone, changed later.
    expect((await book('aiko', credential, 'send', { note: 'Thank you for the white.' })).status).toBe(200);
    expect(db.sqlite.prepare('SELECT note FROM session_guest_book').get()).toEqual({ note: 'Thank you for the white.' });
  });

  it('never writes over a number the account already saved', async () => {
    db.exec(`UPDATE users SET phone = '+6281111' WHERE id = 'aiko'`);
    expect((await keepSit('aiko', await linkFor('seat-phone'))).status).toBe(200);
    expect(db.sqlite.prepare(`SELECT phone FROM users WHERE id = 'aiko'`).get()).toEqual({ phone: '+6281111' });
  });

  it('is a no-op the second time', async () => {
    const credential = await linkFor('seat-phone');
    expect((await keepSit('aiko', credential)).status).toBe(200);
    const again = await keepSit('aiko', credential);
    expect(again.status).toBe(200);
    expect(await again.json()).toEqual({ seat: 'yours' });
    expect(seatUser('seat-phone')).toBe('aiko');
    expect(linkLog()).toHaveLength(1);
  });

  it('refuses a seat another account holds, by link or by its email, and never re-links it', async () => {
    const linked = await linkFor('seat-linked');
    expect(await (await recap(null, linked)).json()).toMatchObject({ seat: 'taken' });
    expect(await (await recap('bo', linked)).json()).toMatchObject({ seat: 'yours' });
    expect((await keepSit('aiko', linked)).status).toBe(409);
    expect(seatUser('seat-linked')).toBe('bo');

    const mail = await linkFor('seat-mail');
    expect(await (await recap('aiko', mail)).json()).toMatchObject({ seat: 'taken' });
    expect((await keepSit('aiko', mail)).status).toBe(409);
    expect(seatUser('seat-mail')).toBeNull();
    // The person the seat's email belongs to may keep it.
    expect((await keepSit('held', mail)).status).toBe(200);
    expect(seatUser('seat-mail')).toBe('held');
    expect(linkLog()).toHaveLength(1);

    // An account that already holds a seat at this sit does not take a second one.
    const phone = await linkFor('seat-phone');
    expect((await keepSit('bo', phone)).status).toBe(409);
    expect(seatUser('seat-phone')).toBeNull();
  });

  it('links nothing for an invalid, unknown or expired link', async () => {
    expect((await keepSit('aiko', 'not-a-link')).status).toBe(404);
    expect((await keepSit('aiko', 'a'.repeat(64))).status).toBe(404);
    const credential = await linkFor('seat-phone');
    db.exec('UPDATE after_sit_access SET expires_at = unixepoch() - 1');
    expect((await keepSit('aiko', credential)).status).toBe(404);
    expect(seatUser('seat-phone')).toBeNull();
    expect(linkLog()).toHaveLength(0);
  });
});
