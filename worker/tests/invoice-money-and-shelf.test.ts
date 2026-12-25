import { afterEach, describe, expect, it } from 'vitest';
import worker from '../src/index';
import { SqliteD1, seedIdentity, signedToken } from './helpers/sqliteD1';
import { discountLineName } from '../../shared/invoiceDiscountLine';

/*
 * What an order says is owed and what the shelf says is there have to agree
 * after every change to it: cancelled, voided, split, linked or paid, from the
 * Orders screen or by an agent. Found reading the whole path, 2026-12-25.
 */

const SECRET = 'money-and-shelf-secret';
const SHOP = 'acc';
const TOKEN = 'tjmcp_money_and_shelf';
const databases: SqliteD1[] = [];
afterEach(() => { while (databases.length) databases.pop()!.close(); });

/* mcp.ts fires some writes without awaiting them, so its D1 answers in promises. */
const asyncD1 = (db: SqliteD1): any => ({
  prepare(sql: string) {
    const inner = db.prepare(sql);
    const statement: any = {
      inner, bind: (...values: unknown[]) => { inner.bind(...values); return statement; },
      first: async () => inner.first(), all: async () => inner.all(), run: async () => inner.run(),
    };
    return statement;
  },
  batch: async (statements: any[]) => db.batch(statements.map(s => s.inner)),
});

async function shop() {
  const db = new SqliteD1();
  databases.push(db);
  seedIdentity(db, { userId: 'owner', accountId: SHOP, role: 'owner' });
  const hash = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(TOKEN)))]
    .map(value => value.toString(16).padStart(2, '0')).join('');
  db.sqlite.prepare(`INSERT INTO mcp_tokens (id,account_id,user_id,user_email,label,token_hash,token_prefix,scopes,creator_tier)
    VALUES ('tok',?,'owner','owner@test.dev','t',?,'tjmcp_mo',?,'account_owner')`)
    .run(SHOP, hash, JSON.stringify(['inventory:read', 'stock:write', 'sales:read', 'sales:write', 'invoices:read', 'invoices:write']));
  db.sqlite.prepare(`INSERT INTO products (id, account_id, type, product_name, stock_grams, quantity_units, status)
    VALUES ('pot',?,'Teaware','Clay Pot',0,3,'Active'), ('tea',?,'Oolong','Rougui',100,NULL,'Active')`).run(SHOP, SHOP);
  // A listing made by carrying a tea has an id of its own.
  db.sqlite.prepare("INSERT INTO tea_profiles (id, slug, originated_by_account_id, curated_by_account_id, name) VALUES ('prof_tea', 'rougui', ?, ?, 'Rougui')").run(SHOP, SHOP);
  db.sqlite.prepare(`INSERT INTO product_listings (id, account_id, profile_id, legacy_product_id, stock_grams, status)
    VALUES ('carried-listing', ?, 'prof_tea', 'tea', 100, 'active')`).run(SHOP);
  const call = async (path: string, method = 'GET', body?: unknown) => {
    const token = await signedToken(SECRET, { sub: 'owner', email: 'owner@test.dev', name: 'owner', active_account_id: SHOP, platform_role: null });
    const response = await worker.fetch(new Request(`https://worker.test${path}`, {
      method, headers: { Authorization: `Bearer ${token}`, 'X-Teajia-Account': SHOP, 'Content-Type': 'application/json' },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    }), { DB: db as any, JWT_SECRET: SECRET } as any, { waitUntil() {}, passThroughOnException() {} } as any);
    return { status: response.status, body: await response.json() as any };
  };
  const agent = async (name: string, args: Record<string, unknown>) => {
    const response = await worker.fetch(new Request('https://worker.test/mcp', {
      method: 'POST', headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }),
    }), { DB: asyncD1(db) } as any, { waitUntil() {}, passThroughOnException() {} } as any);
    const body = await response.json() as any;
    if (body.error) return { rpcError: body.error };
    return body.result.structuredContent ?? JSON.parse(body.result.content.at(-1).text);
  };
  const twice = async (name: string, args: Record<string, unknown>) => {
    const preview = await agent(name, args);
    return preview.confirmation_token ? agent(name, { ...args, confirm: preview.confirmation_token }) : preview;
  };
  const invoice = (id: string, lines: Array<[string, string | null, number, number]>, more: Record<string, unknown> = {}) => {
    const row = { id, invoice_number: id.toUpperCase(), customer_name: 'Mei', status: 'Pending', payment_status: 'unpaid', shipping_cost_usd: 0, account_id: SHOP, sold_by_user_id: 'owner', ...more };
    db.sqlite.prepare(`INSERT INTO invoices (${Object.keys(row).join(',')}) VALUES (${Object.keys(row).map(() => '?').join(',')})`).run(...Object.values(row) as any[]);
    for (const [line, product, quantity, price] of lines) {
      db.sqlite.prepare(`INSERT INTO invoice_line_items (id, invoice_id, product_id, custom_name, quantity, price_at_sale, account_id) VALUES (?,?,?,?,?,?,?)`)
        .run(line, id, product, product ? null : line, quantity, price, SHOP);
    }
  };
  const one = (sql: string, ...values: any[]) => db.sqlite.prepare(sql).get(...values) as any;
  const many = (sql: string, ...values: any[]) => db.sqlite.prepare(sql).all(...values) as any[];
  const owed = (id: string) => one('SELECT ROUND(SUM(quantity*price_at_sale),2) AS total FROM invoice_line_items WHERE invoice_id=?', id).total;
  return { db, call, agent, twice, invoice, one, many, owed };
}

