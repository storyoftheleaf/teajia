// Tea spaces, step 2 (todo/plans/tea-spaces.md): each tea space has one
// photograph, seen by its host alone, and a new table can be made in one of
// the host's tea spaces. The photograph is kept under venue-guide/, so it is
// never served by its bare address, and it never reaches a public answer.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import worker from '../src/index';
import { SqliteD1, seedIdentity, signedToken } from './helpers/sqliteD1';

const SECRET = 'tea-space-photo-secret';
const allow = { limit: async () => ({ success: true }) };
let db: SqliteD1;

class Bucket {
  objects = new Map<string, unknown>();
  async put(key: string, value: unknown) { this.objects.set(key, value); }
  async get() { return null; }
  async delete() {}
}
let bucket: Bucket;

function jpeg() {
  const parts: number[] = [0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00,
    0xff, 0xc0, 0x00, 0x11, 0x08, 0x01, 0x00, 0x01, 0x00, 0x03, 0x01, 0x22, 0x00, 0x02, 0x11, 0x01, 0x03, 0x11, 0x01,
    0xff, 0xda, 0x00, 0x0c, 0x03, 0x01, 0x00, 0x02, 0x11, 0x03, 0x11, 0x00, 0x3f, 0x00];
  for (let i = 0; i < 64; i += 1) parts.push(0x12);
  parts.push(0xff, 0xd9);
  return new Uint8Array(parts);
}

beforeEach(() => {
  db = new SqliteD1('migrations');
  bucket = new Bucket();
  for (const who of ['ana', 'cy']) {
    seedIdentity(db, { userId: who, accountId: `${who}-unused`, publicEnabled: false });
    db.sqlite.prepare('UPDATE users SET name = ?, host_approved_at = ? WHERE id = ?').run(who, '2026-11-26T00:00:00Z', who);
    db.sqlite.prepare(`INSERT INTO accounts (id, slug, name, kind, status, public_enabled, owner_user_id,
        personal_inventory_user_id, host_approved_at) VALUES (?, ?, ?, 'master', 'active', 0, ?, ?, '2026-11-26T00:00:00Z')`)
      .run(`${who}-home`, `${who}-home`, `${who} chest`, who, who);
    db.sqlite.prepare(`INSERT INTO account_members (account_id, user_id, role, status) VALUES (?, ?, 'owner', 'active')`).run(`${who}-home`, who);
  }
  db.sqlite.exec(`INSERT INTO saved_locations (id, account_id, name, address, is_host_table, area_hint) VALUES
    ('garden', 'ana-home', 'The garden room', '12 Jalan Secret', 1, 'Ubud, near the market'),
    ('studio', 'ana-home', 'The studio', '3 Jalan Studio', 1, 'Ubud, by the river'),
    ('kept', 'ana-home', 'A kept place', '9 Jalan Kept', 0, NULL),
    ('cys', 'cy-home', 'Cy room', '1 Jalan Cy', 1, 'Sanur')`);
});
afterEach(() => db.close());

async function call(path: string, init: { who?: string; method?: string; body?: unknown; form?: FormData } = {}) {
  const headers = new Headers({ 'CF-Connecting-IP': '203.0.113.9' });
  if (init.who) {
    headers.set('Authorization', `Bearer ${await signedToken(SECRET, {
      sub: init.who, name: init.who, email: `${init.who}@test.dev`, active_account_id: `${init.who}-home`, role: 'user',
    })}`);
  }
  if (init.body !== undefined) headers.set('Content-Type', 'application/json');
  return worker.fetch(new Request(`https://worker.test${path}`, {
    method: init.method ?? 'GET', headers,
    body: init.form ?? (init.body === undefined ? undefined : JSON.stringify(init.body)),
  }), {
    DB: db, JWT_SECRET: SECRET, MEDIA_BUCKET: bucket, APP_URL: 'https://hosts.test',
    FEW_HOSTS_OPEN: 'true', YOUR_TABLE_PLACE_OPEN: 'true', TEA_HOUSES_OPEN: 'true',
    RSVP_LIMITER: allow, PUBLIC_MCP_LIMITER: allow, PROVIDER_LIMITER: allow, INQUIRY_LIMITER: allow,
  } as never, { waitUntil: () => undefined } as never);
}

const photo = () => {
  const form = new FormData();
  form.set('file', new File([jpeg()], 'space.jpg', { type: 'image/jpeg' }));
  return form;
};

