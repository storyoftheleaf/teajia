import { afterEach, describe, expect, it } from 'vitest';
import worker from '../src/index';
import { SqliteD1, seedIdentity, signedToken } from './helpers/sqliteD1';
import { placeHoldingMost, takeForSale } from '../../shared/stockSplit';
import { voidStockReturnStatements } from '../src/voidStockReturn';

/*
 * Adrian, 2026-12-04, on invoices taking stock: each tea line quietly says
 * "from The shop", the place holding the most of that tea, and one tap changes
 * it. The paid invoice takes the tea from that place, and a void puts it back
 * there. San He is 629 g: 489 g at The shop and 140 g at Adrian's house.
 */

const SECRET = 'invoice-stock-place-secret';
const ACCOUNT = 'acc-place';
const OWNER = 'adrian';
const INVOICE = 'inv-place';
const databases: SqliteD1[] = [];
afterEach(() => { while (databases.length) databases.pop()!.close(); });

function seed() {
  const db = new SqliteD1();
  databases.push(db);
  seedIdentity(db, { userId: OWNER, accountId: ACCOUNT, role: 'owner' });
  db.sqlite.prepare(`INSERT INTO products (id, account_id, type, product_name, given_name, stock_grams, status)
    VALUES ('san-he', ?, 'Dark', 'San He', 'San He', 629, 'Active')`).run(ACCOUNT);
  db.sqlite.prepare("INSERT INTO stock_places (id, account_id, name, position) VALUES ('shop', ?, 'The shop', 0), ('house', ?, 'Adrian''s house', 1)").run(ACCOUNT, ACCOUNT);
  db.sqlite.prepare("INSERT INTO product_stock_places (account_id, product_id, place_id, amount) VALUES (?, 'san-he', 'shop', 489), (?, 'san-he', 'house', 140)").run(ACCOUNT, ACCOUNT);
  db.sqlite.prepare(`INSERT INTO invoices (id, account_id, invoice_number, customer_name, display_currency, shipping_cost_usd, status, payment_status, payment_recipient_user_id)
    VALUES (?, ?, 'TJ-00009', 'Mei', 'USD', 0, 'Pending', 'unpaid', ?)`).run(INVOICE, ACCOUNT, OWNER);
  db.sqlite.prepare(`INSERT INTO invoice_line_items (id, account_id, invoice_id, product_id, quantity, price_at_sale, quantity_unit)
    VALUES ('line-1', ?, ?, 'san-he', 100, 1, 'g')`).run(ACCOUNT, INVOICE);
  return db;
}

