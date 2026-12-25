import { afterEach, describe, expect, it } from 'vitest';
import worker from '../src/index';
import { sha256Hex } from '../src/inquiryDomain';
import { SqliteD1, seedIdentity, signedToken } from './helpers/sqliteD1';
const databases: SqliteD1[] = [];
afterEach(() => databases.splice(0).forEach(db => db.close()));
function seed() {
  const db = new SqliteD1(); databases.push(db);
  seedIdentity(db, { userId: 'owner', accountId: 'shop', bundles: ['sell'] });
  db.sqlite.exec(`UPDATE accounts SET slug='teajia-bali',default_shipping_rate_per_kg=0,default_shipping_rate_currency='USD' WHERE id='shop';
    INSERT OR REPLACE INTO exchange_rates(currency,rate_to_usd) VALUES('USD',1);
    INSERT INTO products(id,account_id,type,product_name,form,cost_amount,cost_currency,quantity_purchased,stock_grams)
    VALUES('tea','shop','Red','Red tea','Loose',20,'USD',300,1000);`);
  return db;
}
function payload(extra: Record<string, unknown> = {}) {
  return { source:'website',store_slug:'teajia-bali',tracking_token:'privatewebsiteordertoken00000000000001',ref_number:'TJ-US-NEW',customer_name:'Guest',customer_contact:'guest@example.com',customer_location:'Los Angeles, CA 90012, United States',delivery_country:'US',delivery_address:'12 Test Lane\nApt 3',delivery_city:'Los Angeles',delivery_state:'CA',us_shipping_postcode:'90012',currency:'USD',total_estimate_usd:14,items:[{id:'tea',name:'Red tea',category:'tea',storeSlug:'teajia-bali',quantityGrams:50,packGrams:25,packs:2,pricePerGram:0.2,totalPrice:14}],...extra };
}
function create(db:SqliteD1, body=payload()) {
  return worker.fetch(new Request('https://app.test/api/inquiries',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}),{DB:db,JWT_SECRET:'test',INQUIRY_LIMITER:{limit:async()=>({success:true})}} as never,{} as never);
}
describe('flagship US-only delivery',()=>{
  it('saves full US postal address, defers shipping and keeps request retry idempotent',async()=>{
    const db=seed(); const response=await create(db); expect(response.status).toBe(201);
    expect(await response.json()).toMatchObject({shipping_quote_requested:true});
    expect(db.sqlite.prepare('SELECT delivery_address,shipping_quote_status FROM invoices').get()).toEqual({delivery_address:'12 Test Lane\nApt 3\nLos Angeles, CA 90012\nUnited States',shipping_quote_status:'requested'});
    expect((await create(db)).status).toBe(200);
    expect(db.sqlite.prepare('SELECT COUNT(*) AS n FROM invoices').get()).toEqual({n:1});
  });
  it('refuses non-US delivery without saving an order',async()=>{
    const db=seed();const response=await create(db,payload({delivery_country:'ID',us_shipping_postcode:undefined}));
    expect(response.status).toBe(400);expect(await response.json()).toMatchObject({error:expect.stringContaining('United States only')});
    expect(db.sqlite.prepare('SELECT COUNT(*) AS n FROM invoices').get()).toEqual({n:0});
  });
  it.each([{delivery_address:''},{delivery_city:''},{delivery_state:'ZZ'},{us_shipping_postcode:''}])('requires a complete address: %j',async(extra)=>{
    const db=seed();expect((await create(db,payload(extra))).status).toBe(400);
    expect(db.sqlite.prepare('SELECT COUNT(*) AS n FROM invoices').get()).toEqual({n:0});
  });
  it('preserves pickup as an explicit separate request with no shipping address',async()=>{
    const db=seed();const response=await create(db,payload({pickup:true,delivery_country:undefined,us_shipping_postcode:undefined,delivery_address:'',delivery_city:undefined,delivery_state:undefined,customer_location:'Pickup requested in Bali, Indonesia'}));
    expect(response.status).toBe(201);
    expect(db.sqlite.prepare('SELECT fulfillment_method,shipping_quote_status,delivery_address FROM invoices').get()).toEqual({fulfillment_method:'bali_pickup',shipping_quote_status:null,delivery_address:null});
  });
});

