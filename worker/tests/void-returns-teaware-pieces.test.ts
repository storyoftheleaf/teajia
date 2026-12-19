import { afterEach, describe, expect, it } from 'vitest';
import worker from '../src/index';
import { SqliteD1, seedIdentity, signedToken } from './helpers/sqliteD1';

// A voided teapot goes back as a teapot: pieces into quantity_units, never
// grams into stock_grams (worker/src/voidStockReturn.ts).
const SECRET = 'void-teaware-secret';
const databases: SqliteD1[] = [];
afterEach(() => { while (databases.length) databases.pop()!.close(); });

async function voidInvoice(db: SqliteD1, invoiceId: string) {
  const token = await signedToken(SECRET, {
    sub: 'owner', email: 'owner@test.dev', name: 'owner', active_account_id: 'acc', platform_role: null,
  });
  return worker.fetch(new Request('https://worker.test/api/rpc/void-invoice', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'X-Teajia-Account': 'acc', 'Content-Type': 'application/json' },
    body: JSON.stringify({ invoice_id: invoiceId }),
  }), { DB: db as any, JWT_SECRET: SECRET } as any);
}

describe('voiding a filled invoice', () => {
  it('returns teaware as pieces and tea as grams', async () => {
    const db = new SqliteD1(); databases.push(db);
    seedIdentity(db, { userId: 'owner', accountId: 'acc', role: 'owner', bundles: ['sell', 'stock'] });
    db.sqlite.prepare(`INSERT INTO products (id, account_id, type, product_name, stock_grams, quantity_units, status)
      VALUES ('pot','acc','Teaware','Clay Pot',0,0,'Sold Out'), ('tea','acc','Oolong','Rougui',80,NULL,'Active')`).run();
    db.sqlite.prepare(`INSERT INTO invoices (id, invoice_number, customer_name, status, inventory_deducted, account_id, sold_by_user_id)
      VALUES ('inv','TJB-1','Guest','Filled',1,'acc','owner')`).run();
    db.sqlite.prepare(`INSERT INTO invoice_line_items (id, invoice_id, product_id, quantity, price_at_sale, account_id)
      VALUES ('l1','inv','pot',1,120,'acc'), ('l2','inv','tea',20,0.5,'acc')`).run();

    const response = await voidInvoice(db, 'inv');
    expect(response.status).toBe(200);

    expect(db.sqlite.prepare(`SELECT stock_grams, quantity_units, status FROM products WHERE id='pot'`).get())
      .toEqual({ stock_grams: 0, quantity_units: 1, status: 'Active' });
    expect(db.sqlite.prepare(`SELECT stock_grams FROM products WHERE id='tea'`).get()).toEqual({ stock_grams: 100 });
    expect(db.sqlite.prepare(`SELECT product_id, delta, balance_after, movement_unit FROM stock_ledger WHERE reason='VOID' ORDER BY product_id`).all())
      .toEqual([
        { product_id: 'pot', delta: 1, balance_after: 1, movement_unit: 'unit' },
        { product_id: 'tea', delta: 20, balance_after: 100, movement_unit: 'gram' },
      ]);
  });
});
