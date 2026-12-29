import { afterEach, describe, expect, it } from 'vitest';
import worker from '../src/index';
import { SqliteD1, seedIdentity, signedToken } from './helpers/sqliteD1';

// The short invoice link (Adrian, 2026-11-27): teajia.com/i/TJB-00007-<12 of
// the token> stands for the long pay link, worked out from the invoice when it
// is opened. The admin's share link hands out the short one.

const SECRET = 'a-short-invoice-link';
const TOKEN = '0a1b2c3d4e5f60718293a4b5c6d7e8f9';
const databases: SqliteD1[] = [];
afterEach(() => { while (databases.length) databases.pop()!.close(); });

function env(db: SqliteD1) {
  return { DB: db as any, JWT_SECRET: SECRET, APP_URL: 'https://www.teajia.com' } as any;
}

async function call(db: SqliteD1, path: string, method = 'GET', userId: string | null = null, body = '{}') {
  const headers = new Headers({ 'X-Teajia-Account': 'acc-one' });
  if (userId) {
    headers.set('Authorization', `Bearer ${await signedToken(SECRET, {
      sub: userId, email: `${userId}@test.dev`, name: userId, active_account_id: 'acc-one', platform_role: null,
    })}`);
  }
  if (method !== 'GET') headers.set('Content-Type', 'application/json');
  return worker.fetch(new Request(`https://worker.test${path}`, { method, headers, body: method === 'GET' ? undefined : body }), env(db));
}

function seed() {
  const db = new SqliteD1('schema');
  databases.push(db);
  seedIdentity(db, { userId: 'kenji-user', accountId: 'acc-one', role: 'owner' });
  db.sqlite.prepare(`UPDATE accounts SET slug = 'teajia-bali', public_enabled = 1, status = 'active' WHERE id = 'acc-one'`).run();
  db.sqlite.prepare(`INSERT INTO contributors (id, account_id, user_id, display_name, business_name, is_published, links)
    VALUES ('kenji-tanaka', 'acc-one', 'kenji-user', 'Kenji Tanaka', 'Tanaka Tea House', 1, '[]')`).run();
  db.sqlite.prepare(`INSERT INTO contributor_accounts (contributor_id, account_id) VALUES ('kenji-tanaka', 'acc-one')`).run();
  db.sqlite.prepare(`INSERT INTO payment_methods (id, contributor_id, account_id, method_type, label, recipient_name, account_identifier, position, is_published)
    VALUES ('pm-1', 'kenji-tanaka', NULL, 'bank_transfer', 'BCA', 'Kenji Tanaka', '123456', 0, 1)`).run();
  db.sqlite.prepare(`INSERT INTO invoices (id, account_id, invoice_number, status, payment_status, customer_name, sold_by_user_id, display_currency)
    VALUES ('inv-1', 'acc-one', 'TJB-00007', 'Draft', 'unpaid', 'Mei Lin', 'kenji-user', 'USD')`).run();
  db.sqlite.prepare(`INSERT INTO invoice_line_items (id, account_id, invoice_id, custom_name, quantity, price_at_sale)
    VALUES ('line-1', 'acc-one', 'inv-1', 'Liu Bao', 1, 291.5)`).run();
  db.sqlite.prepare(`INSERT INTO payment_share_links (id, account_id, contributor_id, invoice_id, token)
    VALUES ('link-1', 'acc-one', 'kenji-tanaka', 'inv-1', ?)`).run(TOKEN);
  return db;
}

