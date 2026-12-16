import { afterEach, describe, expect, it, vi } from 'vitest';
import worker from '../src/index';
import { SqliteD1, seedIdentity, signedToken } from './helpers/sqliteD1';

// The emails an order sends, read as the customer reads them. Each test goes
// through the route that sends the mail and reads what left for Resend.

const SECRET = 'order-emails-secret';
const databases: SqliteD1[] = [];
afterEach(() => {
  vi.unstubAllGlobals();
  while (databases.length) databases.pop()!.close();
});

interface Mail { to: string; subject: string; html: string; reply_to?: string }

/** Resend, standing in at the network edge. `settle` holds a send open until the test lets it go. */
function mailbox(delayMs = 0) {
  const mails: Mail[] = [];
  vi.stubGlobal('fetch', vi.fn(async (_url: unknown, init?: RequestInit) => {
    if (delayMs) await new Promise(resolve => setTimeout(resolve, delayMs));
    mails.push(JSON.parse(String(init?.body ?? '{}')) as Mail);
    return Response.json({ id: 'mail' });
  }));
  return mails;
}

function seed() {
  const db = new SqliteD1('schema');
  databases.push(db);
  seedIdentity(db, { userId: 'owner', accountId: 'shop', role: 'owner', bundles: ['sell', 'stock'] });
  db.sqlite.exec(`
    UPDATE accounts SET name = 'Hill House Tea', contact_email = 'hello@hillhouse.test' WHERE id = 'shop';
    INSERT INTO products (id, account_id, type, product_name, given_name, stock_grams, quantity_units, status)
      VALUES ('tea', 'shop', 'Oolong', 'Rougui', 'Cinnamon <Rock>', 100, NULL, 'Active'),
             ('pot', 'shop', 'Teaware', 'Clay pot', NULL, 0, 2, 'Active');
    INSERT INTO customers (id, account_id, name, email) VALUES ('cust', 'shop', 'Mei', 'mei@example.com');
    INSERT INTO invoices (id, account_id, invoice_number, customer_name, customer_id, status, payment_status, inventory_deducted, shipping_cost_usd, sold_by_user_id)
      VALUES ('inv', 'shop', 'TJB-7', 'Mei <b>Lin</b>', 'cust', 'Pending', 'unpaid', 0, 5, 'owner');
    INSERT INTO invoice_line_items (id, account_id, invoice_id, product_id, custom_name, quantity, price_at_sale, quantity_unit)
      VALUES ('l1', 'shop', 'inv', 'tea', NULL, 20, 0.5, 'g'),
             ('l2', 'shop', 'inv', 'pot', NULL, 1, 40, 'unit'),
             ('l3', 'shop', 'inv', NULL, 'Discount 10%', 1, -5, NULL);
  `);
  return db;
}

