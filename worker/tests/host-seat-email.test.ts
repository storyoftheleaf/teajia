// The host hears of seat asks in one batched note from Your Table's Needs you
// (Adrian, 2026-12-15: sixteen asks must not be sixteen emails), and of a seat
// given back on its own; a table that seats anyone with the link sends nothing.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import worker from '../src/index';
import { changeOnGiveBack, hostSeatEmail } from '../src/hostSeatEmail';
import { sendNeedsYouMail } from '../src/needsYouMail';
import { SqliteD1, seedIdentity, signedToken } from './helpers/sqliteD1';

const SECRET = 'host-seat-email-secret';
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
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    if (String(url).includes('resend')) sent.push(JSON.parse(String(init.body)));
    return new Response('{}', { status: 200 });
  });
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
    DB: db, JWT_SECRET: SECRET, APP_URL: 'https://hosts.test', RESEND_API_KEY: 'k', SENDER_EMAIL: 'tables@teajia.test',
    FEW_HOSTS_OPEN: 'true', ANYONE_HOSTS_OPEN: 'true',
    RSVP_LIMITER: allow, PUBLIC_MCP_LIMITER: allow, PROVIDER_LIMITER: allow, INQUIRY_LIMITER: allow,
  } as never, { waitUntil: () => undefined } as never);
}

/** The five-minute tick as the cron runs it, through the real email sender. */
const cronTick = () => worker.scheduled({ scheduledTime: Date.now(), cron: '*/5 * * * *' } as never, {
  DB: db, APP_URL: 'https://hosts.test', RESEND_API_KEY: 'k', SENDER_EMAIL: 'tables@teajia.test',
} as never, { waitUntil: () => undefined } as never);
/** The same tick at a chosen moment. */
const tick = (at: Date) => sendNeedsYouMail(db as never, async (to, subject, html) => { sent.push({ to, subject, html }); return true; }, 'https://hosts.test', at);
const day = () => new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10);
async function table(door: 'request' | 'link') {
  const made = await call('/api/me/tables', { who: 'cy', method: 'POST', body: { date: day(), time: '16:00', timezone: 'UTC', name: 'Oolong at dusk', door } });
  expect(made.status, await made.clone().text()).toBe(201);
  return made.json() as Promise<{ id: string; slug: string }>;
}
const ask = (slug: string) => call(`/api/events/${slug}/rsvp`, { method: 'POST', body: { full_name: 'Mei <b>Lin</b>', email: 'mei@guest.test' } });