async function shopRequest(db: SqliteD1, path: string, body?: object, method = body ? 'PUT' : 'GET') {
  const auth = await signedToken('test', { sub: 'owner', email: 'owner@example.test', active_account_id: 'shop', role: 'owner' });
  return worker.fetch(new Request('https://app.test/api/' + path, {
    method, headers: { Authorization: 'Bearer ' + auth, 'X-Teajia-Account': 'shop', 'Content-Type': 'application/json' },
    body: body && JSON.stringify(body),
  }), { DB: db, JWT_SECRET: 'test' } as never, {} as never);
}

describe('a US quote precedes acceptance and the stock hold', () => {
  it.each([null, 0, 6.25])('closes a cancelled US request without a balance or future charge, postage %s', async postage => {
    const db = seed();
    const receipt = await (await create(db)).json() as { invoice_id: string; tracking_token: string };
    const order = 'invoices/' + receipt.invoice_id;
    const tracking = 'inquiries/' + receipt.tracking_token;
    expect((await shopRequest(db, tracking + '/claim', {}, 'POST')).status).toBe(200);
    if (postage !== null) expect((await shopRequest(db, order, { shipping_cost_usd: postage })).status).toBe(200);
    expect((await shopRequest(db, 'rpc/cancel-invoice', { invoice_id: receipt.invoice_id }, 'POST')).status).toBe(200);
    const cancelled = { payment: null, journey: {
      stage: 'closed', label: 'Order cancelled', detail: 'Nothing is due. Write to us if this was a mistake.',
    } };
    expect(await (await shopRequest(db, tracking)).json()).toMatchObject({
      ...cancelled, order: { status: 'Void', shipping_cost_usd: null },
    });
    const summary = { ...cancelled, status: 'Void', total_amount_usd: 14 };
    expect((await (await shopRequest(db, 'me/orders')).json() as any).orders[0]).toMatchObject(summary);
    expect(await (await shopRequest(db, 'me/orders/' + receipt.invoice_id)).json()).toMatchObject({
      ...summary, shipping_amount_usd: 0,
    });
  });

  it.each(['partial', 'expired'])('a retry never promises payment when the reservation is %s', async state => {
    const db = seed();
    const receipt = await (await create(db)).json() as { invoice_id: string; tracking_token: string };
    expect((await shopRequest(db, 'invoices/' + receipt.invoice_id, {
      status: 'Pending', shipping_cost_usd: 6.25,
    })).status).toBe(200);
    if (state === 'partial') db.sqlite.exec('UPDATE stock_holds SET held_grams=25');
    else db.sqlite.exec("UPDATE invoices SET order_payment_deadline=datetime('now','-1 second')");
    const tracking = await (await shopRequest(db, 'inquiries/' + receipt.tracking_token)).json();
    expect(tracking).toMatchObject({ payment: { hold_expired: true } });
    const replay = await (await create(db)).json();
    expect(replay).toMatchObject({ idempotent: true, invoice_id: receipt.invoice_id });
    expect(replay).not.toHaveProperty('checkout_payment_deadline');
    expect(replay).not.toHaveProperty('shipping_checkout');
    const stale = await shopRequest(db, 'invoices/' + receipt.invoice_id, {
      status: 'Pending', expected_shipping_quote_revision: 1, expected_order_total_usd: 20.25,
    });
    expect(stale.status).toBe(409);
    expect(await stale.json()).toMatchObject({ code: 'invoice_hold_expired' });
  });

  it('requires the reviewed full amount when another editor changes the tea after a shipping quote', async () => {
    const db = seed();
    const receipt = await (await create(db)).json() as { invoice_id: string };
    const path = 'invoices/' + receipt.invoice_id;
    const accept = (expected_order_total_usd?: number) => shopRequest(db, path, {
      status: 'Pending', expected_shipping_quote_revision: 1, expected_order_total_usd,
    });
    expect((await shopRequest(db, path, { shipping_cost_usd: 6.25 })).status).toBe(200);
    db.sqlite.prepare('UPDATE invoice_line_items SET quantity=75 WHERE invoice_id=?').run(receipt.invoice_id);
    for (const total of [undefined, 20.25]) {
      const stale = await accept(total);
      expect(stale.status).toBe(409);
      expect(await stale.json()).toMatchObject({ code: 'invoice_edit_conflict' });
      expect(db.sqlite.prepare('SELECT status,order_payment_deadline FROM invoices').get()).toEqual({status: 'Draft', order_payment_deadline: null});
      expect(db.sqlite.prepare('SELECT * FROM stock_holds').all()).toHaveLength(0);
    }
    expect((await accept(27.25)).status).toBe(200);
    expect(db.sqlite.prepare('SELECT held_grams FROM stock_holds').all()).toEqual([{ held_grams: 75 }]);
  });

  it('says on Your Table that a new US order needs a shipping price, until it is accepted', async () => {
    const db = seed();
    const receipt = await (await create(db)).json() as { invoice_id: string };
    const row = async () => ((await (await shopRequest(db, 'attention')).json() as any).items as any[])
      .find(item => item.invoice_id === receipt.invoice_id && 'needs_quote' in item);
    expect(await row()).toMatchObject({ needs_quote: true });
    expect((await shopRequest(db, 'invoices/' + receipt.invoice_id, { status: 'Pending', shipping_cost_usd: 6.25 })).status).toBe(200);
    expect((await row())?.needs_quote ?? false).toBe(false);
  });

  it.each([0, 6.25])('keeps a saved $%s quote private until acceptance and returns the complete total on retry', async amount => {
    const db = seed();
    const receipt = await (await create(db)).json() as { invoice_id: string; tracking_token: string };
    const invoice = 'invoices/' + receipt.invoice_id;
    const edit = (fields: object) => shopRequest(db, invoice, fields);
    const track = async () => (await shopRequest(db, 'inquiries/' + receipt.tracking_token)).json() as Promise<any>;
    const held = () => db.sqlite.prepare('SELECT held_grams, expires_at FROM stock_holds WHERE invoice_id=?').all(receipt.invoice_id);
    expect(await (await shopRequest(db, 'invoices')).json()).toContainEqual(expect.objectContaining({
      id: receipt.invoice_id, quote_before_payment: true, shipping_quote_status: 'requested',
    }));
    expect((await edit({ status: 'Pending' })).status).toBe(409);
    expect((await edit({ status: 'Pending', shipping_quote_status: 'confirmed' })).status).toBe(409);
    for (const bad of [null, '', ' ', -1, 0.001, '0']) {
      expect((await edit({ shipping_cost_usd: bad, status: 'Pending' })).status).toBe(400);
    }
    expect((await shopRequest(db, invoice + '/items', { shipping_cost_usd: 0 })).status).toBe(409);
    expect(held()).toHaveLength(0);
    expect((await edit({ shipping_cost_usd: amount, expected_shipping_quote_revision: 0 })).status).toBe(200);
    expect(db.sqlite.prepare('SELECT status,shipping_quote_status,order_payment_deadline FROM invoices').get())
      .toEqual({ status: 'Draft', shipping_quote_status: 'confirmed', order_payment_deadline: null });
    expect(held()).toHaveLength(0);
    expect(await track()).toMatchObject({
      order: { status: 'Draft', quote_before_payment: true, shipping_quote_status: 'requested', shipping_cost_usd: null },
      payment: null, journey: { label: 'Request received', detail: expect.stringContaining('before you pay') },
    });
    expect(await (await create(db)).json()).toMatchObject({ shipping_quote_requested: true, idempotent: true });
    expect((await shopRequest(db, invoice + '/payments', { amount_usd: 14, method_label: 'Test transfer' }, 'POST')).status).toBe(409);
    expect(await (await edit({ status: 'Pending' })).json()).toMatchObject({ code: 'shipping_quote_changed' });
    expect(await (await edit({ status: 'Pending', expected_shipping_quote_revision: 0 })).json()).toMatchObject({ code: 'shipping_quote_changed' });
    expect(held()).toHaveLength(0);
    const start = Date.now();
    const accept = () => edit({ status: 'Pending', expected_shipping_quote_revision: 1, expected_order_total_usd: 14 + amount });
    expect((await accept()).status).toBe(200);
    const reserved = held();
    expect(reserved).toEqual([{ held_grams: 50, expires_at: expect.any(String) }]);
    const deadline = String(reserved[0].expires_at);
    expect(Date.parse(deadline) - start).toBeGreaterThanOrEqual(86400000);
    expect(Date.parse(deadline) - Date.now()).toBeLessThanOrEqual(86400000);
    expect(await track()).toMatchObject({
      order: { status: 'Pending', shipping_quote_status: 'confirmed', shipping_cost_usd: amount, order_payment_deadline: deadline },
      payment: { total_usd: 14 + amount, outstanding_usd: 14 + amount },
    });
    const replay = await (await create(db)).json();
    expect(replay).toMatchObject({ invoice_id: receipt.invoice_id, shipping_checkout: { shipping_usd: amount, payment_deadline: deadline, packed_grams: null } });
    expect(replay).not.toHaveProperty('pickup_payment_deadline');
    expect((await accept()).status).toBe(200);
    expect(held()).toEqual(reserved);
  });
});

