import { afterEach, describe, expect, it } from 'vitest';
import worker from '../src/index';
import { readMyBuyerWords } from '../src/buyerWords';
import { SqliteD1, seedIdentity, signedToken } from './helpers/sqliteD1';

// "It arrived" on the invoice's own link, for a buyer with no account (Adrian,
// 2026-12-24). Only this invoice's link may say it, only once it was sent.

const TOKEN = 'c'.repeat(32);
const BASE = 'https://worker.test/api/public/people/kenji-tanaka/pay-access';
const databases: SqliteD1[] = [];
afterEach(() => { while (databases.length) databases.pop()!.close(); });

function seed({ sent = true, status = 'Filled' } = {}) {
  const db = new SqliteD1('schema');
  databases.push(db);
  seedIdentity(db, { userId: 'kenji-user', accountId: 'acc-one', role: 'owner' });
  db.sqlite.prepare(`UPDATE accounts SET whatsapp_number = '+62812000000' WHERE id = 'acc-one'`).run();
  db.sqlite.prepare(`INSERT INTO contributors (id, account_id, user_id, display_name, is_published, links)
    VALUES ('kenji-tanaka', 'acc-one', 'kenji-user', 'Kenji Tanaka', 1, '[]')`).run();
  db.sqlite.prepare(`INSERT INTO contributor_accounts (contributor_id, account_id) VALUES ('kenji-tanaka', 'acc-one')`).run();
  db.sqlite.prepare(`INSERT INTO products (id, account_id, product_name, type, image_url)
    VALUES ('tea-1', 'acc-one', 'Y562', 'Shou Puer', '/photos/shop-teas/y562.webp')`).run();
  db.sqlite.prepare(`INSERT INTO invoices (id, account_id, invoice_number, status, payment_status, customer_name, display_currency, fulfilled_at)
    VALUES ('inv-1', 'acc-one', 'TJB-00041', ?, 'paid', 'Sam', 'USD', ?)`).run(status, sent ? '2026-12-10 05:00:00' : null);
  db.sqlite.prepare(`INSERT INTO invoice_line_items (id, account_id, invoice_id, product_id, quantity, price_at_sale)
    VALUES ('li-1', 'acc-one', 'inv-1', 'tea-1', 100, 0.28)`).run();
  db.sqlite.prepare(`INSERT INTO payment_share_links (id, account_id, contributor_id, invoice_id, token)
    VALUES ('link-1', 'acc-one', 'kenji-tanaka', 'inv-1', ?)`).run(TOKEN);
  return db;
}

async function call(db: SqliteD1, method: 'GET' | 'POST', path: string, body?: unknown, userId?: string) {
  const headers: Record<string, string> = { 'Content-Type': 'application/json', 'X-Teajia-Account': 'acc-one' };
  if (userId) headers.Authorization = `Bearer ${await signedToken('arrived-test', { sub: userId, email: `${userId}@test.dev`, name: userId, active_account_id: 'acc-one', platform_role: null })}`;
  return worker.fetch(new Request(`https://worker.test${path}`, { method, headers, body: body ? JSON.stringify(body) : undefined }), env(db), {} as never);
}
const tell = (db: SqliteD1, words: unknown, { tea = 'tea-1', token = TOKEN, userId }: { tea?: string; token?: string; userId?: string } = {}) =>
  call(db, 'POST', '/api/public/people/kenji-tanaka/pay-access/words', { token, tea, words }, userId);

const env = (db: SqliteD1) => ({ DB: db as any, JWT_SECRET: 'arrived-test', APP_URL: 'https://www.teajia.com' }) as any;
async function say(db: SqliteD1, token: unknown, userId?: string) {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (userId) headers.Authorization = `Bearer ${await signedToken('arrived-test', { sub: userId, email: `${userId}@test.dev`, name: userId, active_account_id: null, platform_role: null })}`;
  return worker.fetch(new Request(`${BASE}/received`, { method: 'POST', headers, body: JSON.stringify({ token }) }), env(db));
}
const stored = (db: SqliteD1) => (db.sqlite.prepare(`SELECT buyer_received_at AS at FROM invoices WHERE id = 'inv-1'`).get() as { at: string | null }).at;

