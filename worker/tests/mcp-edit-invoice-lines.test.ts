import { afterEach, describe, expect, it } from 'vitest';
import worker, { invoiceSellerAuthorizationContext, prepareInvoiceStockMovement } from '../src/index';
import { SqliteD1 } from './helpers/sqliteD1';
import { priceLinkTools } from '../src/mcpTools/priceLinks';
import { invoiceLineEditTools, planLines, stockDifferences } from '../src/mcpTools/invoiceLineEdit';
import type { ToolAuth, ToolEnv } from '../src/mcpTools/registry';

// Ivan's Liu Bao samples joined an invoice already made, whose stock was
// already taken (Adrian, 2026-12-06: "it can shift and add things").

const A = 'acct-a';
const openDatabases: SqliteD1[] = [];
afterEach(() => { while (openDatabases.length) openDatabases.pop()!.close(); });
const auth: ToolAuth = { accountId: A, userId: 'u1', userEmail: 'u1@example.invalid', tokenId: 't1', creatorTier: 'account_owner' };

function setup() {
  const db = new SqliteD1('migrations');
  openDatabases.push(db);
  db.exec(`INSERT INTO accounts (id, slug, name) VALUES ('${A}', 'shop-a', 'Shop A')`);
  db.exec("INSERT INTO users (id, name, email, password_hash) VALUES ('u1', 'Owner', 'u1@example.invalid', 'x')");
  db.sqlite.prepare("INSERT INTO account_members (account_id, user_id, role) VALUES (?, 'u1', 'owner')").run(A);
  db.exec(`INSERT INTO products (id, account_id, type, product_name, status, stock_grams) VALUES
    ('brick', '${A}', 'Shou Puer', '1990s Brick', 'Active', 590),
    ('lb4', '${A}', 'Dark', 'Liu Bao Grade 4', 'Active', 440),
    ('lb5', '${A}', 'Dark', 'Liu Bao Grade 5', 'Active', 5)`);
  db.exec(`INSERT INTO contributors (id, account_id, user_id, display_name, is_published)
    VALUES ('fixture-seller', '${A}', 'u1', 'Fixture seller', 1)`);
  const env = {
    DB: db as unknown as D1Database,
    invoiceSellerContext: (accountId: string, sellerId: string) => invoiceSellerAuthorizationContext({ DB: db } as any, accountId, { sold_by_user_id: sellerId }),
    invoicePayLinks: { payUrl: async (_a: string, id: string) => `https://shop.example/pay?invoice=${id}` },
    stockMovements: {
      apply: async () => { throw new Error('The invoice must reconcile stock in its edit batch'); },
      prepareInvoice: (scope: any, productId: string, input: any, invoice: any) =>
        prepareInvoiceStockMovement({ DB: db } as any, scope, productId, input, invoice),
    },
  } as unknown as ToolEnv;
  return { db, env };
}

async function draft(env: ToolEnv, stockTaken: boolean) {
  const lines = [{ product_id: 'brick', grams: 15, price_per_gram_usd: 0.38 }];
  const p = await priceLinkTools.handlers.draft_invoice(env, auth, { customer_name: 'Ivan', lines }) as any;
  const done = await priceLinkTools.handlers.draft_invoice(env, auth, { customer_name: 'Ivan', lines, confirm: p.confirmation_token }) as any;
  if (stockTaken) {
    await env.DB.prepare('UPDATE invoices SET inventory_deducted = 1 WHERE id = ?').bind(done.invoice_id).run();
    // As make_invoice leaves it: the sold grams are in the stock history under this invoice.
    await env.DB.prepare(`INSERT INTO stock_ledger (id, product_id, delta, balance_after, movement_unit, reason, source_invoice_id, account_id)
      VALUES ('sold', 'brick', -15, 590, 'gram', 'SALE', ?, ?)`).bind(done.invoice_id, A).run();
  }
  return done.invoice_number as string;
}
const edit = (env: ToolEnv, args: Record<string, unknown>) =>
  invoiceLineEditTools.handlers.edit_invoice_lines(env, auth, args) as Promise<Record<string, any>>;
const lineRows = (db: SqliteD1) => db.sqlite.prepare('SELECT product_id, quantity, price_at_sale FROM invoice_line_items ORDER BY rowid').all();
const stock = (db: SqliteD1, id: string) => (db.sqlite.prepare('SELECT stock_grams FROM products WHERE id = ?').get(id) as any).stock_grams;
const movements = (db: SqliteD1) => db.sqlite.prepare(
  "SELECT product_id AS productId, movement_type AS type, ABS(delta) AS quantity FROM stock_ledger WHERE id != 'sold' ORDER BY rowid",
).all();