describe('the host hears about seats by email', () => {
  it('tells the host of asks in one batched note, not one email each', async () => {
    const t = await table('request');
    const asked = await ask(t.slug);
    expect(asked.status, await asked.clone().text()).toBeLessThan(300);
    const second = await call(`/api/events/${t.slug}/rsvp`, { method: 'POST', body: { full_name: 'Jo', email: 'jo@guest.test' } });
    expect(second.status, await second.clone().text()).toBeLessThan(300);
    const { magic_token } = await asked.json();
    expect(sent, 'an ask waits in Your Table; no email of its own').toHaveLength(0);

    await cronTick();
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ to: 'cy@host.test', subject: 'Two people ask for a seat at Oolong at dusk' });
    expect(sent[0].html).toContain('https://hosts.test/account');

    const gone = await call(`/api/rsvp/${magic_token}`, { method: 'PUT', body: { cancel: true } });
    expect(gone.status, await gone.clone().text()).toBe(200);
    expect(sent, 'withdrawing sends nothing').toHaveLength(1);
  });

  it('holds what is new for an hour after a note, then sends it together', async () => {
    const t = await table('request');
    await ask(t.slug);
    const now = Date.now();
    await tick(new Date(now));
    expect(sent).toHaveLength(1);
    await call(`/api/events/${t.slug}/rsvp`, { method: 'POST', body: { full_name: 'Jo', email: 'jo@guest.test' } });
    await call(`/api/events/${t.slug}/rsvp`, { method: 'POST', body: { full_name: 'Ana', email: 'ana@guest.test' } });
    await tick(new Date(now + 30 * 60_000));
    expect(sent, 'within the hour').toHaveLength(1);
    await tick(new Date(now + 61 * 60_000));
    expect(sent).toHaveLength(2);
    expect(sent[1].subject).toBe('Two people ask for a seat at Oolong at dusk');
    await tick(new Date(now + 125 * 60_000));
    expect(sent, 'each ask is told once').toHaveLength(2);
  });

  it('sends nothing to someone who chose never, or while they sit', async () => {
    const t = await table('request');
    await ask(t.slug);
    db.sqlite.prepare(`INSERT INTO needs_you_mail (user_id, email) VALUES ('cy', 'never')`).run();
    await tick(new Date());
    expect(sent).toHaveLength(0);
    db.sqlite.prepare(`UPDATE needs_you_mail SET email = 'now' WHERE user_id = 'cy'`).run();
    const now = new Date(Date.now() + 10 * 60_000);
    const live = await call('/api/me/tables', { who: 'cy', method: 'POST', body: { date: now.toISOString().slice(0, 10), time: now.toISOString().slice(11, 16), timezone: 'UTC', name: 'Now', door: 'link' } });
    expect(live.status, await live.clone().text()).toBe(201);
    await tick(new Date(now.getTime() + 15 * 60_000));
    expect(sent, 'not during a sit').toHaveLength(0);
    await tick(new Date(now.getTime() + 6 * 3_600_000));
    expect(sent, 'after the sit').toHaveLength(1);
  });

  it('sends nothing at a table that seats anyone with the link', async () => {
    const t = await table('link');
    const seated = await ask(t.slug);
    expect(seated.status, await seated.clone().text()).toBeLessThan(300);
    expect(sent).toHaveLength(0);
  });
});

describe('the words', () => {
  it('names a give-back by the seat the guest held', () => {
    expect(changeOnGiveBack('confirmed')).toBe('gave_back');
    expect(changeOnGiveBack('requested')).toBe('withdrew');
    expect(changeOnGiveBack('waitlist')).toBe('withdrew');
    expect(changeOnGiveBack('denied')).toBeNull();
    expect(hostSeatEmail('gave_back', { guest: ' ', table: null, table_id: 't 1' }, 'https://x.test/').subject).toBe('A guest gave back a seat at your table');
    expect(hostSeatEmail('asked', { guest: 'Mei\r\nBcc: x', table: 'Dusk', table_id: 't' }, 'https://x.test').subject).toBe('Mei Bcc: x asks for a seat at Dusk');
  });
});

