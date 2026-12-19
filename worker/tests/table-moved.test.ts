// A host changes a table's day and hour, and every guest holding a seat is told
// (Adrian, 2026-12-16: "It should notify everyone if you do change the time"):
// the table, the new day and hour on the table's own clock, and the invitation.
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import worker from '../src/index';
import { sendNeedsYouMail } from '../src/needsYouMail';
import { movedLine, sendTableMovedMail } from '../src/tableMoved';
import { SqliteD1, seedIdentity, signedToken } from './helpers/sqliteD1';

const SECRET = 'table-moved-secret';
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
  // Mei has an account; her seat is found by its verified email.
  seedIdentity(db, { userId: 'mei', accountId: 'mei-unused', publicEnabled: false });
  db.sqlite.prepare(`UPDATE users SET email = 'mei@guest.test', email_verified_at = '2026-11-01T00:00:00Z' WHERE id = 'mei'`).run();
  sent = [];
  vi.stubGlobal('fetch', async () => new Response('{}', { status: 200 }));
});
afterEach(() => { vi.unstubAllGlobals(); db.close(); });

async function call(path: string, init: { who?: string; method?: string; body?: unknown } = {}) {
  const headers = new Headers({ 'CF-Connecting-IP': '203.0.113.9' });
  if (init.who) {
    headers.set('Authorization', `Bearer ${await signedToken(SECRET, {
      sub: init.who, name: init.who, email: init.who === 'cy' ? 'cy@host.test' : 'mei@guest.test', active_account_id: `${init.who}-home`, role: 'user',
    })}`);
  }
  if (init.body !== undefined) headers.set('Content-Type', 'application/json');
  return worker.fetch(new Request(`https://worker.test${path}`, {
    method: init.method ?? 'GET', headers, body: init.body === undefined ? undefined : JSON.stringify(init.body),
  }), {
    DB: db, JWT_SECRET: SECRET, APP_URL: 'https://hosts.test',
    FEW_HOSTS_OPEN: 'true', ANYONE_HOSTS_OPEN: 'true', YOUR_TABLE_PAGE_OPEN: 'true',
    RSVP_LIMITER: allow, PUBLIC_MCP_LIMITER: allow, PROVIDER_LIMITER: allow, INQUIRY_LIMITER: allow,
  } as never, { waitUntil: () => undefined } as never);
}
const record = async (to: string, subject: string, html: string) => { sent.push({ to, subject, html }); return true; };
/** Both halves of the five-minute tick, at a chosen moment. */
async function tick(at = new Date()) {
  await sendNeedsYouMail(db as never, record, 'https://hosts.test', at);
  await sendTableMovedMail(db as never, record, 'https://hosts.test', at);
}
const day = (ahead: number) => new Date(Date.now() + ahead * 86_400_000).toISOString().slice(0, 10);
const movesOf = async () => (await (await call('/api/me/needs-you', { who: 'mei' })).json() as { table_moves: Array<Record<string, unknown>> }).table_moves;

/** Cy's table on Bali's clock with three seated guests: Mei (an account), Lin (an email only), Tao (a phone only). */
async function seated() {
  const made = await call('/api/me/tables', { who: 'cy', method: 'POST', body: { date: day(7), time: '16:00', timezone: 'Asia/Makassar', name: 'Oolong at dusk', door: 'link' } });
  expect(made.status, await made.clone().text()).toBe(201);
  const table = await made.json() as { id: string; slug: string };
  for (const guest of [
    { full_name: 'Mei Lin', email: 'mei@guest.test' },
    { full_name: 'Lin Shu', email: 'lin@guest.test' },
    { full_name: 'Tao', phone_number: '+62811222333' },
  ]) {
    const asked = await call(`/api/events/${table.slug}/rsvp`, { method: 'POST', body: guest });
    expect(asked.status, await asked.clone().text()).toBeLessThan(300);
  }
  // The seats were taken a moment before the host changes anything.
  db.sqlite.prepare(`UPDATE event_attendees SET created_at = datetime('now', '-1 hour') WHERE event_id = ?`).run(table.id);
  expect(db.sqlite.prepare(`SELECT count(*) AS n FROM event_attendees WHERE event_id = ? AND status = 'confirmed'`).get(table.id)).toEqual({ n: 3 });
  return table;
}
const move = (id: string, date: string, time: string) => call(`/api/me/tables/${id}`, { who: 'cy', method: 'PUT', body: { date, time } });

it('says the table, the new day and hour on the table\'s own clock', () => {
  expect(movedLine('Oolong at dusk', '2026-12-26T08:00:00.000Z', 'Asia/Makassar'))
    .toBe('Oolong at dusk has moved to Saturday, 26 December at 4:00 in the afternoon, Bali time.');
});