async function admin(db: SqliteD1, path: string, method = 'GET', body?: unknown) {
  const token = await signedToken(SECRET, { sub: OWNER, email: 'adrian@test.dev', name: 'Adrian', active_account_id: ACCOUNT, platform_role: null });
  const headers = new Headers({ Authorization: `Bearer ${token}`, 'X-Teajia-Account': ACCOUNT });
  if (body !== undefined) headers.set('Content-Type', 'application/json');
  const response = await worker.fetch(new Request(`https://worker.test${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }),
    { DB: db as any, JWT_SECRET: SECRET, APP_URL: 'https://www.teajia.com' } as any, { waitUntil() {}, passThroughOnException() {} } as any);
  return { status: response.status, body: await response.json() as any };
}

const at = (db: SqliteD1, place: string) => (db.sqlite.prepare("SELECT amount FROM product_stock_places WHERE product_id = 'san-he' AND place_id = ?").get(place) as any)?.amount ?? 0;
const grams = (db: SqliteD1) => (db.sqlite.prepare("SELECT stock_grams FROM products WHERE id = 'san-he'").get() as any).stock_grams;

describe('the arithmetic', () => {
  it('takes from the chosen place first, then what is not placed, then the other places', () => {
    const split = { total: 700, not_placed: 71, places: [{ place_id: 'shop', name: 'The shop', amount: 489 }, { place_id: 'house', name: 'House', amount: 140 }] };
    expect(placeHoldingMost(split)).toBe('shop');
    expect(takeForSale(split, 'house', 100)).toMatchObject({ total: 600, not_placed: 71, places: [{ amount: 489 }, { amount: 40 }] });
    expect(takeForSale(split, 'house', 250)).toMatchObject({ total: 450, not_placed: 0, places: [{ amount: 450 }, { amount: 0 }] });
  });
});

describe('an invoice line takes its tea from a place', () => {
  it('says the place holding the most, changes with one tap, and takes from it when paid', async () => {
    const db = seed();
    const read = await admin(db, `/api/invoices/${INVOICE}/stock-places`);
    expect(read.status, JSON.stringify(read.body)).toBe(200);
    expect(read.body.lines[0]).toMatchObject({ line_id: 'line-1', place_id: 'shop', chosen: false });

    const chose = await admin(db, `/api/invoices/${INVOICE}/items/line-1/stock-place`, 'PUT', { place_id: 'house' });
    expect(chose.status).toBe(200);
    expect(chose.body.lines[0]).toMatchObject({ place_id: 'house', chosen: true });

    const paid = await admin(db, `/api/invoices/${INVOICE}/mark-paid`, 'POST', { request_id: 'mark-paid-request-1' });
    expect(paid.status, JSON.stringify(paid.body)).toBe(200);
    expect([grams(db), at(db, 'shop'), at(db, 'house')]).toEqual([529, 489, 40]);

    const late = await admin(db, `/api/invoices/${INVOICE}/items/line-1/stock-place`, 'PUT', { place_id: 'shop' });
    expect(late.body.code).toBe('already_taken');
  });

  it.each([
    "fulfillment_claim_token = 'settling', fulfillment_claimed_at = datetime('now')",
    "status = 'Void'",
  ])('refuses a choice when another invoice action wins the write window (%s)', async (assignment) => {
    const db = seed();
    const prepare = db.prepare.bind(db);
    db.prepare = (sql: string) => {
      if (sql.startsWith('UPDATE invoice_line_items SET stock_place_id')) {
        db.sqlite.prepare(`UPDATE invoices SET ${assignment} WHERE id = ?`).run(INVOICE);
      }
      return prepare(sql);
    };
    const result = await admin(db, `/api/invoices/${INVOICE}/items/line-1/stock-place`, 'PUT', { place_id: 'house' });
    expect(result.status, JSON.stringify(result.body)).toBe(409);
    expect(db.sqlite.prepare("SELECT stock_place_id FROM invoice_line_items WHERE id = 'line-1'").get())
      .toEqual({ stock_place_id: null });
    expect([grams(db), at(db, 'shop'), at(db, 'house')]).toEqual([629, 489, 140]);
  });

  it('keeps a chosen place through a reordered duplicate line edit and settles the revised quantities', async () => {
    const db = seed();
    db.sqlite.prepare(`INSERT INTO invoice_line_items (id, account_id, invoice_id, product_id, quantity, price_at_sale, quantity_unit)
      VALUES ('line-2', ?, ?, 'san-he', 12, 1, 'g')`).run(ACCOUNT, INVOICE);
    expect((await admin(db, `/api/invoices/${INVOICE}/items/line-1/stock-place`, 'PUT', { place_id: 'house' })).status).toBe(200);

    const lines = [
      { previous_line_id: 'line-2', product_id: 'san-he', quantity: 12, price_at_sale: 1 },
      { previous_line_id: 'line-1', product_id: 'san-he', quantity: 80, price_at_sale: 1 },
    ];
    for (let attempt = 0; attempt < 2; attempt++) {
      const saved = await admin(db, `/api/invoices/${INVOICE}/items`, 'PUT', { lineItems: lines });
      expect(saved.status, JSON.stringify(saved.body)).toBe(200);
    }
    expect([grams(db), at(db, 'shop'), at(db, 'house')]).toEqual([629, 489, 140]);
    const paid = await admin(db, `/api/invoices/${INVOICE}/mark-paid`, 'POST', { request_id: 'mark-paid-edited-places' });
    expect(paid.status, JSON.stringify(paid.body)).toBe(200);
    expect([grams(db), at(db, 'shop'), at(db, 'house')]).toEqual([537, 477, 60]);
    expect(db.sqlite.prepare('SELECT id, stock_place_id FROM invoice_line_items ORDER BY id').all()).toEqual([
      { id: 'line-1', stock_place_id: 'house' }, { id: 'line-2', stock_place_id: 'shop' },
    ]);
  });

  it('takes an unchosen line from the place holding the most', async () => {
    const db = seed();
    await admin(db, `/api/invoices/${INVOICE}/mark-paid`, 'POST', { request_id: 'mark-paid-request-1' });
    expect([grams(db), at(db, 'shop'), at(db, 'house')]).toEqual([529, 389, 140]);
    expect((db.sqlite.prepare("SELECT stock_place_id FROM invoice_line_items WHERE id = 'line-1'").get() as any).stock_place_id).toBe('shop');
  });

  it('puts a voided line back at the place it was taken from', async () => {
    const db = seed();
    await admin(db, `/api/invoices/${INVOICE}/items/line-1/stock-place`, 'PUT', { place_id: 'house' });
    await admin(db, `/api/invoices/${INVOICE}/mark-paid`, 'POST', { request_id: 'mark-paid-request-1' });
    const product = db.sqlite.prepare("SELECT id, type, stock_grams, quantity_units FROM products WHERE id = 'san-he'").get() as any;
    const back = voidStockReturnStatements<any>(db as any, {
      accountId: ACCOUNT, product, quantity: 100, invoiceId: INVOICE, invoiceNumber: 'TJ-00009', userEmail: null, note: null, placeId: 'house',
    });
    await (db as any).batch(back.statements);
    expect([grams(db), at(db, 'shop'), at(db, 'house')]).toEqual([629, 489, 140]);
  });
});