describe('edit_invoice_lines', () => {
  it('adds lines to an invoice whose stock was taken, and takes the added grams', async () => {
    const { db, env } = setup();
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
    expect(movements(db)).toEqual([{ productId: 'lb4', type: 'sale', quantity: 12 }]);
    expect(stock(db, 'lb4')).toBe(428);
    expect((db.sqlite.prepare("SELECT details FROM activity_logs WHERE action = 'INVOICE_EDITED'").get() as any).details).toContain('Liu Bao Grade 4 12g');
  });

  it('puts grams back when a line shrinks or comes off', async () => {
    const { db, env } = setup();
    const number = await draft(env, true);
    const args = { invoice_number: number, change: [{ product_id: 'brick', grams: 10 }], add: [{ product_id: 'lb4', grams: 5, price_per_gram_usd: 0 }] };
    const preview = await edit(env, args);
    await edit(env, { ...args, confirm: preview.confirmation_token });
    expect(movements(db)).toEqual([{ productId: 'brick', type: 'return', quantity: 5 }, { productId: 'lb4', type: 'sale', quantity: 5 }]);
    expect(stock(db, 'brick')).toBe(595);
  });

  it('leaves stock alone on an invoice that has not taken it', async () => {
    const { db, env } = setup();
    const number = await draft(env, false);
    const args = { invoice_number: number, add: [{ product_id: 'lb4', grams: 12, price_per_gram_usd: 0.15 }] };
    const preview = await edit(env, args);
    expect(typeof preview.preview.stock).toBe('string');
    expect((await edit(env, { ...args, confirm: preview.confirmation_token })).committed).toBe(true);
    expect(movements(db)).toEqual([]);
  });

  it('keeps each line and its chosen stock place, including duplicate lines of the same tea', async () => {
    const { db, env } = setup();
    const number = await draft(env, false);
    const original = db.sqlite.prepare('SELECT id, invoice_id FROM invoice_line_items').get() as { id: string; invoice_id: string };
    db.sqlite.prepare("UPDATE invoice_line_items SET stock_place_id = 'shop' WHERE id = ?").run(original.id);
    db.sqlite.prepare(`INSERT INTO invoice_line_items (id, account_id, invoice_id, product_id, quantity, price_at_sale, stock_place_id)
      VALUES ('another-brick', ?, ?, 'brick', 8, 0.30, 'house')`).run(A, original.invoice_id);
    const args = { invoice_number: number, change: [{ line_id: 'another-brick', price_per_gram_usd: 0.25 }],
      add: [{ name: 'Tea tin', pieces: 1, price_per_piece_usd: 4 }] };
    const preview = await edit(env, args);
    expect((await edit(env, { ...args, confirm: preview.confirmation_token })).committed).toBe(true);
    expect(db.sqlite.prepare("SELECT id, price_at_sale, stock_place_id FROM invoice_line_items WHERE product_id = 'brick' ORDER BY rowid").all()).toEqual([
      { id: original.id, price_at_sale: 0.38, stock_place_id: 'shop' },
      { id: 'another-brick', price_at_sale: 0.25, stock_place_id: 'house' },
    ]);
  });

  it('retains a newer stock-place choice made as the confirmation writes', async () => {
    const { db, env } = setup();
    const number = await draft(env, false);
    const args = { invoice_number: number, add: [{ name: 'Bag', pieces: 1, price_per_piece_usd: 2 }] };
    const first = await edit(env, args);
    const batch = db.batch.bind(db);
    db.batch = statements => {
      if (statements.length > 3) db.exec("UPDATE invoice_line_items SET stock_place_id = 'house' WHERE product_id = 'brick'");
      return batch(statements);
    };
    expect(await edit(env, { ...args, confirm: first.confirmation_token })).toMatchObject({ error: 'invoice_changed_since_preview' });
    expect(lineRows(db)).toHaveLength(1);
    db.batch = batch;
    const fresh = await edit(env, args);
    expect((await edit(env, { ...args, confirm: fresh.confirmation_token })).committed).toBe(true);
    expect(db.sqlite.prepare("SELECT stock_place_id FROM invoice_line_items WHERE product_id = 'brick'").get()).toEqual({ stock_place_id: 'house' });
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

  it('leaves the invoice unchanged if stock reconciliation fails', async () => {
    const { db, env } = setup();
    const number = await draft(env, true);
    const before = lineRows(db);
    const args = { invoice_number: number, add: [{ product_id: 'lb4', grams: 12, price_per_gram_usd: 0.15 }] };
    const preview = await edit(env, args);
    const batch = db.batch.bind(db);
    db.batch = statements => statements.length > 5
      ? batch([...statements.slice(0, -1), db.prepare("SELECT json('fixture interruption')")])
      : batch(statements);

    expect(await edit(env, { ...args, confirm: preview.confirmation_token })).toMatchObject({ error: 'invoice_edit_failed' });
    expect(lineRows(db)).toEqual(before);
    expect(stock(db, 'lb4')).toBe(440);
    expect(movements(db)).toEqual([]);
    expect(db.sqlite.prepare("SELECT COUNT(*) AS n FROM activity_logs WHERE action = 'INVOICE_EDITED'").get()).toEqual({ n: 0 });
    expect(db.sqlite.prepare('SELECT fulfillment_claim_token FROM invoices').get()).toEqual({ fulfillment_claim_token: null });
  });

  it('commits exactly one of two confirmations against the same Draft', async () => {
    const { db, env } = setup();
    const number = await draft(env, true);
    const args = { invoice_number: number, add: [{ product_id: 'lb4', grams: 12, price_per_gram_usd: 0.15 }] };
    const [first, second] = await Promise.all([edit(env, args), edit(env, args)]);
    const replies = await Promise.all([first, second].map(preview => edit(env, { ...args, confirm: preview.confirmation_token })));
    expect(replies.filter(reply => reply.committed)).toHaveLength(1);
    expect(lineRows(db).filter((row: any) => row.product_id === 'lb4')).toHaveLength(1);
    expect(stock(db, 'lb4')).toBe(428);
    expect(movements(db)).toEqual([{ productId: 'lb4', type: 'sale', quantity: 12 }]);
  });

  it('checks stock again inside the same transaction as the edit', async () => {
    const { db, env } = setup();
    const number = await draft(env, true);
    const before = lineRows(db);
    const args = { invoice_number: number, change: [{ product_id: 'brick', grams: 10 }],
      add: [{ product_id: 'lb4', grams: 12, price_per_gram_usd: 0.15 }] };
    const preview = await edit(env, args);
    const batch = db.batch.bind(db);
    db.batch = statements => {
      if (statements.length > 5) db.exec("UPDATE products SET stock_grams = 439 WHERE id = 'lb4'");
      return batch(statements);
    };

    expect(await edit(env, { ...args, confirm: preview.confirmation_token })).toMatchObject({ error: 'invoice_changed_since_preview' });
    expect(lineRows(db)).toEqual(before);
    expect(stock(db, 'brick')).toBe(590);
    expect(stock(db, 'lb4')).toBe(439);
    expect(movements(db)).toEqual([]);
  });

  it('recovers a committed response and updates the original pay link amount with its existing discount', async () => {
    const { db, env } = setup();
    const number = await draft(env, true);
    const invoiceId = (db.sqlite.prepare('SELECT id FROM invoices').get() as { id: string }).id;
    const token = 'd'.repeat(32);
    db.sqlite.prepare(`INSERT INTO payment_share_links (id, account_id, contributor_id, invoice_id, token)
      VALUES ('fixture-pay-link', ?, 'fixture-seller', ?, ?)`).run(A, invoiceId, token);
    db.sqlite.prepare(`INSERT INTO invoice_line_items (id, account_id, invoice_id, custom_name, quantity, price_at_sale)
      VALUES ('fixture-discount', ?, ?, 'Discount 10%', 1, -0.57)`).run(A, invoiceId);
    const payLink = `https://fixture.test/api/public/people/fixture-seller/pay-access?t=${token}`;
    env.invoicePayLinks!.payUrl = async () => payLink;
    const readPayLink = () => worker.fetch(new Request(payLink), { DB: db } as any);
    expect(await (await readPayLink()).json()).toMatchObject({ invoice: { outstanding_usd: 5.13 } });

    const args = { invoice_number: number, add: [{ product_id: 'lb4', grams: 12, price_per_gram_usd: 0.15 }] };
    const preview = await edit(env, args);
    expect(preview.preview).toMatchObject({ total_now_usd: 5.13, total_after_usd: 6.75 });
    const batch = db.batch.bind(db);
    db.batch = statements => {
      const result = batch(statements);
      if (statements.length > 5) throw new Error('Fixture acknowledgement lost after commit');
      return result;
    };
    const done = await edit(env, { ...args, confirm: preview.confirmation_token });

    expect(done).toMatchObject({ committed: true, total_usd: 6.75, pay_url: payLink });
    expect(await (await readPayLink()).json()).toMatchObject({
      invoice: { outstanding_usd: 6.75, discount: { percent: 10, amount_usd: 0.75 } },
    });
    const replay = await edit(env, { ...args, confirm: preview.confirmation_token });
    expect(replay.committed).toBeUndefined();
    expect(stock(db, 'lb4')).toBe(428);
    expect(movements(db)).toEqual([{ productId: 'lb4', type: 'sale', quantity: 12 }]);
  });

  it('plans lines and differences', () => {
    const rows = [{ id: 'l1', product_id: 'a', quantity: 10, price_at_sale: 1 }, { id: 'l2', product_id: 'b', quantity: 5, price_at_sale: 2 }];
    const plan = planLines(rows, { remove: [{ product_id: 'a' }], add: [{ product_id: 'c', grams: 3, price_per_gram_usd: 0 }] }) as any;
    expect(plan.lines.map((l: any) => l.productId)).toEqual(['b', 'c']);
    expect(planLines(rows, { remove: ['l1', 'l2'] })).toMatchObject({ error: 'invoice_would_be_empty' });
    expect(planLines(rows, {})).toMatchObject({ error: 'nothing_to_change' });
    expect([...stockDifferences(
      [{ productId: 'a', grams: 10, pricePerGramUsd: 1 }],
      [{ productId: 'a', grams: 4, pricePerGramUsd: 1 }, { productId: 'a', grams: 6, pricePerGramUsd: 1 }, { productId: 'c', grams: 3, pricePerGramUsd: 0 }],
    )]).toEqual([['c', 3]]);
  });
});
