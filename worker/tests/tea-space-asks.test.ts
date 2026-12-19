// Hosting a table at someone else's tea space (Adrian, 2026-12-05): a host
// may pick any shown space; the table waits, unseen, until the space's owner
// says yes. Nothing of the space's address or way in reaches the table.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import worker from '../src/index';
import { SqliteD1, seedIdentity, signedToken } from './helpers/sqliteD1';

const SECRET = 'tea-space-asks-secret';
const allow = { limit: async () => ({ success: true }) };
let db: SqliteD1;

beforeEach(() => {
  db = new SqliteD1('migrations');
  for (const who of ['ana', 'cy']) {
    seedIdentity(db, { userId: who, accountId: `${who}-unused`, publicEnabled: false });
    db.sqlite.prepare('UPDATE users SET name = ?, host_approved_at = ? WHERE id = ?').run(who === 'ana' ? 'Ana Lestari' : 'Cy', '2026-11-26T00:00:00Z', who);
    db.sqlite.prepare(`INSERT INTO accounts (id, slug, name, kind, status, public_enabled, owner_user_id,
        personal_inventory_user_id, host_approved_at) VALUES (?, ?, ?, 'master', 'active', 0, ?, ?, '2026-11-26T00:00:00Z')`)
      .run(`${who}-home`, `${who}-home`, `${who} chest`, who, who);
    db.sqlite.prepare(`INSERT INTO account_members (account_id, user_id, role, status) VALUES (?, ?, 'owner', 'active')`).run(`${who}-home`, who);
  }
  db.sqlite.exec(`INSERT INTO saved_locations (id, account_id, name, address, map_link, is_host_table, area_hint, shown_on_spaces) VALUES
    ('garden', 'ana-home', 'The garden room', '12 Jalan Secret', 'https://maps.example/secret', 1, 'Ubud, near the market', 1),
    ('hidden', 'ana-home', 'The back room', '12 Jalan Secret', NULL, 1, 'Ubud', 0)`);
});
afterEach(() => db.close());

async function call(path: string, init: { who?: string; method?: string; body?: unknown } = {}) {
  const headers = new Headers({ 'CF-Connecting-IP': '203.0.113.9' });
  if (init.who) {
    headers.set('Authorization', `Bearer ${await signedToken(SECRET, {
      sub: init.who, name: init.who, email: `${init.who}@test.dev`, active_account_id: `${init.who}-home`, role: 'user',
    })}`);
  }
  if (init.body !== undefined) headers.set('Content-Type', 'application/json');
  return worker.fetch(new Request(`https://worker.test${path}`, {
    method: init.method ?? 'GET', headers, body: init.body === undefined ? undefined : JSON.stringify(init.body),
  }), {
    DB: db, JWT_SECRET: SECRET, APP_URL: 'https://hosts.test',
    FEW_HOSTS_OPEN: 'true', YOUR_TABLE_PLACE_OPEN: 'true', TEA_HOUSES_OPEN: 'true',
    RSVP_LIMITER: allow, PUBLIC_MCP_LIMITER: allow, PROVIDER_LIMITER: allow, INQUIRY_LIMITER: allow,
  } as never, { waitUntil: () => undefined } as never);
}

const when = () => ({ date: new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10), time: '16:00', timezone: 'UTC', name: 'Oolong at dusk' });
const event = (id: string) => db.sqlite.prepare('SELECT status, lifecycle_status, area_hint, location_id, address_text, map_link FROM events WHERE id = ?').get(id);

