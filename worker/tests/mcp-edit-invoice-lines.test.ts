import { describe, expect, it } from 'vitest';
import { SqliteD1 } from './helpers/sqliteD1';
import { priceLinkTools } from '../src/mcpTools/priceLinks';
import { invoiceLineEditTools, planLines, stockDifferences } from '../src/mcpTools/invoiceLineEdit';
import type { ToolAuth, ToolEnv } from '../src/mcpTools/registry';

// Ivan's Liu Bao samples joined an invoice already made, whose stock was
// already taken (Adrian, 2026-12-06: "it can shift and add things").

const A = 'acct-a';
const auth: ToolAuth = { accountId: A, userId: 'u1', userEmail: 'u1@example.invalid', tokenId: 't1', creatorTier: 'account_owner' };

function setup() {
  const db = new SqliteD1('migrations');
  db.exec(`INSERT INTO accounts (id, slug, name) VALUES ('${A}', 'shop-a', 'Shop A')`);
  db.exec("INSERT INTO users (id, name, email, password_hash) VALUES ('u1', 'Owner', 'u1@example.invalid', 'x')");
  db.exec(`INSERT INTO products (id, account_id, type, product_name, status, stock_grams) VALUES
    ('brick', '${A}', 'Shou Puer', '1990s Brick', 'Active', 590),
    ('lb4', '${A}', 'Dark', 'Liu Bao Grade 4', 'Active', 440),
    ('lb5', '${A}', 'Dark', 'Liu Bao Grade 5', 'Active', 5)`);
  const moves: Array<{ productId: string; type: string; quantity: number }> = [];
  const env = {
    DB: db as unknown as D1Database,
    invoicePayLinks: { payUrl: async (_a: string, id: string) => `https://shop.example/pay?invoice=${id}` },
    stockMovements: {
      apply: async (_s: unknown, productId: string, input: any) => {
        moves.push({ productId, type: input.movement_type, quantity: input.quantity });
        const sign = input.movement_type === 'return' ? 1 : -1;
        db.sqlite.prepare('UPDATE products SET stock_grams = stock_grams + ? WHERE id = ?').run(sign * input.quantity, productId);
        return { status: 201, value: {} };
      },
    },
  } as unknown as ToolEnv;
  return { db, env, moves };
}

async function draft(env: ToolEnv, stockTaken: boolean) {
  const lines = [{ product_id: 'brick', grams: 15, price_per_gram_usd: 0.38 }];
  const p = await priceLinkTools.handlers.draft_invoice(env, auth, { customer_name: 'Ivan', lines }) as any;
  const done = await priceLinkTools.handlers.draft_invoice(env, auth, { customer_name: 'Ivan', lines, confirm: p.confirmation_token }) as any;
  if (stockTaken) await env.DB.prepare('UPDATE invoices SET inventory_deducted = 1 WHERE id = ?').bind(done.invoice_id).run();
  return done.invoice_number as string;
}
const edit = (env: ToolEnv, args: Record<string, unknown>) =>
  invoiceLineEditTools.handlers.edit_invoice_lines(env, auth, args) as Promise<Record<string, any>>;
const lineRows = (db: SqliteD1) => db.sqlite.prepare('SELECT product_id, quantity, price_at_sale FROM invoice_line_items ORDER BY rowid').all();
const stock = (db: SqliteD1, id: string) => (db.sqlite.prepare('SELECT stock_grams FROM products WHERE id = ?').get(id) as any).stock_grams;