const TEA = "SELECT stock_grams, status FROM products WHERE id='tea'";
const LISTING = "SELECT stock_grams, status FROM product_listings WHERE id='carried-listing'";

describe('goods coming back', () => {
  it('records each line of one tea at its own balance, and puts the tea and its listing back on sale', async () => {
    const { db, call, invoice, one, many } = await shop();
    db.sqlite.exec("UPDATE products SET stock_grams=0, status='Sold Out' WHERE id='tea'; UPDATE product_listings SET stock_grams=0, status='Sold Out'");
    invoice('inv', [['a', 'tea', 30, 1], ['b', 'tea', 70, 1]], { status: 'Filled', inventory_deducted: 1 });
    expect((await call('/api/rpc/void-invoice', 'POST', { invoice_id: 'inv' })).status).toBe(200);
    expect(one(TEA)).toEqual({ stock_grams: 100, status: 'Active' });
    expect(one(LISTING)).toEqual({ stock_grams: 100, status: 'active' });
    const balances = many("SELECT delta, balance_after FROM stock_ledger WHERE reason='VOID' ORDER BY balance_after");
    expect(balances.at(-1).balance_after).toBe(100);
    expect(balances.reduce((sum, row) => sum + row.delta, 0)).toBe(100);
    expect(balances[0].balance_after).toBe(balances[0].delta);
  });

  it('cancelling returns what a payment took a moment before', async () => {
    const { db, call, invoice, one } = await shop();
    invoice('inv', [['a', 'tea', 40, 1]]);
    const prepare = db.prepare.bind(db);
    let paid = false;
    db.prepare = (sql: string) => {
      if (!paid && sql.includes('SET fulfillment_claim_token=?')) {
        paid = true;
        db.sqlite.exec("UPDATE invoices SET inventory_deducted=1 WHERE id='inv'; UPDATE products SET stock_grams=60 WHERE id='tea'");
      }
      return prepare(sql);
    };
    expect((await call('/api/rpc/cancel-invoice', 'POST', { invoice_id: 'inv' })).status).toBe(200);
    expect(paid).toBe(true);
    expect(one(TEA).stock_grams).toBe(100);
  });
});

describe('an order keeps its rules', () => {
  it('does not reopen a void order, or delete one with money still to give back', async () => {
    const { call, invoice, one } = await shop();
    invoice('inv', [['a', 'tea', 10, 1]], { status: 'Void', refund_required: 1 });
    expect((await call('/api/invoices/inv', 'PUT', { status: 'Pending' })).body.code).toBe('invoice_void');
    expect((await call('/api/invoices/inv', 'DELETE')).body.code).toBe('refund_required');
    expect(one("SELECT status, deleted_at FROM invoices WHERE id='inv'")).toEqual({ status: 'Void', deleted_at: null });
  });

  it('splits a discounted order into two that add up to the price agreed', async () => {
    const { db, call, invoice, owed, one } = await shop();
    invoice('inv', [['a', 'tea', 60, 1], ['b', 'tea', 40, 1], ['d', null, 1, -10]]);
    db.sqlite.prepare("UPDATE invoice_line_items SET custom_name=? WHERE id='d'").run(discountLineName(10));
    expect((await call('/api/rpc/split-invoice', 'POST', { invoice_id: 'inv', line_item_ids: ['d'] })).status).toBe(400);
    const split = await call('/api/rpc/split-invoice', 'POST', { invoice_id: 'inv', line_item_ids: ['b'] });
    expect(split.status, JSON.stringify(split.body)).toBe(201);
    const other = one("SELECT id FROM invoices WHERE id != 'inv'").id;
    expect([owed('inv'), owed(other)]).toEqual([54, 36]);
  });

  it('takes a linked teapot as a piece, once', async () => {
    const { call, invoice, one } = await shop();
    invoice('inv', [['a', null, 1, 80]], { status: 'Filled', inventory_deducted: 1 });
    const linked = await call('/api/rpc/link-line-item', 'POST', { invoice_id: 'inv', line_item_id: 'a', product_id: 'pot' });
    expect(linked.status, JSON.stringify(linked.body)).toBe(200);
    expect(one("SELECT quantity_units, stock_grams FROM products WHERE id='pot'")).toEqual({ quantity_units: 2, stock_grams: 0 });
    expect((await call('/api/rpc/link-line-item', 'POST', { invoice_id: 'inv', line_item_id: 'a', product_id: 'tea' })).body.code).toBe('line_already_linked');
    expect(one(TEA).stock_grams).toBe(100);
  });
});