describe('after the table', () => {
  it('asks the host the day after a table with guests to save who came, until they do', async () => {
    db.sqlite.exec(`
      INSERT INTO events (id, account_id, slug, title, event_date, event_end_date, timezone, lifecycle_status, host_user_id)
        VALUES ('done', 'cy-home', 'done', 'Rain tea', '2026-12-10T16:00:00Z', '2026-12-10T18:00:00Z', 'UTC', 'published', 'cy');
      INSERT INTO event_attendees (id, account_id, event_id, full_name, magic_token, status)
        VALUES ('d1', 'cy-home', 'done', 'Mei', 'td1', 'confirmed');
    `);
    await tick(new Date('2026-12-10T20:00:00Z'));
    expect(sent, 'not the evening it ended').toHaveLength(0);
    await tick(new Date('2026-12-12T09:00:00Z'));
    expect(sent).toHaveLength(1);
    expect(sent[0].subject).toBe('Save who came at Rain tea, so your guests can open their after-sit page');
  });

  it("tells a shop's owner of a tea asked back and an article offered, and a person of a connection ask", async () => {
    seedIdentity(db, { userId: 'mei', accountId: 'mei-unused', publicEnabled: false });
    db.sqlite.prepare('UPDATE users SET email = ?, name = ? WHERE id = ?').run('mei@guest.test', 'Mei', 'mei');
    db.sqlite.exec(`
      PRAGMA foreign_keys = OFF;
      INSERT INTO products (id, account_id, product_name, type) VALUES ('liubao', 'cy-home', 'Liu Bao 2008', 'Dark');
      INSERT INTO restock_requests (id, account_id, product_id, requester_user_id, status) VALUES ('rs1', 'cy-home', 'liubao', 'mei', 'open');
      INSERT INTO host_article_offers (id, account_id, writer_user_id, submission_id, title, body, photo_ids, credit, status)
        VALUES ('ao1', 'cy-home', 'mei', 's1', 'Rain on the roof', 'x', '[]', 0, 'offered');
      INSERT INTO connection_invites (id, from_user_id, to_user_id, status, created_at) VALUES ('ci1', 'cy', 'mei', 'pending', '2026-12-11T08:00:00Z');
    `);
    await tick(new Date('2026-12-11T09:00:00Z'));
    const cy = sent.filter(mail => mail.to === 'cy@host.test');
    expect(cy).toHaveLength(1);
    expect(cy[0].html).toContain('Someone asks for Liu Bao 2008 to come back.');
    expect(cy[0].html).toContain('A host offered an article: Rain on the roof.');
    const mei = sent.filter(mail => mail.to === 'mei@guest.test');
    expect(mei.map(mail => mail.subject)).toEqual(['Cy asks to connect with you on Teajia']);
  });

  it('tells a guest once of a photograph from the sit they are in', async () => {
    seedIdentity(db, { userId: 'mei', accountId: 'mei-unused', publicEnabled: false });
    db.sqlite.prepare('UPDATE users SET email = ? WHERE id = ?').run('mei@guest.test', 'mei');
    db.sqlite.exec(`
      PRAGMA foreign_keys = OFF;
      UPDATE accounts SET status = 'active', public_enabled = 1 WHERE id = 'cy-home';
      INSERT INTO events (id, account_id, slug, title, event_date, event_end_date, timezone, lifecycle_status, recap_status, public_visibility, host_user_id)
        VALUES ('sat', 'cy-home', 'sat', 'Rain tea', '2026-12-10T16:00:00Z', '2026-12-10T18:00:00Z', 'UTC', 'completed', 'published', 'public', 'cy');
      INSERT INTO event_post_session (id, account_id, event_id) VALUES ('ps1', 'cy-home', 'sat');
      INSERT INTO event_attendees (id, account_id, event_id, full_name, magic_token, status, user_id, attended) VALUES
        ('mei-seat', 'cy-home', 'sat', 'Mei', 'tm', 'confirmed', 'mei', 1),
        ('cy-seat', 'cy-home', 'sat', 'Cy', 'tc', 'confirmed', 'cy', 1);
      INSERT INTO sit_photo_public_permissions (id, account_id, user_id, event_id, photo_id, attendee_id, audience, credit, offered_at)
        VALUES ('pp1', 'cy-home', 'cy', 'sat', 'ph1', 'cy-seat', 'public_recap', 'Cy', '2026-12-11T08:00:00Z');
      INSERT INTO session_guest_book_photos (id, account_id, event_id, attendee_id, user_id, photo_id, alt_text, status, offered_at, show_name)
        VALUES ('g1', 'cy-home', 'sat', 'cy-seat', 'cy', 'ph1', 'x', 'included', '2026-12-11T08:00:00Z', 1);
      INSERT INTO sit_photo_tags (account_id, event_id, permission_id, kind, ref, created_at) VALUES
        ('cy-home', 'sat', 'pp1', 'person', 'mei-seat', '2026-12-11T08:00:00Z'),
        ('cy-home', 'sat', 'pp1', 'person', 'cy-seat', '2026-12-11T08:00:00Z');
      UPDATE event_attendees SET attended = 1 WHERE event_id = 'sat';
    `);
    await tick(new Date('2026-12-11T09:00:00Z'));
    const mei = sent.filter(mail => mail.to === 'mei@guest.test');
    expect(mei).toHaveLength(1);
    expect(mei[0].subject).toBe('You are in a photograph from Rain tea');
    expect(sent.filter(mail => mail.to === 'cy@host.test'), 'never the one who took it').toHaveLength(0);
    await tick(new Date('2026-12-11T11:00:00Z'));
    expect(sent.filter(mail => mail.to === 'mei@guest.test'), 'told once').toHaveLength(1);
  });
});
