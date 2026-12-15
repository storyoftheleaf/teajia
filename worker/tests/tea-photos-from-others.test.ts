import { afterEach, describe, expect, it } from 'vitest';
import worker from '../src/index';
import { SqliteD1, seedIdentity, signedToken } from './helpers/sqliteD1';

// The owner brings other people's photographs onto a tea (Adrian, 2026-12-15:
// "I need to be able to promote other people's images onto it"). A guest's
// public sit photograph counts when it names the tea: taken with it, or tagged.

const SECRET = 'tea-photos-from-others';
const SHOP = 'acc-shop';
const jpeg = Uint8Array.from([255, 216, 255, 192, 0, 7, 8, 0, 64, 0, 64, 255, 218, 0, 2, 36, 255, 217]);
const databases: SqliteD1[] = [];
afterEach(() => { while (databases.length) databases.pop()!.close(); });

function setup() {
  const db = new SqliteD1('migrations');
  databases.push(db);
  seedIdentity(db, { userId: 'host', accountId: SHOP, accountSlug: 'shop', role: 'owner' });
  db.sqlite.prepare(`INSERT INTO users (id, email, name, password_hash, role, session_version, email_verified_at)
    VALUES ('ana', 'ana@test.dev', 'ana', 'x', 'user', 0, '2026-11-01')`).run();
  db.sqlite.exec(`
    INSERT INTO products (id, account_id, type, product_name, given_name) VALUES
      ('tea-1', '${SHOP}', 'Oolong', 'Mi Lan Xiang', 'Honey Orchid'), ('tea-2', '${SHOP}', 'Red', 'Dian Hong', NULL);
    INSERT INTO events (id, account_id, slug, title, event_date, lifecycle_status, public_visibility, recap_status)
    VALUES ('event-1', '${SHOP}', 'autumn-sit', 'Autumn sit', '2026-11-20', 'completed', 'public', 'published');
    INSERT INTO event_post_session (id, account_id, event_id, session_notes) VALUES ('recap-1', '${SHOP}', 'event-1', 'Two teas.');
    INSERT INTO event_tea_menu (id, account_id, event_id, product_id, custom_name, brew_order)
    VALUES ('m1', '${SHOP}', 'event-1', 'tea-1', NULL, 1), ('m2', '${SHOP}', 'event-1', 'tea-2', NULL, 2);
    INSERT INTO event_attendees (id, account_id, event_id, full_name, email, user_id, status, attended, magic_token)
    VALUES ('seat-ana', '${SHOP}', 'event-1', 'Ana Lim', 'ana@test.dev', 'ana', 'confirmed', 1, 't-ana');
  `);
  const stored = new Map<string, Uint8Array>();
  const bucket = {
    put: async (key: string, bytes: Uint8Array) => { stored.set(key, bytes); },
    get: async (key: string) => stored.has(key)
      ? { size: stored.get(key)!.length, arrayBuffer: async () => stored.get(key)!.slice().buffer } : null,
    delete: async (keys: string[] | string) => { for (const key of [keys].flat()) stored.delete(key); },
  } as unknown as R2Bucket;
  return { db, env: { DB: db, JWT_SECRET: SECRET, ATLAS_BUCKET: bucket } as any };
}

async function call(env: any, userId: string | null, path: string, init: { method?: string; body?: BodyInit } = {}) {
  const headers = new Headers();
  if (userId) headers.set('Authorization', `Bearer ${await signedToken(SECRET, { sub: userId, email: `${userId}@test.dev` })}`);
  if (userId === 'host') headers.set('X-Teajia-Account', SHOP);
  return worker.fetch(new Request(`https://fixture.test${path}`, { method: init.method ?? 'GET', headers, body: init.body }), env);
}

async function addPhoto(env: any, tags: unknown[], words?: string) {
  const form = new FormData();
  form.append('image', new File([jpeg], 'photo.jpg', { type: 'image/jpeg' }));
  form.append('photo_id', crypto.randomUUID());
  form.append('tags', JSON.stringify(tags));
  if (words) form.append('words', words);
  const added = await call(env, 'ana', '/api/me/sit-recaps/autumn-sit/photos', { method: 'POST', body: form });
  expect(added.status).toBe(201);
}

describe('other people’s photographs of a tea', () => {
  it('finds the public sit photographs that name the tea, and only those', async () => {
    const { env } = setup();
    await addPhoto(env, [{ kind: 'tea', ref: 'm1' }], 'The orchid comes up');
    await addPhoto(env, [{ kind: 'tea', ref: 'm2' }]);
    await addPhoto(env, []);
    const response = await call(env, 'host', '/api/products/tea-1/photos-from-others');
    expect(response.status).toBe(200);
    const { photos } = await response.json() as { photos: any[] };
    expect(photos).toHaveLength(1);
    expect(photos[0]).toMatchObject({ by: 'Ana', sit: 'Autumn sit', words: 'The orchid comes up' });
    expect((await call(env, null, photos[0].src)).status).toBe(200);
  });

  it('leaves out a sit whose recap is not published', async () => {
    const { db, env } = setup();
    await addPhoto(env, [{ kind: 'tea', ref: 'm1' }]);
    db.sqlite.exec("UPDATE events SET recap_status = 'draft'");
    const { photos } = await (await call(env, 'host', '/api/products/tea-1/photos-from-others')).json() as { photos: any[] };
    expect(photos).toHaveLength(0);
  });

  it('is the owner’s alone, and only for the shop’s own teas', async () => {
    const { env } = setup();
    expect((await call(env, 'ana', '/api/products/tea-1/photos-from-others')).status).toBeGreaterThanOrEqual(400);
    expect((await call(env, 'host', '/api/products/not-a-tea/photos-from-others')).status).toBe(404);
  });
});
