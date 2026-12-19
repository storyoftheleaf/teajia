import { afterEach, describe, expect, it } from 'vitest';
import worker from '../src/index';
import { SqliteD1, seedIdentity, signedToken } from './helpers/sqliteD1';
import { UNDO_WINDOW_MINUTES, undoRefusal } from '../../shared/stockUndo';

/*
 * Adrian, 2026-12-04: "if I say deduct this much, I have a certain amount of
 * time that I could undeduct it, in case I put the wrong number." A change
 * from the Change stock panel can be taken back for a short while, at the
 * place it came from, and only while it is still the tea's latest change.
 */

const SECRET = 'stock-undo-secret';
const SHOP = 'acc-undo';
const databases: SqliteD1[] = [];
afterEach(() => { while (databases.length) databases.pop()!.close(); });

function makeDb() {
  const db = new SqliteD1();
  databases.push(db);
  seedIdentity(db, { userId: 'adrian', accountId: SHOP, role: 'owner' });
  db.sqlite.prepare(`INSERT INTO products (id, account_id, type, product_name, given_name, stock_grams, status)
    VALUES ('san-he', ?, 'Dark', 'San He', 'San He', 629, 'Active')`).run(SHOP);
  db.sqlite.prepare("INSERT INTO stock_places (id, account_id, name, position) VALUES ('shop', ?, 'The shop', 0), ('house', ?, 'Adrian''s house', 1)").run(SHOP, SHOP);
  db.sqlite.prepare("INSERT INTO product_stock_places (account_id, product_id, place_id, amount) VALUES (?, 'san-he', 'shop', 489), (?, 'san-he', 'house', 140)").run(SHOP, SHOP);
  return db;
}

async function post(db: SqliteD1, path: string, body: unknown = {}) {
  const token = await signedToken(SECRET, { sub: 'adrian', email: 'adrian@test.dev', name: 'Adrian', active_account_id: SHOP, platform_role: null });
  const response = await worker.fetch(new Request(`https://worker.test${path}`, {
    method: 'POST',
    headers: new Headers({ Authorization: `Bearer ${token}`, 'X-Teajia-Account': SHOP, 'Content-Type': 'application/json' }),
    body: JSON.stringify(body),
  }), { DB: db as any, JWT_SECRET: SECRET } as any, { waitUntil() {}, passThroughOnException() {} } as any);
  return { status: response.status, body: await response.json() as any };
}

const grams = (db: SqliteD1) => (db.sqlite.prepare("SELECT stock_grams FROM products WHERE id = 'san-he'").get() as any).stock_grams;
const at = (db: SqliteD1, place: string) => (db.sqlite.prepare("SELECT amount FROM product_stock_places WHERE product_id = 'san-he' AND place_id = ?").get(place) as any)?.amount ?? 0;
const take = (db: SqliteD1, quantity: number, expected: number, key: string) => post(db, '/api/products/san-he/movements', {
  movement_type: 'gift', unit: 'g', quantity, expected_balance: expected, idempotency_key: key, place_id: 'house',
});

describe('undo a stock change', () => {
  it('puts a wrong deduction back at the place it came from, once', async () => {
    const db = makeDb();
    const taken = await take(db, 100, 629, 'k1');
    expect(taken.status).toBe(201);
    expect([grams(db), at(db, 'house')]).toEqual([529, 40]);

    const undone = await post(db, `/api/stock-movements/${taken.body.id}/undo`);
    expect(undone.status).toBe(201);
    expect([grams(db), at(db, 'house'), at(db, 'shop')]).toEqual([629, 140, 489]);
    const row = db.sqlite.prepare("SELECT reason, delta FROM stock_ledger WHERE id = ?").get(undone.body.id) as any;
    expect(row).toMatchObject({ reason: 'UNDO', delta: 100 });

    const again = await post(db, `/api/stock-movements/${taken.body.id}/undo`);
    expect(again.status).toBe(200);
    expect(again.body.already_applied).toBe(true);
    expect(grams(db)).toBe(629);
  });

  it('refuses once a later change has moved the tea, and never undoes an undo', async () => {
    const db = makeDb();
    const first = await take(db, 100, 629, 'k1');
    await take(db, 20, 529, 'k2');
    expect((await post(db, `/api/stock-movements/${first.body.id}/undo`)).body.code).toBe('not_latest');
    expect(grams(db)).toBe(509);

    const second = db.sqlite.prepare("SELECT id FROM stock_ledger WHERE idempotency_key = 'k2'").get() as any;
    const undone = await post(db, `/api/stock-movements/${second.id}/undo`);
    expect(undone.status).toBe(201);
    expect((await post(db, `/api/stock-movements/${undone.body.id}/undo`)).body.code).toBe('not_undoable');
  });

  it('refuses after the window has passed', async () => {
    const db = makeDb();
    const taken = await take(db, 100, 629, 'k1');
    db.sqlite.prepare("UPDATE stock_ledger SET created_at = datetime('now', ?) WHERE id = ?").run(`-${UNDO_WINDOW_MINUTES + 1} minutes`, taken.body.id);
    expect((await post(db, `/api/stock-movements/${taken.body.id}/undo`)).body.code).toBe('undo_expired');
    expect(grams(db)).toBe(529);
  });

  it('leaves a paid invoice to its own way back', () => {
    const row = { reason: 'PAYMENT_CONFIRMED', movement_type: 'sale', delta: -50, created_at: new Date().toISOString() };
    expect(undoRefusal(row, Date.now(), true)).toBe('not_undoable');
  });

  it('leaves an incoming-line receipt and a Curate-sourced change to their own way back', () => {
    const base = { reason: 'RECEIPT', movement_type: 'receipt', delta: 100, created_at: new Date().toISOString() };
    expect(undoRefusal({ ...base, inventory_receipt_line_id: 'line-1' }, Date.now(), true)).toBe('not_undoable');
    expect(undoRefusal({ ...base, source_compass_entry_id: 'entry-1' }, Date.now(), true)).toBe('not_undoable');
    expect(undoRefusal(base, Date.now(), true)).toBe(null);
  });
});