it('tells nobody anything until the day or hour really changes', async () => {
  const table = await seated();
  expect((await call(`/api/me/tables/${table.id}`, { who: 'cy', method: 'PUT', body: { seats: 9 } })).status).toBe(200);
  expect((await move(table.id, day(7), '16:00')).status).toBe(200);
  await tick();
  expect(sent).toEqual([]);
  expect(await movesOf()).toEqual([]);
});

it('tells every guest holding a seat: Needs you and its email for an account, one email for a guest without one', async () => {
  const table = await seated();
  const moved = await move(table.id, day(9), '15:30');
  expect(moved.status, await moved.clone().text()).toBe(200);
  const when = db.sqlite.prepare(`SELECT event_date FROM events WHERE id = ?`).get(table.id) as { event_date: string };
  const says = movedLine('Oolong at dusk', when.event_date, 'Asia/Makassar');
  expect(says).toMatch(/^Oolong at dusk has moved to \w+, \d+ \w+ at 3:30 in the afternoon, Bali time\.$/);

  // In the app: Your Table's Needs you, with the invitation's slug and the new time.
  expect(await movesOf()).toEqual([expect.objectContaining({ title: 'Oolong at dusk', slug: table.slug, event_date: when.event_date, timezone: 'Asia/Makassar' })]);

  await tick();
  const byTo = Object.fromEntries(sent.map(mail => [mail.to, mail]));
  // Each guest with an email is written to once; the guest with only a phone cannot be.
  expect(Object.keys(byTo).sort()).toEqual(['lin@guest.test', 'mei@guest.test']);
  for (const mail of sent) {
    expect(mail.html).toContain(says);
    expect(mail.html).toContain(`href="https://hosts.test/event/${table.slug}"`);
    expect(mail.html).toContain('See the invitation');
    expect(mail.subject).toMatch(/^Oolong at dusk has moved to /);
  }

  // Told once: the next ticks send nothing more.
  sent = [];
  await tick(new Date(Date.now() + 2 * 3_600_000));
  expect(sent).toEqual([]);

  // Once she has looked, it leaves Needs you.
  const seat = (await movesOf())[0].id as string;
  expect((await call(`/api/me/moved/${seat}/seen`, { who: 'mei', method: 'POST' })).status).toBe(200);
  expect(await movesOf()).toEqual([]);

  // A second change is a new thing, told again to both.
  expect((await move(table.id, day(10), '10:00')).status).toBe(200);
  expect(await movesOf()).toHaveLength(1);
  await tick(new Date(Date.now() + 4 * 3_600_000));
  expect(sent.map(mail => mail.to).sort()).toEqual(['lin@guest.test', 'mei@guest.test']);
  expect(sent[0].html).toContain('at 10:00 in the morning, Bali time.');
});

it('never writes while the guest sits at a table that is under way', async () => {
  const table = await seated();
  // Both guests sit at another table right now.
  const start = new Date(Date.now() - 30 * 60_000).toISOString();
  const end = new Date(Date.now() + 60 * 60_000).toISOString();
  db.sqlite.prepare(`INSERT INTO events (id, account_id, slug, title, event_date, event_end_date, timezone, lifecycle_status, host_user_id)
    VALUES ('now', 'cy-home', 'now', 'Tea now', ?, ?, 'UTC', 'published', 'cy')`).run(start, end);
  db.exec(`INSERT INTO event_attendees (id, account_id, event_id, full_name, email, magic_token, status, user_id) VALUES
    ('now-mei', 'cy-home', 'now', 'Mei Lin', 'mei@guest.test', 'now-mei-token', 'confirmed', 'mei'),
    ('now-lin', 'cy-home', 'now', 'Lin Shu', 'lin@guest.test', 'now-lin-token', 'confirmed', NULL);`);
  expect((await move(table.id, day(9), '15:30')).status).toBe(200);
  await tick();
  expect(sent).toEqual([]);
  // After the sit they hear.
  await tick(new Date(Date.parse(end) + 10 * 60_000));
  expect(sent.map(mail => mail.to).sort()).toEqual(['lin@guest.test', 'mei@guest.test']);
});

it('tells no one who gave their seat back, was told no, or sat down after the change', async () => {
  const table = await seated();
  db.sqlite.prepare(`UPDATE event_attendees SET status = 'cancelled' WHERE event_id = ? AND email = 'lin@guest.test'`).run(table.id);
  expect((await move(table.id, day(9), '15:30')).status).toBe(200);
  // A guest who takes a seat after the change already reads the new time on the invitation.
  db.sqlite.prepare(`INSERT INTO event_attendees (id, account_id, event_id, full_name, email, magic_token, status, created_at)
    VALUES ('late', 'cy-home', ?, 'Late Guest', 'late@guest.test', 'late-token', 'confirmed', datetime('now', '+1 minute'))`).run(table.id);
  await tick();
  expect(sent.map(mail => mail.to)).toEqual(['mei@guest.test']);
});