describe('an agent keeps the shelf as the screens do', () => {
  it('adds and removes tea with a ledger line that matches, on a carried listing too', async () => {
    const { db, twice, one, many } = await shop();
    db.sqlite.exec("UPDATE products SET stock_grams=0, status='Sold Out', sold_out_at='2026-12-01' WHERE id='tea'; UPDATE product_listings SET stock_grams=0, status='Sold Out'");
    expect(await twice('add_stock', { id: 'tea', grams: 50 })).toMatchObject({ committed: true, balance_after: 50 });
    expect(one(TEA)).toEqual({ stock_grams: 50, status: 'Active' });
    expect(one(LISTING)).toEqual({ stock_grams: 50, status: 'active' });
    expect(await twice('remove_stock', { id: 'tea', grams: 50, reason: 'SAMPLE' })).toMatchObject({ committed: true, balance_after: 0, sold_out: true });
    expect(one(TEA)).toEqual({ stock_grams: 0, status: 'Sold Out' });
    expect(many('SELECT delta, balance_after FROM stock_ledger ORDER BY rowid')).toEqual([{ delta: 50, balance_after: 50 }, { delta: -50, balance_after: 0 }]);
  });

  it('writes nothing when the tea was sold between the preview and the yes', async () => {
    const { db, agent, one, many } = await shop();
    const preview = await agent('remove_stock', { id: 'tea', grams: 80 });
    const batch = db.batch.bind(db);
    db.batch = statements => { db.sqlite.exec("UPDATE products SET stock_grams=30 WHERE id='tea'"); return batch(statements); };
    expect(await agent('remove_stock', { id: 'tea', grams: 80, confirm: preview.confirmation_token }))
      .toMatchObject({ error: 'insufficient_stock', available_grams: 30 });
    expect(one(TEA).stock_grams).toBe(30);
    expect(many('SELECT id FROM stock_ledger')).toEqual([]);
  });

  it('does not weigh a teapot', async () => {
    const { agent, one } = await shop();
    for (const tool of ['add_stock', 'remove_stock']) {
      expect((await agent(tool, { id: 'pot', grams: 1 })).error).toBe('teaware_counted_in_pieces');
    }
    expect(one("SELECT quantity_units, stock_grams FROM products WHERE id='pot'")).toEqual({ quantity_units: 3, stock_grams: 0 });
  });

  it.each(['record_payment', 'confirm_payment'])('takes the tea when %s settles the order', async tool => {
    const { db, twice, invoice, one } = await shop();
    invoice('inv', [['a', 'tea', 40, 1]]);
    db.sqlite.prepare("INSERT INTO invoice_payments (id, invoice_id, account_id, amount_usd, status, claimed_by) VALUES ('claim','inv',?,40,'claimed','customer')").run(SHOP);
    const done = await twice(tool, tool === 'record_payment' ? { invoice_id: 'inv', amount_usd: 40 } : { payment_id: 'claim' });
    expect(done, JSON.stringify(done)).toMatchObject({ committed: true, payment_status: 'paid', stock: { state: 'deducted' } });
    expect(one(TEA).stock_grams).toBe(60);
    expect(one(LISTING).stock_grams).toBe(60);
    expect(one("SELECT inventory_deducted FROM invoices WHERE id='inv'").inventory_deducted).toBe(1);
  });

  it('says so when the shelf cannot give a paid order its tea, and refuses money on a void one', async () => {
    const { db, twice, agent, invoice, one } = await shop();
    invoice('big', [['a', 'tea', 400, 1]]);
    const done = await twice('record_payment', { invoice_id: 'big', amount_usd: 400 });
    expect(done.stock.state).toBe('blocked');
    expect(done.spoken).toContain('stock could not be taken');
    expect(one("SELECT stock_exception FROM invoices WHERE id='big'").stock_exception).toMatch(/insufficient_stock/);

    invoice('gone', [['b', 'tea', 10, 1]]);
    db.sqlite.prepare("INSERT INTO invoice_payments (id, invoice_id, account_id, amount_usd, status, claimed_by) VALUES ('claim','gone',?,10,'claimed','customer')").run(SHOP);
    const preview = await agent('confirm_payment', { payment_id: 'claim' });
    db.sqlite.exec("UPDATE invoices SET status='Void' WHERE id='gone'");
    expect((await agent('confirm_payment', { payment_id: 'claim', confirm: preview.confirmation_token })).error).toBe('invoice_void');
    expect((await agent('confirm_payment', { payment_id: 'claim' })).error).toBe('invoice_void');
  });

  it('will not fill an order whose lines changed after it was read', async () => {
    const { db, agent, invoice, one } = await shop();
    invoice('inv', [['a', 'tea', 40, 1]]);
    const preview = await agent('fulfill_invoice', { invoice_id: 'inv' });
    const prepare = db.prepare.bind(db);
    db.prepare = (sql: string) => {
      if (sql.includes('SET fulfillment_claim_token = ?')) db.sqlite.exec("UPDATE invoice_line_items SET quantity=10 WHERE id='a'");
      return prepare(sql);
    };
    expect((await agent('fulfill_invoice', { invoice_id: 'inv', confirm: preview.confirmation_token })).error).toBe('invoice_changed_since_preview');
    expect(one(TEA).stock_grams).toBe(100);
    expect(one("SELECT fulfillment_claim_token AS claim FROM invoices WHERE id='inv'").claim).toBeNull();
  });
});

