import { afterEach, describe, expect, it, vi } from 'vitest';
import worker from '../src/index';
import { SqliteD1, seedIdentity } from './helpers/sqliteD1';

/*
 * offer_photograph (Adrian, 2026-12-16): a photograph handed over by AR Create
 * or any assistant lands as the caller's own photograph of the tea and in the
 * shop's offered pile, never straight on the public tea page.
 */

const SHOP = 'acc-offer';
const TOKEN = 'tjmcp_offer_photo_test';
const databases: SqliteD1[] = [];
afterEach(() => { while (databases.length) databases.pop()!.close(); vi.unstubAllGlobals(); });

class AsyncD1 {
  constructor(readonly inner: SqliteD1) {}
  prepare(sql: string) {
    const inner = this.inner.prepare(sql);
    const statement: any = {
      inner,
      bind: (...values: unknown[]) => { inner.bind(...values); return statement; },
      first: async () => inner.first(),
      all: async () => inner.all(),
      run: async () => inner.run(),
    };
    return statement;
  }
  batch(statements: any[]) { return this.inner.batch(statements.map(s => s.inner)); }
}

const tokenHash = async (token: string) =>
  [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token)))]
    .map(value => value.toString(16).padStart(2, '0')).join('');

/** A tiny real JPEG header: SOI, SOF0 with the given size, SOS, EOI. */
function jpeg(width: number, height: number) {
  return new Uint8Array([
    0xff, 0xd8,
    0xff, 0xc0, 0x00, 0x0b, 0x08, height >> 8, height & 0xff, width >> 8, width & 0xff, 0x01, 0x01, 0x11, 0x00,
    0xff, 0xda, 0x00, 0x08, 0x01, 0x01, 0x00, 0x00, 0x3f, 0x00,
    0x00, 0xff, 0xd9,
  ]);
}

/** Stands in for the Images binding: answers with a JPEG at the requested edge. */
const images = {
  input: () => ({
    transform: (options: Record<string, any>) => ({
      output: async () => ({ response: () => new Response(jpeg(options.width, Math.round(options.width * 0.75))) }),
    }),
  }),
};

function bucket() {
  const stored = new Map<string, Uint8Array>();
  return { stored, put: async (key: string, bytes: Uint8Array) => { stored.set(key, bytes); }, delete: async (key: string) => { stored.delete(key); } };
}

async function makeDb() {
  const db = new SqliteD1('migrations');
  databases.push(db);
  seedIdentity(db, { userId: 'adrian', accountId: SHOP, role: 'owner' });
  db.sqlite.prepare(`INSERT INTO mcp_tokens (id,account_id,user_id,user_email,label,token_hash,token_prefix,scopes,creator_tier)
    VALUES ('tok-offer',?,?,?,'offer',?,?,?,'account_owner')`)
    .run(SHOP, 'adrian', 'adrian@test.dev', await tokenHash(TOKEN), TOKEN.slice(0, 8), JSON.stringify(['inventory:read']));
  db.sqlite.prepare(`INSERT INTO products (id, account_id, type, product_name, given_name, stock_grams, status, is_public, shown_in_shop)
    VALUES ('tea-1', ?, 'Red', 'Bulang', 'Bulang', 100, 'Active', 1, 1)`).run(SHOP);
  return db;
}

async function call(db: SqliteD1, media: ReturnType<typeof bucket>, args: Record<string, unknown>) {
  const response = await worker.fetch(new Request('https://worker.test/mcp', {
    method: 'POST',
    headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'offer_photograph', arguments: args } }),
  }), { DB: new AsyncD1(db), MEDIA_BUCKET: media, IMAGES: images, APP_URL: 'https://www.teajia.com' } as any, { waitUntil() {}, passThroughOnException() {} } as any);
  const body = await response.json() as any;
  return JSON.parse(body.result?.content?.[0]?.text ?? '{}');
}

const PHOTO = jpeg(3000, 2000);
const asBase64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));