async function asOwner(db: SqliteD1, path: string, body: unknown, ctx?: { waitUntil: (work: Promise<unknown>) => void }) {
  const token = await signedToken(SECRET, { sub: 'owner', email: 'owner@test.dev', name: 'Owner', active_account_id: 'shop', platform_role: null });
  return worker.fetch(new Request(`https://worker.test${path}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'X-Teajia-Account': 'shop', 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  }), { DB: db as any, JWT_SECRET: SECRET, SENDER_EMAIL: 'orders@teajia.test', RESEND_API_KEY: 'key', APP_URL: 'https://www.teajia.com' } as any,
  (ctx ?? {}) as never);
}

const payment = (db: SqliteD1, amount: number) => db.sqlite.prepare(
  `INSERT INTO invoice_payments (id, invoice_id, account_id, amount_usd, currency, status, claimed_by, claimed_at, confirmed_at)
   VALUES ('pay-1', 'inv', 'shop', ?, 'USD', 'confirmed', 'operator', datetime('now'), datetime('now'))`).run(amount);

describe('the email a filled order sends', () => {
  it('names each tea, gives grams and pieces, sets the discount apart and shows what was paid', async () => {
    const db = seed();
    payment(db, 20);
    db.sqlite.prepare(`UPDATE invoices SET payment_status = 'partial' WHERE id = 'inv'`).run();
    const mails = mailbox();
    const response = await asOwner(db, '/api/rpc/fulfill-invoice', { invoice_id: 'inv' });
    expect(response.status, await response.clone().text()).toBe(200);
    await vi.waitFor(() => expect(mails).toHaveLength(1));
    const [mail] = mails;
    expect(mail.to).toBe('mei@example.com');
    // "Reply to this email" reaches the seller.
    expect(mail.reply_to).toBe('hello@hillhouse.test');
    // The teas' own names, escaped; never a row that only says "Item".
    expect(mail.html).toContain('Cinnamon &lt;Rock&gt;');
    expect(mail.html).toContain('Clay pot');
    expect(mail.html).not.toContain('>Item<');
    expect(mail.html).not.toContain('<Rock>');
    expect(mail.html).toContain('Hello Mei &lt;b&gt;Lin&lt;/b&gt;,');
    // Amounts as a person writes them.
    expect(mail.html).toContain('>20 g<');
    expect(mail.html).toContain('>1 piece<');
    expect(mail.html).not.toMatch(/>x\d+</);
    // The discount is a sum, not a tea; the total counts shipping; paid and balance follow.
    expect(mail.html).toContain('10% off');
    expect(mail.html).toContain('−$5.00');
    expect(mail.html).toMatch(/Total<\/td><td[^>]*>\$50\.00</);
    expect(mail.html).toMatch(/Paid<\/td><td[^>]*>−\$20\.00</);
    expect(mail.html).toMatch(/Still to pay<\/td><td[^>]*>\$30\.00</);
  });

  it('asks for nothing more once the order is paid', async () => {
    const db = seed();
    payment(db, 50);
    db.sqlite.prepare(`UPDATE invoices SET payment_status = 'paid' WHERE id = 'inv'`).run();
    const mails = mailbox();
    expect((await asOwner(db, '/api/rpc/fulfill-invoice', { invoice_id: 'inv' })).status).toBe(200);
    await vi.waitFor(() => expect(mails).toHaveLength(1));
    expect(mails[0].html).toMatch(/Still to pay<\/td><td[^>]*>Nothing</);
    expect(mails[0].html).not.toContain('Pay for this order');
  });
});

describe('an order email is finished, not started and left', () => {
  const claim = (db: SqliteD1) => db.sqlite.exec(`
    INSERT INTO invoice_payments (id, invoice_id, account_id, amount_usd, currency, status, claimed_by, claimed_at)
      VALUES ('claim-1', 'inv', 'shop', 50, 'USD', 'claimed', 'customer', datetime('now'));
  `);

  it('has sent the filled-order email by the time the answer comes back', async () => {
    const db = seed();
    const mails = mailbox(40);
    expect((await asOwner(db, '/api/rpc/fulfill-invoice', { invoice_id: 'inv' })).status).toBe(200);
    expect(mails).toHaveLength(1);
  });

  it('has sent the payment-received email by the time the answer comes back', async () => {
    const db = seed();
    claim(db);
    const mails = mailbox(40);
    expect((await asOwner(db, '/api/invoice-payments/claim-1/confirm', {})).status).toBe(200);
    expect(mails.map(mail => mail.subject)).toEqual(['Hill House Tea: payment received for TJB-7']);
  });

  it('hands the send to the request when it can outlive the answer', async () => {
    const db = seed();
    claim(db);
    const mails = mailbox(40);
    const waiting: Promise<unknown>[] = [];
    const response = await asOwner(db, '/api/invoice-payments/claim-1/confirm', {}, { waitUntil: work => { waiting.push(work); } });
    expect(response.status).toBe(200);
    expect(waiting).toHaveLength(1);
    await Promise.all(waiting);
    expect(mails).toHaveLength(1);
  });

  it('has told the seller of a reported payment by the time the answer comes back', async () => {
    const db = seed();
    db.sqlite.exec(`
      INSERT INTO contributors (id, account_id, user_id, display_name, is_published, links) VALUES ('hill', 'shop', 'owner', 'Hill', 1, '[]');
      INSERT INTO contributor_accounts (contributor_id, account_id) VALUES ('hill', 'shop');
      INSERT INTO payment_share_links (id, account_id, contributor_id, invoice_id, token) VALUES ('link', 'shop', 'hill', 'inv', '${'e'.repeat(32)}');
    `);
    const mails = mailbox(40);
    const response = await worker.fetch(new Request('https://worker.test/api/public/people/hill/pay-access/paid', {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '203.0.113.50' },
      body: JSON.stringify({ token: 'e'.repeat(32) }),
    }), { DB: db as any, JWT_SECRET: SECRET, SENDER_EMAIL: 'orders@teajia.test', RESEND_API_KEY: 'key', APP_URL: 'https://www.teajia.com' } as any, {} as never);
    expect(response.status, await response.clone().text()).toBe(201);
    expect(mails).toHaveLength(1);
    expect(mails[0].subject).toContain('reports paying');
  });
});

describe('the buyer hears when the seller says the money came', () => {
  it('sends the payment-received email when the seller marks the order paid', async () => {
    const db = seed();
    const mails = mailbox();
    const response = await asOwner(db, '/api/invoices/inv/mark-paid', { request_id: 'mark-paid-0001' });
    expect(response.status, await response.clone().text()).toBe(200);
    expect(mails).toHaveLength(1);
    expect(mails[0].to).toBe('mei@example.com');
    expect(mails[0].subject).toBe('Hill House Tea: payment received for TJB-7');
    expect(mails[0].html).toMatch(/Received<\/td><td[^>]*>\$50\.00</);
    expect(mails[0].html).toMatch(/Still owing<\/td><td[^>]*>Nothing</);
    // "Reply to this message" reaches the seller.
    expect(mails[0].reply_to).toBe('hello@hillhouse.test');
    // The same tap again changes nothing and writes to nobody.
    await asOwner(db, '/api/invoices/inv/mark-paid', { request_id: 'mark-paid-0001' });
    expect(mails).toHaveLength(1);
  });

  it('sends it when the seller records a part payment, with what is still owing', async () => {
    const db = seed();
    const mails = mailbox();
    const response = await asOwner(db, '/api/invoices/inv/payments', { amount_usd: 20, method_label: 'Bank transfer', request_id: 'record-0001' });
    expect(response.status, await response.clone().text()).toBe(201);
    expect(mails).toHaveLength(1);
    expect(mails[0].html).toMatch(/Received<\/td><td[^>]*>\$20\.00</);
    expect(mails[0].html).toMatch(/Still owing<\/td><td[^>]*>\$30\.00</);
    await asOwner(db, '/api/invoices/inv/payments', { amount_usd: 20, method_label: 'Bank transfer', request_id: 'record-0001' });
    expect(mails).toHaveLength(1);
  });
});
