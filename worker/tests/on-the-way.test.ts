import { afterEach, describe, expect, it } from 'vitest';
import worker from '../src/index';
import { SqliteD1, seedIdentity, signedToken } from './helpers/sqliteD1';

/** Stock's On the way tab: the box is opened, the real weights are said, and one tap puts each tea on the shelf. */
const SECRET = 'on-the-way-secret';
const ACCOUNT = 'shop';
const databases: SqliteD1[] = [];
afterEach(() => databases.splice(0).forEach(db => db.close()));

function shop(bundles = ['catalog', 'stock', 'publish', 'sell']) {
  const db = new SqliteD1('migrations');
  databases.push(db);
  seedIdentity(db, { userId: 'owner', accountId: ACCOUNT, role: 'owner', bundles });
  db.sqlite.prepare(`INSERT INTO tea_compass_entries (id, account_id, user_id, name, photos, status) VALUES ('entry', ?, 'owner', 'Yiwu', '[]', 'incoming')`).run(ACCOUNT);
  return db;
}
function sample(db: SqliteD1, grams: number, known = 1, status = 'tasted') {
  db.sqlite.prepare(`INSERT INTO tea_sample_sets (id, name, purpose, account_id, archived) VALUES ('set', 'Samples', 'sourcing', ?, 0)`).run(ACCOUNT);
  db.sqlite.prepare(`INSERT INTO tea_samples (id, name, compass_entry_id, set_id, status, grams, grams_known, account_id) VALUES ('portion', 'Yiwu', 'entry', 'set', ?, ?, ?, ?)`).run(status, grams, known, ACCOUNT);
}
function arrival(db: SqliteD1, key = 'curate:bought:entry:1') {
  db.sqlite.prepare(`INSERT INTO curate_receipt_proposals (id, account_id, compass_entry_id, product_name, product_type, purpose, quantity, unit, acquisition_kind, acquisition_state, idempotency_key, proposed_by_user_id)
    VALUES ('arrival', ?, 'entry', 'Yiwu', 'Sheng Puer', 'working', 1000, 'g', 'purchase', 'in_transit', ?, 'owner')`).run(ACCOUNT, key);
}
function order(db: SqliteD1) {
  db.sqlite.prepare(`INSERT INTO products (id, account_id, type, product_name, status, stock_grams, inventory_purpose, source_compass_entry_id, cost_amount, is_public) VALUES ('tea', ?, 'Sheng Puer', 'Yiwu', 'Draft', 0, 'working', 'entry', NULL, 0)`).run(ACCOUNT);
  db.sqlite.prepare(`INSERT INTO inventory_receipts (id, account_id, state, vendor_name, source_kind, source_ref, created_by_user_id, idempotency_key, request_fingerprint) VALUES ('po_1', ?, 'ordered', 'Lao Cheng', 'purchase_order', '1', 'owner', 'purchase:1', '[]')`).run(ACCOUNT);
  db.sqlite.prepare(`INSERT INTO inventory_receipt_lines (id, receipt_id, account_id, product_id, expected_quantity, unit, intended_purpose, source_kind, original_cost_amount, original_cost_currency) VALUES ('line', 'po_1', ?, 'tea', 1000, 'g', 'working', 'purchase_order', 400, 'Yuan')`).run(ACCOUNT);
  db.sqlite.prepare(`INSERT INTO purchase_orders (id, account_id, vendor_name, items_json, status, receipt_id, created_at, updated_at) VALUES ('1', ?, 'Lao Cheng', '[]', 'ordered', 'po_1', datetime('now'), datetime('now'))`).run(ACCOUNT);
}
async function call(db: SqliteD1, method: string, path: string, body?: unknown) {
  const token = await signedToken(SECRET, { sub: 'owner', email: 'owner@test.dev', active_account_id: ACCOUNT });
  const response = await worker.fetch(new Request(`https://app.test${path}`, {
    method, headers: { Authorization: `Bearer ${token}`, 'X-Teajia-Account': ACCOUNT, 'Content-Type': 'application/json' },
    ...(body ? { body: JSON.stringify(body) } : {}),
  }), { DB: db, JWT_SECRET: SECRET } as never, {} as never);
  return { status: response.status, body: await response.json() as Record<string, any> };
}
const arrive = (db: SqliteD1, body: Record<string, unknown>) => call(db, 'POST', '/api/on-the-way/arrive', { idempotency_key: 'tap-1', ...body });
const one = (db: SqliteD1, sql: string) => db.sqlite.prepare(sql).get() as Record<string, any>;

