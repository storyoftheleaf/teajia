// The host hears by email each time a guest asks for a seat or gives one back,
// at a table where the host says yes to each guest; a table that seats anyone
// with the link sends nothing (Adrian, 2026-12-05).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import worker from '../src/index';
import { changeOnGiveBack, hostSeatEmail } from '../src/hostSeatEmail';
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

const day = () => new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10);
async function table(door: 'request' | 'link') {
  const made = await call('/api/me/tables', { who: 'cy', method: 'POST', body: { date: day(), time: '16:00', timezone: 'UTC', name: 'Oolong at dusk', door } });
  expect(made.status, await made.clone().text()).toBe(201);
  return made.json() as Promise<{ id: string; slug: string }>;
}
const ask = (slug: string) => call(`/api/events/${slug}/rsvp`, { method: 'POST', body: { full_name: 'Mei <b>Lin</b>', email: 'mei@guest.test' } });

describe('the host hears about seats by email', () => {
  it('emails the host when a guest asks, and again when they no longer ask', async () => {
    const t = await table('request');
    const asked = await ask(t.slug);
    expect(asked.status, await asked.clone().text()).toBeLessThan(300);
    const { magic_token } = await asked.json();
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ to: 'cy@host.test', subject: 'Mei <b>Lin</b> asks for a seat at Oolong at dusk' });
    expect(sent[0].html).toContain('Mei &lt;b&gt;Lin&lt;/b&gt;');
    expect(sent[0].html).toContain(`https://hosts.test/account/host/${t.id}`);

    const gone = await call(`/api/rsvp/${magic_token}`, { method: 'PUT', body: { cancel: true } });
    expect(gone.status, await gone.clone().text()).toBe(200);
    expect(sent).toHaveLength(2);
    expect(sent[1].subject).toBe('Mei <b>Lin</b> no longer asks for a seat at Oolong at dusk');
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