describe('hosting at someone else’s tea space', () => {
  it('holds the table shut and asks the owner, with the space’s area and nothing of its way', async () => {
    const made = await call('/api/me/tables', { who: 'cy', method: 'POST', body: { ...when(), place_id: 'garden' } });
    expect(made.status, await made.clone().text()).toBe(201);
    const table = await made.json();
    expect(table.space_ask).toEqual({ status: 'asked', space: 'The garden room', owner: null });
    expect(event(table.id)).toEqual({ status: 'draft', lifecycle_status: 'draft', area_hint: 'Ubud, near the market', location_id: null, address_text: null, map_link: null });
    expect((await call(`/api/events/${table.slug}/public`)).status).toBe(404);

    const mine = await (await call('/api/me/tables', { who: 'cy' })).json();
    expect(mine.tables[0]).toMatchObject({ space_ask: 'asked', space_ask_name: 'The garden room' });

    const asks = (await (await call('/api/me/space-asks', { who: 'ana' })).json()).asks;
    expect(asks).toEqual([expect.objectContaining({ space: 'The garden room', table: 'Oolong at dusk', seats: 6, host: 'Cy' })]);
    expect((await (await call('/api/me/space-asks', { who: 'cy' })).json()).asks).toEqual([]);

    // Only the owner answers.
    expect((await call(`/api/me/space-asks/${asks[0].id}`, { who: 'cy', method: 'POST', body: { answer: 'yes' } })).status).toBe(404);
    const yes = await call(`/api/me/space-asks/${asks[0].id}`, { who: 'ana', method: 'POST', body: { answer: 'yes' } });
    expect(yes.status, await yes.clone().text()).toBe(200);
    expect((await yes.json()).asks).toEqual([]);
    expect(event(table.id)).toMatchObject({ status: 'active', lifecycle_status: 'published' });
    const open = await call(`/api/events/${table.slug}/public`);
    expect(open.status).toBe(200);
    const page = await open.text();
    expect(page).not.toContain('Jalan Secret');
    expect(page).not.toContain('maps.example');
    // Its card: the space by name and photographs, never where it is.
    expect(JSON.parse(page).tea_space).toEqual({ id: 'garden', name: 'The garden room', photos: [] });
  });

  it('not this time keeps the table shut, and an answer is given once', async () => {
    const table = await (await call('/api/me/tables', { who: 'cy', method: 'POST', body: { ...when(), place_id: 'garden' } })).json();
    const [ask] = (await (await call('/api/me/space-asks', { who: 'ana' })).json()).asks;
    expect((await call(`/api/me/space-asks/${ask.id}`, { who: 'ana', method: 'POST', body: { answer: 'maybe' } })).status).toBe(400);
    expect((await call(`/api/me/space-asks/${ask.id}`, { who: 'ana', method: 'POST', body: { answer: 'no' } })).status).toBe(200);
    expect(event(table.id)).toMatchObject({ status: 'draft' });
    expect((await call(`/api/me/space-asks/${ask.id}`, { who: 'ana', method: 'POST', body: { answer: 'yes' } })).status).toBe(404);
    expect(event(table.id)).toMatchObject({ status: 'draft' });
    expect((await (await call('/api/me/tables', { who: 'cy' })).json()).tables[0].space_ask).toBe('no');
  });

  it('the host takes back a table told not this time, so it is not a draft forever', async () => {
    const table = await (await call('/api/me/tables', { who: 'cy', method: 'POST', body: { ...when(), place_id: 'garden' } })).json();
    const [ask] = (await (await call('/api/me/space-asks', { who: 'ana' })).json()).asks;
    await call(`/api/me/space-asks/${ask.id}`, { who: 'ana', method: 'POST', body: { answer: 'no' } });
    expect((await call(`/api/me/tables/${table.id}/withdraw`, { who: 'ana', method: 'PUT' })).status).toBe(404);
    expect((await call(`/api/me/tables/${table.id}/withdraw`, { who: 'cy', method: 'PUT' })).status).toBe(200);
    expect(event(table.id)).toMatchObject({ status: 'closed', lifecycle_status: 'cancelled' });
    expect((await (await call('/api/me/tables', { who: 'cy' })).json()).tables[0].space_ask).toBe('withdrawn');
  });

  it('the host takes back an ask still waiting, and the owner no longer sees it', async () => {
    const table = await (await call('/api/me/tables', { who: 'cy', method: 'POST', body: { ...when(), place_id: 'garden' } })).json();
    expect((await call(`/api/me/tables/${table.id}/withdraw`, { who: 'cy', method: 'PUT' })).status).toBe(200);
    expect(event(table.id)).toMatchObject({ lifecycle_status: 'cancelled' });
    expect((await (await call('/api/me/space-asks', { who: 'ana' })).json()).asks).toEqual([]);
    expect((await (await call('/api/me/tables', { who: 'cy' })).json()).tables[0].space_ask).toBe('withdrawn');
  });

  it('a table at the host’s own space has no ask to take back', async () => {
    const own = await (await call('/api/me/tables', { who: 'ana', method: 'POST', body: { ...when(), place_id: 'garden' } })).json();
    expect((await call(`/api/me/tables/${own.id}/withdraw`, { who: 'ana', method: 'PUT' })).status).toBe(409);
    expect(event(own.id)).toMatchObject({ lifecycle_status: 'published' });
  });

  it('refuses a space that is not shown, and makes no table', async () => {
    expect((await call('/api/me/tables', { who: 'cy', method: 'POST', body: { ...when(), place_id: 'hidden' } })).status).toBe(404);
    expect(db.sqlite.prepare("SELECT COUNT(*) AS n FROM events").get()).toEqual({ n: 0 });
  });

  it('the owner’s own space still opens at once', async () => {
    const made = await (await call('/api/me/tables', { who: 'ana', method: 'POST', body: { ...when(), place_id: 'garden' } })).json();
    expect(made.space_ask).toBeUndefined();
    expect(event(made.id)).toMatchObject({ status: 'active', location_id: 'garden' });
    const shown = await (await call(`/api/events/${made.slug}/public`)).json();
    expect(shown.tea_space).toEqual({ id: 'garden', name: 'The garden room', photos: [] });
    expect(shown.location_id).toBeUndefined();
    expect(shown.space_place_id).toBeUndefined();
    // Hidden from the spaces page, the space leaves no trace on the table's page.
    db.sqlite.exec("UPDATE saved_locations SET shown_on_spaces = 0 WHERE id = 'garden'");
    expect((await (await call(`/api/events/${made.slug}/public`)).json()).tea_space).toBeNull();
  });

  it('a guest with a seat may write to the host on WhatsApp, on the number the host keeps', async () => {
    db.sqlite.exec("UPDATE accounts SET whatsapp_number = '+62 811 000 111' WHERE id = 'ana-home'");
    const made = await (await call('/api/me/tables', { who: 'ana', method: 'POST', body: { ...when(), door: 'request' } })).json();
    const eventId = made.id;
    db.sqlite.prepare(`INSERT INTO event_attendees (id, event_id, account_id, full_name, status, magic_token, created_at)
      VALUES ('seat-1', ?, 'ana-home', 'Guest', 'requested', 'tok-1', datetime('now'))`).run(eventId);
    const asked = await (await call('/api/rsvp/tok-1')).json();
    expect(asked.attendee.host_whatsapp).toBeNull();
    db.sqlite.exec("UPDATE event_attendees SET status = 'confirmed' WHERE id = 'seat-1'");
    expect((await (await call('/api/rsvp/tok-1')).json()).attendee.host_whatsapp).toBe('+62 811 000 111');
  });
});
