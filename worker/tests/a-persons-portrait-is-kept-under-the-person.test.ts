// people-1 (2026-12-02): a portrait placed on a person's page from Manage is
// kept under that person, people/<page id>/, never among the shop's product
// photos. A tea's photo still goes under the products, by its slot.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import worker from '../src/index';
import { SqliteD1, seedIdentity, signedToken } from './helpers/sqliteD1';

const SECRET = 'person-portrait-secret';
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
  seedIdentity(db, { userId: 'adrian', accountId: 'shop' });
  seedIdentity(db, { userId: 'other', accountId: 'elsewhere' });
  db.sqlite.prepare(`INSERT INTO contributors (id, account_id, user_id, display_name, is_published, page_tier)
    VALUES ('yan-jinwen', 'shop', NULL, 'Yan Jinwen', 1, 'page'), ('not-ours', 'elsewhere', NULL, 'Someone', 1, 'page')`).run();
  db.sqlite.prepare(`INSERT INTO products (id, account_id, type, product_name) VALUES ('tea-1', 'shop', 'Oolong', 'Rou Gui')`).run();
});
afterEach(() => db.close());

async function upload(fields: Record<string, string>) {
  const form = new FormData();
  form.set('file', new File([jpeg()], 'photo.jpg', { type: 'image/jpeg' }));
  for (const [name, value] of Object.entries(fields)) form.set(name, value);
  const token = await signedToken(SECRET, { sub: 'adrian', name: 'adrian', email: 'adrian@test.dev', active_account_id: 'shop', role: 'user' });
  return worker.fetch(new Request('https://worker.test/api/upload-image', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'X-Teajia-Account': 'shop', 'CF-Connecting-IP': '203.0.113.9' },
    body: form,
  }), {
    DB: db, JWT_SECRET: SECRET, MEDIA_BUCKET: bucket, APP_URL: 'https://shop.test',
    RSVP_LIMITER: allow, PUBLIC_MCP_LIMITER: allow, PROVIDER_LIMITER: allow, INQUIRY_LIMITER: allow,
  } as never, { waitUntil: () => undefined } as never);
}

const keys = () => [...bucket.objects.keys()];

describe('where an uploaded photo is kept', () => {
  it('keeps a person’s portrait under that person', async () => {
    const res = await upload({ for: 'person', person_id: 'yan-jinwen' });
    expect(res.status, await res.clone().text()).toBe(201);
    const body = await res.json() as { url: string; key: string };
    expect(body.key).toMatch(/^people\/yan-jinwen\/[0-9a-f-]+\.jpg$/);
    expect(body.url).toMatch(/^https:\/\/media\.teajia\.co\/people\/yan-jinwen\//);
    expect(keys()).toEqual([body.key]);
    expect(keys().some(key => key.includes('/products/'))).toBe(false);
  });

  it('keeps a portrait for a page not saved yet under the shop’s people, not its products', async () => {
    const res = await upload({ for: 'person' });
    expect(res.status).toBe(201);
    expect(keys()).toEqual([expect.stringMatching(/^accounts\/shop\/people\/[0-9a-f-]+\.jpg$/)]);
  });

  it('refuses a person of another shop, and stores nothing', async () => {
    expect((await upload({ for: 'person', person_id: 'not-ours' })).status).toBe(404);
    expect((await upload({ for: 'person', person_id: '../products/x' })).status).toBe(400);
    expect(keys()).toEqual([]);
  });

  it('still keeps a tea’s photo under the products, by its slot', async () => {
    expect((await upload({ product_id: 'tea-1', slot: 'main' })).status).toBe(201);
    expect((await upload({})).status).toBe(201);
    expect(keys()).toEqual(['accounts/shop/products/tea-1/main.jpg', expect.stringMatching(/^accounts\/shop\/products\/[0-9a-f-]+\.jpg$/)]);
  });
});
