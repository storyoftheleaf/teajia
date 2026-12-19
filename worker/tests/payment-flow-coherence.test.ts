import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import worker from '../src/index';
import { SqliteD1, seedIdentity, signedToken } from './helpers/sqliteD1';

/**
 * Every way of being owed money ends at an invoice the payment ledger can see.
 *
 * Four routes lead to money in this system and only the shop order was ever
 * modernised. These tests hold the other three to the same shape, because the
 * cost of each gap is a number a real person is asked for:
 *
 *  - wholesale wrote two invoices marked with a status the app does not have,
 *    carrying no lines and no amount, so the money existed nowhere the ledger,
 *    the pay link or the attention list could reach;
 *  - a sample request for a tea not listed in the shop was refused outright and
 *    survived only as a WhatsApp message;
 *  - an order still carrying a line priced at nothing could be sent, asking the
 *    customer for less than it should.
 *
 * The event route is deliberately absent: event money already runs through
 * ordinary EVT- invoices. Its attendee payment column is dead — nothing in the
 * worker reads or writes it — so there is no second record to reconcile.
 */

/**
 * worker/schema.sql, which the harness loads, predates the wholesale tables.
 * Rather than widen it for these tests, the two tables are taken from the
 * baseline migration so the assertions run against the real column definitions
 * instead of a hand-written stand-in that could drift from them.
 */
function addWholesaleTables(db: SqliteD1): void {
  const baseline = readFileSync(new URL('../migrations/0000_initial_schema.sql', import.meta.url), 'utf8');
  for (const table of ['wholesale_orders', 'wholesale_order_items']) {
    const match = baseline.match(
      new RegExp(`CREATE TABLE IF NOT EXISTS \\"?${table}\\"? *\\([\\s\\S]*?\\n\\);`)
    );
    if (!match) throw new Error(`${table} is not in the baseline migration`);
    db.sqlite.exec(match[0]);
  }
}

const SECRET = 'payment-flow-secret';
const ACCOUNT = 'account-f';
const OWNER = 'owner-f';

const databases: SqliteD1[] = [];

afterEach(() => {
  while (databases.length) databases.pop()!.close();
});

function env(db: SqliteD1) {
  return { DB: db as any, JWT_SECRET: SECRET, APP_URL: 'https://www.teajia.com' } as any;
}

async function admin(db: SqliteD1, path: string, options: { method?: string; body?: unknown } = {}) {
  const token = await signedToken(SECRET, {
    sub: OWNER, email: `${OWNER}@test.dev`, name: OWNER,
    active_account_id: ACCOUNT, platform_role: null,
  });
  const headers = new Headers({ Authorization: `Bearer ${token}`, 'X-Teajia-Account': ACCOUNT });
  if (options.body !== undefined) headers.set('Content-Type', 'application/json');
  return worker.fetch(new Request(`https://worker.test${path}`, {
    method: options.method ?? 'GET',
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  }), env(db));
}

describe('an order is not sent while a line still has no price', () => {
  /** One draft that came from a request, with a single line. */
  async function seedDraft(priceAtSale: number): Promise<SqliteD1> {
    const db = new SqliteD1();
    databases.push(db);
    seedIdentity(db, { userId: OWNER, accountId: ACCOUNT, role: 'owner' });

    db.sqlite.prepare(
      `INSERT INTO invoices
         (id, account_id, invoice_number, customer_name, display_currency,
          shipping_cost_usd, status, payment_status, created_at)
       VALUES ('inv-f', ?, 'TJ-F0001', 'Mei', 'USD', 0, 'Draft', 'unpaid', '2026-08-01 09:00:00')`
    ).run(ACCOUNT);
    db.sqlite.prepare(
      `INSERT INTO invoice_line_items (id, account_id, invoice_id, custom_name, quantity, price_at_sale)
       VALUES ('line-f', ?, 'inv-f', 'Retired Da Hong Pao', 30, ?)`
    ).run(ACCOUNT, priceAtSale);

    return db;
  }

  const statusOf = (db: SqliteD1) =>
    (db.sqlite.prepare("SELECT status FROM invoices WHERE id = 'inv-f'").get() as any).status;

  it('refuses, names the line, and leaves the order a draft', async () => {
    const db = await seedDraft(0);
    const response = await admin(db, '/api/invoices/inv-f', {
      method: 'PUT',
      body: { status: 'Pending' },
    });

    expect(response.status).toBe(409);
    const body = await response.json() as any;
    expect(body.code).toBe('invoice_has_unpriced_lines');
    // Named, so the screen can ask about it rather than saying "a line".
    expect(body.details.lines).toEqual(['Retired Da Hong Pao']);
    expect(body.error).toContain('Retired Da Hong Pao');
    // The refusal must not half-apply the change.
    expect(statusOf(db)).toBe('Draft');
  });

  it('sends it when the operator says the line is meant to be free', async () => {
    const db = await seedDraft(0);
    const response = await admin(db, '/api/invoices/inv-f', {
      method: 'PUT',
      body: { status: 'Pending', allow_unpriced_lines: true },
    });

    expect(response.status).toBe(200);
    expect(statusOf(db)).toBe('Pending');
  });

  it('does not stand in the way of an order that is priced', async () => {
    const db = await seedDraft(1.5);
    const response = await admin(db, '/api/invoices/inv-f', {
      method: 'PUT',
      body: { status: 'Pending' },
    });

    expect(response.status).toBe(200);
    expect(statusOf(db)).toBe('Pending');
  });
});

