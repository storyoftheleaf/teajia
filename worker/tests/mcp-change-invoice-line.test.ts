import { describe, expect, it } from 'vitest';
import { SqliteD1, seedIdentity } from './helpers/sqliteD1';
import { invoiceLineChangeTools, plannedLine } from '../src/mcpTools/invoiceLineChange';

// "If I shift something about the invoice, don't recreate an invoice, just
// modify it." (Adrian, 2026-12-18, after TJB-00015 was voided and remade.)

const ACCOUNT = 'acc-change';
const auth = { accountId: ACCOUNT, userId: 'u1', userEmail: 'u1@test.dev', tokenId: 'tok-1', creatorTier: 'account_owner' } as any;

function seed({ deducted = 1, status = 'Draft' } = {}) {
  const db = new SqliteD1();
  seedIdentity(db, { userId: 'u1', accountId: ACCOUNT, role: 'owner' });
  db.sqlite.prepare(`INSERT INTO invoices (id, account_id, invoice_number, status, payment_status, inventory_deducted) VALUES ('inv', ?, 'TJB-15', ?, 'unpaid', ?)`).run(ACCOUNT, status, deducted);
  db.sqlite.prepare(`INSERT INTO products (id, account_id, product_name, type, stock_grams) VALUES ('cake', ?, 'Xiniu Tang Gushu', 'Shou Puer', 514)`).run(ACCOUNT);
  db.sqlite.prepare(`INSERT INTO products (id, account_id, product_name, type, stock_grams) VALUES ('dc', ?, 'Mother Tree', 'Oolong', 190)`).run(ACCOUNT);
  const insert = db.sqlite.prepare(`INSERT INTO invoice_line_items (id, account_id, invoice_id, product_id, quantity, price_at_sale) VALUES (?, ?, 'inv', ?, ?, ?)`);
  insert.run('l1', ACCOUNT, 'cake', 200, 0.325);
  insert.run('l2', ACCOUNT, 'dc', 50, 1.7);
  if (deducted) {
    const ledger = db.sqlite.prepare(`INSERT INTO stock_ledger (product_id, delta, balance_after, reason, source_invoice_id) VALUES (?, ?, ?, 'SALE', 'inv')`);
    ledger.run('cake', -200, 514);
    ledger.run('dc', -50, 190);
  }
  const moves: any[] = [];
  const env = {
    DB: db,
    stockMovements: { apply: async (_s: any, productId: string, input: any) => { moves.push({ productId, ...input }); return { status: 200, value: {} }; } },
  } as any;
  const call = (args: any) => invoiceLineChangeTools.handlers.change_invoice_line(env, auth, args) as Promise<Record<string, any>>;
  const line = (id: string) => db.sqlite.prepare(`SELECT quantity, price_at_sale FROM invoice_line_items WHERE id = ?`).get(id) as any;
  return { db, call, moves, line };
}

