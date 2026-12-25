import { invoiceStockReturnStatements } from '../src/voidStockReturn';
import { afterEach, describe, expect, it } from 'vitest';
import worker from '../src/index';
import { sha256Hex } from '../src/inquiryDomain';
import { SqliteD1, seedIdentity } from './helpers/sqliteD1';

/**
 * Max's invoice (TJB-00008) as one request, through the real /mcp endpoint:
 * a tea still on a shipment, priced from its Curate quote; a box that left
 * from outside counted stock; cups and a teapot with no stock record; a new
 * customer; the seller's own pay details. Every step is the existing tool.
 */
const SHOP = 'max-shop';
const OWNER = 'max-owner';
const BEARER = 'test-make-invoice';
const dbs: SqliteD1[] = [];
afterEach(() => dbs.splice(0).forEach(db => db.close()));

async function setup(scopes = ['inventory:read', 'stock:write', 'customers:read', 'customers:write', 'sales:read', 'sales:write', 'catalog:write']) {
  const db = new SqliteD1('migrations');
  dbs.push(db);
  seedIdentity(db, { accountId: SHOP, userId: OWNER, role: 'owner', bundles: ['catalog', 'stock', 'publish', 'sell', 'curate_manage'] });
  db.sqlite.prepare(`INSERT INTO mcp_tokens (id,account_id,user_id,user_email,label,token_hash,token_prefix,scopes,creator_tier,expires_at)
    VALUES ('tok',?,?,?, 'test',?,'test',?,'account_owner',?)`)
    .run(SHOP, OWNER, `${OWNER}@test.dev`, await sha256Hex(BEARER), JSON.stringify(scopes), Math.floor(Date.now() / 1000) + 3600);
  db.sqlite.exec(`
    UPDATE accounts SET default_shipping_rate_per_kg = 85, default_shipping_rate_currency = 'Yuan' WHERE id = '${SHOP}';
    INSERT OR REPLACE INTO exchange_rates (currency, rate_to_usd) VALUES ('Yuan', 6.675), ('USD', 1);
    INSERT INTO customers (id, account_id, name, tags) VALUES ('vendor', '${SHOP}', 'Shan Ming Pin', '["vendor"]');
    INSERT INTO tea_compass_entries (id, account_id, user_id, name, type, vendor_id, vendor_name, price_amount, price_currency, price_per_unit_grams, photos)
      VALUES ('shuixian', '${SHOP}', '${OWNER}', 'Shuixian Dancong', 'Oolong', 'vendor', 'Shan Ming Pin', 400, 'Yuan', 1000, '[]');
    INSERT INTO curate_receipt_proposals (id, account_id, compass_entry_id, product_id, product_name, product_type, purpose, quantity, unit, acquisition_kind, idempotency_key, proposed_by_user_id)
      VALUES ('arrival', '${SHOP}', 'shuixian', NULL, 'Shuixian Dancong', 'Oolong', 'working', 5000, 'g', 'purchase', 'manual', '${OWNER}');
    INSERT INTO products (id, account_id, type, product_name, status, stock_grams, cost_amount, cost_currency, quantity_purchased)
      VALUES ('y562', '${SHOP}', 'Shou Puer', 'Y562', 'Active', 1560, 1200, 'Yuan', 2000);
    INSERT INTO contributors (id, account_id, user_id, display_name, is_published) VALUES ('me', '${SHOP}', '${OWNER}', 'Adrian', 1);
    INSERT INTO payment_methods (id, contributor_id, method_type, label, recipient_name, instructions, position, is_published)
      VALUES ('wise', 'me', 'bank_transfer', 'Wise tag', 'Adrian', '@adrian', 0, 1);
  `);
  const env = { DB: db, JWT_SECRET: 'test-secret', APP_URL: 'https://shop.test' };
  async function rpc(name: string, args: any) {
    const res = await worker.fetch(new Request('https://worker.test/mcp', {
      method: 'POST', headers: { Authorization: `Bearer ${BEARER}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }),
    }), env as any, {} as any);
    const body: any = await res.json();
    expect(body.error, JSON.stringify(body)).toBeUndefined();
    return body.result.structuredContent;
  }
  return { db, rpc };
}

const request = {
  customer: { name: 'Max' },
  lines: [
    { tea: 'Shuixian Dancong', grams: 100 },
    { tea: 'Y562', grams: 100, from_stock: false },
    { tea: 'White Porcelain Cup', pieces: 6, unit_price_usd: 12 },
    { name: 'Heart Sutra Teapot', pieces: 1, unit_price_usd: 200 },
  ],
  agent: 'test agent',
};

describe('make_invoice', () => {
  it('previews the whole plan without writing anything', async () => {
    const { db, rpc } = await setup();
    const preview = await rpc('make_invoice', request);
    expect(preview.confirmation_token, JSON.stringify(preview)).toBeTruthy();
    const p = preview.preview;
    expect(p.customer).toEqual({ new_customer: 'Max', whatsapp: null, email: null });
    // 400 Yuan/kg leaf x3 plus 85 Yuan/kg freight, at 6.675: 1.285 Yuan/g = $0.1925, rounded up to $0.20 a gram.
    expect(p.lines[0]).toMatchObject({ item: 'Shuixian Dancong', unit_price_usd: 0.2, line_total_usd: 20, stock: '0 → 4900' });
    expect(p.lines[0].price_from).toMatch(/Curate quote/);
    expect(p.lines[0].first).toMatch(/accept the arrival of 5000 g/);
    // 1200 Yuan / 2000 g: 0.6 x3 + 0.085 = 1.885 Yuan/g = $0.2824, rounded up to $0.29.
    expect(p.lines[1]).toMatchObject({ item: 'Y562', unit_price_usd: 0.29, line_total_usd: 29, stock: 'left alone at 1560', price_from: 'shelf price' });
    expect(p.lines[2]).toMatchObject({ item: 'White Porcelain Cup', line_total_usd: 72, record: 'no stock record' });
    expect(p.lines[3]).toMatchObject({ item: 'Heart Sutra Teapot', line_total_usd: 200 });
    expect(p.total_usd).toBe(321);
    expect(p.pay_link_offers).toEqual(['Wise tag']);
    expect(p.steps).toEqual(['create_customer', 'curate_approve_arrival', 'set_archive_status', 'draft_invoice']);
    expect(db.sqlite.prepare('SELECT count(*) n FROM invoices').get()).toMatchObject({ n: 0 });
    expect(db.sqlite.prepare("SELECT count(*) n FROM customers WHERE name = 'Max'").get()).toMatchObject({ n: 0 });
    expect(db.sqlite.prepare("SELECT status FROM curate_receipt_proposals WHERE id = 'arrival'").get()).toMatchObject({ status: 'pending' });
  });

  it('confirms through the existing tools and returns the pay link', async () => {
    const { db, rpc } = await setup();
    const preview = await rpc('make_invoice', request);
    const done = await rpc('make_invoice', { ...request, confirm: preview.confirmation_token });
    expect(done.committed, JSON.stringify(done)).toBe(true);
    expect(done.total_usd).toBe(321);
    expect(done.pay_url, JSON.stringify(done)).toMatch(/^https:\/\/shop\.test\//);
    const invoice: any = db.sqlite.prepare('SELECT * FROM invoices WHERE id = ?').get(done.invoice_id);
    expect(invoice).toMatchObject({ customer_name: 'Max', status: 'Draft', payment_status: 'unpaid', inventory_deducted: 1 });
    expect(invoice.notes).toMatch(/Left from outside counted stock: 100 g Y562/);
    expect(invoice.customer_id).toBe(done.customer.id);
    const items = db.sqlite.prepare('SELECT product_id, custom_name, quantity, price_at_sale, quantity_unit FROM invoice_line_items WHERE invoice_id = ? ORDER BY price_at_sale').all(done.invoice_id);
    const shuixian: any = db.sqlite.prepare("SELECT * FROM products WHERE source_compass_entry_id = 'shuixian'").get();
    expect(items).toEqual([
      { product_id: shuixian.id, custom_name: null, quantity: 100, price_at_sale: 0.2, quantity_unit: 'g' },
      { product_id: 'y562', custom_name: null, quantity: 100, price_at_sale: 0.29, quantity_unit: 'g' },
      { product_id: null, custom_name: 'White Porcelain Cup', quantity: 6, price_at_sale: 12, quantity_unit: 'unit' },
      { product_id: null, custom_name: 'Heart Sutra Teapot', quantity: 1, price_at_sale: 200, quantity_unit: 'unit' },
    ]);
    // The shipment came in, the sold grams went out as a sale on this invoice, the box was not touched.
    expect(shuixian).toMatchObject({ stock_grams: 4900, status: 'Active', is_public: 0 });
    expect(db.sqlite.prepare("SELECT stock_grams FROM products WHERE id = 'y562'").get()).toMatchObject({ stock_grams: 1560 });
    const sale: any = db.sqlite.prepare("SELECT * FROM stock_ledger WHERE product_id = ? AND source_invoice_id = ?").get(shuixian.id, done.invoice_id);
    expect(sale.delta).toBe(-100);
    expect(done.stock).toEqual([
      { item: 'Shuixian Dancong', before: 5000, after: 4900, unit: 'g' },
      { item: 'Y562', left_alone_at: 1560 },
    ]);
    // Correcting the line for the box, by either tool, moves no stock: it never left the shelf.
    const correct = async (tool: string, args: any) => rpc(tool, { ...args, confirm: (await rpc(tool, args)).confirmation_token });
    expect(await correct('change_invoice_line', { invoice_id: done.invoice_id, product_id: 'y562', quantity: 80 })).toMatchObject({ committed: true, stock: 'left alone' });
    expect(await correct('edit_invoice_lines', { invoice_id: done.invoice_id, change: [{ product_id: 'y562', grams: 100 }] })).toMatchObject({ committed: true, stock: [] });
    expect(db.sqlite.prepare("SELECT stock_grams FROM products WHERE id = 'y562'").get()).toMatchObject({ stock_grams: 1560 });
    // The customer pays: nothing leaves the shelf a second time, and the box that was never on it stays put.
    const pay = { invoice_id: done.invoice_id, method: 'wise' };
    const paying = await rpc('mark_invoice_paid', pay);
    expect((await rpc('mark_invoice_paid', { ...pay, confirm: paying.confirmation_token })).committed).toBe(true);
    expect(db.sqlite.prepare('SELECT stock_grams FROM products WHERE id = ?').get(shuixian.id)).toMatchObject({ stock_grams: 4900 });
    expect(db.sqlite.prepare("SELECT stock_grams FROM products WHERE id = 'y562'").get()).toMatchObject({ stock_grams: 1560 });
    // Voiding it later gives back what left the shelf and nothing for the box that was never on it.
    const returns = await invoiceStockReturnStatements(db as any, {
      accountId: invoice.account_id, invoiceId: done.invoice_id, invoiceNumber: invoice.invoice_number, userEmail: null,
      note: null, reason: 'VOID', claimToken: 'void-test',
    });
    db.sqlite.prepare("UPDATE invoices SET fulfillment_claim_token = 'void-test' WHERE id = ?").run(done.invoice_id);
    await (db as any).batch(returns);
    expect(db.sqlite.prepare('SELECT stock_grams FROM products WHERE id = ?').get(shuixian.id)).toMatchObject({ stock_grams: 5000 });
    expect(db.sqlite.prepare("SELECT stock_grams FROM products WHERE id = 'y562'").get()).toMatchObject({ stock_grams: 1560 });
    // Each step left its own line for list_agent_changes.
    const tools = (db.sqlite.prepare("SELECT details FROM activity_logs WHERE action = 'MCP_TOOL_CALL'").all() as any[])
      .map(r => JSON.parse(r.details)).filter(d => d.confirmed).map(d => d.tool);
    expect(tools).toEqual(expect.arrayContaining(['create_customer', 'curate_approve_arrival', 'set_archive_status', 'draft_invoice', 'make_invoice']));
    // The same request again finds Max and asks for nothing new.
    const again = await rpc('make_invoice', { ...request, lines: [{ tea: 'Y562', grams: 10 }] });
    expect(again.preview.customer).toMatchObject({ existing_customer: 'Max', customer_id: done.customer.id });
  });

  it('asks instead of guessing, and issues no token until every line is settled', async () => {
    const { db, rpc } = await setup();
    db.sqlite.exec(`INSERT INTO products (id, account_id, type, product_name, status, stock_grams) VALUES ('nocost', '${SHOP}', 'Green', 'Plain Green', 'Active', 50)`);
    const asked = await rpc('make_invoice', { customer: { name: 'Max' }, lines: [
      { tea: 'Plain Green', grams: 20 },
      { tea: 'Y562', grams: 5000 },
      { tea: 'Nothing like this', grams: 10 },
    ] });
    expect(asked.ready).toBe(false);
    expect(asked.confirmation_token).toBeUndefined();
    expect(asked.questions.map((q: any) => q.line)).toEqual([0, 1, 2]);
    expect(asked.questions[0].ask).toMatch(/No price on record/);
    expect(asked.questions[1].ask).toMatch(/Only 1560 g/);
    expect(asked.questions[2].ask).toMatch(/Nothing in the shop or in Curate/);
    expect(db.sqlite.prepare('SELECT count(*) n FROM invoices').get()).toMatchObject({ n: 0 });
  });

  it('refuses a confirm when stock moved after the preview', async () => {
    const { db, rpc } = await setup();
    const req = { customer: { name: 'Max' }, lines: [{ tea: 'Y562', grams: 100 }] };
    const preview = await rpc('make_invoice', req);
    db.sqlite.exec("UPDATE products SET stock_grams = 1500 WHERE id = 'y562'");
    const done = await rpc('make_invoice', { ...req, confirm: preview.confirmation_token });
    expect(done.error).toBe('stale_preview');
    expect(db.sqlite.prepare('SELECT count(*) n FROM invoices').get()).toMatchObject({ n: 0 });
  });

  it('marks an all-from-stock invoice as taken, so a later fulfil cannot take it twice', async () => {
    const { db, rpc } = await setup();
    const req = { customer: { name: 'Max' }, lines: [{ tea: 'Y562', grams: 100 }] };
    const preview = await rpc('make_invoice', req);
    const done = await rpc('make_invoice', { ...req, confirm: preview.confirmation_token });
    expect(done.committed, JSON.stringify(done)).toBe(true);
    expect(db.sqlite.prepare('SELECT inventory_deducted FROM invoices WHERE id = ?').get(done.invoice_id)).toMatchObject({ inventory_deducted: 1 });
    expect(db.sqlite.prepare("SELECT stock_grams FROM products WHERE id = 'y562'").get()).toMatchObject({ stock_grams: 1460 });
  });

  it('says up front when this key cannot run a step', async () => {
    const { rpc } = await setup(['inventory:read', 'customers:read', 'sales:read', 'sales:write']);
    const asked = await rpc('make_invoice', request);
    expect(asked.ready).toBe(false);
    expect(asked.questions.at(-1).ask).toMatch(/may not run create_customer, curate_approve_arrival, set_archive_status/);
  });
  it('links a Curate tea with nothing on its way when the grams left from outside stock', async () => {
    const { db, rpc } = await setup();
    db.sqlite.exec("UPDATE curate_receipt_proposals SET status = 'rejected'");
    const req = { customer: { name: 'Max' }, lines: [{ tea: 'Shuixian Dancong', grams: 50, from_stock: false }] };
    const preview = await rpc('make_invoice', req);
    expect(preview.preview.steps).toEqual(['create_customer', 'curate_promote_tea', 'set_archive_status', 'draft_invoice']);
    const done = await rpc('make_invoice', { ...req, confirm: preview.confirmation_token });
    expect(done.committed, JSON.stringify(done)).toBe(true);
    expect(db.sqlite.prepare("SELECT stock_grams, status, is_public FROM products WHERE source_compass_entry_id = 'shuixian'").get())
      .toMatchObject({ stock_grams: 0, status: 'Active', is_public: 0 });
    expect(done.total_usd).toBe(10);
  });
});