describe('a tea noted in Curate arrives', () => {
  it('goes on the shelf with the weight that came, private, and off the way', async () => {
    const db = shop(); arrival(db);
    const result = await arrive(db, { kind: 'proposal', id: 'arrival', quantity: 950 });
    expect(result).toMatchObject({ status: 200, body: { quantity: 950, sample_grams_joined: 0 } });
    expect(one(db, 'SELECT stock_grams, is_public, shown_in_shop, status FROM products')).toMatchObject({ stock_grams: 950, is_public: 0, shown_in_shop: 0, status: 'Draft' });
    expect(one(db, "SELECT COUNT(*) n FROM curate_receipt_proposals WHERE status = 'pending'").n).toBe(0);
  });

  it('keeps the rest on the way when it is still coming, and a second tap adds nothing', async () => {
    const db = shop(); arrival(db);
    await arrive(db, { kind: 'proposal', id: 'arrival', quantity: 400, rest: 'coming' });
    await arrive(db, { kind: 'proposal', id: 'arrival', quantity: 400, rest: 'coming' });
    expect(one(db, 'SELECT stock_grams FROM products').stock_grams).toBe(400);
    expect(db.sqlite.prepare("SELECT quantity, acquisition_state FROM curate_receipt_proposals WHERE status = 'pending'").all()).toMatchObject([{ quantity: 600, acquisition_state: 'in_transit' }]);
  });

  it('adds the last grams of the sample once, and the sample leaves', async () => {
    const db = shop(); arrival(db); sample(db, 18);
    expect((await arrive(db, { kind: 'proposal', id: 'arrival', quantity: 1000 })).body.sample_grams_joined).toBe(18);
    await arrive(db, { kind: 'proposal', id: 'arrival', quantity: 1000 });
    expect(one(db, 'SELECT stock_grams FROM products').stock_grams).toBe(1018);
    expect(one(db, 'SELECT archived_at FROM tea_samples').archived_at).toBeTruthy();
  });

  it('never invents grams for a sample nobody weighed or one still being sent', async () => {
    for (const [known, status] of [[0, 'received'], [1, 'requested']] as const) {
      const db = shop(); arrival(db); sample(db, 10, known, status);
      await arrive(db, { kind: 'proposal', id: 'arrival', quantity: 1000 });
      expect(one(db, 'SELECT stock_grams FROM products').stock_grams).toBe(1000);
    }
  });

  it('adds nothing from a sample its own shelf says is finished, and the sample still leaves', async () => {
    const db = shop(); sample(db, 25); arrival(db);
    db.sqlite.prepare(`INSERT INTO products (id, account_id, type, product_name, status, stock_grams, inventory_purpose, source_compass_entry_id) VALUES ('cup', ?, 'Sheng Puer', 'Yiwu', 'Draft', 0, 'sample', 'entry')`).run(ACCOUNT);
    db.sqlite.prepare(`INSERT INTO stock_ledger (id, account_id, product_id, delta, balance_after, reason, created_at) VALUES ('drunk', ?, 'cup', -25, 0, 'tasting', datetime('now'))`).run(ACCOUNT);
    expect((await arrive(db, { kind: 'proposal', id: 'arrival', quantity: 1000 })).body.sample_grams_joined).toBe(0);
    expect(one(db, "SELECT archived_at FROM tea_samples WHERE id = 'portion'").archived_at).toBeTruthy();
  });

  it('moves a sample kept on its own shelf into the new stock', async () => {
    const db = shop(); arrival(db); sample(db, 50);
    db.sqlite.prepare(`INSERT INTO products (id, account_id, type, product_name, status, stock_grams, inventory_purpose, is_sample, source_compass_entry_id) VALUES ('bag', ?, 'Sheng Puer', 'Yiwu', 'Draft', 50, 'sample', 1, 'entry')`).run(ACCOUNT);
    const { status, body } = await arrive(db, { kind: 'proposal', id: 'arrival', quantity: 1000 });
    expect({ status, joined: body.sample_grams_joined }).toEqual({ status: 200, joined: 50 });
    expect(db.sqlite.prepare('SELECT inventory_purpose, stock_grams FROM products ORDER BY stock_grams').all()).toMatchObject([{ inventory_purpose: 'sample', stock_grams: 0 }, { inventory_purpose: 'personal', stock_grams: 1050 }]);
  });
});