describe('It arrived, on the pay link', () => {
  it('keeps the buyer’s word once, and the link then carries it with the shop’s contact and the tea’s site photo', async () => {
    const db = seed();
    const first = await (await say(db, TOKEN)).json() as { received_at: string };
    expect(stored(db)).toBe(first.received_at);
    expect(await (await say(db, TOKEN)).json()).toEqual(first);
    const { invoice } = await (await worker.fetch(new Request(`${BASE}?t=${TOKEN}`), env(db))).json() as any;
    expect(invoice).toMatchObject({ received_at: first.received_at, contact: { whatsapp: '+62812000000' } });
    expect(invoice.lines[0].image_url).toBe('/photos/shop-teas/y562.webp');
  });

  it('is refused before the order is sent, once it is void, with another token, and to the shop itself', async () => {
    expect((await say(seed({ sent: false, status: 'Pending' }), TOKEN)).status).toBe(409);
    expect((await say(seed({ status: 'Void' }), TOKEN)).status).toBe(409);
    const db = seed();
    expect((await say(db, 'd'.repeat(32))).status).toBe(404);
    expect((await say(db, undefined)).status).toBe(404);
    expect((await say(db, TOKEN, 'kenji-user')).status).toBe(403);
    expect(stored(db)).toBeNull();
  });
});

describe('What they found in a tea, on the pay link', () => {
  const kept = (db: SqliteD1) => (db.sqlite.prepare(`SELECT words FROM buyer_words`).all() as { words: string }[]).map(row => row.words);
  const waiting = (db: SqliteD1) => readMyBuyerWords(db as any, 'kenji-user');

  it('is one note a tea that can be rewritten and taken back, and the link carries it', async () => {
    const db = seed();
    expect((await tell(db, '  Plum, then smoke  ')).status).toBe(200);
    expect((await tell(db, 'Plum')).status).toBe(200);
    expect(kept(db)).toEqual(['Plum']);
    const { invoice } = await (await worker.fetch(new Request(`${BASE}?t=${TOKEN}`), env(db))).json() as any;
    expect(invoice.words).toEqual({ 'tea-1': 'Plum' });
    expect((await tell(db, ' ')).status).toBe(200);
    expect(kept(db)).toEqual([]);
  });

  it('is refused before the order is sent, for a tea not on it, too long, without the link, and to the shop itself', async () => {
    expect((await tell(seed({ sent: false, status: 'Pending' }), 'Plum')).status).toBe(409);
    const db = seed();
    expect((await tell(db, 'Plum', { tea: 'tea-9' })).status).toBe(404);
    expect((await tell(db, 'a'.repeat(1001))).status).toBe(400);
    expect((await tell(db, 7)).status).toBe(400);
    expect((await tell(db, 'Plum', { token: 'd'.repeat(32) })).status).toBe(404);
    expect((await tell(db, 'Plum', { userId: 'kenji-user' })).status).toBe(403);
    expect(kept(db)).toEqual([]);
  });

  it('reaches the shop’s owner once, stands in the send record, and returns when it is rewritten', async () => {
    const db = seed();
    await say(db, TOKEN);
    await tell(db, 'Plum');
    expect(await waiting(db)).toMatchObject([{ invoice_id: 'inv-1', invoice_number: 'TJB-00041', name: 'Sam', count: 1 }]);
    const record = await (await call(db, 'GET', '/api/admin/sends/invoice/inv-1', undefined, 'kenji-user')).json() as any;
    expect(JSON.stringify(record)).toContain('"said":"Plum"');
    expect(JSON.stringify(record)).toContain('"received_at":"20');
    seedIdentity(db, { userId: 'stranger', accountId: 'acc-two', role: 'owner' });
    await call(db, 'POST', '/api/me/buyer-words/inv-1/seen', {}, 'stranger');
    expect(await waiting(db)).toHaveLength(1);
    await call(db, 'POST', '/api/me/buyer-words/inv-1/seen', {}, 'kenji-user');
    expect(await waiting(db)).toEqual([]);
    await tell(db, 'Plum');
    expect(await waiting(db)).toEqual([]);
    await tell(db, 'Smoke');
    expect(await waiting(db)).toHaveLength(1);
  });
});