it('applies the same quote rule to the shop’s voice tools and buyer history', async () => {
  const db = seed();
  seedIdentity(db, { userId: 'buyer', accountId: 'buyer-home' });
  const receipt = await (await create(db)).json() as { invoice_id: string; tracking_token: string };
  const id = receipt.invoice_id;
  const token = await signedToken('test', { sub: 'buyer', email: 'buyer@example.test', active_account_id: 'buyer-home', role: 'owner' });
  const buyer = async (path: string, method = 'GET') => {
    const response = await worker.fetch(new Request('https://app.test/api/' + path, {
      method, headers: { Authorization: 'Bearer ' + token, 'X-Teajia-Account': 'buyer-home' },
    }), { DB: db, JWT_SECRET: 'test' } as never, {} as never);
    expect(response.status).toBe(200);
    return response.json() as Promise<any>;
  };
  await buyer('inquiries/' + receipt.tracking_token + '/claim', 'POST');
  expect((await shopRequest(db, 'invoices/' + id, { shipping_cost_usd: 6.25 })).status).toBe(200);
  const draftView = {
    quote_before_payment: true, payment: null, total_amount_usd: 14,
    journey: { stage: 'received', detail: expect.stringContaining('before you pay') },
  };
  expect((await buyer('me/orders')).orders[0]).toMatchObject(draftView);
  expect(await buyer('me/orders/' + id)).toMatchObject({ ...draftView, shipping_quote_status: 'requested' });

  const actor = 'tjmcp_quote_fixture';
  db.sqlite.prepare(`INSERT INTO mcp_tokens
    (id,account_id,user_id,user_email,label,token_hash,token_prefix,scopes,creator_tier,expires_at)
    VALUES ('test','shop','owner','owner@test.dev','test',?,'test','["sales:read","sales:write"]','account_owner',?)`)
    .run(await sha256Hex(actor), Math.floor(Date.now() / 1000) + 3600);
  // The MCP audit writes use D1's promise interface.
  const wrap = (statement: any): any => ({
    bind: (...values: unknown[]) => wrap(statement.bind(...values)),
    first: async () => statement.first(), all: async () => statement.all(), run: async () => statement.run(), raw: statement,
  });
  const rpc = async (name: string, extra: object = {}) => {
    const response = await worker.fetch(new Request('https://worker.test/mcp', {
      method: 'POST', headers: { Authorization: 'Bearer ' + actor, 'Content-Type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call',
        params: { name, arguments: { invoice_id: id, ...extra } } }),
    }), { DB: { prepare: (sql: string) => wrap(db.prepare(sql)), batch: async (stmts: any[]) => db.batch(stmts.map(s => s.raw)) } } as any, {} as any);
    const body = await response.json() as any;
    expect(body.error).toBeUndefined();
    return body.result.structuredContent ?? JSON.parse(body.result.content[0].text);
  };
  expect(await rpc('mark_invoice_paid')).toMatchObject({ error: 'invoice_not_ready' });
  expect(await rpc('record_payment', { amount_usd: 14 })).toMatchObject({ error: 'invoice_not_ready' });
  expect(db.sqlite.prepare('SELECT COUNT(*) AS n FROM invoice_payments').get()).toEqual({ n: 0 });
  expect((await shopRequest(db, 'invoices/' + id, { status: 'Pending', expected_shipping_quote_revision: 1, expected_order_total_usd: 20.25 })).status).toBe(200);
  expect((await buyer('me/orders')).orders[0]).toMatchObject({ total_amount_usd: 20.25 });
  expect(await buyer('me/orders/' + id)).toMatchObject({ total_amount_usd: 20.25, shipping_amount_usd: 6.25 });
  expect(await rpc('record_payment', { amount_usd: 20.25 })).toHaveProperty('confirmation_token');
  const mark = await rpc('mark_invoice_paid');
  expect(mark).toHaveProperty('confirmation_token');
  expect(await rpc('mark_invoice_paid', { confirm: mark.confirmation_token })).toMatchObject({ committed: true });
});
