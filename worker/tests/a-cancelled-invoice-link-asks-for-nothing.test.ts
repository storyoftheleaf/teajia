import { afterEach, describe, expect, it } from 'vitest';
import worker from '../src/index';
import { SqliteD1, seedIdentity, signedToken } from './helpers/sqliteD1';

// An invoice's pay link asks for that invoice's money. A buyer who opens an
// old link after the shop cancelled or deleted the invoice must not be shown
// where to send it: the link of a cancelled invoice says it is cancelled, and
// the link of a deleted one opens nothing at all.

const TOKEN = 'c'.repeat(32);
const SECRET = 'cancelled-link-test';
const PEOPLE = '/api/public/people/kenji-tanaka';
const BANK_DETAIL = 'account ending 0092';
const databases: SqliteD1[] = [];
afterEach(() => { while (databases.length) databases.pop()!.close(); });

function seed() {
  const db = new SqliteD1('schema');
  databases.push(db);
  seedIdentity(db, { userId: 'kenji-user', accountId: 'acc-one', role: 'owner' });
  db.sqlite.prepare(`INSERT INTO contributors (id, account_id, user_id, display_name, business_name, is_published, links)
    VALUES ('kenji-tanaka', 'acc-one', 'kenji-user', 'Kenji Tanaka', 'Tanaka Tea House', 1, '[]')`).run();
  db.sqlite.prepare(`INSERT INTO contributor_accounts (contributor_id, account_id) VALUES ('kenji-tanaka', 'acc-one')`).run();
  db.sqlite.prepare(`INSERT INTO payment_methods
    (id, contributor_id, account_id, method_type, label, recipient_name, account_identifier, is_published)
    VALUES ('pm-kenji', 'kenji-tanaka', NULL, 'bank_transfer', 'Bank transfer (Kyoto)', 'Kenji Tanaka', 'Tanaka Tea House, account ending 0092', 1)`).run();
  db.sqlite.prepare(`INSERT INTO invoices (id, account_id, invoice_number, status, payment_status, customer_name, display_currency)
    VALUES ('inv-1', 'acc-one', 'TJB-00041', 'Pending', 'unpaid', 'Sam', 'USD')`).run();
  db.sqlite.prepare(`INSERT INTO invoice_line_items (id, account_id, invoice_id, product_id, custom_name, quantity, price_at_sale)
    VALUES ('li-1', 'acc-one', 'inv-1', NULL, 'Small clay teapot', 1, 64)`).run();
  db.sqlite.prepare(`INSERT INTO payment_share_links (id, account_id, contributor_id, invoice_id, token)
    VALUES ('link-1', 'acc-one', 'kenji-tanaka', 'inv-1', ?)`).run(TOKEN);
  db.sqlite.prepare(`INSERT INTO users (id, email, name, password_hash, role, session_version)
    VALUES ('amara-user', 'amara-user@test.dev', 'Amara Osei', 'test', 'user', 0)`).run();
  return db;
}

async function call(db: SqliteD1, path: string, options: { userId?: string; body?: unknown } = {}) {
  const headers: Record<string, string> = { 'CF-Connecting-IP': '203.0.113.21' };
  if (options.userId) {
    headers.Authorization = `Bearer ${await signedToken(SECRET, {
      sub: options.userId, email: `${options.userId}@test.dev`, name: options.userId, active_account_id: null, platform_role: null,
    })}`;
  }
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';
  const response = await worker.fetch(new Request(`https://worker.test${path}`, {
    method: options.body === undefined ? 'GET' : 'POST', headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  }), { DB: db as any, JWT_SECRET: SECRET, APP_URL: 'https://www.teajia.com' } as any);
  return { status: response.status, text: await response.text() };
}

const sheet = `${PEOPLE}/payment-methods?t=${TOKEN}&amount=64.00&currency=USD&reference=TJB-00041`;
const access = `${PEOPLE}/pay-access?t=${TOKEN}`;
const grants = (db: SqliteD1) => db.sqlite.prepare('SELECT grantee_user_id FROM payment_access_grants').all();

describe('the pay link of an invoice that is no longer owed', () => {
  it('opens the transfer details while the invoice is live', async () => {
    const db = seed();
    const methods = await call(db, sheet);
    expect(methods.status).toBe(200);
    expect(methods.text).toContain(BANK_DETAIL);
    expect(JSON.parse((await call(db, access)).text).invoice).toMatchObject({ invoice_number: 'TJB-00041', outstanding_usd: 64 });
  });

  it('says a cancelled invoice is cancelled, and gives no transfer detail or amount', async () => {
    const db = seed();
    db.sqlite.prepare(`UPDATE invoices SET status = 'Void' WHERE id = 'inv-1'`).run();
    for (const path of [sheet, access]) {
      const answer = await call(db, path, { userId: 'amara-user' });
      expect(answer.status).toBe(409);
      expect(JSON.parse(answer.text)).toEqual({ error: 'This order has been cancelled', code: 'invoice_void' });
      expect(answer.text).not.toContain(BANK_DETAIL);
    }
    // Opening a cancelled invoice's link approves nobody.
    expect(grants(db)).toEqual([]);
  });

  it('treats the link of a deleted invoice as no link at all', async () => {
    const db = seed();
    db.sqlite.prepare(`UPDATE invoices SET deleted_at = datetime('now') WHERE id = 'inv-1'`).run();
    const methods = await call(db, sheet, { userId: 'amara-user' });
    expect(methods.status).toBe(403);
    expect(JSON.parse(methods.text)).toMatchObject({ code: 'pay_private', access: 'gate' });
    expect(methods.text).not.toContain(BANK_DETAIL);
    expect(JSON.parse((await call(db, access, { userId: 'amara-user' })).text)).toMatchObject({ access: 'gate', invoice: null });
    expect(grants(db)).toEqual([]);
    for (const action of ['keep', 'paid']) {
      expect((await call(db, `${PEOPLE}/pay-access/${action}`, { userId: 'amara-user', body: { token: TOKEN } })).status).toBe(404);
    }
  });

  it('still opens for an account the shop approved before, without the invoice', async () => {
    const db = seed();
    expect((await call(db, access, { userId: 'amara-user' })).status).toBe(200);
    db.sqlite.prepare(`UPDATE invoices SET deleted_at = datetime('now') WHERE id = 'inv-1'`).run();
    const again = JSON.parse((await call(db, access, { userId: 'amara-user' })).text);
    expect(again).toMatchObject({ access: 'open', via: 'approved', invoice: null });
  });
});