describe('a tea space’s photograph', () => {
  it('is kept private under venue-guide/, signed for the host, and can be taken out', async () => {
    const added = await call('/api/me/your-table/garden/photo', { who: 'ana', method: 'POST', form: photo() });
    expect(added.status, await added.clone().text()).toBe(201);
    const garden = (await added.json()).places.find((place: { id: string }) => place.id === 'garden');
    expect(garden.photo_url).toMatch(/^https:\/\/media\.teajia\.co\/accounts\/ana-home\/venue-guide\/[^?]+\?exp=\d+&for=host&sig=[a-f0-9]+$/);
    expect([...bucket.objects.keys()]).toEqual([expect.stringMatching(/^accounts\/ana-home\/venue-guide\//)]);
    const stored = db.sqlite.prepare("SELECT venue_guide FROM saved_locations WHERE id = 'garden'").get() as { venue_guide: string };
    expect(JSON.parse(stored.venue_guide)).toEqual({ steps: [], space_image_url: expect.not.stringContaining('sig=') });

    const read = await (await call('/api/me/your-table', { who: 'ana' })).json();
    expect(read.places.find((place: { id: string }) => place.id === 'studio').photo_url).toBeNull();
    expect(read.places.find((place: { id: string }) => place.id === 'garden').photo_url).toContain('for=host');

    const cleared = await call('/api/me/your-table/garden/photo', { who: 'ana', method: 'DELETE' });
    expect(cleared.status).toBe(200);
    expect((await cleared.json()).places.find((place: { id: string }) => place.id === 'garden').photo_url).toBeNull();
    expect(db.sqlite.prepare("SELECT venue_guide FROM saved_locations WHERE id = 'garden'").get()).toEqual({ venue_guide: null });
  });

  it('keeps a way in already there when the photograph is added', async () => {
    db.sqlite.prepare("UPDATE saved_locations SET venue_guide = ? WHERE id = 'garden'")
      .run(JSON.stringify({ steps: [{ description: 'Blue gate' }], parking_notes: 'Behind the bakery' }));
    await call('/api/me/your-table/garden/photo', { who: 'ana', method: 'POST', form: photo() });
    const guide = JSON.parse((db.sqlite.prepare("SELECT venue_guide FROM saved_locations WHERE id = 'garden'").get() as { venue_guide: string }).venue_guide);
    expect(guide).toMatchObject({ steps: [{ description: 'Blue gate' }], parking_notes: 'Behind the bakery' });
    await call('/api/me/your-table/garden/photo', { who: 'ana', method: 'DELETE' });
    const after = JSON.parse((db.sqlite.prepare("SELECT venue_guide FROM saved_locations WHERE id = 'garden'").get() as { venue_guide: string }).venue_guide);
    expect(after).toEqual({ steps: [{ description: 'Blue gate' }], parking_notes: 'Behind the bakery' });
  });

  it('only for the host’s own tea space, and never on the public spaces page', async () => {
    expect((await call('/api/me/your-table/cys/photo', { who: 'ana', method: 'POST', form: photo() })).status).toBe(404);
    expect((await call('/api/me/your-table/kept/photo', { who: 'ana', method: 'POST', form: photo() })).status).toBe(404);
    expect((await call('/api/me/your-table/garden/photo', { method: 'POST', form: photo() })).status).toBe(401);
    expect(bucket.objects.size).toBe(0);

    await call('/api/me/your-table/garden/photo', { who: 'ana', method: 'POST', form: photo() });
    await call('/api/me/your-table/garden/shown', { who: 'ana', method: 'PUT', body: { shown: true } });
    const page = await (await call('/api/tea-spaces')).text();
    // By its name and area, never the point (Adrian, 2026-12-04); the private photograph never goes there.
    expect(page).toContain('The garden room');
    expect(page).toContain('Ubud, near the market');
    expect(page).not.toContain('venue-guide');
  });
});

describe('making a table in a tea space', () => {
  const when = () => ({ date: new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10), time: '16:00', timezone: 'UTC' });

  it('puts the new table in the space chosen', async () => {
    const made = await call('/api/me/tables', { who: 'ana', method: 'POST', body: { ...when(), place_id: 'studio' } });
    expect(made.status, await made.clone().text()).toBe(201);
    const { id } = await made.json();
    expect(db.sqlite.prepare('SELECT location_id FROM events WHERE id = ?').get(id)).toEqual({ location_id: 'studio' });
    const list = await (await call('/api/me/tables', { who: 'ana' })).json();
    expect(list.tables[0].space_id).toBe('studio');
  });

  it('with none chosen, the table is made as before', async () => {
    const made = await call('/api/me/tables', { who: 'ana', method: 'POST', body: when() });
    expect(made.status).toBe(201);
    expect(db.sqlite.prepare('SELECT location_id FROM events WHERE id = ?').get((await made.json()).id)).toEqual({ location_id: null });
  });

  it('refuses someone else’s space or a place that is not a tea space, and makes no table', async () => {
    for (const place_id of ['cys', 'kept', 'nowhere']) {
      expect((await call('/api/me/tables', { who: 'ana', method: 'POST', body: { ...when(), place_id } })).status).toBe(404);
    }
    expect((await call('/api/me/tables', { who: 'ana', method: 'POST', body: { ...when(), place_id: 7 } })).status).toBe(400);
    expect(db.sqlite.prepare("SELECT COUNT(*) AS n FROM events WHERE account_id = 'ana-home'").get()).toEqual({ n: 0 });
  });
});