describe('the short invoice link', () => {
  it('answers with the long pay link, amount worked out from the invoice', async () => {
    const db = seed();
    const response = await call(db, '/api/public/invoice-links/TJB-00007-0a1b2c3d4e5f');
    expect(response.status).toBe(200);
    const { path } = await response.json() as { path: string };
    const url = new URL(path, 'https://teajia.com');
    expect(url.pathname).toBe('/people/kenji-tanaka/pay');
    expect(Object.fromEntries(url.searchParams)).toMatchObject({
      account: 'teajia-bali', amount: '291.50', currency: 'USD', reference: 'TJB-00007', t: TOKEN,
    });
  });

  it('still opens the invoice once it is paid, without an amount to send', async () => {
    const db = seed();
    db.sqlite.prepare(`UPDATE invoices SET payment_status = 'paid' WHERE id = 'inv-1'`).run();
    const response = await call(db, '/api/public/invoice-links/TJB-00007-0a1b2c3d4e5f');
    expect(response.status).toBe(200);
    const url = new URL((await response.json() as { path: string }).path, 'https://teajia.com');
    expect(url.searchParams.get('t')).toBe(TOKEN);
    expect(url.searchParams.get('reference')).toBe('TJB-00007');
  });

  it('needs both halves to match', async () => {
    const db = seed();
    expect((await call(db, '/api/public/invoice-links/TJB-00007-0a1b2c3d4e50')).status).toBe(404);
    expect((await call(db, '/api/public/invoice-links/TJB-00008-0a1b2c3d4e5f')).status).toBe(404);
    expect((await call(db, '/api/public/invoice-links/TJB-00007-0a1b')).status).toBe(404);
  });

  it('is the link the admin share button hands out', async () => {
    const db = seed();
    const response = await call(db, '/api/invoices/inv-1/pay-link', 'POST', 'kenji-user');
    expect(response.status).toBe(200);
    expect((await response.json() as { url: string }).url).toBe('https://teajia.com/i/TJB-00007-0a1b2c3d4e5f');
  });

  it('is still there to copy once the invoice is paid, and only when asked for as the receipt', async () => {
    const db = seed();
    db.sqlite.prepare(`UPDATE invoices SET payment_status = 'paid' WHERE id = 'inv-1'`).run();
    const ask = (receipt: boolean, user: string) => call(db, '/api/invoices/inv-1/pay-link', 'POST', user, receipt ? '{"receipt":true}' : '{}');
    const paid = await ask(true, 'kenji-user');
    expect(paid.status).toBe(200);
    expect(await paid.json()).toMatchObject({ url: 'https://teajia.com/i/TJB-00007-0a1b2c3d4e5f', receipt: true, pay_url: null });
    expect((await ask(false, 'kenji-user')).status).toBe(409);
    expect([401, 403]).toContain((await ask(true, 'stranger')).status);
    db.sqlite.prepare(`UPDATE invoices SET status = 'Void' WHERE id = 'inv-1'`).run();
    expect((await ask(true, 'kenji-user')).status).toBe(409);
  });

  // A link that reached the wrong hands is ended by giving the invoice a new
  // token: nothing else stores the old one.
  it('stops opening, short and long, once the invoice is given a new link', async () => {
    const db = seed();
    const replacement = 'f0e1d2c3b4a5968778695a4b3c2d1e0f';
    const before = db.sqlite.prepare(`SELECT * FROM invoices WHERE id = 'inv-1'`).get();
    db.sqlite.prepare('UPDATE payment_share_links SET token = ? WHERE invoice_id = ? AND token = ?').run(replacement, 'inv-1', TOKEN);

    expect((await call(db, '/api/public/invoice-links/TJB-00007-0a1b2c3d4e5f')).status).toBe(404);
    const old = await (await call(db, `/api/public/people/kenji-tanaka/pay-access?t=${TOKEN}`)).json() as { access?: string; invoice?: unknown };
    expect(old.access).not.toBe('open');
    expect(old.invoice ?? null).toBeNull();

    expect((await call(db, '/api/public/invoice-links/TJB-00007-f0e1d2c3b4a5')).status).toBe(200);
    const fresh = await (await call(db, `/api/public/people/kenji-tanaka/pay-access?t=${replacement}`)).json() as { access?: string; invoice?: { invoice_number: string } };
    expect(fresh.access).toBe('open');
    expect(fresh.invoice?.invoice_number).toBe('TJB-00007');
    const shared = await call(db, '/api/invoices/inv-1/pay-link', 'POST', 'kenji-user');
    expect((await shared.json() as { url: string }).url).toBe('https://teajia.com/i/TJB-00007-f0e1d2c3b4a5');
    expect(db.sqlite.prepare(`SELECT * FROM invoices WHERE id = 'inv-1'`).get()).toEqual(before);
  });
});
