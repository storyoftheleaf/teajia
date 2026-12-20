import { expect, it } from 'vitest';
import worker from '../src/index';
import { seedIdentity, signedToken, SqliteD1 } from './helpers/sqliteD1';

it('receives both wholesale orders when their short invoice references would match', async () => {
  const db = new SqliteD1('migrations');
  try {
    const buyer = seedIdentity(db, { accountId: 'buyer', userId: 'buyer-user', role: 'owner' });
    const supplier = seedIdentity(db, { accountId: 'supplier', userId: 'supplier-user', role: 'owner' });
    const orders = [1, 2].map(sequence => 'abcde123' + String(sequence).repeat(24));
    db.sqlite.exec(`
      INSERT INTO tea_profiles (id, slug, originated_by_account_id, curated_by_account_id, name)
        VALUES ('profile', 'synthetic-tea', 'supplier', 'supplier', 'Synthetic tea');
      INSERT INTO product_listings (id, account_id, profile_id, stock_grams, status, is_public)
        VALUES ('listing', 'supplier', 'profile', 100, 'active', 0);
    `);
    const addOrder = db.sqlite.prepare(`INSERT INTO wholesale_orders (id, supplier_account_id, buyer_account_id, status,
      currency, subtotal_amount, shipping_amount, total_amount, shipping_address, shipped_at)
      VALUES (?, 'supplier', 'buyer', 'shipped', 'USD', ?, 0, ?, 'Fixture address', '2026-11-28T09:00:00Z')`);
    const addLine = db.sqlite.prepare(`INSERT INTO wholesale_order_items (id, order_id, supplier_listing_id, profile_id, grams,
      unit_price_amount, unit_price_currency, line_total) VALUES (?, ?, 'listing', 'profile', ?, 1, 'USD', ?)`);
    orders.forEach((id, index) => {
      const grams = index ? 7.125 : 5.125;
      addOrder.run(id, grams, grams);
      addLine.run('line-' + index, id, grams, grams);
    });
    const secret = 'fixture-wholesale-reference';
    const token = await signedToken(secret, { sub: buyer.userId, email: buyer.email, active_account_id: buyer.accountId });
    const receive = (id: string, to: 'received' | 'invoiced' = 'received') => worker.fetch(new Request(`https://fixture.test/api/wholesale/orders/${id}/transition`, {
      method: 'POST', headers: { Authorization: `Bearer ${token}`, 'X-Teajia-Account': buyer.accountId, 'Content-Type': 'application/json' },
      body: JSON.stringify({ to }),
    }), { DB: db as never, JWT_SECRET: secret } as never);
    const first = await receive(orders[0]);
    expect(first.status, await first.text()).toBe(200);
    expect(db.sqlite.prepare('SELECT COUNT(*) AS total FROM invoices').get()).toEqual({ total: 0 });
    const firstInvoice = await receive(orders[0], 'invoiced');
    expect(firstInvoice.status, await firstInvoice.text()).toBe(200);
    const beforeSecond = db.sqlite.prepare('SELECT id, invoice_number FROM invoices ORDER BY id').all();
    const second = await receive(orders[1]);
    expect(second.status, await second.text()).toBe(200);
    expect(db.sqlite.prepare('SELECT COUNT(*) AS total FROM invoices').get()).toEqual({ total: 2 });
    const secondInvoice = await receive(orders[1], 'invoiced');
    expect(secondInvoice.status, await secondInvoice.text()).toBe(200);
    expect(db.sqlite.prepare('SELECT id, invoice_number FROM invoices ORDER BY id').all()).toEqual(expect.arrayContaining(beforeSecond));
    for (const accountId of [buyer.accountId, supplier.accountId]) {
      const invoices = db.sqlite.prepare('SELECT invoice_number FROM invoices WHERE account_id = ?').all(accountId);
      expect(new Set(invoices.map(row => row.invoice_number)).size).toBe(2);
    }
    expect(db.sqlite.prepare("SELECT stock_grams FROM product_listings WHERE id = 'listing'").get()).toEqual({ stock_grams: 87.75 });
    expect(db.sqlite.prepare("SELECT delta FROM stock_ledger WHERE account_id = 'buyer' ORDER BY delta").all())
      .toEqual([{ delta: 5.125 }, { delta: 7.125 }]);
    expect(await (await receive(orders[1])).json()).toMatchObject({ status: 'received', idempotent: true });
    expect(db.sqlite.prepare('SELECT COUNT(*) AS total FROM invoices').get()).toEqual({ total: 4 });
  } finally {
    db.close();
  }
});
