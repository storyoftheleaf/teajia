import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import worker from '../src/index';
import { SqliteD1, seedIdentity } from './helpers/sqliteD1';

// Where a sit leads on. The public recap names the tea space it was held in,
// and the after-sit page names the host's page, the public recap and that
// space. Each is a public fact or absent: a published page, a published
// recap, a space shown on Tea spaces by name only. The after-sit gate is the
// one it always was, and nobody else at the table is named.
const allow = { limit: async () => ({ success: true }) };
let db: SqliteD1;

beforeEach(() => {
  db = new SqliteD1('migrations');
  seedIdentity(db, { userId: 'lin-user', accountId: 'shop' });
  seedIdentity(db, { userId: 'mei', accountId: 'mei-home' });
  for (const sql of [
    `UPDATE accounts SET personal_inventory_user_id = 'mei', owner_user_id = 'mei' WHERE id = 'mei-home'`,
    `INSERT INTO saved_locations (id, name, address, map_link, account_id, is_host_table, area_hint, shown_on_spaces) VALUES
      ('garden', 'The garden room', '12 Jalan Secret', 'https://maps.example/secret', 'mei-home', 1, 'Ubud', 1)`,
    `INSERT INTO contributors (id, account_id, user_id, display_name, is_published) VALUES ('lin', 'shop', 'lin-user', 'Lin', 1)`,
    `INSERT INTO contributor_accounts (contributor_id, account_id) VALUES ('lin', 'shop')`,
    `INSERT INTO events (id, account_id, slug, title, event_date, status, lifecycle_status, public_visibility, recap_status, location_id)
    VALUES ('event-1', 'shop', 'autumn-sit', 'Autumn sit', '2026-11-20', 'active', 'completed', 'public', 'published', 'garden')`,
    `INSERT INTO event_post_session (id, account_id, event_id, session_notes) VALUES ('recap-1', 'shop', 'event-1', 'Three oolongs.')`,
    `INSERT INTO event_contributors (id, event_id, account_id, contributor_id, role, is_public)
    VALUES ('lead', 'event-1', 'shop', 'lin', 'lead_host', 1)`,
    `INSERT INTO event_attendees (id, account_id, event_id, full_name, email, status, attended, magic_token) VALUES
      ('seat-ana', 'shop', 'event-1', 'Ana Lim', 'ana@test.dev', 'confirmed', 1, 'token-ana-1'),
      ('seat-ben', 'shop', 'event-1', 'Benedikt Ito', 'ben@test.dev', 'confirmed', 1, 'token-ben-1'),
      ('seat-gone', 'shop', 'event-1', 'Cy Away', 'cy@test.dev', 'confirmed', 0, 'token-gone-1')`,
  ]) db.sqlite.exec(sql);
});
afterEach(() => db.close());

function call(path: string, body?: unknown) {
  return worker.fetch(new Request(`https://worker.test${path}`, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { 'CF-Connecting-IP': '203.0.113.9', ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) },
    body: body === undefined ? undefined : JSON.stringify(body),
  }), {
    DB: db, JWT_SECRET: 'sit-doors-secret', AFTER_SIT_LIMITER: allow, RSVP_LIMITER: allow, PUBLIC_MCP_LIMITER: allow, PROVIDER_LIMITER: allow, INQUIRY_LIMITER: allow,
  } as never, { waitUntil: () => undefined } as never);
}

async function afterSit(token = 'token-ana-1') {
  const link = await call(`/api/rsvp/${token}/after-sit`, {});
  if (link.status !== 200) return link;
  const { credential } = await link.json() as { credential: string };
  return call('/api/after-sit/recap', { credential });
}

describe('the public recap', () => {
  it('names the tea space it was held in only while that space is shown, and never where it is', async () => {
    const shown = await call('/api/public/sit-recaps/autumn-sit');
    expect(shown.status, await shown.clone().text()).toBe(200);
    const text = await shown.clone().text();
    expect((await shown.json() as { recap: { space: unknown } }).recap.space).toEqual({ id: 'garden', name: 'The garden room' });
    for (const secret of ['Jalan', 'maps.example', 'address', 'map_link']) expect(text).not.toContain(secret);

    db.sqlite.exec(`UPDATE saved_locations SET shown_on_spaces = 0 WHERE id = 'garden'`);
    const hidden = await call('/api/public/sit-recaps/autumn-sit');
    expect((await hidden.json() as { recap: { space: unknown } }).recap.space).toBeNull();
  });
});

describe('after the sit', () => {
  it('leads to the host’s page, the public recap and the shown space, and names nobody else who came', async () => {
    const response = await afterSit();
    expect(response.status, await response.clone().text()).toBe(200);
    const text = await response.clone().text();
    expect(await response.json()).toMatchObject({
      event: { id: 'event-1' },
      host: { slug: 'lin', name: 'Lin' },
      recap_slug: 'autumn-sit',
      space: { id: 'garden', name: 'The garden room' },
    });
    for (const secret of ['Jalan', 'maps.example', 'Benedikt', 'Cy Away', 'ben@test.dev', 'vendor', 'supplier']) expect(text).not.toContain(secret);
  });

  it('offers none of them once the page, the recap or the space is no longer public', async () => {
    db.sqlite.exec(`
      UPDATE contributors SET is_published = 0, unpublished_at = '2026-12-01' WHERE id = 'lin';
      UPDATE events SET recap_status = 'draft' WHERE id = 'event-1';
      UPDATE saved_locations SET shown_on_spaces = 0 WHERE id = 'garden';
    `);
    const response = await afterSit();
    expect(response.status).toBe(200);
    const body = await response.json() as Record<string, unknown>;
    expect(body).toMatchObject({ event: { id: 'event-1' } });
    for (const key of ['host', 'recap_slug', 'space']) expect(body).not.toHaveProperty(key);
  });

  it('a recap on a private sit is not linked, though its guest still opens their own page', async () => {
    db.sqlite.exec(`UPDATE events SET public_visibility = 'unlisted' WHERE id = 'event-1'`);
    const body = await (await afterSit()).json() as Record<string, unknown>;
    expect(body).toMatchObject({ event: { id: 'event-1' }, host: { slug: 'lin' } });
    expect(body).not.toHaveProperty('recap_slug');
  });

  it('opens for the same seats as before: not a guest who did not come, not a made-up link', async () => {
    expect((await afterSit('token-gone-1')).status).toBe(404);
    expect((await afterSit('no-such-token')).status).toBe(404);
    expect((await call('/api/after-sit/recap', { credential: 'a'.repeat(64) })).status).toBe(404);
  });
});
