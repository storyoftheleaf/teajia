import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import worker from '../src/index';
import { bringPhotos } from '../src/sellers/photos';
import { kindOf, labelOf, nameOf, pieceKindOf, placeOf, plainText, setHealthAside, weighPacks } from '../src/sellers/readTea';
import { SqliteD1, seedIdentity, signedToken } from './helpers/sqliteD1';

/*
 * Someone sells their own teas through Teajia: invited, set up on their own
 * link, opened by the owner, bought from at their own checkout, and counted.
 * Everything goes through the real routes and the real /mcp door; only the
 * seller's Shopify shop is stood in for, answering in the shapes its docs give.
 */

const databases: SqliteD1[] = [];
afterEach(() => { while (databases.length) databases.pop()!.close(); vi.unstubAllGlobals(); });

class AsyncD1 {
  constructor(readonly inner: SqliteD1) {}
  prepare(sql: string) {
    const inner = this.inner.prepare(sql);
    const statement: any = {
      inner,
      bind: (...values: unknown[]) => { inner.bind(...values); return statement; },
      first: async () => inner.first(), all: async () => inner.all(), run: async () => inner.run(),
    };
    return statement;
  }
  async batch(statements: any[]) { return this.inner.batch(statements.map(s => s.inner)); }
}

const JWT = 'sellers-test-secret-sellers-test-secret';
const OWNER = 'tjmcp_sellers_owner';
const HOST = 'leafroom.example';
const JPEG = Uint8Array.of(0xff, 0xd8, 0xff, 0xe0, 1);
const photosAsked: string[] = [];

const size = (id: number, title: string, amount: string, availableForSale = true) =>
  ({ id: `gid://shopify/ProductVariant/${id}`, title, availableForSale, price: { amount, currencyCode: 'USD' } });
const product = (id: number, title: string, variants: ReturnType<typeof size>[], extra: Record<string, unknown> = {}) => ({
  id: `gid://shopify/Product/${id}`, title, descriptionHtml: '<p>Dark and sweet.</p>', productType: '', vendor: 'A source nobody may see',
  collections: { nodes: [] }, images: { nodes: [{ url: `https://cdn.shopify.com/${id}.jpg` }] }, variants: { nodes: variants }, ...extra,
});

let shop: { ships: string[]; products: ReturnType<typeof product>[]; stock: Record<string, number>; checkout: string; carts: any[]; down: boolean };
beforeEach(() => {
  shop = {
    ships: ['US', 'ID'], stock: {}, checkout: `https://${HOST}/cart/c/abc?key=1`, carts: [], down: false,
    products: [
      product(1, '"Night Rain" - 2008 Lincang Shu Puerh', [size(11, '1/4 Cake', '30.0'), size(12, 'Full 350g cake', '100.0')],
        { descriptionHtml: '<p>Dark &amp; sweet.</p><p>It heals the stomach.</p>' }),
      product(2, '1990s Clay Teapot 120ml', [size(21, 'Default Title', '200.0')]),
      product(3, 'Old Iron Cake Sheng Puerh', [size(31, 'Whole Cake', '90.0')]),
      product(4, 'Gift Card', [size(41, '$50.00', '50.0')]),
    ],
  };
  vi.stubGlobal('fetch', async (url: string, init: any) => {
    if (String(url).startsWith('https://cdn.shopify.com/')) {
      photosAsked.push(String(url));
      return String(url).includes('broken') ? new Response('gone', { status: 404 }) : new Response(JPEG, { headers: { 'Content-Type': 'image/jpeg' } });
    }
    if (String(url).startsWith('https://www.teajia.com/')) return new Response(`<!doctype html><html><head><title>Teajia</title><link rel="canonical" href="https://www.teajia.com${new URL(url).pathname}" /><meta property="og:url" content="https://www.teajia.com/shop" /></head><body>${new Headers(init?.headers).get('X-Teajia-Store')}</body></html>`, { headers: { 'Content-Type': 'text/html; charset=utf-8', ETag: '"x"' } });
    if (!String(url).startsWith(`https://${HOST}/api/`)) throw new Error(`No door to ${url}`);
    if (shop.down) return new Response('busy', { status: 503 });
    const { query, variables } = JSON.parse(init.body);
    if (query.includes('TeajiaShop')) return Response.json({ data: { shop: {
      name: 'Leafroom', shipsToCountries: shop.ships, primaryDomain: { host: HOST }, paymentSettings: { currencyCode: 'USD' }, shippingPolicy: null } } });
    if (query.includes('TeajiaOneTea')) return Response.json({ data: { product: shop.products.find(p => p.id === variables.id) ?? null } });
    if (query.includes('TeajiaTeas')) return Response.json({ data: { products: { pageInfo: { hasNextPage: false, endCursor: null }, nodes: shop.products } } });
    const { input } = variables;
    shop.carts.push(input);
    const all = shop.products.flatMap(p => p.variants.nodes);
    const lines = input.lines.map((line: any) => ({ quantity: Math.min(line.quantity, shop.stock[line.merchandiseId] ?? 99), merchandise: { id: line.merchandiseId } }));
    const amount = lines.reduce((sum: number, line: any) => sum + line.quantity * Number(all.find(v => v.id === line.merchandise.id)!.price.amount), 0);
    return Response.json({ data: { cartCreate: { userErrors: [], cart: {
      checkoutUrl: shop.checkout, cost: { subtotalAmount: { amount: String(amount), currencyCode: 'USD' } }, lines: { nodes: lines },
      deliveryGroups: { nodes: [{ deliveryOptions: [{ title: 'Standard', estimatedCost: { amount: '9.5', currencyCode: 'USD' } }] }] },
    } } } });
  });
});

const tokenHash = async (token: string) =>
  [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token)))].map(value => value.toString(16).padStart(2, '0')).join('');

async function makeDb() {
  const db = new SqliteD1('migrations');
  databases.push(db);
  seedIdentity(db, { userId: 'owner', accountId: 'acc-tea', role: 'owner', platformRole: 'platform_owner' });
  seedIdentity(db, { userId: 'buyer', accountId: 'acc-buyer' });
  db.sqlite.exec("UPDATE accounts SET is_platform_owner = 1, invoice_prefix = 'TJ' WHERE id = 'acc-tea'; INSERT OR REPLACE INTO exchange_rates (currency, rate_to_usd) VALUES ('USD', 1)");
  db.sqlite.prepare(`INSERT INTO mcp_tokens (id,account_id,user_id,user_email,label,token_hash,token_prefix,scopes,creator_tier) VALUES ('tok','acc-tea','owner','owner@test.dev','x',?,?,?,'platform_owner')`)
    .run(await tokenHash(OWNER), OWNER.slice(0, 8), JSON.stringify(['sales:read', 'sales:write']));
  return db;
}

const limiter = { limit: async () => ({ success: true }) };
const files = new Map<string, unknown>();
const env = (db: SqliteD1) => ({
  DB: new AsyncD1(db), APP_URL: 'https://www.teajia.com', JWT_SECRET: JWT, KEY_ENCRYPTION_SECRET: 'k'.repeat(40), PROVIDER_LIMITER: limiter, INQUIRY_LIMITER: limiter,
  MEDIA_BUCKET: { put: async (key: string, body: unknown) => { files.set(key, body); } },
}) as any;
/** What the worker leaves for after its answer (a shop being read) is done before a test looks. */
const later: Promise<unknown>[] = [];
const ctx = { waitUntil(work: Promise<unknown>) { later.push(work); }, passThroughOnException() {} } as any;
const send = async (db: SqliteD1, path: string, init: RequestInit = {}, host = 'api.teajia.com', more = {}) => {
  const answer = await worker.fetch(new Request(`https://${host}${path}`, init), { ...env(db), ...more }, ctx);
  while (later.length) await Promise.allSettled(later.splice(0));
  return answer;
};
const read = async (db: SqliteD1, path: string) => (await send(db, path)).json() as Promise<any>;
const post = async (db: SqliteD1, path: string, body: unknown, headers: Record<string, string> = {}) => {
  const response = await send(db, path, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) });
  return { status: response.status, ...(await response.json() as any) };
};