describe('offer_photograph', () => {
  it('previews, then keeps both sizes as the caller\'s photograph, offered to the shop and not on the tea page', async () => {
    const db = await makeDb();
    const media = bucket();
    const args = { product_id: 'tea-1', image_base64: asBase64(PHOTO), mime_type: 'image/jpeg' };
    const preview = await call(db, media, args);
    expect(preview.preview).toMatchObject({ action: 'offer_photograph', share: 'offered', product: { id: 'tea-1', name: 'Bulang' } });
    expect(media.stored.size).toBe(0);

    const done = await call(db, media, { ...args, confirm: preview.confirmation_token });
    expect(done).toMatchObject({ committed: true, share: 'offered' });
    expect(media.stored.size).toBe(2);
    const row = db.sqlite.prepare('SELECT author_user_id, share_state, shop_use, offered_at IS NOT NULL AS offered, full_width, small_width FROM member_photographs').get();
    expect(row).toEqual({ author_user_id: 'adrian', share_state: 'offered', shop_use: 'none', offered: 1, full_width: 2000, small_width: 480 });
  });

  it('refuses a different picture at confirm, and a tea that is not in the shop', async () => {
    const db = await makeDb();
    const media = bucket();
    const preview = await call(db, media, { product_id: 'tea-1', image_base64: asBase64(PHOTO), mime_type: 'image/jpeg' });
    const swapped = await call(db, media, { product_id: 'tea-1', image_base64: asBase64(jpeg(1200, 800)), mime_type: 'image/jpeg', confirm: preview.confirmation_token });
    expect(swapped).toMatchObject({ error: 'picture_changed' });
    expect(await call(db, media, { product_id: 'nope', image_base64: asBase64(PHOTO), mime_type: 'image/jpeg' })).toMatchObject({ error: 'product_not_found' });
    expect(db.sqlite.prepare('SELECT COUNT(*) AS n FROM member_photographs').get()).toEqual({ n: 0 });
  });

  it('keeps a private one to the caller alone', async () => {
    const db = await makeDb();
    const media = bucket();
    const args = { product_id: 'tea-1', image_base64: asBase64(PHOTO), mime_type: 'image/jpeg', share: 'private' };
    const preview = await call(db, media, args);
    await call(db, media, { ...args, confirm: preview.confirmation_token });
    expect(db.sqlite.prepare('SELECT share_state, offered_at FROM member_photographs').get()).toEqual({ share_state: 'private', offered_at: null });
  });
});

describe('the AR Create trace', () => {
  it('remembers which AR Create source an offered photograph came from', async () => {
    const db = await makeDb();
    const media = bucket();
    const args = { product_id: 'tea-1', image_base64: asBase64(PHOTO), mime_type: 'image/jpeg', ar_source_id: 'src_7', ar_source_hash: 'h1' };
    const preview = await call(db, media, args);
    const done = await call(db, media, { ...args, confirm: preview.confirmation_token });
    expect(db.sqlite.prepare('SELECT teajia_kind, teajia_id, ar_source_id, ar_source_hash FROM ar_handoffs').get())
      .toEqual({ teajia_kind: 'member_photograph', teajia_id: done.photograph_id, ar_source_id: 'src_7', ar_source_hash: 'h1' });
  });
});

describe('a film on a photograph', () => {
  it('keeps a YouTube film by its id, with YouTube\'s own picture as the still', async () => {
    const db = await makeDb();
    const media = bucket();
    const fetched: string[] = [];
    vi.stubGlobal('fetch', async (url: string) => {
      fetched.push(String(url));
      return new Response(PHOTO, { headers: { 'Content-Type': 'image/jpeg' } });
    });
    const args = { product_id: 'tea-1', film_url: 'https://youtu.be/HR_BSDiCcqU?si=x' };
    const preview = await call(db, media, args);
    expect(preview.preview).toMatchObject({ film: { kind: 'youtube', id: 'HR_BSDiCcqU' } });
    expect(fetched[0]).toBe('https://img.youtube.com/vi/HR_BSDiCcqU/maxresdefault.jpg');
    const done = await call(db, media, { ...args, confirm: preview.confirmation_token });
    expect(done).toMatchObject({ committed: true, film: true });
    expect(db.sqlite.prepare('SELECT film_youtube_id, film_key, share_state FROM member_photographs').get())
      .toEqual({ film_youtube_id: 'HR_BSDiCcqU', film_key: null, share_state: 'offered' });
  });

  it('keeps an mp4 beside its still, and refuses a file that is not a film', async () => {
    const db = await makeDb();
    const media = bucket();
    const mp4 = new Uint8Array([0, 0, 0, 0x18, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d, 0, 0, 0, 0, 1, 2, 3]);
    vi.stubGlobal('fetch', async () => new Response(mp4, { headers: { 'Content-Type': 'video/mp4' } }));
    const args = { product_id: 'tea-1', film_url: 'https://example.com/pour.mp4', image_base64: asBase64(PHOTO), mime_type: 'image/jpeg' };
    const preview = await call(db, media, args);
    expect(preview.preview).toMatchObject({ film: { kind: 'file', bytes: mp4.length } });
    await call(db, media, { ...args, confirm: preview.confirmation_token });
    const row = db.sqlite.prepare('SELECT film_youtube_id, film_key FROM member_photographs').get() as { film_youtube_id: null; film_key: string };
    expect(row.film_youtube_id).toBeNull();
    expect(row.film_key).toMatch(/^family-photos\/acc-offer\/tea-1\/[a-f0-9-]+-film\.mp4$/);
    expect(media.stored.has(row.film_key)).toBe(true);

    vi.stubGlobal('fetch', async () => new Response(PHOTO, { headers: { 'Content-Type': 'video/mp4' } }));
    expect(await call(db, media, { ...args })).toMatchObject({ error: 'film_unreadable' });
  });
});