describe('where it lands', () => {
  const place = "SELECT inventory_purpose, is_personal, is_public, stock_grams FROM products";
  it('is the Tea chest, for a tea noted in Curate and for one on an order, the second parcel too', async () => {
    const noted = shop(); arrival(noted);
    await arrive(noted, { kind: 'proposal', id: 'arrival', quantity: 400, rest: 'coming' });
    const rest = one(noted, "SELECT id FROM curate_receipt_proposals WHERE status = 'pending'").id;
    expect((await arrive(noted, { kind: 'proposal', id: rest, quantity: 600, idempotency_key: 'tap-2' })).status).toBe(200);
    expect(noted.sqlite.prepare(place).all()).toMatchObject([{ inventory_purpose: 'personal', is_personal: 1, is_public: 0, stock_grams: 1000 }]);
    const ordered = shop(); order(ordered);
    await arrive(ordered, { kind: 'line', id: 'line', quantity: 300, rest: 'coming' });
    expect((await arrive(ordered, { kind: 'line', id: 'line', quantity: 700, idempotency_key: 'tap-2' })).status).toBe(200);
    expect(ordered.sqlite.prepare(place).all()).toMatchObject([{ inventory_purpose: 'personal', stock_grams: 1000 }]);
  });

  it('never takes a tea out of the shop: more of it joins what is there', async () => {
    for (const kind of ['line', 'proposal'] as const) {
      const db = shop(); order(db); arrival(db);
      db.sqlite.prepare("UPDATE products SET is_public = 1, shown_in_shop = 1, status = 'Active', stock_grams = 50").run();
      expect((await arrive(db, { kind, id: kind === 'line' ? 'line' : 'arrival', quantity: 1000 })).status).toBe(200);
      expect(db.sqlite.prepare(place).all()).toMatchObject([{ inventory_purpose: 'working', is_public: 1, stock_grams: 1050 }]);
    }
  });

  it('follows the first parcel when he has already moved it to the shop', async () => {
    const db = shop(); order(db);
    await arrive(db, { kind: 'line', id: 'line', quantity: 300, rest: 'coming' });
    db.sqlite.prepare("UPDATE products SET inventory_purpose = 'working', is_personal = 0").run();
    expect((await arrive(db, { kind: 'line', id: 'line', quantity: 700, idempotency_key: 'tap-2' })).status).toBe(200);
    expect(db.sqlite.prepare(place).all()).toMatchObject([{ inventory_purpose: 'working', stock_grams: 1000 }]);
  });

  it('carries the agreed price of what came, and leaves an unsaid one unsaid', async () => {
    const db = shop(); arrival(db);
    db.sqlite.prepare("UPDATE tea_compass_entries SET price_amount = 800, price_per_unit_grams = 500, price_currency = 'Yuan'").run();
    await arrive(db, { kind: 'proposal', id: 'arrival', quantity: 950 });
    expect(one(db, 'SELECT cost_amount, cost_currency, quantity_purchased FROM products')).toMatchObject({ cost_amount: 1520, cost_currency: 'Yuan', quantity_purchased: 950 });
    const unsaid = shop(); arrival(unsaid);
    await arrive(unsaid, { kind: 'proposal', id: 'arrival', quantity: 950 });
    expect(one(unsaid, 'SELECT cost_amount FROM products').cost_amount).toBeNull();
  });
});