async function call(db: SqliteD1, name: string, args: Record<string, unknown> = {}) {
  const response = await send(db, '/mcp', {
    method: 'POST', headers: { Authorization: `Bearer ${OWNER}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }),
  });
  const reply = await response.json() as any;
  return JSON.parse(reply.result.content[0].text);
}
const confirmed = async (db: SqliteD1, name: string, args: Record<string, unknown>) =>
  call(db, name, { confirm: (await call(db, name, args)).confirmation_token });

const INVITE = { name: 'Leafroom', share_percent: 10, shop_address: `https://${HOST}/collections/all` };
async function invited(db: SqliteD1, args: Record<string, unknown> = INVITE) {
  const made = await confirmed(db, 'invite_seller', args);
  const link = `/api/public/sellers/${made.link.split('/sell/')[1]}`;
  // A minute on, the link is opened for the first time and the shop is read.
  db.sqlite.exec("UPDATE sellers SET updated_at = datetime('now', '-2 minutes') WHERE last_synced_at IS NULL");
  await read(db, link);
  return { ...made, link };
}
async function opened(db: SqliteD1) {
  const seller = await invited(db);
  const page = await read(db, seller.link);
  await post(db, seller.link, { pick: page.teas.map((tea: any) => tea.id), ships_from: 'US' });
  await post(db, seller.link, { agree: 10 });
  await confirmed(db, 'change_seller', { seller: seller.seller, open: true });
  return seller;
}
/** What a visitor finds in the seller's own store: nothing until it is open. */
const inTheirStore = async (db: SqliteD1) => {
  const response = await send(db, '/api/s/leafroom/products');
  return response.status === 404 ? [] : await response.json() as any[];
};
/** A day after the shop was last read, the hourly tick comes by. */
const nextDay = async (db: SqliteD1) => {
  db.sqlite.exec("UPDATE sellers SET last_synced_at = datetime('now', '-1 day') WHERE last_synced_at IS NOT NULL");
  await worker.scheduled({ cron: '0 * * * *', scheduledTime: Date.now() } as any, env(db), ctx);
};
const pack = (id: number) => `gid://shopify/ProductVariant/${id}`;
const buy = (db: SqliteD1, body: Record<string, unknown>, headers = {}) => post(db, '/api/sellers/leafroom/checkout', body, headers);

const KEY = 'shopify-signing-key-0123456789';
async function tell(db: SqliteD1, link: string, topic: string, message: unknown, key = KEY) {
  const { alerts } = await read(db, link);
  const body = JSON.stringify(message);
  const hmac = await crypto.subtle.importKey('raw', new TextEncoder().encode(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const signature = btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.sign('HMAC', hmac, new TextEncoder().encode(body)))));
  return (await send(db, new URL(alerts.address).pathname, { method: 'POST', headers: { 'X-Shopify-Topic': topic, 'X-Shopify-Hmac-Sha256': signature }, body })).status;
}
const order = (ref: string, id = 900, extra: Record<string, unknown> = {}) => ({
  id, name: `#${id}`, created_at: '2026-11-10T10:00:00Z', currency: 'USD', note_attributes: [{ name: 'Teajia ref', value: ref }],
  email: 'someone@private.example', customer: { first_name: 'Private' },
  line_items: [{ variant_id: 11, title: 'Night Rain', quantity: 2, price: '30.00', discount_allocations: [{ amount: '10.00' }], tax_lines: [{ price: '5.00' }] }], ...extra,
});

describe('joining', () => {
  it('brings the whole shop in on an invite, hidden, sorted, weighed, and with its source left behind', async () => {
    const db = await makeDb();
    const preview = await call(db, 'invite_seller', INVITE);
    expect(preview.preview).toMatchObject({ action: 'invite_seller', name: 'Leafroom', share_percent: 10 });
    expect(db.sqlite.prepare('SELECT COUNT(*) AS n FROM sellers').get()).toMatchObject({ n: 0 });

    const seller = await invited(db);
    expect(seller).toMatchObject({ seller: 'leafroom', teas: expect.stringContaining('come in') });
    const page = await read(db, seller.link);
    expect(page).toMatchObject({ stage: 'choosing', shop: { address: HOST, name: 'Leafroom' }, ships_to: ['ID', 'US'], not_teas: [{ name: 'Gift Card' }] });
    const [rain, iron, pot] = ['Lincang', 'Iron', 'Teapot'].map(word => page.teas.find((tea: any) => tea.product_name.includes(word)));
    expect(rain).toMatchObject({ given_name: 'Night Rain', type: 'Shou Puer', year: 2008, description: 'Dark & sweet.', health_words: ['It heals the stomach.'], original_words: 'Dark & sweet.\n\nIt heals the stomach.', gap: null });
    expect(rain.packs.map((size: any) => size.grams)).toEqual([88, 350]);
    expect(iron).toMatchObject({ gap: 'weight' });
    expect(pot).toMatchObject({ type: 'Teaware', gap: null });

    // Hidden everywhere, on nobody else's shelf, and with no trace of where the shop buys.
    expect(await inTheirStore(db)).toEqual([]);
    expect((await send(db, '/api/s/leafroom')).status).toBe(404);
    expect((await send(db, '/api/people/leafroom')).status).toBe(404);
    expect(db.sqlite.prepare("SELECT COUNT(*) AS n FROM products WHERE account_id = 'acc-tea'").get()).toMatchObject({ n: 0 });
    expect(JSON.stringify(db.sqlite.prepare('SELECT * FROM products').all())).not.toContain('A source nobody may see');
    expect(db.sqlite.prepare('SELECT DISTINCT cost_amount, sourced_by FROM products').all()).toEqual([{ cost_amount: null, sourced_by: 'leafroom' }]);
  });

  it('lets the seller do it all on their link, and opens only once they agreed the share they saw', async () => {
    const db = await makeDb();
    const seller = await invited(db, { name: 'Leafroom' });
    expect((await read(db, seller.link)).stage).toBe('invited');
    expect(await post(db, seller.link, { shop_address: 'not an address' })).toMatchObject({ status: 400, code: 'shop_address' });
    expect(await post(db, seller.link, { shop_address: HOST })).toMatchObject({ status: 200, stage: 'choosing' });
    expect(await post(db, seller.link, { agree: 10 })).toMatchObject({ status: 400, code: 'no_rate' });
    await confirmed(db, 'change_seller', { seller: 'leafroom', share_percent: 12 });
    expect(await post(db, seller.link, { agree: 10 })).toMatchObject({ status: 400, code: 'rate_changed' });
    expect(await post(db, seller.link, { agree: 12 })).toMatchObject({ status: 400, code: 'not_ready' });
    expect(await call(db, 'change_seller', { seller: 'leafroom', open: true })).toMatchObject({ error: 'not_agreed' });

    const page = await read(db, seller.link);
    const iron = page.teas.find((tea: any) => tea.gap === 'weight');
    const weighed = await post(db, seller.link, { ships_from: 'US', story: 'I look for old tea.', pick: page.teas.map((tea: any) => tea.id), whole_grams: { [iron.id]: 357 } });
    expect(weighed.teas.find((tea: any) => tea.id === iron.id)).toMatchObject({ gap: null, picked: true, packs: [{ grams: 357 }] });
    expect(await post(db, seller.link, { agree: 12 })).toMatchObject({ stage: 'agreed', share: { agreed: 12 }, person: { story: 'I look for old tea.' } });
    // Agreed is not open: nothing shows until the owner says so.
    expect(await inTheirStore(db)).toEqual([]);
    const opening = await call(db, 'change_seller', { seller: 'leafroom', open: true });
    expect(opening.preview.teas_going_on).toHaveLength(3);
    expect(await call(db, 'change_seller', { confirm: opening.confirmation_token })).toMatchObject({ stage: 'open' });
    expect(await inTheirStore(db)).toHaveLength(3);
    expect((await read(db, '/api/people/leafroom')).personal_store_slug).toBe('leafroom');
    // Their store and their page, never the main shop. A tea still opens at the shop's own kind of address.
    expect(await read(db, '/api/products/public')).toEqual([]);
    const [tea] = await inTheirStore(db);
    expect(await read(db, `/api/products/public/${tea.slug}`)).toMatchObject({ id: tea.id, seller: { slug: 'leafroom' } });
    expect(await (await send(db, '/sitemap-products.xml')).text()).toContain(tea.slug);
  });

  it('keeps a photograph from their link and refuses a file that is not one', async () => {
    const db = await makeDb();
    const seller = await invited(db);
    const upload = (bytes: number[]) => {
      const form = new FormData();
      form.set('slot', 'portrait'); form.set('file', new File([new Uint8Array(bytes)], 'me.png', { type: 'image/png' }));
      return send(db, `${seller.link}/file`, { method: 'POST', body: form });
    };
    expect((await upload([1, 2, 3])).status).toBe(415);
    const kept = await (await upload([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])).json() as any;
    expect(kept.person.portrait_url).toMatch(/^https:\/\/media\.teajia\.co\/people\/leafroom\/.*-portrait\.png$/);
  });

  it('answers a wrong link and an address that is no shop', async () => {
    const db = await makeDb();
    expect((await send(db, '/api/public/sellers/nobody')).status).toBe(404);
    const seller = await invited(db, { name: 'Leafroom' });
    shop.down = true;
    expect(await post(db, seller.link, { shop_address: HOST })).toMatchObject({ status: 502, code: 'nothing_there' });
    expect((await read(db, seller.link)).shop).toBeNull();
  });
});

describe('on the shelf', () => {
  it('shows each size at the seller’s own price, who sells it, who found it, and where it ships', async () => {
    const db = await makeDb();
    await opened(db);
    const teas = await inTheirStore(db);
    expect(teas.map((tea: any) => tea.product_name).sort()).toEqual(['1990s Clay Teapot 120ml', '2008 Lincang Shu Puerh']);
    const rain = teas.find((tea: any) => tea.given_name === 'Night Rain');
    expect(rain).toMatchObject({
      seller: { slug: 'leafroom', name: 'Leafroom', person_slug: 'leafroom', ships_to: ['ID', 'US'], ships_from: 'US' }, found_by: { slug: 'leafroom' },
      exact_pack_price_usd: 30, piece_weight_g: 88, packs: [{ id: pack(11), grams: 88, price_usd: 30, available: true }, { grams: 350, price_usd: 100 }],
    });
    expect(JSON.stringify(teas)).not.toMatch(/vendor|source nobody|rate_|webhook|link_token/);
    expect(teas.find((tea: any) => tea.type === 'Teaware')).toMatchObject({ fixed_retail_price_usd: 200, quantity_units: 1 });
    // Paid elsewhere, so the store can be bought from, and is not one of the tea houses to visit.
    expect(await read(db, '/api/s/leafroom')).toMatchObject({ can_be_paid: true, seller: { name: 'Leafroom', ships_to: ['ID', 'US'], ships_from: 'US' } });
    expect((await read(db, '/api/network/stores')).map((store: any) => store.slug)).not.toContain('leafroom');
  });

  it('follows the shop’s prices and sizes, never the words a person edited, and takes a tea that is gone off the shelf', async () => {
    const db = await makeDb();
    await opened(db);
    db.sqlite.exec("UPDATE tea_profiles SET description = 'Our own words.'; UPDATE products SET origin_region = 'Our own hill'");
    shop.products[0].variants.nodes[0].price.amount = '35.0';
    shop.products[0].variants.nodes[1].availableForSale = false;
    (shop.products[0] as any).descriptionHtml = '<p>Changed there.</p>';
    shop.products.splice(1, 1);
    await nextDay(db);
    const teas = await inTheirStore(db);
    expect(teas).toHaveLength(1);
    expect(teas[0]).toMatchObject({ description: 'Our own words.', origin_region: 'Our own hill', exact_pack_price_usd: 35, packs: [{ available: true }, { available: false }] });
  });

  it('is read once a day, not at every tick, and not again at once when the shop is down', async () => {
    const db = await makeDb();
    await opened(db);
    const tick = () => worker.scheduled({ cron: '0 * * * *', scheduledTime: Date.now() } as any, env(db), ctx);
    const price = async () => (await inTheirStore(db)).find((tea: any) => tea.given_name === 'Night Rain').packs[0].price_amount;
    shop.products[0].variants.nodes[0].price.amount = '35.0';
    db.sqlite.exec("UPDATE sellers SET last_synced_at = datetime('now', '-22 hours')");
    await tick();
    expect(await price()).toBe(30);
    shop.down = true;
    await nextDay(db);
    shop.down = false;
    await tick();
    expect(await price()).toBe(30);
    db.sqlite.exec("UPDATE sellers SET updated_at = datetime('now', '-7 hours')");
    await tick();
    expect(await price()).toBe(35);
  });

  it('follows one tea the moment the shop says it changed, and only that one', async () => {
    const db = await makeDb();
    const seller = await opened(db);
    await post(db, seller.link, { webhook_secret: KEY });
    const night = async () => (await inTheirStore(db)).find((tea: any) => tea.given_name === 'Night Rain');
    for (const each of shop.products) for (const size of each.variants.nodes) size.availableForSale = false;
    expect(await tell(db, seller.link, 'products/update', { id: 1 }, 'another-key-another-key')).toBe(401);
    expect((await night()).packs[0].available).toBe(true);
    expect(await tell(db, seller.link, 'products/update', { id: 1, title: 'Not what the shop says' })).toBe(200);
    // Sold out, so it is off the shelf, and the others are as they were.
    expect(await night()).toBeUndefined();
    expect(db.sqlite.prepare("SELECT COUNT(*) AS n FROM seller_packs WHERE available = 1").get()).toMatchObject({ n: 2 });
    shop.products[0].variants.nodes[0].availableForSale = true;
    expect(await tell(db, seller.link, 'products/update', { id: 1 })).toBe(200);
    expect((await night()).packs).toMatchObject([{ available: true }, { available: false }]);
    // Taken out of the shop altogether.
    shop.products.splice(0, 1);
    await tell(db, seller.link, 'products/delete', { id: 1 });
    expect(await night()).toBeUndefined();
    // The shop's own name, and when all of it was last read, are for the daily reading.
    expect((await read(db, seller.link)).shop).toMatchObject({ name: 'Leafroom', trouble: null });
  }, 20_000);

  it('gives a tea that came in before places were read the one its name says', async () => {
    const db = await makeDb();
    await opened(db);
    db.sqlite.exec('UPDATE products SET origin_region = NULL, origin_country = NULL; UPDATE tea_profiles SET origin_region = NULL, origin_country = NULL');
    await nextDay(db);
    expect((await inTheirStore(db)).find((tea: any) => tea.given_name === 'Night Rain')).toMatchObject({ origin_region: 'Lincang, Yunnan', origin_country: 'China' });
    expect(db.sqlite.prepare("SELECT COUNT(*) AS n FROM tea_profiles WHERE origin_region = 'Lincang, Yunnan'").get()).toMatchObject({ n: 1 });
  });

  it('moves what came in before its shelf was read, and what was read wrong', async () => {
    const db = await makeDb();
    shop.products.push(product(8, 'Ye Sheng Dian Hong', [size(81, '50g', '20')]), product(9, 'Handmade Tea Bowl', [size(91, 'Default Title', '45')]));
    await opened(db);
    const shelf = () => db.sqlite.prepare("SELECT type, teaware_category AS piece FROM products WHERE product_name IN ('Ye Sheng Dian Hong', 'Handmade Tea Bowl') ORDER BY product_name").all();
    const right = shelf();
    expect(right).toMatchObject([{ type: 'Teaware', piece: 'cup' }, { type: 'Red', piece: null }]);
    db.sqlite.exec("UPDATE products SET type = 'Sheng Puer' WHERE product_name = 'Ye Sheng Dian Hong'; UPDATE products SET teaware_category = NULL");
    await nextDay(db);
    expect(shelf()).toEqual(right);
  });

  it('brings a whole large shop in, and follows it, inside the shared allowance', async () => {
    const db = await makeDb();
    seedIdentity(db, { userId: 'house', accountId: 'acc_teajia_bali' });
    shop.products = Array.from({ length: 130 }, (_, at) => product(100 + at, `Tea ${at} Sheng Puerh Cake`, [1, 2, 3].map(n => size(1000 + at * 3 + n, `${n * 100}g`, String(n * 10)))));
    // The governor's own numbers for one request (i64os/ops/quota-guard), and what a row costs: eight with its indexes when it is new, two at most when it changes.
    const settled: Array<{ asked: string; rowsWritten: number }> = [];
    const written = () => Number((db.sqlite.prepare('SELECT total_changes() AS n').get() as { n: number }).n);
    const metered = <T,>(work: () => Promise<T>, each = 2) => async () => {
      const before = written();
      const result = await work() as any;
      const one = (r: any, rows: number) => ({ ...r, meta: { ...r?.meta, rows_read: r?.results?.length ?? 0, rows_written: rows * each } });
      const rows = written() - before;
      return Array.isArray(result) ? result.map((r, at) => one(r, at ? 0 : rows)) : one(result, rows);
    };
    const plain = new AsyncD1(db);
    const DB = {
      prepare(sql: string) {
        const statement = plain.prepare(sql);
        const meter: any = { sql, inner: statement.inner, bind: (...values: unknown[]) => { statement.bind(...values); return meter; }, first: () => statement.first(), all: metered(() => statement.all()), run: metered(() => statement.run()) };
        return meter;
      },
      batch: (statements: any[]) => metered(() => plain.batch(statements), statements.some(s => /INSERT INTO products/.test(s.sql)) ? 8 : 2)(),
    };
    let asking = '';
    const SHARED_ALLOWANCE = { idFromName: (name: string) => name, get: () => ({ fetch: async (url: string, init: any) => {
      const body = JSON.parse(init.body);
      if (url.endsWith('/settle')) { settled.push({ asked: asking, rowsWritten: body.rowsWritten }); return Response.json({ settled: true }); }
      asking = body.priority;
      return Response.json({ allowed: true, id: crypto.randomUUID(), rows: 5000, writes: 128, statements: 200, expiresAt: Date.now() + 60_000 });
    } }) };
    const guarded = { DB, SHARED_ALLOWANCE, SHARED_ALLOWANCE_REQUIRED: 'true' };
    const headers = { Authorization: `Bearer ${await signedToken(JWT, { sub: 'owner', email: 'owner@test.dev', name: 'owner' })}`, 'Content-Type': 'application/json' };
    const made = await send(db, '/api/admin/sellers', { method: 'POST', headers, body: JSON.stringify({ name: 'Ann', shop_address: HOST }) }, undefined, guarded);
    expect(made.status).toBe(201);
    const link = `/api/public/sellers/${(await made.json() as any).seller.link.split('/sell/')[1]}`;
    const page = await (await send(db, link, {}, undefined, guarded)).json() as any;
    expect(page).toMatchObject({ stage: 'choosing', photos_coming: 130 });
    expect(page.teas).toHaveLength(130);
    expect(page.teas[0].packs).toHaveLength(3);
    // Every tea picked at once is kept, even when it is too much to be read back in the same request.
    const picked = await send(db, link, { method: 'POST', headers, body: JSON.stringify({ pick: page.teas.map((tea: any) => tea.id) }) }, undefined, guarded);
    expect(picked.status).toBe(200);
    expect((await read(db, link)).teas.every((tea: any) => tea.picked)).toBe(true);

    // A sale across the shop comes in a few teas an hour: a scheduled run past its writes would pause every other job here.
    for (const each of shop.products) for (const pack of each.variants.nodes) pack.price.amount = '7.0';
    const changed = () => Number((db.sqlite.prepare('SELECT COUNT(*) AS n FROM seller_packs WHERE price_amount = 7').get() as { n: number }).n);
    settled.length = 0;
    db.sqlite.exec("UPDATE sellers SET last_synced_at = datetime('now', '-1 day')");
    const tick = async (cron: string) => { await worker.scheduled({ cron, scheduledTime: Date.now() } as any, { ...env(db), ...guarded }, ctx); while (later.length) await Promise.allSettled(later.splice(0)); };
    await tick('0 * * * *');
    const first = changed();
    expect(first).toBeGreaterThan(0);
    await tick('0 * * * *');
    expect(changed()).toBeGreaterThan(first);
    const waiting = () => Number((db.sqlite.prepare('SELECT SUM(json_array_length(photos_waiting)) AS n FROM seller_teas').get() as { n: number }).n);
    const before = waiting();
    await tick('*/5 * * * *');
    expect(waiting()).toBe(before - 20);
    const runs = settled.filter(run => run.asked === 'background');
    expect(runs).toHaveLength(3);
    for (const run of runs) expect(run.rowsWritten).toBeLessThanOrEqual(128);
  });

  it('never updates a wide table from a join, which the live database refuses and the one here allows', () => {
    const source = readFileSync('worker/src/sellers/sellers.ts', 'utf8') + readFileSync('worker/src/sellers/photos.ts', 'utf8');
    const statements = source.match(/`UPDATE [^`]*`/g) ?? [];
    expect(statements.length).toBeGreaterThan(10);
    // A FROM outside every bracket belongs to the UPDATE itself.
    const outside = (sql: string) => { let text = sql; for (let last = ''; text !== last;) { last = text; text = text.replace(/\([^()]*\)/g, ''); } return text; };
    expect(statements.filter(sql => /\sFROM\s/.test(outside(sql)))).toEqual([]);
  });

  it('keeps what it knows when the shop does not answer, and says so to the seller and the owner', async () => {
    const db = await makeDb();
    const seller = await opened(db);
    shop.down = true;
    await nextDay(db);
    expect(await inTheirStore(db)).toHaveLength(2);
    expect((await read(db, seller.link)).shop.trouble).toContain('did not answer');
  });

  it('shows two people’s lots of one tea to each other, each on its own page', async () => {
    const db = await makeDb();
    await opened(db);
    db.sqlite.prepare(`INSERT INTO products (id, account_id, product_name, type, status, is_public, shown_in_shop, stock_grams, slug) VALUES ('ours','acc-tea','Our lot','Shou Puer','Active',1,1,500,'our-lot')`).run();
    const rain = (await inTheirStore(db)).find((tea: any) => tea.given_name === 'Night Rain');
    await confirmed(db, 'change_seller', { seller: 'leafroom', same_tea: { tea: rain.id, other: 'ours' } });
    expect((await read(db, '/api/products/ours/also-from')).map((tea: any) => tea.id)).toEqual([rain.id]);
    expect((await read(db, `/api/products/${rain.id}/also-from`)).map((tea: any) => tea.id)).toEqual(['ours']);
  });

  it('names a seller and their addresses after their shop, as the shop spells it', async () => {
    const db = await makeDb();
    const seller = await invited(db, { ...INVITE, name: 'Someone' });
    expect(await read(db, seller.link)).toMatchObject({ name: 'Leafroom', shop: { name: 'Leafroom' }, person: { name: 'Someone' }, web_address: 'leafroom.teajia.com' });
    expect(await call(db, 'get_seller', { seller: 'leafroom' })).toMatchObject({ name: 'Leafroom' });
    expect(seller.seller).toBe('leafroom');
    // Their order alerts go to Teajia's own address, whichever way the page was reached.
    const reached = await (await send(db, seller.link, {}, 'teajia-api.example.workers.dev')).json() as any;
    expect(reached.alerts.address).toMatch(/^https:\/\/api\.teajia\.com\/api\/webhooks\/shopify\//);
  });

  it('lets the owner invite and look after a seller from Manage, and nobody else', async () => {
    const db = await makeDb();
    seedIdentity(db, { userId: 'house', accountId: 'acc_teajia_bali' });
    const as = async (sub: string) => ({ Authorization: `Bearer ${await signedToken(JWT, { sub, email: `${sub}@test.dev`, name: sub })}`, 'Content-Type': 'application/json' });
    const owner = await as('owner');
    const asked = async (method: string, path: string, body?: unknown, headers = owner) => {
      const response = await send(db, `/api/admin/sellers${path}`, { method, headers, ...(body ? { body: JSON.stringify(body) } : {}) });
      return { status: response.status, ...(await response.json() as any) };
    };
    expect(await asked('GET', '', undefined, await as('buyer'))).toMatchObject({ status: 403 });
    expect(await asked('POST', '', { name: 'Ann' }, await as('buyer'))).toMatchObject({ status: 403 });
    expect(await asked('POST', '', { name: ' ' })).toMatchObject({ status: 400, code: 'name' });
    const made = await asked('POST', '', { name: 'Ann', shop_address: HOST });
    expect(made).toMatchObject({ status: 201, trouble: null, seller: { seller: 'leafroom', name: 'Leafroom', stage: 'choosing', share_percent: null, ships_only_to: null } });
    const page = await read(db, `/api/public/sellers/${made.seller.link.split('/sell/')[1]}`);
    expect(page).toMatchObject({ person: { name: 'Ann' }, stage: 'choosing' });
    expect(page.teas.length).toBeGreaterThan(0);
    // A second press finds the shop already here.
    expect(await asked('POST', '', { name: 'Ann', shop_address: `https://${HOST}` })).toMatchObject({ status: 409, code: 'taken' });
    expect(await asked('PATCH', '/leafroom', { ships_only_to: ['US'], share_percent: 12 })).toMatchObject({ seller: { ships_only_to: ['US'], share_percent: null, stage: 'choosing' } });
    expect(await asked('PATCH', '/leafroom', { share_percent: 12 })).toMatchObject({ status: 400 });
    expect((await asked('GET', '')).sellers).toHaveLength(1);
    shop.down = true;
    expect(await asked('POST', '', { name: 'Bo', shop_address: 'other.example' })).toMatchObject({ status: 201, seller: { stage: 'invited' }, trouble: expect.any(String) });
  });

  it('keeps approved teas out of the partner catalogue, always when closed and never to carry', async () => {
    const db = await makeDb();
    const { seller, link } = await invited(db);
    const { teas } = await read(db, link);
    const ids = teas.map((tea: any) => tea.id);
    await post(db, link, { pick: ids, ships_from: 'US' });
    const seen = () => (db.sqlite.prepare("SELECT COUNT(*) AS n FROM tea_profiles WHERE network_visible = 1 AND id IN (SELECT 'prof_' || product_id FROM seller_teas)").get() as any).n;
    await confirmed(db, 'change_seller', { seller, approve: ids });
    expect(seen()).toBe(0);
    await post(db, link, { agree: 10 });
    expect((await call(db, 'change_seller', { seller, open: true })).preview).toMatchObject({ addresses_from_the_next_deploy: ['leafroom.teajia.com'] });
    await confirmed(db, 'change_seller', { seller, open: true });
    expect(seen()).toBeGreaterThan(0);
    const partner = { Authorization: `Bearer ${await signedToken(JWT, { sub: 'buyer', email: 'buyer@test.dev', name: 'Buyer' })}`, 'X-Teajia-Account': 'acc-buyer' };
    const night = (db.sqlite.prepare("SELECT id FROM tea_profiles WHERE network_visible = 1 AND id IN (SELECT 'prof_' || product_id FROM seller_teas) LIMIT 1").get() as any).id;
    const catalogue = await send(db, '/api/network/catalog', { headers: partner });
    expect(catalogue.status).toBe(200);
    expect(await catalogue.text()).not.toContain(night);
    expect(await post(db, '/api/listings/carry', { profile_id: night, initial_stock_grams: 0, initial_price_amount: 1, initial_price_currency: 'USD' }, partner)).toMatchObject({ status: 400, error: 'This tea is not currently available in the network catalog.' });
    await confirmed(db, 'change_seller', { seller, open: false });
    expect(seen()).toBe(0);
  });

  it('never lets the link change a page people can already read', async () => {
    const db = await makeDb();
    db.sqlite.exec("INSERT INTO contributors (id, account_id, display_name, role, is_published) VALUES ('ann', 'acc-tea', 'Ann', 'Tea master', 1)");
    const { link } = await invited(db, { ...INVITE, contributor_id: 'ann' });
    expect(await post(db, link, { story: 'Something else' })).toMatchObject({ status: 400, code: 'page_open' });
  });

  it('serves the shop at a seller’s own address, to anyone once open and until then only to who came by its view link', async () => {
    const db = await makeDb();
    const { link } = await invited(db);
    const { teas } = await read(db, link);
    const ids = teas.map((tea: any) => tea.id);
    await post(db, link, { pick: ids, ships_from: 'US' });
    await confirmed(db, 'change_seller', { seller: 'leafroom', approve: ids, addresses: ['leafroom.teajia.com', 'leaf-room'] });
    const at = (path: string, cookie = '', host = 'leafroom.teajia.com') => send(db, path, cookie ? { headers: { Cookie: cookie } } : {}, host);
    const where = async (path: string, cookie = '', host?: string) => (await at(path, cookie, host)).headers.get('Location');

    // Nobody who only found the address sees anything, by any door.
    for (const path of ['/', '/shop', '/api/s/leafroom', '/api/s/leafroom/products', '/?view=guess', '/shop?view=']) expect(await where(path), path).toBe('https://www.teajia.com/');

    const { view_link } = await read(db, link);
    expect(view_link).toMatch(/^https:\/\/leafroom\.teajia\.com\/\?view=[0-9a-f]{32}$/);
    expect(link).not.toContain(new URL(view_link).searchParams.get('view')!);
    const shown = await at(new URL(view_link).pathname + new URL(view_link).search);
    expect([shown.status, shown.headers.get('Location')]).toEqual([302, '/shop']);
    const cookie = shown.headers.get('Set-Cookie')!;
    expect(cookie).toMatch(/HttpOnly; SameSite=Lax; Secure$/);
    const key = cookie.split(';')[0];

    const shop = await at('/shop', key);
    const html = await shop.text();
    expect(html).toContain('<head><meta name="teajia-store" content="leafroom">');
    // A phone's Share sends the canonical link, so here it is this address, and a preview is drawn from their teas.
    expect(html).toContain('<link rel="canonical" href="https://leafroom.teajia.com/shop" />');
    expect(html).toContain('<meta property="og:url" content="https://leafroom.teajia.com/shop" />');
    expect(html).toContain('<body>leafroom</body>');
    expect([shop.headers.get('X-Robots-Tag'), shop.headers.get('Cache-Control')]).toEqual(['noindex, nofollow', 'no-store']);
    expect(await (await at('/api/s/leafroom', key)).json()).toMatchObject({ slug: 'leafroom', seller: { slug: 'leafroom' } });
    const list = await at('/api/s/leafroom/products', key);
    expect(list.headers.get('Cache-Control')).toBe('private, no-store');
    const [first] = await list.json() as any[];
    expect(await (await at(`/api/products/public/${first.slug}`, key)).json()).toMatchObject({ id: first.id, seller: { slug: 'leafroom' } });
    expect(await (await at(`/api/s/leafroom/products/${first.slug}`, key)).json()).toMatchObject({ id: first.id });

    // The key opens this one address and no other, and never the site's own.
    expect((await send(db, '/api/s/leafroom/products', { headers: { Cookie: key } })).status).toBe(404);
    expect((await send(db, `/api/products/public/${first.slug}`, { headers: { Cookie: key } })).status).toBe(404);

    db.sqlite.exec("UPDATE accounts SET public_enabled = 1 WHERE slug = 'leafroom'");
    expect(await where('/')).toBe('/shop');
    expect(await where('/', '', 'leaf-room.teajia.com')).toBe('/shop');
    expect((await at('/shop')).headers.get('X-Robots-Tag')).toBeNull();
    expect((await read(db, link)).view_link).toBeNull();
    expect(await confirmed(db, 'change_seller', { seller: 'leafroom', addresses: ['www'] })).toMatchObject({ error: 'address' });
  });

  it('gives no view link before the share is set, since the address does not exist yet', async () => {
    const db = await makeDb();
    const { link } = await invited(db, { ...INVITE, share_percent: undefined });
    expect(await read(db, link)).toMatchObject({ web_address: 'leafroom.teajia.com', view_link: null });
  });
});

it('weighs a set by how many teas the seller says are in it, and a cake by its whole', () => {
  const sizes = (labels: string[], said: number | null) => weighPacks(labels.map(label => ({ label, outsideId: label, available: true, priceAmount: 1, priceCurrency: 'USD', grams: null })), 'A tea', '', said).map(size => size.grams);
  expect(sizes(['25g each', '1/4 Cake each'], 6)).toEqual([150, null]);
  expect(sizes(['25g each'], null)).toEqual([null]);
  expect(sizes(['1/4 Cake', 'Whole Cake'], 357)).toEqual([89, 357]);
});

describe('photographs', () => {
  const photosOf = (db: SqliteD1) => db.sqlite.prepare(`SELECT p.product_name, p.image_url, p.additional_images, f.image_url AS profile, t.photos_waiting
    FROM seller_teas t JOIN products p ON p.id = t.product_id LEFT JOIN tea_profiles f ON f.id = 'prof_' || p.id ORDER BY t.outside_id`).all() as any[];
  const three = (id: number) => ({ images: { nodes: ['a', 'b', 'c'].map(name => ({ url: `https://cdn.shopify.com/${id}${name}.jpg?v=1` })) } });

  it('are copied into Teajia, every tea\u2019s lead before anyone\u2019s second, and the page counts what is still coming', async () => {
    const db = await makeDb();
    shop.products = [product(1, 'Night Rain 100g Shu Puerh', [size(11, '100g', '30.0')], three(1)), product(2, 'Old Iron 200g Sheng Puerh', [size(21, '200g', '90.0')], three(2))];
    const seller = await invited(db);
    photosAsked.length = 0;
    // Nothing of the shop's own picture host is ever put on the site, which would show it blank.
    expect(photosOf(db).map(tea => tea.image_url)).toEqual([null, null]);
    expect(photosOf(db).map(tea => JSON.parse(tea.photos_waiting).length)).toEqual([3, 3]);

    await bringPhotos(env(db), 2);
    expect(photosAsked.sort()).toEqual(['https://cdn.shopify.com/1a.jpg?v=1&width=1600', 'https://cdn.shopify.com/2a.jpg?v=1&width=1600']);
    expect(photosOf(db).every(tea => tea.image_url.startsWith('https://media.teajia.co/accounts/') && tea.profile === tea.image_url)).toBe(true);

    await bringPhotos(env(db), 40);
    expect(photosOf(db).map(tea => [JSON.parse(tea.additional_images).length, tea.photos_waiting])).toEqual([[2, '[]'], [2, '[]']]);
    expect((await read(db, seller.link)).photos_coming).toBe(0);
    // The shop read again brings no second copy.
    await post(db, seller.link, { shop_address: HOST });
    expect((await read(db, seller.link)).photos_coming).toBe(0);
  });

  it('come in at every look at the seller\u2019s page, without waiting for the tick', async () => {
    const db = await makeDb();
    shop.products = Array.from({ length: 20 }, (_, at) => product(1 + at, `Tea ${at} 100g Shu Puerh`, [size(100 + at, '100g', '30.0')], { images: { nodes: [{ url: `https://cdn.shopify.com/${at}.jpg` }] } }));
    const seller = await invited(db);
    const waiting = (await read(db, seller.link)).photos_coming;
    await Promise.allSettled(later.splice(0));
    const next = (await read(db, seller.link)).photos_coming;
    await Promise.allSettled(later.splice(0));
    expect([waiting, next, photosOf(db).filter(tea => !tea.image_url).length]).toEqual([20, 5, 0]);
  });

  it('lets a broken one go after a few misses, and never asks another host', async () => {
    const db = await makeDb();
    shop.products = [product(1, 'Night Rain 100g Shu Puerh', [size(11, '100g', '30.0')], { images: { nodes: [{ url: 'https://cdn.shopify.com/broken.jpg' }, { url: 'https://elsewhere.example/x.jpg' }, { url: 'https://cdn.shopify.com/fine.jpg' }] } })];
    await invited(db);
    photosAsked.length = 0;
    for (let tick = 0; tick < 8; tick++) await bringPhotos(env(db), 40);
    const [tea] = photosOf(db);
    expect(tea.image_url).toMatch(/^https:\/\/media\.teajia\.co\//);
    expect(tea.photos_waiting).toBe('[]');
    expect(photosAsked.every(url => url.startsWith('https://cdn.shopify.com/'))).toBe(true);
  });
});

it('sells only where the owner said for now, and back to everywhere the shop ships', async () => {
  const db = await makeDb();
  const { seller, link } = await opened(db);
  await confirmed(db, 'change_seller', { seller, ships_only_to: ['us'] });
  expect((await inTheirStore(db))[0].seller.ships_to).toEqual(['US']);
  expect(await read(db, link)).toMatchObject({ ships_to: ['US'], ships_limited: true });
  expect(await buy(db, { lines: [{ pack_id: pack(12), quantity: 1 }], country: 'ID' })).toMatchObject({ status: 409, code: 'does_not_ship' });
  expect(await buy(db, { lines: [{ pack_id: pack(12), quantity: 1 }], country: 'US' })).toMatchObject({ status: 200 });
  // The shop's own list, read again, does not undo it.
  await post(db, link, { shop_address: HOST });
  expect((await inTheirStore(db))[0].seller.ships_to).toEqual(['US']);
  await confirmed(db, 'change_seller', { seller, ships_only_to: [] });
  expect((await inTheirStore(db))[0].seller.ships_to).toEqual(['ID', 'US']);
});

describe('buying', () => {
  const lines = [{ pack_id: pack(11), quantity: 2 }];

  it('prices the cart at the seller’s shop, then hands it to the seller’s own checkout marked as Teajia’s', async () => {
    const db = await makeDb();
    await opened(db);
    expect(await buy(db, { lines, country: 'US', quote_only: true })).toEqual({ status: 200, quote: { amount: 60, currency: 'USD', shipping_from: { amount: 9.5, currency: 'USD' }, price_changed: false } });
    expect(db.sqlite.prepare('SELECT COUNT(*) AS n FROM seller_handoffs').get()).toMatchObject({ n: 0 });
    expect(await buy(db, { lines, country: 'US' })).toMatchObject({ status: 200, checkout_url: shop.checkout });
    const { id } = db.sqlite.prepare('SELECT id FROM seller_handoffs').get() as any;
    expect(shop.carts.at(-1)).toMatchObject({
      lines: [{ merchandiseId: pack(11), quantity: 2 }], buyerIdentity: { countryCode: 'US' },
      attributes: [{ key: 'Sold through', value: 'Teajia' }, { key: 'Teajia ref', value: id }],
    });
  });

  it.each([
    ['a country they do not ship to', { lines, country: 'BR' }, 409, 'does_not_ship'],
    ['a size that is not theirs', { lines: [{ pack_id: 'gid://shopify/ProductVariant/77', quantity: 1 }] }, 409, 'gone'],
    ['a tea nobody approved', { lines: [{ pack_id: pack(31), quantity: 1 }] }, 409, 'gone'],
    ['an empty cart', { lines: [] }, 400, 'invalid_cart'],
    ['half a cake', { lines: [{ pack_id: pack(11), quantity: 0.5 }] }, 400, 'invalid_cart'],
  ])('refuses %s', async (_name, body, status, code) => {
    const db = await makeDb();
    await opened(db);
    expect(await buy(db, body)).toMatchObject({ status, code });
  });

  it('says so when fewer are left, when the price moved, when they paused, and when the shop is down', async () => {
    const db = await makeDb();
    await opened(db);
    shop.stock[pack(11)] = 1;
    expect(await buy(db, { lines })).toMatchObject({ status: 409, code: 'fewer_left', pack_id: pack(11) });
    delete shop.stock[pack(11)];
    shop.products[0].variants.nodes[0].price.amount = '40.0';
    expect(await buy(db, { lines, quote_only: true })).toMatchObject({ quote: { amount: 80, price_changed: true } });
    shop.down = true;
    expect(await buy(db, { lines })).toMatchObject({ status: 503, code: 'shop_unavailable' });
    shop.down = false;
    await confirmed(db, 'change_seller', { seller: 'leafroom', paused: true });
    expect(await buy(db, { lines })).toMatchObject({ status: 503 });
  });

  it('never sends a buyer to an address that is not the seller’s', async () => {
    const db = await makeDb();
    await opened(db);
    for (const checkout of ['https://leafroom.example.evil.test/c', `http://${HOST}/c`, 'https://evil.test/leafroom.example']) {
      shop.checkout = checkout;
      expect(await buy(db, { lines })).toMatchObject({ status: 503 });
    }
    shop.checkout = `https://checkout.${HOST}/c`;
    expect(await buy(db, { lines })).toMatchObject({ status: 200 });
  });

  it('takes no Teajia order for a seller’s tea', async () => {
    const db = await makeDb();
    await opened(db);
    const [tea] = await inTheirStore(db);
    const answer = await post(db, '/api/inquiries', { type: 'cart', source: 'website', store_slug: 'leafroom', items: [{ product_id: tea.id, quantity: 1 }], ref_number: 'TJ-ABC123', tracking_token: 'a'.repeat(43), currency: 'USD', name: 'A' });
    expect(answer.status).toBe(400);
    expect(db.sqlite.prepare('SELECT COUNT(*) AS n FROM inquiries').get()).toMatchObject({ n: 0 });
  });
});

describe('counting', () => {
  async function sold(headers: Record<string, string> = {}, keep = false) {
    const db = await makeDb();
    const seller = await opened(db);
    await buy(db, { lines: [{ pack_id: pack(11), quantity: 2 }], keep_in_chest: keep }, headers);
    const { id } = db.sqlite.prepare('SELECT id FROM seller_handoffs').get() as any;
    await post(db, seller.link, { webhook_secret: KEY });
    return { db, seller, ref: id as string };
  }

  it('counts a paid order once, on the tea alone, and keeps nothing about who bought', async () => {
    const { db, seller, ref } = await sold();
    expect(await tell(db, seller.link, 'orders/paid', order(ref))).toBe(200);
    expect(await tell(db, seller.link, 'orders/paid', order(ref))).toBe(200);
    const { sales } = await read(db, seller.link);
    expect(sales).toMatchObject({ orders: [{ order_number: '#900', tea_total: 50, share: 5, rate_percent: 10, teas: [{ name: 'Night Rain', quantity: 2 }] }], not_invoiced: 5 });
    expect(JSON.stringify(db.sqlite.prepare('SELECT * FROM seller_sales').all())).not.toMatch(/private/i);
  });

  it('refuses an alert signed with another key, and ignores orders that did not come from here', async () => {
    const { db, seller, ref } = await sold();
    expect(await tell(db, seller.link, 'orders/paid', order(ref), 'another-key-another-key')).toBe(401);
    expect(await tell(db, seller.link, 'orders/paid', order('tj_made_up'))).toBe(200);
    expect(await tell(db, seller.link, 'orders/paid', { ...order(ref), note_attributes: [] })).toBe(200);
    expect(await tell(db, seller.link, 'orders/paid', order(ref, 901, { test: true }))).toBe(200);
    expect((await read(db, seller.link)).sales.orders).toEqual([]);
  });

  it('takes a refund off, in proportion where the shop’s prices hold tax', async () => {
    const { db, seller, ref } = await sold();
    await tell(db, seller.link, 'orders/paid', order(ref, 900, { taxes_included: true }));
    expect((await read(db, seller.link)).sales).toMatchObject({ orders: [{ tea_total: 45, share: 4.5 }] });
    await tell(db, seller.link, 'refunds/create', { id: 5, order_id: 900, created_at: '2026-11-12T00:00:00Z', refund_line_items: [{ subtotal: 25 }] });
    await tell(db, seller.link, 'refunds/create', { id: 5, order_id: 900, created_at: '2026-11-12T00:00:00Z', refund_line_items: [{ subtotal: 25 }] });
    expect((await read(db, seller.link)).sales).toMatchObject({ orders: [{ refunded: 22.5, share: 2.25 }], not_invoiced: 2.25 });
  });

  it('puts what was bought in the Tea Chest of a buyer who asked, with the seller as its source', async () => {
    const token = await signedToken(JWT, { sub: 'buyer', email: 'buyer@test.dev', name: 'Buyer' });
    const { db, seller, ref } = await sold({ Authorization: `Bearer ${token}` }, true);
    await tell(db, seller.link, 'orders/paid', order(ref));
    expect(db.sqlite.prepare('SELECT owner_user_id, name, grams, source_kind, source_from_name, chest_cost_amount FROM personal_cellar_items').all())
      .toEqual([{ owner_user_id: 'buyer', name: 'Night Rain', grams: 176, source_kind: 'bought', source_from_name: 'Leafroom', chest_cost_amount: 60 }]);
  });

  it('makes one Draft invoice when the month closes, and lets a late refund lower the next', async () => {
    const { db, seller, ref } = await sold();
    await tell(db, seller.link, 'orders/paid', order(ref));
    const tick = async (now: string) => {
      const { closeSellerMonths } = await import('../src/sellers/sales');
      await closeSellerMonths(env(db), new Date(now));
    };
    await tick('2026-11-30T15:00:00Z');
    expect(db.sqlite.prepare('SELECT COUNT(*) AS n FROM invoices').get()).toMatchObject({ n: 0 });
    // Midnight in Bali, still November in London.
    await tick('2026-11-30T16:30:00Z');
    await tick('2026-12-05T00:00:00Z');
    expect(db.sqlite.prepare('SELECT account_id, customer_name, status, payment_status FROM invoices').all())
      .toEqual([{ account_id: 'acc-tea', customer_name: 'Leafroom', status: 'Draft', payment_status: 'unpaid' }]);
    expect(db.sqlite.prepare('SELECT custom_name, price_at_sale FROM invoice_line_items').all()).toEqual([{ custom_name: 'Teajia’s share of teas sold to the end of November 2026', price_at_sale: 5 }]);
    await tell(db, seller.link, 'refunds/create', { id: 6, order_id: 900, created_at: '2026-12-10T00:00:00Z', refund_line_items: [{ subtotal: 50 }] });
    await tick('2027-01-02T00:00:00Z');
    expect(db.sqlite.prepare('SELECT COUNT(*) AS n FROM invoices').get()).toMatchObject({ n: 1 });
    expect((await read(db, seller.link)).sales).toMatchObject({ not_invoiced: -5, invoices: [{ month: '2026-11', owed: 5, paid: false }] });
    // An invoice the owner voids no longer counts as asked for.
    db.sqlite.exec("UPDATE invoices SET status = 'Void'");
    expect((await read(db, seller.link)).sales).toMatchObject({ not_invoiced: 0, invoices: [] });
  });
});

describe('reading how another shop writes', () => {
  const grams = (labels: string[], title = 'Tea', words = '', whole: number | null = null) =>
    weighPacks(labels.map((label, i) => ({ outsideId: String(i), label, grams: null, priceAmount: 1, priceCurrency: 'USD', available: true })), title, words, whole).map(size => size.grams);

  it.each([
    [['1/4 slice', 'Full 350g cake', 'Tong (7 Cakes) Save 20%'], [88, 350, 2450]],
    [['15g Samples x 6', '15g each (120g total)', '4 Bricks (4 x 250g cakes)', '100g Box Set (10 x 10g bags)'], [90, 120, 1000, 100]],
    [['1/4 Brick (approx 60-63g)', '1 kg', '12oz bag'], [60, 1000, 340]],
    [['100g Tuo', '5 Tuo Pack'], [100, 500]],
    [['1/4 Cake', 'Whole Cake', '25g each'], [null, null, null]],
  ])('weighs %j', (labels, weights) => { expect(grams(labels)).toEqual(weights); });

  it.each([['Zisha Teapot 90ml', 'pot'], ['Old pot flat top', 'pot'], ['Handmade Tea Bowl', 'cup'], ['Antique Tea Runners', 'tray'], ['Teapot Tray', 'tray'], ['Bamboo Scoop', 'accessory']])(
    'puts %s with the %ss', (name, kind) => { expect(pieceKindOf(name)).toBe(kind); });

  it('takes a whole piece’s weight from the words or from the seller', () => {
    expect(grams(['1/4 Cake', 'Whole Cake'], 'Tea', 'Pressed as a 357g cake.')).toEqual([89, 357]);
    expect(grams(['1/4 Cake', 'Whole Cake'], 'Tea', '', 400)).toEqual([100, 400]);
    expect(grams(['1/4 Cake', '$420'], 'Tea', '', 400)).toEqual([100, 400]);
  });

  it.each([
    ['The Rain - 1990s Loose Leaf Shu Puerh', [], 'Shou'], ['2021 Wild Tree Red Tea', [], 'Red'], ['Red Mark 2005 Shu Puerh', [], 'Shou'],
    ['1960s Liu An', ['Dark tea'], 'Dark'], ['1990s Yixing Teapot', ['All Shu'], 'Teaware'], ['Shu/Sheng Blend', ['All Sheng'], null], ['Single Estate Coffee', [], null],
    ['Wild Tree Ye Sheng Dian Hong', [], 'Red'], ['1990s Sheng, Ye Sheng Cake', [], 'Sheng'],
  ])('sorts %s', (name, filedUnder, kind) => { expect(kindOf({ name, filedUnder })).toBe(kind); });

  it.each([
    ['The Rain - 2008 Lincang Clay Urn Aged Shu Puerh', 'Lincang, Yunnan'], ['2011 Rou Gui Wuyi Rock Oolong', 'Wuyi Mountains, Fujian'], ['Wild Red Tea - Sun Moon Lake, Taiwan', 'Sun Moon Lake'],
    ['1990s Dry Taiwan Aged Loose Leaf', undefined], ['1980s Taiwan Storage Brick', undefined], ['2009 Palace Puer Brick', undefined], ['Yiwu and Menghai Set', undefined],
  ])('reads where %s grew only when its name says so', (name, region) => { expect(placeOf(name)?.region).toBe(region); });

  it('parts a name from what the tea is, and tidies a size', () => {
    expect(nameOf('*NEW Deep Cake - 2008 Lincang Shu')).toEqual({ given: 'Deep Cake', product: '2008 Lincang Shu', year: '2008' });
    expect(nameOf("\"Lotus\" 1980's Shu")).toEqual({ given: 'Lotus', product: "1980's Shu", year: '1980s' });
    expect(nameOf('Hwu 2004 Sheng - Aged Collection')).toMatchObject({ given: null });
    expect([labelOf('100g (save 5%)'), labelOf('$150 / $250'), labelOf('15g x 6 (.61/g)')]).toEqual(['100g', '', '15g x 6']);
  });

  it('turns a description into paragraphs and sets health claims aside', () => {
    expect(plainText('<p>One&nbsp;two.</p>\n<ul><li>a</li><li>b</li></ul><script>x()</script><p>3 &lt; 4<br>five</p>')).toBe('One two.\n\n- a\n- b\n\n3 < 4\nfive');
    expect(setHealthAside('Brew at 95.5C. It cures headaches! Calm and warming.')).toEqual({ words: 'Brew at 95.5C. Calm and warming.', health: ['It cures headaches!'] });
  });
});
