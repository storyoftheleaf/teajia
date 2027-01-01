import { afterEach, describe, expect, it } from 'vitest';
import { twoPlaceOrderRefusal } from '../src/twoPlaceOrder';
import { SqliteD1, seedIdentity } from './helpers/sqliteD1';

const ID = '3c4b0a11-12a4-4536-a1e0-9279253e686c';
const databases: SqliteD1[] = [];
afterEach(() => databases.splice(0).forEach(db => db.close()));

function seed(stock: number) {
  const db = new SqliteD1();
  databases.push(db);
  seedIdentity(db, { userId: 'owner', accountId: 'shop', bundles: ['sell'] });
  db.sqlite.prepare(`INSERT INTO products (id, account_id, type, product_name, form, cost_amount, cost_currency, quantity_purchased, stock_grams, piece_weight_g)
    VALUES (?, 'shop', 'Shou', 'Cake', 'Cake', 20, 'USD', 300, ?, 357)`).run(ID, stock);
  return db as unknown as D1Database;
}
const ask = (db: D1Database, packGrams: number, inBali: boolean, packs = 1) => twoPlaceOrderRefusal(db, 'shop', [{ id: ID, packGrams, packs }], inBali);

describe('an order for a tea kept in Hong Kong and in Bali', () => {
  it('takes a whole cake for shipping and a part in Bali, and refuses the other way round', async () => {
    const db = seed(3 * 357 + 200);
    expect(await ask(db, 357, false)).toBeNull();
    expect(await ask(db, 89, true)).toBeNull();
    expect(await ask(db, 357, true)).toMatch(/Hong Kong/);
    expect(await ask(db, 89, false)).toMatch(/Bali/);
    expect(await ask(db, 357, false, 2)).toMatch(/one at a time/);
    expect(await ask(db, 714, false)).toMatch(/Choose a whole cake/);
    expect(await ask(seed(3 * 357 + 50), 178, true)).toMatch(/About 50 g/);
    expect(await twoPlaceOrderRefusal(db, 'shop', [{ id: 'tea', packGrams: 50, packs: 1 }], false)).toBeNull();
  });
});