describe('a tea on an order arrives', () => {
  it('takes the weight that came, closes the short part, and keeps the cost', async () => {
    const db = shop(); order(db); sample(db, 12);
    expect((await arrive(db, { kind: 'line', id: 'line', quantity: 980 })).status).toBe(200);
    expect(one(db, 'SELECT stock_grams, cost_amount, cost_currency FROM products')).toMatchObject({ stock_grams: 992, cost_amount: 400, cost_currency: 'Yuan' });
    expect(one(db, 'SELECT status FROM purchase_orders').status).toBe('received');
  });

  it('leaves the rest on the order when it is still coming', async () => {
    const db = shop(); order(db);
    await arrive(db, { kind: 'line', id: 'line', quantity: 300, rest: 'coming' });
    expect(one(db, 'SELECT received_quantity, cancelled_quantity FROM inventory_receipt_lines')).toMatchObject({ received_quantity: 300, cancelled_quantity: 0 });
    expect(one(db, 'SELECT status FROM purchase_orders').status).toBe('ordered');
  });

  it('takes more than was ordered, and a second tap adds nothing', async () => {
    const db = shop(); order(db);
    await arrive(db, { kind: 'line', id: 'line', quantity: 1100 });
    expect((await arrive(db, { kind: 'line', id: 'line', quantity: 1100 })).status).toBe(200);
    expect(one(db, 'SELECT stock_grams FROM products').stock_grams).toBe(1100);
    expect(one(db, 'SELECT expected_quantity FROM inventory_receipt_lines').expected_quantity).toBe(1100);
  });

  it('closes the same purchase noted in Curate, so it is not still coming', async () => {
    const db = shop(); order(db); arrival(db);
    await arrive(db, { kind: 'line', id: 'line', quantity: 1000, covers: ['arrival'] });
    expect(one(db, 'SELECT status FROM curate_receipt_proposals').status).toBe('rejected');
    expect(one(db, 'SELECT stock_grams FROM products').stock_grams).toBe(1000);
  });
});

describe('the doors', () => {
  it('marks a noted arrival shipped or ordered, and nothing else', async () => {
    const db = shop(); arrival(db);
    expect((await call(db, 'PUT', '/api/on-the-way/arrivals/arrival/step', { step: 'ordered' })).status).toBe(200);
    expect(one(db, 'SELECT acquisition_state FROM curate_receipt_proposals').acquisition_state).toBe('ordered');
    expect((await call(db, 'PUT', '/api/on-the-way/arrivals/arrival/step', { step: 'received' })).status).toBe(400);
    expect((await call(db, 'PUT', '/api/on-the-way/arrivals/arrival/step', { tracking_number: ' SF123 ' })).status).toBe(200);
    expect(one(db, 'SELECT acquisition_state, tracking_number FROM curate_receipt_proposals')).toMatchObject({ acquisition_state: 'in_transit', tracking_number: 'SF123' });
  });

  it('lists what arrived lately, once a tea', async () => {
    const db = shop(); order(db); sample(db, 12);
    await arrive(db, { kind: 'line', id: 'line', quantity: 1000 });
    expect((await call(db, 'GET', '/api/on-the-way/arrived')).body.arrived).toMatchObject([{ product_id: 'tea', quantity: 1000 }]);
  });

  it('refuses an amount nobody said, and a line this shop does not have', async () => {
    const db = shop(); order(db);
    expect((await arrive(db, { kind: 'line', id: 'line' })).status).toBe(400);
    expect((await arrive(db, { kind: 'line', id: 'not-mine', quantity: 5 })).status).toBe(404);
  });
});

