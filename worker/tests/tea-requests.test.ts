import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { teaRequestRoutes, OPEN_TEA_REQUESTS_PER_GUEST } from '../src/teaRequests';
import { seedIdentity, SqliteD1 } from './helpers/sqliteD1';

type Env = { DB: D1Database };
let db: SqliteD1;

const routes = teaRequestRoutes<Env>({
  requireHost: async request => {
    const accountId = request.headers.get('Test-Host');
    return accountId ? { accountId } : { error: new Response(null, { status: 403 }) };
  },
});

async function call(method: string, pattern: string, params: Record<string, string>, body?: unknown, headers: Record<string, string> = {}, query = '') {
  const route = routes.find(([verb, path]) => verb === method && path === pattern);
  if (!route) throw new Error(`no route ${method} ${pattern}`);
  const request = new Request(`https://teajia.test/x${query}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  return route[2](request, { DB: db as unknown as D1Database }, params);
}

const ask = (token: string, body: unknown) => call('POST', '/api/rsvp/:token/tea-requests', { token }, body);
const mine = (token: string) => call('GET', '/api/rsvp/:token/tea-requests', { token });
const hostList = (eventId: string, account = 'shop-a') => call('GET', '/api/admin/events/:id/tea-requests', { id: eventId }, undefined, { 'Test-Host': account });
const answer = (eventId: string, requestId: string, value: string, account = 'shop-a') =>
  call('POST', '/api/admin/events/:id/tea-requests/:requestId', { id: eventId, requestId }, { answer: value }, { 'Test-Host': account });

beforeEach(() => {
  db = new SqliteD1('migrations');
  seedIdentity(db, { userId: 'host', accountId: 'shop-a' });
  seedIdentity(db, { userId: 'other', accountId: 'shop-b' });
  db.exec(`
    INSERT INTO events (id, account_id, slug, title, event_date, lifecycle_status) VALUES
      ('sit', 'shop-a', 'sit', 'New teas', '2099-12-12T15:30', 'published'),
      ('done', 'shop-a', 'done', 'Old sit', '2020-01-01', 'completed');
    INSERT INTO event_attendees (id, account_id, event_id, full_name, magic_token, status) VALUES
      ('guest', 'shop-a', 'sit', 'Sophie Laurent', 'guest-token', 'requested'),
      ('turned-down', 'shop-a', 'sit', 'No Seat', 'denied-token', 'denied'),
      ('past', 'shop-a', 'done', 'Was There', 'past-token', 'confirmed');
    INSERT INTO products (id, account_id, type, product_name, status, is_public, shown_in_shop) VALUES
      ('ya-bao', 'shop-a', 'White', 'Ya Bao Cake', 'Active', 1, 1),
      ('hidden', 'shop-a', 'Red', 'Private Red', 'Active', 0, 0),
      ('elsewhere', 'shop-b', 'Oolong', 'Other Shop Oolong', 'Active', 1, 1);
    INSERT INTO event_tea_menu (id, account_id, event_id, custom_name, brew_order) VALUES
      ('first', 'shop-a', 'sit', 'Mi Lan Xiang', 1);
  `);
});

afterEach(() => db.close());

describe('a guest asks for a tea', () => {
  it('asks by shop tea or by name, and does not ask twice for the same tea', async () => {
    const shop = await ask('guest-token', { product_id: 'ya-bao' });
    expect(shop.status).toBe(201);
    expect((await shop.json() as { request: { name: string; status: string } }).request).toMatchObject({ name: 'Ya Bao Cake', status: 'asked' });
    expect((await ask('guest-token', { product_id: 'ya-bao' })).status).toBe(200);
    expect((await ask('guest-token', { name: '  Old   Liu Bao ' })).status).toBe(201);
    const list = await (await mine('guest-token')).json() as { requests: { name: string }[] };
    expect(list.requests.map(row => row.name)).toEqual(['Ya Bao Cake', 'Old Liu Bao']);
  });

  it('never reaches a tea the shop does not show, or another account\'s tea', async () => {
    expect((await ask('guest-token', { product_id: 'hidden' })).status).toBe(400);
    expect((await ask('guest-token', { product_id: 'elsewhere' })).status).toBe(400);
    const found = await (await call('GET', '/api/rsvp/:token/tea-requests/search', { token: 'guest-token' }, undefined, {}, '?q=e')).json();
    expect(found).toEqual({ teas: [] });
    const search = await (await call('GET', '/api/rsvp/:token/tea-requests/search', { token: 'guest-token' }, undefined, {}, '?q=ya bao')).json() as { teas: { id: string }[] };
    expect(search.teas.map(tea => tea.id)).toEqual(['ya-bao']);
  });

  it('refuses a turned-down seat, a sit that is over, and a bare name', async () => {
    expect((await ask('denied-token', { name: 'Dancong' })).status).toBe(404);
    expect((await ask('past-token', { name: 'Dancong' })).status).toBe(404);
    expect((await ask('nobody', { name: 'Dancong' })).status).toBe(404);
    expect((await ask('guest-token', { name: ' ' })).status).toBe(400);
  });

  it('holds only a few open requests at once', async () => {
    for (let i = 0; i < OPEN_TEA_REQUESTS_PER_GUEST; i++) expect((await ask('guest-token', { name: `Tea ${i}` })).status).toBe(201);
    expect((await ask('guest-token', { name: 'One more' })).status).toBe(409);
  });
});

describe('the host answers', () => {
  it('accepting adds the tea at the end of the pouring order, once', async () => {
    const asked = await (await ask('guest-token', { product_id: 'ya-bao' })).json() as { request: { id: string } };
    const list = await (await hostList('sit')).json() as { requests: { asked_by: string; status: string }[] };
    expect(list.requests).toEqual([expect.objectContaining({ asked_by: 'Sophie', status: 'asked', name: 'Ya Bao Cake' })]);
    expect((await (await answer('sit', asked.request.id, 'accept')).json() as { status: string }).status).toBe('accepted');
    expect((await answer('sit', asked.request.id, 'accept')).status).toBe(200);
    const menu = db.sqlite.prepare("SELECT product_id, custom_name, brew_order FROM event_tea_menu WHERE event_id = 'sit' ORDER BY brew_order").all();
    expect(menu).toEqual([
      { product_id: null, custom_name: 'Mi Lan Xiang', brew_order: 1 },
      { product_id: 'ya-bao', custom_name: null, brew_order: 2 },
    ]);
    const guestSees = await (await mine('guest-token')).json() as { requests: { status: string }[] };
    expect(guestSees.requests[0].status).toBe('accepted');
  });

  it('declining adds nothing, and another shop sees and answers nothing', async () => {
    const asked = await (await ask('guest-token', { name: 'Dancong' })).json() as { request: { id: string } };
    expect((await (await hostList('sit', 'shop-b')).json() as { requests: unknown[] }).requests).toEqual([]);
    expect((await answer('sit', asked.request.id, 'accept', 'shop-b')).status).toBe(404);
    expect((await (await answer('sit', asked.request.id, 'decline')).json() as { status: string }).status).toBe('declined');
    expect(db.sqlite.prepare("SELECT COUNT(*) AS n FROM event_tea_menu WHERE event_id = 'sit'").get()).toEqual({ n: 1 });
    expect((await call('GET', '/api/admin/events/:id/tea-requests', { id: 'sit' }, undefined)).status).toBe(403);
  });
});
