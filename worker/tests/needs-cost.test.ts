// Teas with stock and no cost wait on the shop's owner in Your Table (needsCost.ts).
import { afterEach, beforeEach, expect, it } from 'vitest';
import { readNeedsCost } from '../src/needsCost';
import { seedIdentity, SqliteD1 } from './helpers/sqliteD1';

let db: SqliteD1;
beforeEach(() => {
  db = new SqliteD1('migrations');
  seedIdentity(db, { userId: 'adrian', accountId: 'shop' });
  seedIdentity(db, { userId: 'other', accountId: 'elsewhere' });
  const add = db.sqlite.prepare(`INSERT INTO products (id, account_id, product_name, type, stock_grams, cost_amount, cost_currency, status, created_at)
    VALUES (?, ?, ?, 'Oolong', ?, ?, ?, ?, ?)`);
  add.run('new', 'shop', 'Rock oolong', 500, null, null, 'Draft', '2026-12-15');
  add.run('older', 'shop', 'Old oolong', 250, null, null, 'Active', '2026-12-14');
  add.run('priced', 'shop', 'Priced', 100, 40, 'Yuan', 'Active', '2026-12-13');
  add.run('empty', 'shop', 'Gone', 0, null, null, 'Active', '2026-12-12');
  add.run('archived', 'shop', 'Put away', 100, null, null, 'Archived', '2026-12-11');
  add.run('theirs', 'elsewhere', 'Not ours', 100, null, null, 'Active', '2026-12-15');
});
afterEach(() => db.close());

it('lists only the shop\'s own teas with stock and no cost, newest first', async () => {
  const needs = await readNeedsCost(db as unknown as D1Database, 'shop');
  expect(needs.total).toBe(2);
  expect(needs.teas.map(tea => tea.id)).toEqual(['new', 'older']);
  expect(needs.teas[0]).toMatchObject({ name: 'Rock oolong', grams: 500, short_code: null });
});

it('keeps a typed zero as a cost', async () => {
  db.sqlite.prepare(`UPDATE products SET cost_amount = 0, cost_currency = 'Yuan' WHERE id = 'new'`).run();
  expect((await readNeedsCost(db as unknown as D1Database, 'shop')).teas.map(tea => tea.id)).toEqual(['older']);
});

it('carries the grams already recorded as bought, so the form keeps them', async () => {
  db.sqlite.prepare(`UPDATE products SET quantity_purchased = 1000 WHERE id = 'new'`).run();
  const needs = await readNeedsCost(db as unknown as D1Database, 'shop');
  expect(needs.teas.find(tea => tea.id === 'new')?.purchased).toBe(1000);
  expect(needs.teas.find(tea => tea.id === 'older')?.purchased).toBeNull();
});
