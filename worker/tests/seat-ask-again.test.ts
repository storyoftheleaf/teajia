// "I really should be there" (Adrian, 2026-12-16): a guest a person declined at
// their own table may ask that host once more, with an optional line. It goes
// to that host only, through the channel a first ask already has.
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import worker from '../src/index';
import { sendNeedsYouMail } from '../src/needsYouMail';
import { SqliteD1, seedIdentity, signedToken } from './helpers/sqliteD1';

const SECRET = 'seat-ask-again-secret';
const allow = { limit: async () => ({ success: true }) };
let db: SqliteD1;
let sent: Array<{ to: string; subject: string; html: string }>;

beforeEach(() => {
  db = new SqliteD1('migrations');
  seedIdentity(db, { userId: 'cy', accountId: 'cy-unused', publicEnabled: false });
  db.sqlite.prepare('UPDATE users SET name = ?, email = ?, host_approved_at = ? WHERE id = ?').run('Cy', 'cy@host.test', '2026-11-26T00:00:00Z', 'cy');
  db.sqlite.prepare(`INSERT INTO accounts (id, slug, name, kind, status, public_enabled, owner_user_id,
      personal_inventory_user_id, host_approved_at) VALUES ('cy-home', 'cy-home', 'Cy chest', 'master', 'active', 0, 'cy', 'cy', '2026-11-26T00:00:00Z')`).run();
  db.sqlite.prepare(`INSERT INTO account_members (account_id, user_id, role, status) VALUES ('cy-home', 'cy', 'owner', 'active')`).run();
  sent = [];
  vi.stubGlobal('fetch', async () => new Response('{}', { status: 200 }));
});
afterEach(() => { vi.unstubAllGlobals(); db.close(); });

async function call(path: string, init: { who?: string; method?: string; body?: unknown } = {}) {
  const headers = new Headers({ 'CF-Connecting-IP': '203.0.113.9' });
  if (init.who) {
    headers.set('Authorization', `Bearer ${await signedToken(SECRET, {
      sub: init.who, name: init.who, email: 'cy@host.test', active_account_id: `${init.who}-home`, role: 'user',
    })}`);
  }
  if (init.body !== undefined) headers.set('Content-Type', 'application/json');
  return worker.fetch(new Request(`https://worker.test${path}`, {
    method: init.method ?? 'GET', headers, body: init.body === undefined ? undefined : JSON.stringify(init.body),
  }), {
    DB: db, JWT_SECRET: SECRET, APP_URL: 'https://hosts.test',
    FEW_HOSTS_OPEN: 'true', ANYONE_HOSTS_OPEN: 'true',
    RSVP_LIMITER: allow, PUBLIC_MCP_LIMITER: allow, PROVIDER_LIMITER: allow, INQUIRY_LIMITER: allow,
  } as never, { waitUntil: () => undefined } as never);
}
const tick = (at: Date) => sendNeedsYouMail(db as never, async (to, subject, html) => { sent.push({ to, subject, html }); return true; }, 'https://hosts.test', at);
const day = () => new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10);

/** Cy's table by request, Mei asks, Cy says no. Answers Mei's seat link and the ids. */
async function declined() {
  const made = await call('/api/me/tables', { who: 'cy', method: 'POST', body: { date: day(), time: '16:00', timezone: 'UTC', name: 'Oolong at dusk', door: 'request' } });
  expect(made.status, await made.clone().text()).toBe(201);
  const table = await made.json() as { id: string; slug: string };
  const asked = await call(`/api/events/${table.slug}/rsvp`, { method: 'POST', body: { full_name: 'Mei Lin', email: 'mei@guest.test', notes: 'No dairy, please' } });
  expect(asked.status, await asked.clone().text()).toBeLessThan(300);
  const seat = db.sqlite.prepare(`SELECT id, magic_token FROM event_attendees WHERE event_id = ?`).get(table.id) as { id: string; magic_token: string };
  await tick(new Date());
  sent = [];
  const no = await call(`/api/me/tables/${table.id}/guests/${seat.id}/no`, { who: 'cy', method: 'PUT' });
  expect(no.status, await no.clone().text()).toBe(200);
  return { table, seat };
}
const page = async (token: string) => (await (await call(`/api/rsvp/${token}`)).json() as { attendee: Record<string, unknown> }).attendee;
const hostGuests = async (tableId: string) => (await (await call(`/api/me/tables/${tableId}`, { who: 'cy' })).json() as { guests: Array<Record<string, unknown>> }).guests;

