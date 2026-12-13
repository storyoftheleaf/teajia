// The pour invite (Adrian, 2026-12-13): a host asks someone to share their
// teas at a gathering. The link shows the gathering without its address; the
// person says yes with the window they will be there, or not this time. A
// yes shows them as pouring on the gathering's page.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import worker from '../src/index';
import { SqliteD1, seedIdentity, signedToken } from './helpers/sqliteD1';

const SECRET = 'gathering-pourers-secret';
const allow = { limit: async () => ({ success: true }) };
let db: SqliteD1;

beforeEach(() => {
  db = new SqliteD1('migrations');
  seedIdentity(db, { userId: 'mei', accountId: 'mei-unused', publicEnabled: false });
  db.sqlite.prepare('UPDATE users SET name = ?, host_approved_at = ? WHERE id = ?').run('Mei', '2026-11-26T00:00:00Z', 'mei');
  db.sqlite.prepare(`INSERT INTO accounts (id, slug, name, kind, status, public_enabled, owner_user_id,
      personal_inventory_user_id, host_approved_at) VALUES ('mei-home', 'mei-home', 'Mei chest', 'master', 'active', 0, 'mei', 'mei', '2026-11-26T00:00:00Z')`).run();
  db.sqlite.prepare(`INSERT INTO account_members (account_id, user_id, role, status) VALUES ('mei-home', 'mei', 'owner', 'active')`).run();
  for (const [id, name] of [['sam', ''], ['kai', 'Kai']]) {
    db.sqlite.prepare(`INSERT INTO users (id, email, username, name, password_hash, role) VALUES (?, ?, NULL, ?, '', 'user')`).run(id, `${id}@test.dev`, name);
  }
});
afterEach(() => db.close());

async function call(path: string, init: { method?: string; body?: unknown; as?: string | null } = {}) {
  const headers = new Headers({ 'CF-Connecting-IP': '203.0.113.9' });
  const who = init.as === undefined ? 'mei' : init.as;
  if (who) {
    headers.set('Authorization', `Bearer ${await signedToken(SECRET, {
      sub: who, name: who, email: `${who}@test.dev`, active_account_id: who === 'mei' ? 'mei-home' : undefined, role: 'user',
    })}`);
  }
  if (init.body !== undefined) headers.set('Content-Type', 'application/json');
  return worker.fetch(new Request(`https://worker.test${path}`, {
    method: init.method ?? 'GET', headers, body: init.body === undefined ? undefined : JSON.stringify(init.body),
  }), {
    DB: db, JWT_SECRET: SECRET, APP_URL: 'https://hosts.test', FEW_HOSTS_OPEN: 'true',
    RSVP_LIMITER: allow, PUBLIC_MCP_LIMITER: allow, PROVIDER_LIMITER: allow, INQUIRY_LIMITER: allow,
  } as never, { waitUntil: () => undefined } as never);
}

const day = () => new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10);

async function gathering() {
  const made = await call('/api/me/tables', { method: 'POST', body: {
    date: day(), time: '15:00', timezone: 'UTC', door: 'request', name: 'Winter teas', area: 'Sayan, Ubud',
    timing: { kind: 'free_flow', until: '20:00', pourers_by: '14:30' },
  } });
  expect(made.status, await made.clone().text()).toBe(201);
  return made.json() as Promise<{ id: string; slug: string }>;
}

async function invite(id: string, name = 'Sam') {
  const answer = await call(`/api/me/tables/${id}/pourers`, { method: 'POST', body: { name } });
  expect(answer.status, await answer.clone().text()).toBe(200);
  const { pourers } = await answer.json();
  return pourers[pourers.length - 1] as { id: string; token: string; name: string; status: string };
}