describe('wholesale money lands where the payment ledger can see it', () => {
  const SUPPLIER = 'account-supplier';
  const BUYER = 'account-buyer';
  const BUYER_USER = 'user-buyer';
  const ORDER = 'ws-order-1';

  /**
   * A shipped order of 500g at 20,000 rupiah a gram, waiting to be received.
   * Rupiah on purpose: every money column on an invoice is dollars, so a
   * conversion that does not happen is a bill a hundred thousand times too big.
   */
  async function seedShippedOrder(): Promise<SqliteD1> {
    const db = new SqliteD1();
    databases.push(db);
    addWholesaleTables(db);
    seedIdentity(db, { userId: 'user-supplier', accountId: SUPPLIER, role: 'owner' });
    seedIdentity(db, { userId: BUYER_USER, accountId: BUYER, role: 'owner' });

    db.sqlite.prepare("UPDATE accounts SET name = 'Bali Tea House' WHERE id = ?").run(SUPPLIER);
    db.sqlite.prepare("UPDATE accounts SET name = 'Sydney Tea Room' WHERE id = ?").run(BUYER);
    db.sqlite.prepare(
      "INSERT OR REPLACE INTO exchange_rates (currency, rate_to_usd) VALUES ('IDR', 16000)"
    ).run();

    db.sqlite.prepare(
      `INSERT INTO tea_profiles (id, slug, originated_by_account_id, curated_by_account_id, name)
       VALUES ('profile-1', 'lao-cong-shui-xian', ?, ?, 'Lao Cong Shui Xian')`
    ).run(SUPPLIER, SUPPLIER);
    db.sqlite.prepare(
      `INSERT INTO product_listings (id, account_id, profile_id, stock_grams, status, is_public)
       VALUES ('listing-supplier', ?, 'profile-1', 900, 'active', 1)`
    ).run(SUPPLIER);

    db.sqlite.prepare(
      `INSERT INTO wholesale_orders
         (id, supplier_account_id, buyer_account_id, status, currency,
          subtotal_amount, shipping_amount, total_amount, shipping_address, shipped_at)
       VALUES (?, ?, ?, 'shipped', 'IDR', 10000000, 320000, 10320000, 'Sydney', '2026-08-20T00:00:00.000Z')`
    ).run(ORDER, SUPPLIER, BUYER);
    db.sqlite.prepare(
      `INSERT INTO wholesale_order_items
         (id, order_id, supplier_listing_id, profile_id, grams,
          unit_price_amount, unit_price_currency, line_total)
       VALUES ('ws-item-1', ?, 'listing-supplier', 'profile-1', 500, 20000, 'IDR', 10000000)`
    ).run(ORDER);

    return db;
  }

  async function wholesaleRequest(
    db: SqliteD1, path: string, method: string, body?: unknown, accountId = BUYER,
    userId = accountId === BUYER ? BUYER_USER : 'user-supplier',
  ) {
    const token = await signedToken(SECRET, {
      sub: userId, email: `${userId}@test.dev`, name: userId,
      active_account_id: accountId, platform_role: null,
    });
    return worker.fetch(new Request(`https://worker.test/api/wholesale/orders${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        'X-Teajia-Account': accountId,
        'Content-Type': 'application/json',
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    }), env(db));
  }

  function receive(db: SqliteD1, userId = BUYER_USER) {
    return wholesaleRequest(db, `/${ORDER}/transition`, 'POST', { to: 'received' }, BUYER, userId);
  }

  function invoice(db: SqliteD1, userId = BUYER_USER) {
    return wholesaleRequest(db, `/${ORDER}/transition`, 'POST', { to: 'invoiced' }, BUYER, userId);
  }

  it('rejects a stale tab after another buyer draft save', async () => {
    const db = await seedShippedOrder();
    db.sqlite.prepare("UPDATE wholesale_orders SET status = 'draft', updated_at = datetime('now') WHERE id = ?").run(ORDER);
    const read = () => db.sqlite.prepare('SELECT updated_at, buyer_notes, status FROM wholesale_orders WHERE id = ?')
      .get(ORDER) as { updated_at: string; buyer_notes: string; status: string };
    const old = read().updated_at;
    const save = (buyer_notes: string, expected_updated_at: string) =>
      wholesaleRequest(db, `/${ORDER}`, 'PUT', { buyer_notes, expected_updated_at });
    const saved = await save('Current note', old);
    expect(saved.status).toBe(200);
    const latest = read().updated_at;
    expect.soft(latest).not.toEqual(old);
    expect.soft(await saved.json()).toMatchObject({ updated_at: latest });
    expect.soft((await save('Stale note', old)).status).toBe(409);
    const staleSubmit = await wholesaleRequest(db, `/${ORDER}/transition`, 'POST', { to: 'submitted', expected_updated_at: old });
    expect.soft(staleSubmit.status).toBe(409);
    expect(read()).toEqual({ updated_at: latest, buyer_notes: 'Current note', status: 'draft' });
  });

  it('confirms both Sell invoice pairs when received orders share a short reference', async () => {
    const db = await seedShippedOrder();
    const first = '1234abcd-received-one';
    const second = '1234abcd-received-two';
    db.sqlite.prepare(`INSERT INTO wholesale_orders
      (id,supplier_account_id,buyer_account_id,status,currency,received_at)
      VALUES (?, ?, ?, 'received', 'IDR', '2026-08-20T00:00:00Z'),
             (?, ?, ?, 'received', 'IDR', '2026-08-20T00:00:00Z')`)
      .run(first, SUPPLIER, BUYER, second, SUPPLIER, BUYER);
    const add = db.sqlite.prepare(`INSERT INTO wholesale_order_items
      (id,order_id,supplier_listing_id,profile_id,grams,unit_price_amount,unit_price_currency,line_total)
      VALUES (?, ?, 'listing-supplier', 'profile-1', 25, 20000, 'IDR', 500000)`);
    add.run('collision-line-a', first);
    add.run('collision-line-b', second);
    const confirm = (id: string) => wholesaleRequest(db, `/${id}/transition`, 'POST', { to: 'invoiced' });
    expect((await confirm(first)).status).toBe(200);
    const other = await confirm(second);
    expect.soft(other.status, await other.text()).toBe(200);
    expect(db.sqlite.prepare('SELECT COUNT(*) count FROM invoices').get()).toEqual({ count: 4 });
    expect(db.sqlite.prepare('SELECT COUNT(*) count FROM stock_ledger').get()).toEqual({ count: 0 });
    expect(await (await confirm(second)).json()).toMatchObject({ invoiced: true, idempotent: true });
  });

  it.each([
    ['CNY', 'Yuan', 100, 1.8, undefined, 180, 7.1],
    ['AUD', 'AUD', 1000, 0.27, 0, 270, 1.5],
    ['CNY', 'CNY', 100.5, 1.8, 12, 180.9, 7.2],
  ] as const)('carries %s from draft to supplier confirmation and bilateral invoices (%s, %sg)', async (
    currency, unitCurrency, grams, price, shipping, subtotal, rate,
  ) => {
    const db = await seedShippedOrder();
    db.sqlite.prepare('INSERT OR REPLACE INTO exchange_rates (currency, rate_to_usd) VALUES (?, ?)')
      .run(currency === 'CNY' ? 'Yuan' : currency, rate);
    db.sqlite.prepare("UPDATE product_listings SET stock_grams = 2000 WHERE id = 'listing-supplier'").run();
    const item = { supplier_listing_id: 'listing-supplier', grams, unit_price_amount: price, unit_price_currency: unitCurrency };
    const created = await wholesaleRequest(db, '', 'POST', {
      supplier_account_id: SUPPLIER, currency, shipping_address: 'Sydney', items: [item],
    });
    expect(created.status).toBe(201);
    const { order_id: id } = await created.json() as { order_id: string };
    const draft = `/${id}`;
    const transition = `${draft}/transition`;

    // Legacy drafts kept an unrelated AUD header. A conflicting replacement
    // cannot overwrite the priced line; a coherent replacement repairs it.
    if (currency !== 'AUD') {
      db.sqlite.prepare("UPDATE wholesale_orders SET currency = 'AUD' WHERE id = ?").run(id);
      expect((await wholesaleRequest(db, transition, 'POST', { to: 'submitted' })).status).toBe(409);
      expect((await wholesaleRequest(db, draft, 'PUT', { items: [item] })).status).toBe(400);
      expect((await wholesaleRequest(db, draft, 'PUT', { currency, items: [item] })).status).toBe(200);
    }

    expect((await wholesaleRequest(db, transition, 'POST', { to: 'submitted' })).status).toBe(200);
    expect((await wholesaleRequest(db, transition, 'POST', {
      to: 'confirmed', shipping_amount: shipping,
    }, SUPPLIER)).status).toBe(200);
    const response = await wholesaleRequest(db, draft, 'GET');
    expect(response.status).toBe(200);
    const detail = await response.json() as any;
    expect(detail.order.currency).toBe(currency);
    expect(detail.order.status).toBe('confirmed');
    expect(detail.order.shipping_amount).toBe(shipping ?? null);
    expect(detail.order.subtotal_amount).toBeCloseTo(subtotal);
    expect(detail.order.total_amount).toBeCloseTo(subtotal + (shipping ?? 0));
    expect(detail.items).toHaveLength(1);
    expect(detail.items[0]).toMatchObject({ grams, unit_price_amount: price, unit_price_currency: unitCurrency });
    expect(detail.items[0].line_total).toBeCloseTo(subtotal);

    expect((await wholesaleRequest(db, transition, 'POST', {
      to: 'shipped', tracking_number: 'local', carrier: 'local',
    }, SUPPLIER)).status).toBe(200);
    expect((await wholesaleRequest(db, transition, 'POST', { to: 'received' })).status).toBe(200);
    expect((await wholesaleRequest(db, transition, 'POST', { to: 'invoiced' })).status).toBe(200);
    const lines = db.sqlite.prepare(
      'SELECT quantity, quantity_unit, price_at_sale FROM invoice_line_items',
    ).all() as any[];
    expect(lines).toHaveLength(2);
    for (const line of lines) {
      expect(line.quantity).toBe(grams);
      expect(line.quantity_unit).toBe('g');
      expect(line.quantity * line.price_at_sale * rate).toBeCloseTo(subtotal);
    }
    for (const invoice of invoices(db)) {
      if (shipping == null) expect(invoice.shipping_cost_usd).toBeNull();
      else expect(invoice.shipping_cost_usd).toBeCloseTo(shipping / rate);
    }
  });

  const invoices = (db: SqliteD1) => db.sqlite.prepare(
    `SELECT account_id, status, payment_status, shipping_cost_usd, fulfilled_at
       FROM invoices ORDER BY account_id`
  ).all() as any[];

  it('writes two invoices in a status the app actually has, not "Paid"', async () => {
    const db = await seedShippedOrder();
    expect((await receive(db)).status).toBe(200);
    expect((await invoice(db)).status).toBe(200);

    const rows = invoices(db);
    expect(rows).toHaveLength(2);
    expect(rows.map(row => row.account_id)).toEqual([BUYER, SUPPLIER].sort());
    for (const row of rows) {
      // 'Paid' was never one of Draft, Pending, Filled, Void, so the row used to
      // render under a status the admin screen does not know.
      expect(['Draft', 'Pending', 'Filled', 'Void']).toContain(row.status);
      expect(row.status).toBe('Filled');
      expect(row.fulfilled_at).toBeTruthy();
    }
  });

  it('leaves them unpaid, because receiving tea is not paying for it', async () => {
    const db = await seedShippedOrder();
    expect((await receive(db)).status).toBe(200);
    expect((await invoice(db)).status).toBe(200);

    for (const row of invoices(db)) {
      expect(row.payment_status).toBe('unpaid');
    }
  });

  it('carries real lines converted to dollars, so the order is worth something', async () => {
    const db = await seedShippedOrder();
    expect((await receive(db)).status).toBe(200);
    expect((await invoice(db)).status).toBe(200);

    const lines = db.sqlite.prepare(
      'SELECT account_id, custom_name, quantity, price_at_sale FROM invoice_line_items ORDER BY account_id'
    ).all() as any[];
    expect(lines).toHaveLength(2);
    for (const line of lines) {
      expect(line.custom_name).toBe('Lao Cong Shui Xian');
      expect(line.quantity).toBe(500);
      // 20,000 rupiah a gram at 16,000 to the dollar is 1.25 dollars a gram.
      // Invoiced at par it would have read as 20,000 dollars a gram.
      expect(line.price_at_sale).toBeCloseTo(1.25, 6);
    }
    for (const row of invoices(db)) {
      // 320,000 rupiah of freight, in dollars.
      expect(row.shipping_cost_usd).toBeCloseTo(20, 6);
    }
  });

  it('shows up as owed money on the buyer’s attention list', async () => {
    const db = await seedShippedOrder();
    expect((await receive(db)).status).toBe(200);
    expect((await invoice(db)).status).toBe(200);

    const token = await signedToken(SECRET, {
      sub: BUYER_USER, email: `${BUYER_USER}@test.dev`, name: BUYER_USER,
      active_account_id: BUYER, platform_role: null,
    });
    const response = await worker.fetch(new Request('https://worker.test/api/attention', {
      headers: { Authorization: `Bearer ${token}`, 'X-Teajia-Account': BUYER },
    }), env(db));
    expect(response.status).toBe(200);
    const body = await response.json() as any;

    // Not unpriced: it carries a real number. Not unsent: nothing was paid, and
    // the goods have already moved. The point of the assertion is that nothing
    // is silently unpriced, which is what an empty invoice would have been.
    expect(body.counts.unpriced).toBe(0);
  });

  it('requires separate Stock and Sell grants and applies each step once across concurrent attempts', async () => {
    const db = await seedShippedOrder();
    const receiver = 'stock-buyer';
    const seller = 'sell-buyer';
    seedIdentity(db, { userId: receiver, accountId: BUYER, role: 'staff', bundles: ['stock'] });
    seedIdentity(db, { userId: seller, accountId: BUYER, role: 'staff', bundles: ['sell'] });

    db.sqlite.prepare("UPDATE wholesale_orders SET buyer_notes = 'private buyer note', supplier_notes = 'private supplier note' WHERE id = ?").run(ORDER);
    const beforeReceipt = await wholesaleRequest(db, `/${ORDER}`, 'GET', undefined, BUYER, receiver);
    expect(beforeReceipt.status).toBe(200);
    const beforeReceiptBody = await beforeReceipt.json() as { order: Record<string, unknown> };
    expect(beforeReceiptBody).toMatchObject({
      order: {
        status: 'shipped', total_amount: null, invoice_id_buyer: null, invoiced: false,
        shipping_address: null, buyer_notes: null,
      },
      items: [{ grams: 500, unit_price_amount: null, line_total: null }],
    });
    // The source lock removes supplier fields entirely for non-curators.
    expect(beforeReceiptBody).not.toHaveProperty('supplier');
    expect(beforeReceiptBody.order).not.toHaveProperty('supplier_notes');
    expect(beforeReceiptBody.order).not.toHaveProperty('supplier_account_id');
    expect(beforeReceiptBody.order).not.toHaveProperty('receive_claim_token');
    expect((await receive(db, seller)).status).toBe(403);
    expect((await invoice(db, seller)).status).toBe(409);
    expect((await wholesaleRequest(db, `/${ORDER}/transition`, 'POST', { to: 'received' }, SUPPLIER)).status).toBe(403);

    const receipts = await Promise.all([receive(db, receiver), receive(db, receiver)]);
    expect(receipts.map(response => response.status)).toEqual([200, 200]);
    expect(invoices(db)).toHaveLength(0);
    expect(db.sqlite.prepare('SELECT stock_grams FROM product_listings WHERE account_id = ?').get(BUYER)).toEqual({ stock_grams: 500 });
    expect(db.sqlite.prepare('SELECT stock_grams FROM product_listings WHERE account_id = ?').get(SUPPLIER)).toEqual({ stock_grams: 400 });

    expect((await invoice(db, receiver)).status).toBe(403);
    const confirmations = await Promise.all([invoice(db, seller), invoice(db, seller)]);
    expect(confirmations.map(response => response.status)).toEqual([200, 200]);
    expect(invoices(db)).toHaveLength(2);
    expect(db.sqlite.prepare('SELECT stock_grams FROM product_listings WHERE account_id = ?').get(BUYER)).toEqual({ stock_grams: 500 });
    expect(db.sqlite.prepare('SELECT stock_grams FROM product_listings WHERE account_id = ?').get(SUPPLIER)).toEqual({ stock_grams: 400 });

    const stockList = await wholesaleRequest(db, '?role=buyer', 'GET', undefined, BUYER, receiver);
    expect(await stockList.json()).toMatchObject({
      orders: [{ status: 'received', invoiced: true, invoice_id_buyer: null }],
    });
  });

  it('receives separate lines for one tea into a single new holding', async () => {
    const db = await seedShippedOrder();
    db.sqlite.prepare(
      `INSERT INTO wholesale_order_items
         (id, order_id, supplier_listing_id, profile_id, grams, unit_price_amount, unit_price_currency, line_total)
       VALUES ('ws-item-2', ?, 'listing-supplier', 'profile-1', 200, 19000, 'IDR', 3800000)`
    ).run(ORDER);
    expect((await receive(db)).status).toBe(200);
    const listing = db.sqlite.prepare('SELECT id, stock_grams FROM product_listings WHERE account_id = ?')
      .get(BUYER) as { id: string; stock_grams: number };
    expect(listing.stock_grams).toBe(700);
    expect(db.sqlite.prepare('SELECT buyer_listing_id FROM wholesale_order_items WHERE order_id = ?').all(ORDER))
      .toEqual([{ buyer_listing_id: listing.id }, { buyer_listing_id: listing.id }]);
    expect((await invoice(db)).status).toBe(200);
    expect(db.sqlite.prepare('SELECT COUNT(*) AS c FROM invoice_line_items').get()).toEqual({ c: 4 });
  });

  it('records stock even if invoicing needs an exchange rate', async () => {
    const db = await seedShippedOrder();
    db.sqlite.prepare("DELETE FROM exchange_rates WHERE currency = 'IDR'").run();

    expect((await receive(db)).status).toBe(200);
    const response = await invoice(db);
    expect(response.status).toBe(409);
    const body = await response.json() as any;
    expect(body.code).toBe('wholesale_missing_exchange_rate');
    expect(body.details.currencies).toContain('IDR');
    expect(body.error).toContain('IDR');

    // The finished receipt stays available for Sell to retry after adding the rate.
    expect(db.sqlite.prepare('SELECT COUNT(*) AS c FROM invoices').get()).toEqual({ c: 0 });
    expect((db.sqlite.prepare('SELECT status FROM wholesale_orders WHERE id = ?').get(ORDER) as any).status)
      .toBe('received');
    expect((db.sqlite.prepare("SELECT stock_grams FROM product_listings WHERE id = 'listing-supplier'").get() as any).stock_grams)
      .toBe(400);

    db.sqlite.prepare("INSERT INTO exchange_rates (currency, rate_to_usd) VALUES ('IDR', 16000)").run();
    expect((await invoice(db)).status).toBe(200);
    expect((db.sqlite.prepare('SELECT COUNT(*) AS c FROM invoices').get() as any).c).toBe(2);
    expect(db.sqlite.prepare("SELECT stock_grams FROM product_listings WHERE id = 'listing-supplier'").get()).toEqual({ stock_grams: 400 });
  });
});
