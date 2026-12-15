import { afterEach, describe, expect, it } from 'vitest';
import worker from '../src/index';
import { checkSitTags } from '../src/sitTablePhotos';
import { SqliteD1, seedIdentity, signedToken } from './helpers/sqliteD1';

// A guest who sat at a table adds a photograph to it with what is in it, and
// it shows at once (Adrian, 2026-12-15): the private copy, the included offer,
// the public permission and the tags in one write. Only a guest of that sit
// may add; tags name only that sit's teas, space and people; the guest can
// take it off again.

const SECRET = 'sit-table-photos';
const SHOP = 'acc-shop';
const jpeg = Uint8Array.from([255, 216, 255, 192, 0, 7, 8, 0, 64, 0, 64, 255, 218, 0, 2, 36, 255, 217]);
const databases: SqliteD1[] = [];
afterEach(() => { while (databases.length) databases.pop()!.close(); });

function setup() {
  const db = new SqliteD1('migrations');
  databases.push(db);
  seedIdentity(db, { userId: 'host', accountId: SHOP, accountSlug: 'shop', role: 'owner' });
  for (const id of ['ana', 'ben', 'stranger']) {
    db.sqlite.prepare(`INSERT INTO users (id, email, name, password_hash, role, session_version, email_verified_at)
      VALUES (?, ?, ?, 'x', 'user', 0, '2026-11-01')`).run(id, `${id}@test.dev`, id);
  }
  db.sqlite.exec(`
    INSERT INTO events (id, account_id, slug, title, event_date, lifecycle_status, public_visibility, recap_status)
    VALUES ('event-1', '${SHOP}', 'autumn-sit', 'Autumn sit', '2026-11-20', 'completed', 'public', 'published');
    INSERT INTO event_post_session (id, account_id, event_id, session_notes) VALUES ('recap-1', '${SHOP}', 'event-1', 'Three oolongs.');
    INSERT INTO event_tea_menu (id, account_id, event_id, product_id, custom_name, brew_order)
    VALUES ('m1', '${SHOP}', 'event-1', NULL, 'Courage', 1);
    INSERT INTO event_attendees (id, account_id, event_id, full_name, email, user_id, status, attended, magic_token)
    VALUES ('seat-ana', '${SHOP}', 'event-1', 'Ana Lim', 'ana@test.dev', 'ana', 'confirmed', 1, 't-ana'),
           ('seat-ben', '${SHOP}', 'event-1', 'Ben Ito', 'ben@test.dev', NULL, 'confirmed', 1, 't-ben'),
           ('seat-gone', '${SHOP}', 'event-1', 'Cy Away', 'cy@test.dev', NULL, 'confirmed', 0, 't-cy');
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
  if (userId) {
    headers.set('Authorization', `Bearer ${await signedToken(SECRET, { sub: userId, email: `${userId}@test.dev` })}`);
  }
  return worker.fetch(new Request(`https://fixture.test${path}`, { method: init.method ?? 'GET', headers, body: init.body }), env);
}

function photoForm(fields: Record<string, string> = {}) {
  const form = new FormData();
  form.append('image', new File([jpeg], 'photo.jpg', { type: 'image/jpeg' }));
  form.append('photo_id', crypto.randomUUID());
  for (const [key, value] of Object.entries(fields)) form.append(key, value);
  return form;
}

describe('a guest adds a photograph to a sit they were at', () => {
  it('offers the sit’s teas and the people who came, to its guests only', async () => {
    const { env } = setup();
    const seat = await (await call(env, 'ana', '/api/me/sit-recaps/autumn-sit/guest-book')).json() as any;
    expect(seat.seated).toBe(true);
    expect(seat.tags).toEqual({
      teas: [{ id: 'm1', name: 'Courage' }],
      space: null,
      people: [{ id: 'seat-ana', name: 'Ana' }, { id: 'seat-ben', name: 'Ben' }],
    });
    expect(await (await call(env, 'stranger', '/api/me/sit-recaps/autumn-sit/guest-book')).json()).toEqual({ seated: false });
  });

  it('shows the photograph, its line and what is in it at once, and takes it off again', async () => {
    const { env } = setup();
    const tags = JSON.stringify([{ kind: 'tea', ref: 'm1' }, { kind: 'person', ref: 'seat-ben' }]);
    const added = await call(env, 'ana', '/api/me/sit-recaps/autumn-sit/photos', {
      method: 'POST', body: photoForm({ words: 'The third steep', tags }),
    });
    expect(added.status).toBe(201);
    const { id } = await added.json() as { id: string };

    const recap = (await (await call(env, null, '/api/public/sit-recaps/autumn-sit')).json() as any).recap;
    const photo = recap.teas[0].items[0];
    expect(photo).toMatchObject({ kind: 'photo', words: 'The third steep', tags: ['Courage', 'Ben'], by: { name: 'Ana' } });
    expect((await call(env, null, photo.src)).status).toBe(200);

    expect((await call(env, 'ben', `/api/me/sit-recaps/autumn-sit/photos/${id}`, { method: 'DELETE' })).status).toBe(404);
    expect((await call(env, 'ana', `/api/me/sit-recaps/autumn-sit/photos/${id}`, { method: 'DELETE' })).status).toBe(200);
    const after = (await (await call(env, null, '/api/public/sit-recaps/autumn-sit')).json() as any).recap;
    expect(after.teas[0].items).toEqual([]);
    expect((await call(env, null, photo.src)).status).toBe(404);
  });

  it('lets a guest whose seat is not yet linked add, by their verified email', async () => {
    const { env, db } = setup();
    expect((await call(env, 'ben', '/api/me/sit-recaps/autumn-sit/photos', { method: 'POST', body: photoForm() })).status).toBe(201);
    expect(db.sqlite.prepare(`SELECT user_id FROM event_attendees WHERE id = 'seat-ben'`).get()).toEqual({ user_id: 'ben' });
    const recap = (await (await call(env, null, '/api/public/sit-recaps/autumn-sit')).json() as any).recap;
    expect(recap.table.at(-1)).toMatchObject({ alt: 'Photo from Autumn sit', by: { name: 'Ben' } });
  });

  it('refuses someone who was not there, and tags from outside the sit', async () => {
    const { env, db } = setup();
    expect((await call(env, 'stranger', '/api/me/sit-recaps/autumn-sit/photos', { method: 'POST', body: photoForm() })).status).toBe(403);
    expect((await call(env, null, '/api/me/sit-recaps/autumn-sit/photos', { method: 'POST', body: photoForm() })).status).toBe(401);
    const outsider = JSON.stringify([{ kind: 'person', ref: 'seat-gone' }]);
    expect((await call(env, 'ana', '/api/me/sit-recaps/autumn-sit/photos', {
      method: 'POST', body: photoForm({ tags: outsider }),
    })).status).toBe(400);
    expect(db.sqlite.prepare('SELECT count(*) AS count FROM sit_photo_public_permissions').get()).toEqual({ count: 0 });
  });
});

describe('checkSitTags', () => {
  const options = { teas: [{ id: 'm1', name: 'Courage' }], space: { id: 'space-1', name: 'Heart of the Bonsai' }, people: [{ id: 'p1', name: 'Ana' }] };
  it('keeps the sit’s own tags once each', () => {
    expect(checkSitTags('[{"kind":"tea","ref":"m1"},{"kind":"tea","ref":"m1"},{"kind":"space","ref":"space-1"}]', options))
      .toEqual([{ kind: 'tea', ref: 'm1' }, { kind: 'space', ref: 'space-1' }]);
    expect(checkSitTags(undefined, options)).toEqual([]);
  });
  it('refuses anything else', () => {
    expect(checkSitTags('[{"kind":"tea","ref":"other"}]', options)).toBeNull();
    expect(checkSitTags('[{"kind":"sit","ref":"m1"}]', options)).toBeNull();
    expect(checkSitTags('not json', options)).toBeNull();
  });
});