describe('change_invoice_line', () => {
  it('works the new line out from a quantity, a unit price or a whole-line price', () => {
    expect(plannedLine({ quantity: 200, price_at_sale: 0.325 }, { quantity: 357, line_total_usd: 65 })).toEqual({ quantity: 357, price: 65 / 357 });
    expect(plannedLine({ quantity: 200, price_at_sale: 0.325 }, { price_per_unit_usd: 0.3 })).toEqual({ quantity: 200, price: 0.3 });
    expect((plannedLine({ quantity: 200, price_at_sale: 0.3 }, {}) as any).error).toBe('nothing_to_change');
    expect((plannedLine({ quantity: 200, price_at_sale: 0.3 }, { price_per_unit_usd: 1, line_total_usd: 5 }) as any).error).toBe('price_twice');
  });

  it('changes the line on the same invoice and takes the extra stock out against it', async () => {
    const { call, moves, line } = seed();
    const preview = await call({ invoice_number: 'TJB-15', product_id: 'cake', quantity: 357, line_total_usd: 65 });
    expect(preview.preview.after.line_total_usd).toBe(65);
    expect(preview.preview.invoice_total_usd).toEqual({ before: 150, after: 150 });
    expect(line('l1')).toEqual({ quantity: 200, price_at_sale: 0.325 });
    const done = await call({ invoice_number: 'TJB-15', product_id: 'cake', quantity: 357, line_total_usd: 65, confirm: preview.confirmation_token });
    expect(done.committed).toBe(true);
    expect(done.invoice_number).toBe('TJB-15');
    expect(line('l1').quantity).toBe(357);
    expect(Math.round(357 * line('l1').price_at_sale * 100) / 100).toBe(65);
    expect(moves).toEqual([expect.objectContaining({ productId: 'cake', movement_type: 'sale', quantity: 157, source_invoice_id: 'inv' })]);
  });

  it('puts stock back when the line gets smaller', async () => {
    const { call, moves } = seed();
    const preview = await call({ invoice_number: 'TJB-15', product_id: 'dc', quantity: 30 });
    await call({ invoice_number: 'TJB-15', product_id: 'dc', quantity: 30, confirm: preview.confirmation_token });
    expect(moves).toEqual([expect.objectContaining({ productId: 'dc', movement_type: 'return', quantity: 20 })]);
  });

  it('leaves stock alone when the invoice took none', async () => {
    const { call, moves, line } = seed({ deducted: 0 });
    const preview = await call({ invoice_number: 'TJB-15', product_id: 'cake', quantity: 357 });
    expect(preview.preview.stock).toBe('left alone');
    await call({ invoice_number: 'TJB-15', product_id: 'cake', quantity: 357, confirm: preview.confirmation_token });
    expect(line('l1').quantity).toBe(357);
    expect(moves).toEqual([]);
  });

  it('refuses a void or paid invoice', async () => {
    expect((await seed({ status: 'Void' }).call({ invoice_number: 'TJB-15', product_id: 'cake', quantity: 357 })).error).toBe('invoice_void');
    const paid = seed();
    paid.db.sqlite.prepare(`UPDATE invoices SET payment_status = 'paid' WHERE id = 'inv'`).run();
    expect((await paid.call({ invoice_number: 'TJB-15', product_id: 'cake', quantity: 357 })).error).toBe('invoice_paid');
  });

  it('puts the line back when the stock cannot follow', async () => {
    const s = seed();
    (s as any).moves.length = 0;
    const env = { DB: s.db, stockMovements: { apply: async () => ({ status: 409, value: { error: 'insufficient' } }) } } as any;
    const call = (args: any) => invoiceLineChangeTools.handlers.change_invoice_line(env, auth, args) as Promise<Record<string, any>>;
    const preview = await call({ invoice_number: 'TJB-15', product_id: 'cake', quantity: 900 });
    const done = await call({ invoice_number: 'TJB-15', product_id: 'cake', quantity: 900, confirm: preview.confirmation_token });
    expect(done.error).toBe('stock_not_moved');
    expect(s.line('l1')).toEqual({ quantity: 200, price_at_sale: 0.325 });
  });

  it('refuses an invoice that holds stock, and writes the change on the timeline', async () => {
    const held = seed({ deducted: 0, status: 'Pending' });
    expect((await held.call({ invoice_number: 'TJB-15', product_id: 'cake', quantity: 357 })).error).toBe('invoice_holds_stock');
    const s = seed();
    s.db.sqlite.prepare(`INSERT INTO stock_holds (id, account_id, invoice_id, product_id, held_grams) VALUES ('h', ?, 'inv', 'cake', 200)`).run(ACCOUNT);
    expect((await s.call({ invoice_number: 'TJB-15', product_id: 'cake', quantity: 357 })).error).toBe('invoice_holds_stock');
    const t = seed();
    const preview = await t.call({ invoice_number: 'TJB-15', product_id: 'dc', quantity: 30 });
    await t.call({ invoice_number: 'TJB-15', product_id: 'dc', quantity: 30, confirm: preview.confirmation_token });
    const log = t.db.sqlite.prepare(`SELECT details FROM activity_logs WHERE entity_id = 'inv' AND action = 'INVOICE_EDITED'`).get() as any;
    expect(log.details).toContain('Mother Tree 50g at $1.70');
  });
});
