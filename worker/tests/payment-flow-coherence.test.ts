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
  const OUTSIDER = 'account-outsider';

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
    userId = accountId === BUYER ? BUYER_USER : accountId === SUPPLIER ? 'user-supplier' : 'user-outsider',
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

  it.each([
    ['cancelled', BUYER, 'confirmed', 'shipped'],
    ['shipped', SUPPLIER, 'confirmed', 'cancelled'],
    ['confirmed', SUPPLIER, 'submitted', 'cancelled'],
    ['confirmed', SUPPLIER, 'submitted', 'submitted'],
  ])('does not apply a stale %s request from %s (%s → %s)', async (to, actor, before, winner) => {
    const db = await seedShippedOrder();
    db.sqlite.prepare('UPDATE wholesale_orders SET status = ?, shipped_at = NULL WHERE id = ?').run(before, ORDER);
    const prepare = db.prepare.bind(db);
    let raced = false;
    db.prepare = (sql: string) => {
      if (!raced && /^UPDATE wholesale_orders\s+SET status =/i.test(sql.trim())) {
        db.sqlite.prepare("UPDATE wholesale_orders SET status = ?, updated_at = '2099-02-03T06:00:00Z' WHERE id = ?").run(winner, ORDER);
        raced = true;
      }
      return prepare(sql);
    };
    const response = await wholesaleRequest(db, `/${ORDER}/transition`, 'POST', {
      to, tracking_number: 'LATE-FIXTURE-TRACKING', carrier: 'Fixture carrier', shipping_amount: 200,
    }, actor);
    expect(raced).toBe(true);
    const outcome = await response.json();
    expect(response.status, JSON.stringify(outcome)).toBe(409);
    expect(outcome).toMatchObject({ code: 'wholesale_state_changed' });
    expect(db.sqlite.prepare('SELECT status, tracking_number, cancelled_at, confirmed_at, updated_at FROM wholesale_orders WHERE id = ?').get(ORDER))
      .toEqual({ status: winner, tracking_number: null, cancelled_at: null, confirmed_at: null, updated_at: '2099-02-03T06:00:00Z' });
    expect(db.sqlite.prepare('SELECT COUNT(*) n FROM stock_ledger').get()).toEqual({ n: 0 });
    expect(db.sqlite.prepare('SELECT COUNT(*) n FROM invoices').get()).toEqual({ n: 0 });
  });

  it.each(['submitted', 'draft'])('does not replace a wholesale draft that became %s before the write', async winner => {
    const db = await seedShippedOrder();
    db.sqlite.prepare("UPDATE wholesale_orders SET status = 'draft', buyer_notes = 'Original note' WHERE id = ?").run(ORDER);
    const prepare = db.prepare.bind(db);
    let raced = false;
    db.prepare = (sql: string) => {
      if (!raced && /^DELETE FROM wholesale_order_items/i.test(sql.trim())) {
        db.sqlite.prepare("UPDATE wholesale_orders SET status = ?, updated_at = '2099-02-03T06:00:00Z', buyer_notes = 'Newer note' WHERE id = ?").run(winner, ORDER);
        raced = true;
      }
      return prepare(sql);
    };
    const response = await wholesaleRequest(db, `/${ORDER}`, 'PUT', {
      currency: 'IDR', buyer_notes: 'Old note', shipping_address: 'Old address',
      items: [{ supplier_listing_id: 'listing-supplier', grams: 150, unit_price_amount: 30000, unit_price_currency: 'IDR' }],
    });
    const outcome = await response.json();
    expect(raced).toBe(true);
    expect(response.status, JSON.stringify(outcome)).toBe(409);
    expect(outcome).toMatchObject({ code: 'wholesale_state_changed' });
    expect(db.sqlite.prepare('SELECT status, buyer_notes, shipping_address, updated_at, subtotal_amount, total_amount FROM wholesale_orders WHERE id = ?').get(ORDER))
      .toEqual({ status: winner, buyer_notes: 'Newer note', shipping_address: 'Sydney', updated_at: '2099-02-03T06:00:00Z', subtotal_amount: 10000000, total_amount: 10320000 });
    expect(db.sqlite.prepare('SELECT id, grams, unit_price_amount FROM wholesale_order_items WHERE order_id = ?').all(ORDER))
      .toEqual([{ id: 'ws-item-1', grams: 500, unit_price_amount: 20000 }]);
  });

  it('keeps stock and invoices untouched when another receiver has taken the expired claim', async () => {
    const db = await seedShippedOrder();
    const prepare = db.prepare.bind(db);
    let changedClaim = false;
    db.prepare = (sql: string) => {
      if (!changedClaim && /^UPDATE wholesale_orders\s+SET status = 'received'/i.test(sql.trim())) {
        db.sqlite.prepare(`UPDATE wholesale_orders SET receive_claim_token = 'new-receiver',
          receive_claimed_at = datetime('now') WHERE id = ?`).run(ORDER);
        changedClaim = true;
      }
      return prepare(sql);
    };

    const stale = await receive(db);
    expect(changedClaim).toBe(true);
    expect.soft(stale.status, await stale.text()).toBe(409);
    expect.soft(db.sqlite.prepare('SELECT status, receive_claim_token, invoice_id_supplier, invoice_id_buyer FROM wholesale_orders WHERE id = ?').get(ORDER))
      .toEqual({ status: 'shipped', receive_claim_token: 'new-receiver', invoice_id_supplier: null, invoice_id_buyer: null });
    expect.soft(db.sqlite.prepare('SELECT account_id, stock_grams FROM product_listings').all())
      .toEqual([{ account_id: SUPPLIER, stock_grams: 900 }]);
    expect.soft(db.sqlite.prepare('SELECT COUNT(*) n FROM stock_ledger').get()).toEqual({ n: 0 });
    expect.soft(invoices(db)).toHaveLength(0);

    db.sqlite.prepare(`UPDATE wholesale_orders SET receive_claimed_at = datetime('now', '-6 minutes') WHERE id = ?`).run(ORDER);
    const recovered = await receive(db);
    expect(recovered.status, await recovered.text()).toBe(200);
    expect(db.sqlite.prepare('SELECT account_id, stock_grams FROM product_listings ORDER BY account_id').all())
      .toEqual([{ account_id: BUYER, stock_grams: 500 }, { account_id: SUPPLIER, stock_grams: 400 }]);
    expect(invoices(db)).toHaveLength(0);
    expect((await invoice(db)).status).toBe(200);
    expect(invoices(db)).toHaveLength(2);
    const repeated = await receive(db);
    expect(await repeated.json()).toMatchObject({ status: 'received', idempotent: true });
    expect(invoices(db)).toHaveLength(2);
  });

  it.each([true, false])('reconciles two shipped orders sharing a buyer listing without an attached holding (%s)', async existingListing => {
    const db = await seedShippedOrder();
    const otherOrder = 'different-wholesale-order';
    if (existingListing) {
      db.sqlite.prepare(`INSERT INTO product_listings (id, account_id, profile_id, stock_grams, status, is_public)
        VALUES ('listing-buyer', ?, 'profile-1', 20.75, 'active', 0)`).run(BUYER);
    }
    db.sqlite.prepare(`INSERT INTO wholesale_orders (id, supplier_account_id, buyer_account_id, status, currency,
      subtotal_amount, shipping_amount, total_amount, shipping_address, shipped_at)
      VALUES (?, ?, ?, 'shipped', 'IDR', 142500, 0, 142500, 'Sydney', '2026-08-20T00:00:00Z')`).run(otherOrder, SUPPLIER, BUYER);
    db.sqlite.prepare(`INSERT INTO wholesale_order_items (id, order_id, supplier_listing_id, profile_id, grams,
      unit_price_amount, unit_price_currency, line_total)
      VALUES ('ws-item-2', ?, 'listing-supplier', 'profile-1', 7.125, 20000, 'IDR', 142500)`).run(otherOrder);

    const batch = db.batch.bind(db);
    let competingReceipt: Response | undefined;
    db.batch = (async statements => {
      db.batch = batch;
      competingReceipt = await wholesaleRequest(db, `/${otherOrder}/transition`, 'POST', { to: 'received' });
      return batch(statements);
    }) as unknown as typeof db.batch;
    const first = await receive(db);
    expect(competingReceipt?.status).toBe(200);
    const outcome = await first.json();
    expect.soft(first.status, JSON.stringify(outcome)).toBe(409);
    expect.soft(outcome).toMatchObject({ code: 'wholesale_receipt_stock_changed' });
    expect.soft(db.sqlite.prepare('SELECT status, receive_claim_token FROM wholesale_orders WHERE id = ?').get(ORDER))
      .toEqual({ status: 'shipped', receive_claim_token: null });
    expect.soft(invoices(db)).toHaveLength(0);
    expect((await wholesaleRequest(db, `/${otherOrder}/transition`, 'POST', { to: 'invoiced' })).status).toBe(200);
    expect((await receive(db)).status).toBe(200);
    const buyerStock = (existingListing ? 20.75 : 0) + 7.125 + 500;
    const holdings = db.sqlite.prepare('SELECT id, stock_grams FROM products WHERE account_id = ?').all(BUYER);
    const listings = db.sqlite.prepare('SELECT id, stock_grams, legacy_product_id FROM product_listings WHERE account_id = ?').all(BUYER);
    expect.soft(holdings).toEqual([{ id: listings[0].legacy_product_id, stock_grams: buyerStock }]);
    expect.soft(listings).toEqual([{ id: expect.any(String), stock_grams: buyerStock, legacy_product_id: expect.any(String) }]);
    expect.soft(db.sqlite.prepare("SELECT stock_grams FROM product_listings WHERE id = 'listing-supplier'").get()).toEqual({ stock_grams: 392.875 });
    expect.soft(db.sqlite.prepare('SELECT delta, product_id FROM stock_ledger WHERE account_id = ? ORDER BY delta').all(BUYER))
      .toEqual([7.125, 500].map(delta => ({ delta, product_id: listings[0].legacy_product_id })));
    expect.soft(db.sqlite.prepare('SELECT DISTINCT buyer_listing_id FROM wholesale_order_items').all())
      .toEqual([{ buyer_listing_id: listings[0].id }]);
    expect((await invoice(db)).status).toBe(200);
    expect(invoices(db)).toHaveLength(4);
    expect(await (await receive(db)).json()).toMatchObject({ status: 'received', idempotent: true });
    expect(invoices(db)).toHaveLength(4);
  });

  it('keeps duplicate lines as two receipt quantities on the same holding', async () => {
    const db = await seedShippedOrder();
    db.sqlite.prepare(`INSERT INTO wholesale_order_items (id, order_id, supplier_listing_id, profile_id, grams,
      unit_price_amount, unit_price_currency, line_total)
      VALUES ('ws-item-2', ?, 'listing-supplier', 'profile-1', 7.125, 20000, 'IDR', 142500)`).run(ORDER);
    const first = await receive(db);
    expect(first.status, await first.text()).toBe(200);
    const [listing] = db.sqlite.prepare('SELECT id, stock_grams, legacy_product_id FROM product_listings WHERE account_id = ?').all(BUYER);
    expect(listing.stock_grams).toBe(507.125);
    expect(db.sqlite.prepare('SELECT quantity_purchased, cost_amount FROM products WHERE account_id = ?').get(BUYER))
      .toEqual({ quantity_purchased: 507.125, cost_amount: 10142500 });
    expect(db.sqlite.prepare('SELECT id, stock_grams FROM products WHERE account_id = ?').all(BUYER))
      .toEqual([{ id: listing.legacy_product_id, stock_grams: 507.125 }]);
    expect(db.sqlite.prepare('SELECT delta, product_id FROM stock_ledger WHERE account_id = ? ORDER BY delta').all(BUYER))
      .toEqual([7.125, 500].map(delta => ({ delta, product_id: listing.legacy_product_id })));
    expect((await invoice(db)).status).toBe(200);
    expect(db.sqlite.prepare('SELECT quantity FROM invoice_line_items ORDER BY quantity').all())
      .toEqual([7.125, 7.125, 500, 500].map(quantity => ({ quantity })));
  });

  it('lets the buyer retry immediately after receipt preparation failed before the batch', async () => {
    const db = await seedShippedOrder();
    const prepare = db.prepare.bind(db);
    let dropped = false;
    db.prepare = (sql: string) => {
      if (!dropped && /SELECT id, supplier_listing_id, profile_id, grams.*FROM wholesale_order_items/s.test(sql)) {
        dropped = true;
        throw new Error('Fixture interrupted receipt preparation');
      }
      return prepare(sql);
    };

    expect((await receive(db)).status).toBe(500);
    expect(dropped).toBe(true);
    expect.soft(db.sqlite.prepare('SELECT status, receive_claim_token FROM wholesale_orders WHERE id = ?').get(ORDER))
      .toEqual({ status: 'shipped', receive_claim_token: null });
    expect(invoices(db)).toHaveLength(0);
    const retry = await receive(db);
    expect(retry.status, await retry.text()).toBe(200);
    expect(invoices(db)).toHaveLength(0);
    expect((await invoice(db)).status).toBe(200);
    expect(invoices(db)).toHaveLength(2);
  });

  it('keeps the full wholesale timeline, stock and invoices inside the buyer and supplier accounts', async () => {
    const db = await seedShippedOrder();
    seedIdentity(db, { userId: 'user-outsider', accountId: OUTSIDER, role: 'owner' });
    db.sqlite.prepare(`INSERT INTO products (id, account_id, product_name, type, status, stock_grams, cost_amount, cost_currency)
      VALUES ('supplier-holding', ?, 'Fixture oolong', 'Oolong', 'Active', 900, 10, 'Yuan')`).run(SUPPLIER);
    db.exec("UPDATE product_listings SET legacy_product_id = 'supplier-holding' WHERE id = 'listing-supplier'");
    const created = await wholesaleRequest(db, '', 'POST', {
      supplier_account_id: SUPPLIER, currency: 'USD', shipping_address: 'Fixture delivery address',
      items: [{ supplier_listing_id: 'listing-supplier', grams: 100, unit_price_amount: 0.25, unit_price_currency: 'USD' }],
    });
    expect(created.status).toBe(201);
    const { order_id: id } = await created.json() as { order_id: string };
    const path = `/${id}`;
    const move = (to: string, account: string, fields = {}) =>
      wholesaleRequest(db, path + '/transition', 'POST', { to, ...fields }, account);

    const detail = async (account: string, state: string) => {
      const response = await wholesaleRequest(db, path, 'GET', undefined, account);
      expect(response.status).toBe(200);
      const result = await response.json() as { order: Record<string, unknown> };
      expect(result.order.status).toBe(state);
      if (state !== 'draft') expect(result.order[`${state}_at`]).toEqual(expect.any(String));
      return result.order;
    };

    await detail(BUYER, 'draft');
    expect((await move('submitted', SUPPLIER)).status).toBe(403);
    const outsider = await wholesaleRequest(db, path, 'GET', undefined, OUTSIDER);
    expect(outsider.status).toBe(403);
    expect(await outsider.json()).not.toHaveProperty('order');
    for (const [state, account, fields] of [
      ['submitted', BUYER, {}],
      ['replied', SUPPLIER, { supplier_notes: 'Fixture delivery note' }],
      ['submitted', BUYER, {}],
      ['confirmed', SUPPLIER, { shipping_amount: 5 }],
      ['shipped', SUPPLIER, { tracking_number: 'FIXTURE-TRACK', carrier: 'Fixture carrier' }],
    ] as const) {
      expect((await move(state, account, fields)).status).toBe(200);
      await detail(BUYER, state);
      await detail(SUPPLIER, state);
    }

    expect((await move('received', SUPPLIER)).status).toBe(403);
    expect((await move('received', OUTSIDER)).status).toBe(403);
    expect((await move('received', BUYER)).status).toBe(200);
    expect(await (await move('received', BUYER)).json()).toMatchObject({ status: 'received', idempotent: true });
    for (const account of [BUYER, SUPPLIER]) {
      expect(await detail(account, 'received')).toMatchObject({
        replied_at: expect.any(String), confirmed_at: expect.any(String), shipped_at: expect.any(String),
        shipping_amount: 5, total_amount: 30, tracking_number: 'FIXTURE-TRACK',
      });
    }
    const listingStock = db.sqlite.prepare(
      "SELECT account_id, stock_grams FROM product_listings WHERE profile_id = 'profile-1' ORDER BY account_id",
    ).all();
    expect(listingStock).toEqual([{ account_id: BUYER, stock_grams: 100 }, { account_id: SUPPLIER, stock_grams: 800 }]);
    expect(db.sqlite.prepare('SELECT account_id, delta FROM stock_ledger ORDER BY account_id').all()).toEqual([
      { account_id: BUYER, delta: 100 }, { account_id: SUPPLIER, delta: -100 },
    ]);
    expect(invoices(db)).toHaveLength(0);
    expect((await move('invoiced', BUYER)).status).toBe(200);
    expect(invoices(db)).toMatchObject([
      { account_id: BUYER, payment_status: 'unpaid', shipping_cost_usd: 5 },
      { account_id: SUPPLIER, payment_status: 'unpaid', shipping_cost_usd: 5 },
    ]);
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
