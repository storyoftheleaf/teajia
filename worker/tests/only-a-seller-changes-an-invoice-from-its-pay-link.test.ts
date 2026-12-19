import { afterEach, describe, expect, it } from 'vitest';
import worker from '../src/index';
import { SqliteD1, seedIdentity, signedToken } from './helpers/sqliteD1';

// Mark paid and the discount box on an invoice's own pay link are the same
// writes Manage makes, and Manage asks for the Sell permission. The pay link
// must not be a way round it: a member of the shop who does not sell, and a
// buyer holding the link, change nothing.

const TOKEN = 'f'.repeat(32);
const SECRET = 'pay-link-seller-test';
const PEOPLE = '/api/public/people/kenji-tanaka/pay-access';
const databases: SqliteD1[] = [];
afterEach(() => { while (databases.length) databases.pop()!.close(); });

function seed() {
  const db = new SqliteD1('schema');
  databases.push(db);
  seedIdentity(db, { userId: 'kenji-user', accountId: 'acc-one', role: 'owner' });
  seedIdentity(db, { userId: 'seller-staff', accountId: 'acc-one', role: 'staff', bundles: ['sell'] });
  seedIdentity(db, { userId: 'writer-staff', accountId: 'acc-one', role: 'staff', bundles: ['publish'] });
  seedIdentity(db, { userId: 'viewer', accountId: 'acc-one', role: 'viewer', bundles: ['sell'] });
  seedIdentity(db, { userId: 'named-seller', accountId: 'acc-other', role: 'owner' });
  db.sqlite.prepare(`INSERT INTO users (id, email, name, password_hash, role, session_version)
    VALUES ('buyer', 'buyer@test.dev', 'Sam', 'test', 'user', 0)`).run();
  db.sqlite.prepare(`INSERT INTO contributors (id, account_id, user_id, display_name, business_name, is_published, links)
    VALUES ('kenji-tanaka', 'acc-one', 'kenji-user', 'Kenji Tanaka', 'Tanaka Tea House', 1, '[]')`).run();
  db.sqlite.prepare(`INSERT INTO contributor_accounts (contributor_id, account_id) VALUES ('kenji-tanaka', 'acc-one')`).run();
  db.sqlite.prepare(`INSERT INTO invoices (id, account_id, invoice_number, status, payment_status, customer_name, display_currency, sold_by_user_id)
    VALUES ('inv-1', 'acc-one', 'TJB-00041', 'Pending', 'unpaid', 'Sam', 'USD', 'named-seller')`).run();
  db.sqlite.prepare(`INSERT INTO invoice_line_items (id, account_id, invoice_id, product_id, custom_name, quantity, price_at_sale)
    VALUES ('li-1', 'acc-one', 'inv-1', NULL, 'Small clay teapot', 1, 64)`).run();
  db.sqlite.prepare(`INSERT INTO payment_share_links (id, account_id, contributor_id, invoice_id, token)
    VALUES ('link-1', 'acc-one', 'kenji-tanaka', 'inv-1', ?)`).run(TOKEN);
  return db;
}

async function post(db: SqliteD1, action: 'mark-paid' | 'discount', userId: string, body: Record<string, unknown>) {
  const token = await signedToken(SECRET, {
    sub: userId, email: `${userId}@test.dev`, name: userId, active_account_id: null, platform_role: null,
  });
  const response = await worker.fetch(new Request(`https://worker.test${PEOPLE}/${action}`, {
    method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ token: TOKEN, ...body }),
  }), { DB: db as any, JWT_SECRET: SECRET, APP_URL: 'https://www.teajia.com' } as any);
  return response.status;
}

const invoice = (db: SqliteD1) => db.sqlite.prepare(`SELECT payment_status FROM invoices WHERE id = 'inv-1'`).get() as { payment_status: string };
const lineCount = (db: SqliteD1) => (db.sqlite.prepare(`SELECT COUNT(*) AS n FROM invoice_line_items WHERE invoice_id = 'inv-1'`).get() as { n: number }).n;

describe('changing an invoice from its own pay link', () => {
  it.each(['buyer', 'writer-staff', 'viewer'])('refuses %s, who does not sell for this shop', async userId => {
    const db = seed();
    expect(await post(db, 'discount', userId, { percent: 50 })).toBe(403);
    expect(await post(db, 'mark-paid', userId, { request_id: 'request-0001' })).toBe(403);
    expect(lineCount(db)).toBe(1);
    expect(invoice(db).payment_status).toBe('unpaid');
  });

  it.each(['kenji-user', 'seller-staff', 'named-seller'])('lets %s offer a discount and mark it paid', async userId => {
    const db = seed();
    expect(await post(db, 'discount', userId, { percent: 10 })).toBe(200);
    expect(lineCount(db)).toBe(2);
    expect(await post(db, 'mark-paid', userId, { request_id: 'request-0002' })).toBe(200);
    expect(invoice(db).payment_status).toBe('paid');
  });
});