it('offers the second ask to a guest a person declined, and to nobody before the no', async () => {
  const { seat } = await declined();
  expect(await page(seat.magic_token)).toMatchObject({ status: 'denied', may_ask_again: true, asked_again: false });
});

it('puts the seat back in front of that host with the guest\'s line, and tells the host afresh', async () => {
  const { table, seat } = await declined();
  const again = await call(`/api/rsvp/${seat.magic_token}/ask-again`, { method: 'POST', body: { note: '  I am your cousin,\n in town this week only ' } });
  expect(again.status, await again.clone().text()).toBe(200);
  expect(await again.json()).toEqual({ ok: true, status: 'requested' });

  expect(await page(seat.magic_token)).toMatchObject({ status: 'requested', may_ask_again: false, asked_again: true });
  // The host's own table page: waiting again, with the line; the first note is kept.
  expect(await hostGuests(table.id)).toEqual([expect.objectContaining({
    id: seat.id, status: 'requested', note: 'No dairy, please', asked_again: true, asked_again_note: 'I am your cousin, in town this week only',
  })]);
  // The host was already told of the first ask; the second is told again, to the host alone.
  await tick(new Date(Date.now() + 2 * 3_600_000));
  expect(sent.map(mail => mail.to)).toEqual(['cy@host.test']);
  expect(sent[0].subject).toBe('Someone asks for a seat at Oolong at dusk');

  // The host can now say yes as to any guest who asks.
  const yes = await call(`/api/me/tables/${table.id}/guests/${seat.id}/yes`, { who: 'cy', method: 'PUT' });
  expect(yes.status, await yes.clone().text()).toBe(200);
  expect((await page(seat.magic_token)).status).toBe('confirmed');
});

it('takes no words at all: one tap is enough', async () => {
  const { table, seat } = await declined();
  expect((await call(`/api/rsvp/${seat.magic_token}/ask-again`, { method: 'POST' })).status).toBe(200);
  expect(await hostGuests(table.id)).toEqual([expect.objectContaining({ status: 'requested', asked_again: true, asked_again_note: null })]);
});

it('is once only: a second no is the answer', async () => {
  const { table, seat } = await declined();
  expect((await call(`/api/rsvp/${seat.magic_token}/ask-again`, { method: 'POST', body: {} })).status).toBe(200);
  expect((await call(`/api/me/tables/${table.id}/guests/${seat.id}/no`, { who: 'cy', method: 'PUT' })).status).toBe(200);
  expect(await page(seat.magic_token)).toMatchObject({ status: 'denied', may_ask_again: false, asked_again: true });
  const twice = await call(`/api/rsvp/${seat.magic_token}/ask-again`, { method: 'POST', body: { note: 'Please' } });
  expect(twice.status).toBe(409);
  expect((await page(seat.magic_token)).status).toBe('denied');
});

it('refuses a line that is too long, a seat nobody declined, a shop\'s session, and a table already begun', async () => {
  const { table, seat } = await declined();
  expect((await call(`/api/rsvp/${seat.magic_token}/ask-again`, { method: 'POST', body: { note: 'x'.repeat(281) } })).status).toBe(400);
  expect((await call('/api/rsvp/no-such-seat/ask-again', { method: 'POST', body: {} })).status).toBe(409);

  // A shop's own session keeps the shop's answer: nothing to ask again.
  seedIdentity(db, { userId: 'owner', accountId: 'shop' });
  db.exec(`INSERT INTO events (id, account_id, slug, title, event_date, lifecycle_status) VALUES ('shop-sit', 'shop', 'shop-sit', 'Shop sit', '2099-01-01T10:00:00Z', 'published');
    INSERT INTO event_attendees (id, account_id, event_id, full_name, magic_token, status) VALUES ('shop-seat', 'shop', 'shop-sit', 'Lin', 'shop-token', 'denied');`);
  expect((await call('/api/rsvp/shop-token/ask-again', { method: 'POST', body: {} })).status).toBe(409);

  // Once the table has begun there is nothing left to ask for.
  db.sqlite.prepare(`UPDATE events SET event_date = '2020-01-01T10:00:00Z' WHERE id = ?`).run(table.id);
  expect((await page(seat.magic_token)).may_ask_again).toBe(false);
  expect((await call(`/api/rsvp/${seat.magic_token}/ask-again`, { method: 'POST', body: {} })).status).toBe(409);
});
