import { afterEach, describe, expect, it } from 'vitest';
import worker from '../src/index';
import { BALI_ORDER_LOCK } from '../src/baliCheckout';
import { readInvoiceDiscount, writeInvoiceDiscount } from '../src/invoiceDiscount';
import { sha256Hex } from '../src/inquiryDomain';
import { SqliteD1, seedIdentity } from './helpers/sqliteD1';

const databases: SqliteD1[] = [];
afterEach(() => databases.splice(0).forEach(db => db.close()));

async function shop() {
  const db = new SqliteD1('migrations');
  databases.push(db);
  seedIdentity(db, { userId: 'seller', accountId: 'shop', role: 'owner' });
  const key = 'tjmcp_bali_fixture';
  db.sqlite.prepare(`INSERT INTO mcp_tokens (id,account_id,user_id,user_email,label,token_hash,token_prefix,scopes,creator_tier)
    VALUES ('tok','shop','seller','seller@test.dev','test',?,'test','["stock:write","sales:write"]','account_owner')`)
    .run(await sha256Hex(key));
  db.exec(`
    INSERT INTO products (id, account_id, type, product_name, stock_grams) VALUES ('tea','shop','Red','Red tea',100);
    INSERT INTO invoices (id,account_id,invoice_number,customer_name,sold_by_user_id,status,fulfillment_method,display_currency)
      VALUES ('order','shop','ORDER-1','Buyer','seller','Draft','bali_pickup','IDR');
    INSERT INTO invoice_line_items (id,account_id,invoice_id,product_id,quantity,price_at_sale)
      VALUES ('line','shop','order','tea',20,0.5);`);
  const lock = (method: 'gosend' | 'pickup') => db.sqlite.prepare(`
    UPDATE invoices SET bali_method=?, bali_rate=16000, bali_subtotal_idr=160000,
      fulfillment_method=CASE WHEN ?='pickup' THEN 'bali_pickup' END WHERE id='order'`).run(method, method);
  const quote = () => db.exec(`UPDATE invoices SET status='Pending', bali_fare_idr=0,
    order_payment_deadline=datetime('now','+1 day') WHERE id='order'`);
  const claim = () => db.exec(`INSERT INTO invoice_payments
    (id,invoice_id,account_id,amount_usd,amount_original,currency,status,claimed_by)
    VALUES ('claim','order','shop',10,160000,'IDR','claimed','customer')`);
  // D1 audit writes use promises, while the SQLite test adapter is synchronous.
  type Statement = ReturnType<SqliteD1['prepare']>;
  const wrap = (raw: Statement): any => ({
    raw, bind: (...values: unknown[]) => wrap(raw.bind(...values)),
    first: async () => raw.first(), all: async () => raw.all(), run: async () => raw.run(),
  });
  const env = { DB: {
    prepare: (sql: string) => wrap(db.prepare(sql)),
    batch: async (statements: { raw: Statement }[]) => db.batch(statements.map(s => s.raw)),
  } as unknown as D1Database };
  async function call(name: string, args: object = {}) {
    const response = await worker.fetch(new Request('https://worker.test/mcp', {
      method: 'POST', headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }),
    }), env as never, {} as never);
    const body = await response.json() as any;
    expect(body.error).toBeUndefined();
    return body.result.structuredContent;
  }
  const snapshot = () => ['invoices', 'invoice_line_items', 'invoice_payments', 'stock_ledger', 'products']
    .map(table => db.sqlite.prepare('SELECT * FROM ' + table).all());
  return { db, env, call, lock, quote, claim, snapshot };
}

const blocked = { error: 'bali_order_locked', spoken: BALI_ORDER_LOCK };
const byId = { invoice_id: 'order' };
const byNumber = { invoice_number: 'ORDER-1' };