describe('the pour invite', () => {
  it('shows the gathering and its timing, never the address', async () => {
    const { id } = await gathering();
    const sam = await invite(id);
    expect(sam).toMatchObject({ name: 'Sam', status: 'invited' });
    const read = await call(`/api/pour/${sam.token}`, { as: null });
    expect(read.status).toBe(200);
    const { invite: shown } = await read.json();
    expect(shown).toMatchObject({
      status: 'invited', host: 'Mei', title: 'Winter teas', start: '15:00', until: '20:00',
      timing_kind: 'free_flow', pourers_by: '14:30', area: 'Sayan, Ubud', invited_name: 'Sam', answer: null,
    });
    expect(JSON.stringify(shown)).not.toMatch(/address|map_url|way_in/);
  });

  it('a yes needs a signed-in person and a window inside the gathering', async () => {
    const { id, slug } = await gathering();
    const sam = await invite(id);
    expect((await call(`/api/pour/${sam.token}/answer`, { method: 'POST', as: null, body: { answer: 'yes', arrive_from: '15:00', arrive_until: '18:00' } })).status).toBe(401);
    expect((await call(`/api/pour/${sam.token}/answer`, { method: 'POST', as: 'sam', body: { answer: 'yes' } })).status).toBe(400);
    expect((await call(`/api/pour/${sam.token}/answer`, { method: 'POST', as: 'sam', body: { answer: 'yes', arrive_from: '18:00', arrive_until: '15:00' } })).status).toBe(400);
    expect((await call(`/api/pour/${sam.token}/answer`, { method: 'POST', as: 'sam', body: { answer: 'yes', arrive_from: '20:30', arrive_until: '21:00' } })).status).toBe(400);

    const yes = await call(`/api/pour/${sam.token}/answer`, { method: 'POST', as: 'sam', body: {
      answer: 'yes', arrive_from: '15:00', arrive_until: '18:00', needs: 'A kettle and a low table', name: 'Sam Lee',
    } });
    expect(yes.status, await yes.clone().text()).toBe(200);
    expect((await yes.json()).invite).toMatchObject({ status: 'yes', answered_by_you: true, answer: { arrive_from: '15:00', arrive_until: '18:00', needs: 'A kettle and a low table' } });
    // The name given becomes the account's, which had none.
    expect(db.sqlite.prepare('SELECT name FROM users WHERE id = ?').get('sam')).toEqual({ name: 'Sam Lee' });

    const host = await (await call(`/api/me/tables/${id}/pourers`)).json();
    expect(host.pourers[0]).toMatchObject({ name: 'Sam Lee', status: 'yes', arrive_from: '15:00', arrive_until: '18:00' });
    const page = await (await call(`/api/events/${slug}/public`, { as: null })).json();
    expect(page.pouring).toEqual([{ name: 'Sam Lee', path: null }]);
  });

  it('stays with the person who answered; the host cannot answer their own', async () => {
    const { id } = await gathering();
    const sam = await invite(id);
    expect((await call(`/api/pour/${sam.token}/answer`, { method: 'POST', body: { answer: 'yes', arrive_from: '15:00', arrive_until: '16:00' } })).status).toBe(409);
    await call(`/api/pour/${sam.token}/answer`, { method: 'POST', as: 'sam', body: { answer: 'yes', arrive_from: '15:00', arrive_until: '16:00' } });
    expect((await call(`/api/pour/${sam.token}/answer`, { method: 'POST', as: 'kai', body: { answer: 'no' } })).status).toBe(409);
    const changed = await call(`/api/pour/${sam.token}/answer`, { method: 'POST', as: 'sam', body: { answer: 'no' } });
    expect((await changed.json()).invite).toMatchObject({ status: 'no', answer: { arrive_from: null } });
  });

  it('not this time needs no sign-in, and a taken-back invite opens to nothing', async () => {
    const { id } = await gathering();
    const sam = await invite(id);
    const no = await call(`/api/pour/${sam.token}/answer`, { method: 'POST', as: null, body: { answer: 'no' } });
    expect(no.status).toBe(200);
    const kai = await invite(id, 'Kai');
    const back = await call(`/api/me/tables/${id}/pourers/${kai.id}/withdraw`, { method: 'PUT' });
    expect((await back.json()).pourers.map((p: { name: string }) => p.name)).toEqual(['Sam']);
    expect((await call(`/api/pour/${kai.token}`, { as: null })).status).toBe(404);
    expect((await call(`/api/pour/not-a-token`, { as: null })).status).toBe(404);
  });

  it('only the host sees and makes invites', async () => {
    const { id } = await gathering();
    expect((await call(`/api/me/tables/${id}/pourers`, { as: 'kai' })).status).not.toBe(200);
  });
});

describe('their place', () => {
  it('lists the gatherings someone said yes to pour at, with their hours', async () => {
    const { id, slug } = await gathering();
    const sam = await invite(id);
    expect((await (await call('/api/me/pouring', { as: 'sam' })).json()).pourings).toEqual([]);
    await call(`/api/pour/${sam.token}/answer`, { method: 'POST', as: 'sam', body: { answer: 'yes', arrive_from: '15:00', arrive_until: '18:00' } });
    const { pourings } = await (await call('/api/me/pouring', { as: 'sam' })).json();
    expect(pourings).toMatchObject([{ title: 'Winter teas', slug, area: 'Sayan, Ubud', arrive_from: '15:00', arrive_until: '18:00', host: 'Mei' }]);
    expect((await call('/api/me/pouring', { as: null })).status).toBe(401);
  });
});