describe('edit_invoice_lines', () => {
  it('adds lines to an invoice whose stock was taken, and takes the added grams', async () => {
    const { db, env, moves } = setup();
    const number = await draft(env, true);
    const add = [{ product_id: 'lb4', grams: 12, price_per_gram_usd: 0.15 }];
    const preview = await edit(env, { invoice_number: number, add });
    expect(preview.preview.total_after_usd).toBe(7.5);
    expect(preview.preview.stock).toEqual([{ item: 'Liu Bao Grade 4', now: 440, after: 428, unit: 'g' }]);
    expect(lineRows(db)).toHaveLength(1);

    const done = await edit(env, { invoice_number: number, add, confirm: preview.confirmation_token });
    expect(done).toMatchObject({ committed: true, total_usd: 7.5 });
    expect(lineRows(db)).toEqual([
      { product_id: 'brick', quantity: 15, price_at_sale: 0.38 },
      { product_id: 'lb4', quantity: 12, price_at_sale: 0.15 },
    ]);
    expect(moves).toEqual([{ productId: 'lb4', type: 'sale', quantity: 12 }]);
    expect(stock(db, 'lb4')).toBe(428);
    expect((db.sqlite.prepare("SELECT details FROM activity_logs WHERE action = 'INVOICE_EDITED'").get() as any).details).toContain('Liu Bao Grade 4 12g');
  });

  it('puts grams back when a line comes off', async () => {
    const { db, env, moves } = setup();
    const number = await draft(env, true);
    const args = { invoice_number: number, remove: [{ product_id: 'brick' }], add: [{ product_id: 'lb4', grams: 5, price_per_gram_usd: 0 }] };
    const preview = await edit(env, args);
    await edit(env, { ...args, confirm: preview.confirmation_token });
    expect(moves).toEqual([{ productId: 'brick', type: 'return', quantity: 15 }, { productId: 'lb4', type: 'sale', quantity: 5 }]);
    expect(stock(db, 'brick')).toBe(605);
  });

  it('leaves stock alone on an invoice that has not taken it', async () => {
    const { env, moves } = setup();
    const number = await draft(env, false);
    const args = { invoice_number: number, add: [{ product_id: 'lb4', grams: 12, price_per_gram_usd: 0.15 }] };
    const preview = await edit(env, args);
    expect(typeof preview.preview.stock).toBe('string');
    expect((await edit(env, { ...args, confirm: preview.confirmation_token })).committed).toBe(true);
    expect(moves).toEqual([]);
  });

  it('refuses short stock, paid invoices and an invoice changed after the preview', async () => {
    const { db, env } = setup();
    const number = await draft(env, true);
    expect((await edit(env, { invoice_number: number, add: [{ product_id: 'lb5', grams: 12, price_per_gram_usd: 0.15 }] })).error).toBe('not_enough_stock');

    const args = { invoice_number: number, add: [{ product_id: 'lb4', grams: 12, price_per_gram_usd: 0.15 }] };
    const preview = await edit(env, args);
    db.sqlite.prepare("UPDATE invoices SET payment_status = 'paid'").run();
    expect((await edit(env, { ...args, confirm: preview.confirmation_token })).error).toBe('invoice_not_editable');
    expect(lineRows(db)).toHaveLength(1);
  });

  it('plans lines and differences', () => {
    const rows = [{ id: 'l1', product_id: 'a', quantity: 10, price_at_sale: 1 }, { id: 'l2', product_id: 'b', quantity: 5, price_at_sale: 2 }];
    const plan = planLines(rows, { remove: [{ product_id: 'a' }], add: [{ product_id: 'c', grams: 3, price_per_gram_usd: 0 }] }) as any;
    expect(plan.lines.map((l: any) => l.productId)).toEqual(['b', 'c']);
    expect(planLines(rows, { remove: ['l1', 'l2'] })).toMatchObject({ error: 'invoice_would_be_empty' });
    expect(planLines(rows, {})).toMatchObject({ error: 'nothing_to_change' });
    expect(planLines(rows, { change: [{ product_id: 'a', grams: 1 }] })).toMatchObject({ error: 'use_change_invoice_line' });
    expect([...stockDifferences(
      [{ productId: 'a', grams: 10, pricePerGramUsd: 1 }],
      [{ productId: 'a', grams: 4, pricePerGramUsd: 1 }, { productId: 'a', grams: 6, pricePerGramUsd: 1 }, { productId: 'c', grams: 3, pricePerGramUsd: 0 }],
    )]).toEqual([['c', 3]]);
  });
});