describe('a tea is put on the way by hand', () => {
  it('orders a Tea chest tea again, and it lands back in the Tea chest', async () => {
    const db = shop(); order(db);
    db.sqlite.prepare("UPDATE products SET source_compass_entry_id = NULL, inventory_purpose = 'personal', is_personal = 1, stock_grams = 100").run();
    const placed = await call(db, 'POST', '/api/purchase-orders', { vendor_name: 'Lao Cheng', status: 'shipped', idempotency_key: 'way:tap', items_json: JSON.stringify([{ product_id: 'tea', product_name: 'Yiwu', quantity: 300, quantity_grams: 300, unit: 'g' }]) });
    expect(placed.status).toBe(201);
    expect(placed.body.receipt_id).toBeTruthy();
    const line = one(db, `SELECT id, intended_purpose FROM inventory_receipt_lines WHERE receipt_id = '${placed.body.receipt_id}'`);
    expect(line.intended_purpose).toBe('personal');
    expect((await arrive(db, { kind: 'line', id: line.id, quantity: 300 })).status).toBe(200);
    expect(one(db, 'SELECT stock_grams, inventory_purpose FROM products')).toMatchObject({ stock_grams: 400, inventory_purpose: 'personal' });
  });

  it('gives bought leaf its own place when the tea is only a sample on the shelf', async () => {
    const db = shop(); order(db);
    db.sqlite.prepare("DELETE FROM inventory_receipt_lines").run();
    db.sqlite.prepare("UPDATE products SET inventory_purpose = 'sample', is_sample = 1").run();
    db.sqlite.prepare("UPDATE tea_compass_entries SET draft_product_id = 'tea'").run();
    const noted = await call(db, 'POST', '/api/compass/entries/entry/receipt-proposals', { purpose: 'working', quantity: 500, unit: 'g', acquisition_kind: 'purchase', idempotency_key: 'way:tap', separate_holding: true });
    expect(noted).toMatchObject({ status: 201, body: { product_id: null } });
    expect(await arrive(db, { kind: 'proposal', id: noted.body.id, quantity: 500 })).toMatchObject({ status: 200 });
    expect(db.sqlite.prepare('SELECT inventory_purpose, stock_grams FROM products ORDER BY stock_grams').all()).toMatchObject([{ inventory_purpose: 'sample', stock_grams: 0 }, { inventory_purpose: 'personal', stock_grams: 500 }]);
  });
});

describe('what a tea on an order cost, said later', () => {
  const cost = (db: SqliteD1, body: unknown, id = 'line') => call(db, 'PUT', `/api/on-the-way/lines/${id}/cost`, body);
  const priced = (db: SqliteD1) => { order(db); db.sqlite.prepare('UPDATE inventory_receipt_lines SET original_cost_amount = NULL, original_cost_currency = NULL').run();
    db.sqlite.prepare("INSERT OR REPLACE INTO exchange_rates (currency, rate_to_usd) VALUES ('Yuan', 7)").run(); };

  it('is written on the order line in its own money, and the order total follows', async () => {
    const db = shop(); priced(db);
    expect((await cost(db, { amount: 700, currency: 'CNY' })).status).toBe(200);
    expect(one(db, 'SELECT original_cost_amount a, original_cost_currency c, original_unit_cost u FROM inventory_receipt_lines')).toMatchObject({ a: 700, c: 'Yuan', u: 0.7 });
    expect(one(db, 'SELECT total_usd FROM purchase_orders').total_usd).toBe(100);
    expect(one(db, "SELECT cost_amount FROM products WHERE id = 'tea'").cost_amount).toBeNull();
  });

  it('never totals an order with a blank in it, and keeps a typed 0', async () => {
    const db = shop(); priced(db);
    db.sqlite.prepare(`INSERT INTO inventory_receipt_lines (id, receipt_id, account_id, product_id, expected_quantity, unit, intended_purpose, source_kind) VALUES ('blank', 'po_1', ?, 'tea', 10, 'g', 'working', 'purchase_order')`).run(ACCOUNT);
    await cost(db, { amount: 0, currency: 'Yuan' });
    expect(one(db, "SELECT original_cost_amount a FROM inventory_receipt_lines WHERE id = 'line'").a).toBe(0);
    expect(one(db, 'SELECT total_usd FROM purchase_orders').total_usd).toBeNull();
  });

  it('refuses a number without its money, a blank, and a line that is not this shop\'s', async () => {
    const db = shop(); priced(db);
    expect((await cost(db, { amount: 700 })).status).toBe(400);
    expect((await cost(db, { amount: '', currency: 'Yuan' })).status).toBe(400);
    expect((await cost(db, { amount: 7, currency: 'Yuan' }, 'other')).status).toBe(404);
  });
});
