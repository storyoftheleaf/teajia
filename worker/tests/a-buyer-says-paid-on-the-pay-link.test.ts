import { afterEach, describe, expect, it } from 'vitest';
import worker from '../src/index';
import { SqliteD1, seedIdentity, signedToken } from './helpers/sqliteD1';

// "I've paid" on an invoice's pay link (Adrian, 2026-11-29): the buyer says the
// money is sent with no account. Only this invoice's own link may, it writes a
// report and nothing else, and a second tap is the same report.

const TOKEN = 'c'.repeat(32);
const PAID = '/api/public/people/kenji-tanaka/pay-access/paid';
const databases: SqliteD1[] = [];
afterEach(() => { while (databases.length) databases.pop()!.close(); });

function seed(status = 'Pending') {
  const db = new SqliteD1('schema');
  databases.push(db);
  seedIdentity(db, { userId: 'kenji-user', accountId: 'acc-one', role: 'owner' });
  db.sqlite.prepare(`INSERT INTO contributors (id, account_id, user_id, display_name, business_name, is_published, links)
    VALUES ('kenji-tanaka', 'acc-one', 'kenji-user', 'Kenji Tanaka', 'Tanaka Tea House', 1, '[]')`).run();
  db.sqlite.prepare(`INSERT INTO contributor_accounts (contributor_id, account_id) VALUES ('kenji-tanaka', 'acc-one')`).run();
  db.sqlite.prepare(`INSERT INTO invoices (id, account_id, invoice_number, status, payment_status, customer_name, display_currency)
    VALUES ('inv-1', 'acc-one', 'TJB-00041', ?, 'unpaid', 'Sam', 'USD')`).run(status);
  db.sqlite.prepare(`INSERT INTO invoice_line_items (id, account_id, invoice_id, product_id, custom_name, quantity, price_at_sale)
    VALUES ('li-1', 'acc-one', 'inv-1', NULL, 'Small clay teapot', 1, 64)`).run();
  db.sqlite.prepare(`INSERT INTO payment_share_links (id, account_id, contributor_id, invoice_id, token)
    VALUES ('link-1', 'acc-one', 'kenji-tanaka', 'inv-1', ?)`).run(TOKEN);
  return db;
}

async function post(db: SqliteD1, body: unknown, ip = '203.0.113.7', userId: string | null = null) {
  const headers: Record<string, string> = { 'Content-Type': 'application/json', 'CF-Connecting-IP': ip };
  if (userId) {
    headers.Authorization = `Bearer ${await signedToken('paid-test', {
      sub: userId, email: `${userId}@test.dev`, name: userId, active_account_id: null, platform_role: null,
    })}`;
  }
  return worker.fetch(new Request(`https://worker.test${PAID}`, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  }), { DB: db as any, JWT_SECRET: 'paid-test', APP_URL: 'https://www.teajia.com' } as any);
}

async function sheet(db: SqliteD1) {
  const response = await worker.fetch(new Request(`https://worker.test/api/public/people/kenji-tanaka/pay-access?t=${TOKEN}`),
    { DB: db as any, JWT_SECRET: 'paid-test', APP_URL: 'https://www.teajia.com' } as any);
  expect(response.status).toBe(200);
  return (await response.json() as any).invoice;
}

const payments = (db: SqliteD1) => db.sqlite.prepare(
  `SELECT status, claimed_by, amount_usd FROM invoice_payments WHERE invoice_id = 'inv-1'`,
).all() as Array<{ status: string; claimed_by: string; amount_usd: number }>;
const invoice = (db: SqliteD1) => db.sqlite.prepare(`SELECT payment_status FROM invoices WHERE id = 'inv-1'`).get() as { payment_status: string };

describe("I've paid on the pay link", () => {
  it('writes one report for the whole amount, and moves no money', async () => {
    const db = seed();
    expect((await post(db, { token: TOKEN })).status).toBe(201);
    expect(payments(db)).toEqual([{ status: 'claimed', claimed_by: 'customer', amount_usd: 64 }]);
    expect(invoice(db).payment_status).toBe('unpaid');
  });

  it('is the same report when tapped twice', async () => {
    const db = seed();
    await post(db, { token: TOKEN }, '203.0.113.8');
    const again = await post(db, { token: TOKEN }, '203.0.113.8');
    expect(again.status).toBe(200);
    expect(await again.json()).toMatchObject({ already: true });
    expect(payments(db)).toHaveLength(1);
  });

  it('refuses a token that is not this invoice link', async () => {
    const db = seed();
    expect((await post(db, { token: 'd'.repeat(32) }, '203.0.113.9')).status).toBe(404);
    expect((await post(db, {}, '203.0.113.9')).status).toBe(404);
    expect(payments(db)).toHaveLength(0);
  });

  it('refuses the shop that sent it', async () => {
    const db = seed();
    expect((await post(db, { token: TOKEN }, '203.0.113.11', 'kenji-user')).status).toBe(403);
    expect(payments(db)).toHaveLength(0);
  });

  it('refuses a voided invoice', async () => {
    const db = seed('Void');
    expect((await post(db, { token: TOKEN }, '203.0.113.10')).status).toBe(409);
    expect(payments(db)).toHaveLength(0);
  });

  it('sends the sheet its shipping, total and money received, adding up to the amount asked', async () => {
    const db = seed();
    db.sqlite.prepare(`UPDATE invoices SET shipping_cost_usd = 12.5 WHERE id = 'inv-1'`).run();
    expect(await sheet(db)).toMatchObject({ shipping_usd: 12.5, total_usd: 76.5, paid_usd: 0, outstanding_usd: 76.5 });
    db.sqlite.prepare(`INSERT INTO invoice_payments (id, invoice_id, account_id, amount_usd, currency, status, claimed_by, claimed_at, confirmed_at)
      VALUES ('pay-1', 'inv-1', 'acc-one', 30, 'USD', 'confirmed', 'operator', datetime('now'), datetime('now'))`).run();
    const paid = await sheet(db);
    expect(paid).toMatchObject({ shipping_usd: 12.5, total_usd: 76.5, paid_usd: 30, outstanding_usd: 46.5 });
    expect(paid.lines.reduce((sum: number, line: any) => sum + line.line_total_usd, 0) + paid.shipping_usd - paid.paid_usd).toBe(paid.outstanding_usd);
  });

  it('tells the sheet a report is waiting, so the page does not offer it again', async () => {
    const db = seed();
    expect((await sheet(db)).claims_pending).toBe(0);
    await post(db, { token: TOKEN }, '203.0.113.12');
    expect((await sheet(db)).claims_pending).toBe(1);
  });
});