describe('Bali orders keep the agreed amount and recipient through the agent tools', () => {
  it.each(['gosend', 'pickup'] as const)('sends %s edits to Sales without a ticket or side effects', async method => {
    const { db, call, env, lock, snapshot } = await shop();
    lock(method);
    const before = snapshot();
    const attempts: [string, object][] = [
      ['update_invoice', { ...byId, customer_name: 'Another buyer' }],
      ['update_invoice', { ...byId, customer_id: null }],
      ['change_invoice_line', { ...byNumber, line_id: 'line', line_total_usd: 1 }],
      ['split_invoice_line', { ...byId, line_id: 'line', amounts: [10, 10] }],
      ['edit_invoice_lines', { ...byNumber, change: [{ line_id: 'line', grams: 15 }] }],
      ['set_invoice_discount', { ...byNumber, percent: 10 }],
      ['void_invoice', byId],
      ['fulfill_invoice', byId],
      ['mark_invoice_paid', byNumber],
      ['record_payment', { ...byId, amount_usd: 10 }],
    ];
    for (const [name, args] of attempts) {
      expect(await call(name, args), name).toMatchObject(blocked);
    }
    expect(db.sqlite.prepare('SELECT COUNT(*) AS n FROM mcp_confirmation_tickets').get()).toEqual({ n: 0 });
    expect(await readInvoiceDiscount(env, 'shop', 'order')).toMatchObject({ editable: false });
    expect(await writeInvoiceDiscount(env, 'shop', 'order', 10, 'Draft')).toMatchObject({ ok: false });
    expect(snapshot()).toEqual(before);
  });

  it('blocks legacy USD actions on accepted orders, including the latest unpaid fallback and a valid rupiah claim', async () => {
    const { call, lock, quote, claim, snapshot } = await shop();
    lock('pickup');
    quote();
    claim();
    const before = snapshot();
    expect(await call('mark_invoice_paid', { fulfill_stock: true })).toMatchObject(blocked);
    expect(await call('record_payment', { ...byNumber, amount_usd: 10 })).toMatchObject(blocked);
    expect(await call('confirm_payment', { payment_id: 'claim' })).toMatchObject(blocked);
    expect(await call('void_invoice', byId)).toMatchObject(blocked);
    expect(snapshot()).toEqual(before);
  });

  it('checks the stored invoice at confirmation even when only the ticket is supplied', async () => {
    const { call, lock, quote, claim, snapshot } = await shop();
    quote();
    claim();
    const attempts: [string, object][] = [
      ['mark_invoice_paid', { ...byId, fulfill_stock: true }],
      ['record_payment', { ...byId, amount_usd: 10 }],
      ['confirm_payment', { payment_id: 'claim' }],
    ];
    const tickets = [];
    for (const [name, args] of attempts) {
      const preview = await call(name, args);
      expect(preview, name).toHaveProperty('confirmation_token');
      tickets.push({ name, confirm: preview.confirmation_token });
    }
    lock('pickup');
    const before = snapshot();
    for (const { name, confirm } of tickets) expect(await call(name, { confirm }), name).toMatchObject(blocked);
    expect(snapshot()).toEqual(before);
  });

  it('allows a note but refuses a pending recipient change disguised as a note', async () => {
    const { db, call, lock } = await shop();
    const rename = await call('update_invoice', { ...byId, customer_name: 'Another buyer' });
    expect(rename).toHaveProperty('confirmation_token');
    lock('gosend');
    const fields = { ...byId, notes: 'Call on arrival' };
    expect(await call('update_invoice', { ...fields, confirm: rename.confirmation_token })).toMatchObject(blocked);
    const note = await call('update_invoice', fields);
    expect(await call('update_invoice', { ...fields, confirm: note.confirmation_token })).toMatchObject({ committed: true });
    expect(db.sqlite.prepare("SELECT customer_name,notes FROM invoices WHERE id='order'").get())
      .toEqual({ customer_name: 'Buyer', notes: fields.notes });
    expect(db.sqlite.prepare("SELECT count(*) AS n FROM activity_logs WHERE action='INVOICE_UPDATED_MCP'").get()).toEqual({ n: 1 });
  });

  it('keeps the same invoice number in another shop private and leaves the local legacy invoice editable', async () => {
    const { db, env, call } = await shop();
    seedIdentity(db, { userId: 'other-seller', accountId: 'other' });
    db.exec(`INSERT INTO invoices (id,account_id,invoice_number,bali_method,bali_subtotal_idr,bali_rate)
      VALUES ('private','other','ORDER-1','gosend',160000,16000)`);
    expect(await call('set_invoice_discount', { invoice_id: 'private', percent: 10 })).toMatchObject({ error: 'invoice_not_found' });
    expect(await call('mark_invoice_paid', { invoice_id: 'private' })).toMatchObject({ error: 'invoice_not_found' });
    expect(await readInvoiceDiscount(env, 'shop', 'private')).toBeNull();
    const discount = { ...byNumber, percent: 10 };
    const preview = await call('set_invoice_discount', discount);
    expect(await call('set_invoice_discount', { ...discount, confirm: preview.confirmation_token })).toMatchObject({ committed: true, total_usd: 9 });
    expect(db.sqlite.prepare("SELECT COUNT(*) AS n FROM invoice_line_items WHERE invoice_id='private'").get()).toEqual({ n: 0 });
  });

  it('allows legacy pickup edits but prevents stock settlement by hand on a paid Bali order', async () => {
    const { db, call, lock, snapshot } = await shop();
    const args = { ...byNumber, line_id: 'line', line_total_usd: 12 };
    const preview = await call('change_invoice_line', args);
    expect(await call('change_invoice_line', { ...args, confirm: preview.confirmation_token })).toMatchObject({ committed: true });
    lock('gosend');
    db.exec("UPDATE invoices SET status='Pending',payment_status='paid' WHERE id='order'");
    const before = snapshot();
    expect(await call('settle_stock_taken_by_hand', byId)).toMatchObject(blocked);
    expect(snapshot()).toEqual(before);
  });
});