describe('long lists and long words', () => {
  it('lists more orders than one statement can name, and searches in Chinese', async () => {
    const { call, agent, invoice } = await shop();
    for (let n = 0; n < 130; n++) invoice(`inv${n}`, [[`l${n}`, 'tea', 1, 1]], n ? {} : { customer_name: '云南大叶种古树普洱茶收藏家协会的朋友们' });
    const all = await call('/api/invoices');
    expect(all.status, JSON.stringify(all.body).slice(0, 300)).toBe(200);
    const found = await agent('list_invoices', { query: '云南大叶种古树普洱茶收藏家协会的朋友们' });
    expect(found.invoices.map((row: any) => row.invoice_number)).toEqual(['INV0']);
  });
});

describe('a listing edit', () => {
  it('leaves the product its photographs, and its price unless one was sent', async () => {
    const { db, call, one } = await shop();
    db.sqlite.exec("UPDATE products SET image_url='https://x.test/own.jpg', fixed_retail_price_usd=2 WHERE id='tea'");
    const saved = await call('/api/listings/carried-listing', 'PUT', { store_note: 'Warm and deep.' });
    expect(saved.status, JSON.stringify(saved.body)).toBe(200);
    expect(one("SELECT image_url, fixed_retail_price_usd FROM products WHERE id='tea'")).toEqual({ image_url: 'https://x.test/own.jpg', fixed_retail_price_usd: 2 });
  });
});

describe('an order request becomes the same order through either door', () => {
  it('prices the lines from the shop, whatever amount the request arrived with', async () => {
    const { db, call, twice, many } = await shop();
    db.sqlite.exec(`UPDATE products SET cost_amount=50, cost_currency='USD', quantity_purchased=100 WHERE id='tea';
      INSERT OR REPLACE INTO exchange_rates (currency, rate_to_usd) VALUES ('USD', 1)`);
    const items = JSON.stringify([{ id: 'tea', name: 'Rougui', quantityGrams: 50, packGrams: 25, packs: 2, pricePerGram: 0.01 }]);
    for (const id of ['clicked', 'asked']) {
      db.sqlite.prepare("INSERT INTO inquiries (id, account_id, name, email, items) VALUES (?, ?, 'Mei', 'mei@test.dev', ?)").run(id, SHOP, items);
    }
    expect(await call('/api/inquiries/clicked/convert', 'POST', {})).toMatchObject({ status: 200 });
    expect((await twice('convert_order_request', { request_id: 'asked' })).committed).toBe(true);
    const lines = many('SELECT product_id, quantity, price_at_sale FROM invoice_line_items ORDER BY price_at_sale');
    expect(lines).toHaveLength(2);
    expect(lines[0]).toEqual(lines[1]);
    expect(lines[0].price_at_sale).toBeGreaterThan(1);
  });
});
