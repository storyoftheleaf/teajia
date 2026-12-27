import { afterEach, describe, expect, it, vi } from 'vitest';
import worker from '../src/index';
import { SqliteD1, seedIdentity, signedToken } from './helpers/sqliteD1';
import { baliPriceIdr, formatRupiah } from '../../src/lib/baliOrder';

const open: SqliteD1[] = [];
afterEach(() => {
  open.splice(0).forEach(db => db.close());
  vi.unstubAllGlobals();
});
const token = 'baliCheckoutPrivateTrackingToken00000001';
const address = 'Example lane, Ubud, Gianyar';
const fixture = (extra: Record<string, unknown> = {}) => ({
  source: 'website', store_slug: 'teajia-bali', tracking_token: token, ref_number: 'TJ-UBUD-01',
  customer_name: 'Sample buyer', customer_contact: 'buyer@example.test', customer_location: 'Bali, Indonesia',
  delivery_address: address, bali_method: 'gosend', currency: 'IDR', total_estimate_usd: 1,
  items: [{ id: 'tea', name: 'Red tea', category: 'tea', storeSlug: 'teajia-bali', quantityGrams: 50,
    packGrams: 25, packs: 2, pricePerGram: 0.01, totalPrice: 1 }], ...extra,
});

async function shop(config: Record<string, string> = {}) {
  const db = new SqliteD1();
  open.push(db);
  seedIdentity(db, { userId: 'seller', accountId: 'shop', role: 'owner', bundles: ['sell'] });
  db.sqlite.exec(`
    UPDATE accounts SET slug='teajia-bali',default_shipping_rate_per_kg=0,default_shipping_rate_currency='USD' WHERE id='shop';
    INSERT OR REPLACE INTO exchange_rates(currency,rate_to_usd) VALUES('USD',1),('IDR',16010);
    INSERT INTO products(id,account_id,type,product_name,form,cost_amount,cost_currency,quantity_purchased,stock_grams,stock_known_at)
      VALUES ('tea','shop','Red','Red tea','Loose',20,'USD',300,1000,datetime('now'));
    INSERT INTO contributors(id,account_id,user_id,display_name,is_published,links)
      VALUES ('sample-shop','shop','seller','Sample seller',1,'[]');
    INSERT INTO payment_methods(id,contributor_id,method_type,label,recipient_name,instructions,position,is_published)
      VALUES('bank','sample-shop','bank_transfer','Bank IDR','Sample','Test only',0,1),
            ('usd','sample-shop','bank_transfer','Bank USD','Sample','Foreign test',1,1);`);
  const auth = await signedToken('test', { sub: 'seller', email: 'seller@example.test', active_account_id: 'shop', role: 'owner' });
  const env = { ...config, DB: db, JWT_SECRET: 'test', INQUIRY_LIMITER: { limit: async () => ({success:true}) } };
  async function req(path: string, data?: unknown, owner = false, method = data ? 'POST' : 'GET') {
    const response = await worker.fetch(new Request('https://app.test/api/' + path, {
      method, body: JSON.stringify(data),
      headers: { 'Content-Type': 'application/json', ...(owner ? { Authorization: 'Bearer ' + auth, 'X-Teajia-Account':'shop' } : {}) },
    }), env as never, {} as never);
    const body = await response.json() as any;
    return { status: response.status, body };
  }
  const row = (sql: string) => db.sqlite.prepare(sql).get() as any;
  const stock = () => row('SELECT stock_grams FROM products WHERE id=\'tea\'').stock_grams;
  const holds = () => row('SELECT count(*) AS held FROM stock_holds WHERE expires_at>datetime(\'now\')').held;
  const tracking = () => req('inquiries/' + token);
  const change = (action: string, revision: number) => req('inquiries/' + token + '/bali', {action, revision});
  async function request(extra: Record<string, unknown> = {}) {
    const result = await req('inquiries', fixture(extra));
    expect(result, JSON.stringify(result.body)).toMatchObject({status:201});
    const id = result.body.invoice_id as string;
    const path = 'invoices/' + id;
    const update = (fields: object) => req(path, fields, true, 'PUT');
    const quote = (fare: number, revision = 0) => update({
      bali_action: 'quote', expected_shipping_quote_revision: revision,
      bali_fare_idr: fare, expected_total_idr: result.body.bali.subtotal_idr + fare,
    });
    const pay = (data: object) => req(path + '/payments', data, true);
    return { path, id, update, quote, pay, saved: result.body };
  }
  return {req, db, row, stock, holds, tracking, change, request};
}

describe('Bali orders from Ubud', () => {
  it('matches shelf rounding, preserving the exact fare and a genuine zero', () => {
    expect(baliPriceIdr(25 * 0.28,16000)).toBe(112000);
    expect(baliPriceIdr(11,18410)).toBe(203000);
    expect(formatRupiah(0)).toBe('Rp0');
    expect(formatRupiah(203000 + 42556)).toBe('Rp245.556');
    expect(formatRupiah(baliPriceIdr(10, NaN))).toBe('—');
  });

  it('prices from the shop, gives no stock or payment before acceptance, and honours the same quote on retries', async () => {
    const {req, db, row, stock, holds, tracking, request} = await shop();
    const {id, saved, update, quote, pay} = await request();
    expect(saved.bali).toMatchObject({method:'gosend',state:'requested',subtotal_idr:225000,total_idr:null,rate:16010});
    expect(holds()).toBe(0);
    expect(stock()).toBe(1000);
    const waiting = (await tracking()).body;
    expect(waiting.order.bali).toEqual(saved.bali);
    expect(waiting.order.shipping_destination).toBe('GoSend from Ubud, Bali');
    expect(waiting.payment).toBeNull();
    expect(JSON.stringify(waiting)).not.toContain(address);
    expect((await update({status:'Pending',shipping_cost_usd:0})).status).toBe(409);
    expect((await pay({amount_idr:225000})).status).toBe(409);
    for (const fare of [-1, 0.1, null, '40000', true, 1000000000]) {
      expect((await update({bali_action:'quote',expected_shipping_quote_revision:0,bali_fare_idr:fare,expected_total_idr:225000})).status).toBe(400);
    }
    expect((await update({bali_action:'quote',expected_shipping_quote_revision:0,bali_fare_idr:5,expected_total_idr:225000})).status).toBe(400);
    expect(holds()).toBe(0);
    const accepted = await quote(42556);
    expect(accepted, JSON.stringify(accepted.body)).toMatchObject({status:200});
    const first = row('SELECT order_payment_deadline FROM invoices').order_payment_deadline;
    expect(Date.parse(first)-Date.now()).toBeGreaterThan(23 * 3600000);
    expect((await quote(42556)).body.idempotent).toBe(true);
    expect((await quote(44000)).status).toBe(409);
    expect(holds()).toBe(1);
    expect(row('SELECT order_payment_deadline FROM invoices').order_payment_deadline).toBe(first);
    db.sqlite.exec("UPDATE exchange_rates SET rate_to_usd=20000 WHERE currency='IDR'");
    const replay = await req('inquiries',fixture());
    expect(replay.body).toMatchObject({idempotent:true,invoice_id:id,bali:{state:'quoted',rate:16010,fare_idr:42556,total_idr:267556}});
    const buyer = (await tracking()).body;
    expect(buyer.order.bali).toEqual(replay.body.bali);
    expect(buyer.payment.pay_url).toContain('amount=267556');
    expect(buyer.payment.pay_url).toContain('currency=IDR');
    expect(buyer.payment.pay_url).not.toContain('USD');
    expect((await req('invoices',undefined,true)).body[0].bali).toEqual(replay.body.bali);
    expect((await pay({amount_usd:14})).status).toBe(400);
    expect((await pay({amount_idr:267555})).status).toBe(400);
    const payment = {amount_idr:267556,request_id:'example-transfer-0001'};
    const paid = await pay(payment);
    expect(paid, JSON.stringify(paid.body)).toMatchObject({status:201,body:{payment_status:'paid'}});
    expect(stock()).toBe(950);
    expect((await pay(payment)).body.idempotent).toBe(true);
    expect((await pay({...payment,request_id:'another-key'})).status).toBe(409);
    expect(row('SELECT count(*) AS n,currency,amount_original FROM invoice_payments')).toMatchObject({n:1,currency:'IDR',amount_original:267556});
    expect((await tracking()).body.order.bali).toMatchObject({state:'paid',paid_idr:267556});
    expect(stock()).toBe(950);
  });

  it('shows Sales the selected GoSend area and private pin, charging only the shop’s accepted fare', async () => {
    const { request, req, change, tracking, row } = await shop();
    const area = 'Canggu, Bali, Indonesia';
    const pin = 'https://maps.example.test/private-pin';
    const order = { customer_location: area, delivery_address: pin };
    const { id, saved, quote, update } = await request({
      ...order, shipping_destination: pin, estimate_idr: 80000, bali_fare_idr: 1, shipping_cost_usd: 45,
    });
    expect(saved.bali).toMatchObject({ state: 'requested', fare_idr: null, total_idr: null, paid_idr: 0 });
    expect((await req('invoices', undefined, true)).body).toMatchObject([{
      id, shipping_destination: area, delivery_address: pin, bali_fare_idr: null, shipping_cost_usd: 0,
    }]);
    expect((await update({ bali_action: 'unavailable', expected_shipping_quote_revision: 0 })).status).toBe(200);
    const waiting = (await tracking()).body;
    expect(waiting.order).toMatchObject({ shipping_destination: area, bali: { state: 'unavailable' } });
    expect(waiting.payment).toBeNull();
    expect((await change('retry', 1)).status).toBe(200);
    expect(row('SELECT shipping_destination, delivery_address FROM invoices')).toEqual({
      shipping_destination: area, delivery_address: pin,
    });
    expect((await quote(42556, 2)).status).toBe(200);
    const accepted = (await tracking()).body;
    expect(accepted.order).toMatchObject({ shipping_destination: area, bali: { fare_idr: 42556, total_idr: 267556 } });
    expect(accepted.payment.pay_url).toContain('amount=267556');
    const replay = await req('inquiries', fixture(order));
    expect(replay.body).toMatchObject({ idempotent: true, invoice_id: id, bali: accepted.order.bali });
    const changed = await req('inquiries', fixture({ ...order, customer_location: 'Sanur, Bali, Indonesia' }));
    expect(changed.status).toBe(409);
    expect(row('SELECT count(*) AS n FROM invoices').n).toBe(1);
    expect(row('SELECT shipping_destination, delivery_address, shipping_cost_usd FROM invoices')).toEqual({
      shipping_destination: area, delivery_address: pin, shipping_cost_usd: 2.66,
    });
    expect(JSON.stringify([saved, waiting, accepted, replay.body, changed.body])).not.toContain(pin);
  });

  it('never promotes free text from a GoSend location into the visible destination', async () => {
    const { request, tracking } = await shop();
    await request({ customer_location: 'Canggu, Bali, Indonesia, ' + address });
    const buyer = (await tracking()).body;
    expect(buyer.order.shipping_destination).toBe('GoSend from Ubud, Bali');
    expect(JSON.stringify(buyer)).not.toContain(address);
  });

  it('keeps new Ubud pickup requests unpaid even when the shop takes immediate legacy pickups', async () => {
    const { request, holds, tracking, row } = await shop({ SHOP_PICKUP_ACCOUNT_ID: 'shop' });
    const { saved, quote } = await request({ bali_method: 'pickup', delivery_address: undefined });
    expect(saved.bali).toMatchObject({ method: 'pickup', state: 'requested', total_idr: null });
    expect((await tracking()).body.payment).toBeNull();
    expect(holds()).toBe(0);
    expect(row('SELECT status,fulfillment_method FROM invoices')).toEqual({ status: 'Draft', fulfillment_method: 'bali_pickup' });
    expect((await quote(1)).status).toBe(400);
    expect((await quote(0)).status).toBe(200);
    expect(holds()).toBe(1);
    expect((await tracking()).body.order.bali).toMatchObject({ method: 'pickup', fare_idr: 0, total_idr: 225000 });
  });

  it('takes exact pickup cash once without a published bank, then requires a separate handoff', async () => {
    const { db, req, request, holds, stock, tracking, row } = await shop();
    db.sqlite.exec("UPDATE payment_methods SET is_published=0 WHERE id='bank'");
    const { id, pay, quote } = await request({ bali_method: 'pickup', delivery_address: undefined });
    const cash = { amount_idr: 225000, method_label: 'Cash at pickup', revision: 1, request_id: 'pickup-cash-test' };
    const collect = () => req('rpc/ship-invoice', { invoice_id: id }, true);
    expect((await pay(cash)).status).toBe(409);
    expect((await quote(0)).status).toBe(200);
    expect((await tracking()).body.payment).toMatchObject({ pay_url: null, has_methods: false });
    expect((await collect()).status).toBe(409);
    expect((await pay({ ...cash, amount_idr: 224999 })).status).toBe(400);
    expect(holds()).toBe(1);
    expect(stock()).toBe(1000);
    expect((await pay(cash)).status).toBe(201);
    expect((await pay(cash)).body.idempotent).toBe(true);
    expect((await pay({ ...cash, method_label: 'Bank transfer' })).status).toBe(409);
    expect((await pay({ ...cash, request_id: 'another-cash-key' })).status).toBe(409);
    expect(row('SELECT count(*) AS n, method_label, amount_original, currency, status FROM invoice_payments')).toEqual({
      n: 1, method_label: 'Cash at pickup', amount_original: 225000, currency: 'IDR', status: 'confirmed',
    });
    expect((await tracking()).body.order).toMatchObject({ status: 'Pending', payment_status: 'paid' });
    expect(holds()).toBe(0);
    expect(stock()).toBe(950);
    expect((await collect()).status).toBe(200);
    expect((await tracking()).body.order).toMatchObject({ status: 'Filled', bali: { paid_idr: 225000 } });
    expect(stock()).toBe(950);
  });

  it('keeps the same pickup total tied to its own hold after reopening', async () => {
    const { request, db, row, holds, stock } = await shop();
    const { update, quote, pay } = await request({ bali_method: 'pickup', delivery_address: undefined });
    expect((await quote(0)).status).toBe(200);
    const first = { amount_idr: 225000, method_label: 'Cash at pickup', revision: 1, request_id: 'first-pickup' };
    db.sqlite.exec("UPDATE invoices SET order_payment_deadline='2020-01-01T00:00:00Z'; UPDATE stock_holds SET expires_at='2020-01-01T00:00:00Z'");
    expect((await pay(first)).status).toBe(409);
    expect((await update({ bali_action: 'pickup', expected_shipping_quote_revision: 1 })).status).toBe(200);
    expect((await quote(0, 2)).status).toBe(200);
    expect((await pay(first)).status).toBe(409);
    expect((await pay({ ...first, revision: undefined })).status).toBe(409);
    expect(row('SELECT count(*) AS n FROM invoice_payments').n).toBe(0);
    expect(holds()).toBe(1);
    expect(stock()).toBe(1000);
    const latest = { ...first, revision: 3, request_id: 'latest-pickup' };
    expect((await pay(latest)).status).toBe(201);
    expect((await pay(latest)).body.idempotent).toBe(true);
    expect(stock()).toBe(950);
  });

  it('forbids recording cash for GoSend or reporting cash through a customer payment link', async () => {
    for (const method of ['gosend', 'pickup']) {
      const { request, tracking, req, row } = await shop();
      const { quote, pay } = await request(method === 'pickup' ? { bali_method: method, delivery_address: undefined } : {});
      expect((await quote(0)).status).toBe(200);
      const url = new URL((await tracking()).body.payment.pay_url);
      const report = { token: url.searchParams.get('t'), amount: 225000, currency: 'IDR', revision: 1, method: 'Cash at pickup' };
      expect((await req('public/people/sample-shop/pay-access/paid', report)).status).toBe(400);
      if (method === 'gosend') expect((await pay({ amount_idr: 225000, method_label: 'Cash at pickup' })).status).toBe(400);
      expect(row('SELECT count(*) AS n FROM invoice_payments').n).toBe(0);
    }
  });

  it('keeps unavailable and pickup free of courier charges and prevents stale edits',async()=>{
    const {request,change,tracking,holds,row}=await shop();
    const {update,quote}=await request({ customer_location: 'Amed, Bali, Indonesia' });
    expect((await tracking()).body.order.shipping_destination).toBe('Amed, Bali, Indonesia');
    expect((await update({bali_action:'unavailable',expected_shipping_quote_revision:0})).status).toBe(200);
    expect((await tracking()).body.order.bali).toMatchObject({state:'unavailable',total_idr:null});
    expect((await change('retry',1)).status).toBe(200);
    expect((await change('pickup',1)).status).toBe(409);
    expect((await change('pickup',2)).status).toBe(200);
    expect(row('SELECT shipping_destination, delivery_address FROM invoices')).toEqual({
      shipping_destination: 'Pickup in Ubud, Bali', delivery_address: null,
    });
    expect((await quote(40000,3)).status).toBe(400);
    expect(holds()).toBe(0);
    expect((await quote(0,3)).status).toBe(200);
    expect((await change('pickup',3)).status).toBe(409);
    expect((await tracking()).body.order.bali).toMatchObject({method:'pickup',state:'quoted',total_idr:225000,fare_idr:0});
  });

  it('serves only the shop’s IDR method on the private link and keeps a report distinct from a receipt', async () => {
    const {req, request, tracking, row, stock} = await shop();
    const {id, quote, pay, path} = await request();
    expect((await quote(45678)).status).toBe(200);
    const url = new URL((await tracking()).body.payment.pay_url);
    const link = 'public/people/sample-shop/pay-access';
    const key = url.searchParams.get('t');
    const page = await req(link + '?with=payment&amount=1&currency=USD&account=foreign&t=' + key);
    expect(page).toMatchObject({status:200,body:{
      access:'open', invoice:{bali:{total_idr:270678}},
      payment:{context:{currency:'IDR',amount:'270678'},payment_methods:[{label:'Bank IDR'}],available_accounts:[]},
    }});
    expect(JSON.stringify(page.body)).not.toContain('Foreign test');
    expect((await req(link+'?with=payment')).body.payment).toBeUndefined();
    expect((await req(path+'/mark-paid',{request_id:'dollar-bypass'},true)).status).toBe(409);
    const report = {token:key,amount:270678,currency:'IDR',revision:1};
    expect((await req(link+'/paid',{...report,amount:270677})).status).toBe(400);
    expect((await req(link+'/paid',{...report,revision:0})).status).toBe(409);
    const claim = await req(link+'/paid',report);
    expect(claim.status).toBe(201);
    expect((await req(link+'/paid',report)).body.claims_pending).toBe(1);
    expect((await req('rpc/cancel-invoice',{invoice_id:id},true)).status).toBe(409);
    expect((await req('rpc/ship-invoice',{invoice_id:id},true)).status).toBe(409);
    expect((await pay({amount_idr:270678})).status).toBe(409);
    expect(row('SELECT count(*) AS n FROM invoice_payments').n).toBe(1);
    expect(stock()).toBe(1000);
    const payment = 'invoice-payments/' + claim.body.claim_id;
    expect((await req(payment+'/confirm',{},true)).status).toBe(200);
    expect((await req(payment+'/confirm',{},true)).status).toBe(200);
    expect((await req(payment+'/reject',{},true)).status).toBe(409);
    expect(stock()).toBe(950);
    const ship = () => req('rpc/ship-invoice',{invoice_id:id,tracking_number:'GS-UBUD-TEST'},true);
    expect((await ship()).status).toBe(200);
    expect((await ship()).body.idempotent).toBe(true);
    expect((await req('rpc/cancel-invoice',{invoice_id:id},true)).status).toBe(409);
    expect((await tracking()).body.order).toMatchObject({status:'Filled',tracking_number:'GS-UBUD-TEST',bali:{state:'paid',paid_idr:270678}});
    expect(JSON.stringify((await req(link+'?with=payment&t='+key)).body)).not.toContain('Test only');
    expect(stock()).toBe(950);
  });

  it('keeps the private rupiah total in a signed-in buyer’s order list, payment report and receipt', async () => {
    const { request, db, req } = await shop();
    const { id, quote } = await request();
    const buyer = seedIdentity(db, { userId: 'buyer', accountId: 'library', role: 'owner' });
    const auth = await signedToken('test', { sub: buyer.userId, email: buyer.email, active_account_id: buyer.accountId, role: 'owner' });
    const visit = async (path: string, data?: object) => {
      const response = await worker.fetch(new Request('https://app.test/api/' + path, {
        method: data ? 'POST' : 'GET', body: data && JSON.stringify(data),
        headers: { Authorization: 'Bearer ' + auth, 'X-Teajia-Account': buyer.accountId, 'Content-Type': 'application/json' },
      }), { DB: db, JWT_SECRET: 'test' } as never, {} as never);
      return { status: response.status, body: await response.json() as any };
    };
    const detail = 'me/orders/' + id;
    expect((await visit(detail)).status).toBe(404);
    expect((await visit('inquiries/' + token + '/claim', {})).status).toBe(200);
    expect((await visit(detail)).body).toMatchObject({ bali: { state: 'requested' }, payment: null });
    expect((await quote(42556)).status).toBe(200);
    const quoted = { id, currency: 'IDR', bali: { state: 'quoted', total_idr: 267556 }, payment: { pay_url: expect.any(String) } };
    expect((await visit('me/orders')).body.orders).toMatchObject([quoted]);
    const accepted = (await visit(detail)).body;
    expect(accepted).toMatchObject(quoted);
    expect(new URL(accepted.payment.pay_url).searchParams.get('currency')).toBe('IDR');
    expect((await visit(detail + '/payment-claim', { amount: 267556, currency: 'USD' })).status).toBe(400);
    expect((await visit(detail + '/payment-claim', { amount: 267556, currency: 'IDR' })).status).toBe(409);
    const report = await visit(detail + '/payment-claim', {
      amount: 267556, currency: 'IDR', revision: accepted.bali.revision, request_id: 'buyer-report',
    });
    expect(report).toMatchObject({ status: 201, body: { claims_pending: 1 } });
    expect((await visit(detail)).body.bali.paid_idr).toBe(0);
    expect((await req('invoice-payments/' + report.body.claim_id + '/confirm', {}, true)).status).toBe(200);
    expect((await visit(detail)).body.bali).toMatchObject({ state: 'paid', paid_idr: 267556 });
  });

  it('declines empty or malformed transfer and refund details without recording money', async () => {
    const { req, request, row } = await shop();
    const { path, quote } = await request();
    expect((await quote(50000)).status).toBe(200);
    for (const invalid of [null, 1, []]) {
      expect((await req(path + '/payments', invalid, true, 'POST')).status).toBe(400);
      expect((await req(path + '/refunds', invalid, true, 'POST')).status).toBe(400);
    }
    expect(row('SELECT count(*) AS n FROM invoice_payments').n).toBe(0);
    expect(row('SELECT count(*) AS n FROM invoice_refunds').n).toBe(0);
  });

  it('restores stock on cancellation and records a full IDR refund only once at the original price', async () => {
    const {req, request, tracking, db, stock, row} = await shop();
    const {id, path, quote, pay} = await request();
    expect((await quote(100000)).status).toBe(200);
    expect((await pay({amount_idr:325000})).status).toBe(201);
    expect(stock()).toBe(950);
    const refund = (data: object) => req(path+'/refunds',data,true);
    const returned = {amount_idr:325000,request_id:'refund-0001'};
    expect((await refund(returned)).status).toBe(409);
    const cancel = () => req('rpc/cancel-invoice',{invoice_id:id},true);
    expect((await cancel()).body.refund_required).toBe(true);
    expect((await cancel()).body.idempotent).toBe(true);
    expect(stock()).toBe(1000);
    db.sqlite.exec("UPDATE exchange_rates SET rate_to_usd=12555 WHERE currency='IDR'");
    const due = (await tracking()).body.order;
    expect(due).toMatchObject({status:'Void',bali:{state:'cancelled',paid_idr:325000}});
    expect(due.refund_required).toBeTruthy();
    for (const bad of [{amount_idr:324999},{amount_usd:due.refund_due_usd},{amount_idr:325000,amount_usd:1}]) {
      expect((await refund({...bad,request_id:returned.request_id})).status).toBe(400);
    }
    expect((await refund(returned)).status).toBe(201);
    expect((await refund(returned)).body.idempotent).toBe(true);
    expect((await refund({...returned,request_id:'another-request'})).status).toBe(409);
    expect((await tracking()).body.order.refund_required).toBeFalsy();
    expect(row('SELECT count(*) AS n,amount_usd FROM invoice_refunds')).toEqual({n:1,amount_usd:due.refund_due_usd});
    expect(stock()).toBe(1000);
  });

  it('requires a verified local account, blocks foreign details and keeps free delivery distinct from a missing quote', async () => {
    const {request, tracking, db} = await shop();
    const {quote} = await request();
    db.sqlite.exec("UPDATE payment_methods SET label='Bank IDR / USD' WHERE id='bank'");
    expect((await quote(0)).status).toBe(200);
    const unconfigured = (await tracking()).body;
    expect(unconfigured.payment).toMatchObject({has_methods:false,pay_url:null});
    expect(unconfigured.order.bali).toMatchObject({state:'quoted',fare_idr:0,total_idr:225000});
    db.sqlite.exec("UPDATE payment_methods SET label='Bank rupiah' WHERE id='bank'");
    expect((await tracking()).body.payment.pay_url).toContain('currency=IDR');
    db.sqlite.exec("UPDATE payment_methods SET is_published=0 WHERE id='bank'");
    expect((await tracking()).body.payment.pay_url).toBeNull();
  });

  it('retires payment links and refuses late transfers, then allows an explicit new review', async () => {
    const {request, tracking, db, row, holds, req} = await shop();
    const {quote, update, pay} = await request();
    await quote(40000);
    const url = new URL((await tracking()).body.payment.pay_url);
    db.sqlite.exec("UPDATE invoices SET order_payment_deadline='2020-01-01T00:00:00Z'; UPDATE stock_holds SET expires_at='2020-01-01T00:00:00Z'");
    const expired = (await tracking()).body;
    expect(expired.order.bali.state).toBe('expired');
    expect(expired.payment.pay_url).toBeNull();
    expect((await req('public/people/sample-shop/pay-access?with=payment&t='+url.searchParams.get('t'))).status).toBe(409);
    expect((await pay({amount_idr:265000})).status).toBe(409);
    expect((await quote(45000,1)).status).toBe(409);
    expect((await update({bali_action:'retry',expected_shipping_quote_revision:1})).status).toBe(200);
    expect((await quote(50000,2)).status).toBe(200);
    expect((await pay({amount_idr:265000})).status).toBe(400);
    expect(holds()).toBe(1);
    expect(row('SELECT bali_fare_idr FROM invoices').bali_fare_idr).toBe(50000);
  });

  it('rejects invalid delivery details, unpriced stock, foreign carts and missing rates', async () => {
    const {db, req, row} = await shop();
    for (const extra of [
      {delivery_address:''}, {bali_method:'bike'}, {currency:'USD'}, {pickup:true},
      {bali_method:'pickup', pickup:false, delivery_address:''},
      {store_slug:'somewhere-else'}, {items:[{...fixture().items[0],storeSlug:'other'}]},
      {items:[{...fixture().items[0],id:'not-sold-here'}]},
    ]) {
      const response = await req('inquiries', fixture(extra));
      expect(response.status,JSON.stringify(extra)).toBeGreaterThanOrEqual(400);
    }
    db.sqlite.exec("DELETE FROM exchange_rates WHERE currency='IDR'");
    const result = await req('inquiries',fixture());
    expect(result.status).toBeGreaterThanOrEqual(400);
    expect(row('SELECT count(*) AS n FROM invoices').n).toBe(0);
  });

  it('does not lose rupiah above the ordinary USD input ceiling',async()=>{
    const {request, row} = await shop();
    const {quote, pay} = await request({items:[{...fixture().items[0],quantityGrams:500,packGrams:50,packs:10}]});
    const result = await quote(40000);
    expect(result.status).toBe(200);
    const total = row('SELECT bali_subtotal_idr+bali_fare_idr AS total FROM invoices').total;
    expect(total).toBeGreaterThan(1000000);
    expect((await pay({amount_idr:total})).status).toBe(201);
    expect(row('SELECT amount_original FROM invoice_payments').amount_original).toBe(total);
  });

  it('keeps unavailability and zero-fare acceptance on the private email, with no export or PayPal notice', async () => {
    const sent: {to:string; subject:string; html:string}[] = [];
    vi.stubGlobal('fetch',vi.fn(async (url: string, init: RequestInit) => {
      if (String(url) !== 'https://api.resend.com/emails') throw new Error('Unexpected provider');
      sent.push(JSON.parse(String(init.body)));
      return Response.json({id:'sample-notice'});
    }));
    const {request, change, row, db} = await shop({
      APP_URL:'https://www.teajia.com', KEY_ENCRYPTION_SECRET:'test-only', SENDER_EMAIL:'seller@example.test',
      RESEND_API_KEY:'fake', SHIPPING_PAYMENT_NOTIFICATIONS_ENABLED:'true', SHIPPING_PAYMENT_NOTIFICATIONS_ACCOUNT_ID:'shop',
    });
    const {quote, update} = await request();
    const notices = () => sent.filter(mail => mail.to === 'buyer@example.test' && /unavailable|ready to confirm/.test(mail.subject));
    expect(notices()).toHaveLength(0);
    expect((await update({bali_action:'unavailable',expected_shipping_quote_revision:0})).status).toBe(200);
    expect(notices()).toHaveLength(1);
    expect(notices()[0].html).toContain('free pickup in Ubud');
    expect((await change('pickup',1)).status).toBe(200);
    expect((await quote(0,2)).status).toBe(200);
    expect((await quote(0,2)).body.idempotent).toBe(true);
    expect(notices()).toHaveLength(2);
    expect(notices()[1].html).toContain('Pickup in Ubud is free.');
    expect(notices()[1].html).toContain('pay in cash when you collect');
    expect(notices()[1].html).toContain('Total Rp225.000');
    for (const {html} of notices()) {
      expect(html).toContain('https://www.teajia.com/order/'+token);
      expect(html).not.toMatch(/PayPal|USD|Foreign test|Example lane|Test only/);
    }
    expect(row('SELECT count(*) AS n FROM shipping_payment_notifications').n).toBe(0);
    expect(JSON.stringify(db.sqlite.prepare('SELECT * FROM order_shipping_notification_targets').get())).not.toContain(token);
  });

  it('shares only the accepted IDR quote, with the quoted amount and no private address or banking details',async()=>{
    const sent: any[]=[];
    vi.stubGlobal('fetch',vi.fn(async (_url: string, init: RequestInit) => {
      sent.push(JSON.parse(String(init.body)));
      return Response.json({id:'sample-notice'});
    }));
    const {request, req, row, tracking} = await shop({
      APP_URL:'https://www.teajia.com', KEY_ENCRYPTION_SECRET:'test-only', SENDER_EMAIL:'seller@example.test',
      RESEND_API_KEY:'fake', SHIPPING_PAYMENT_NOTIFICATIONS_ENABLED:'true', SHIPPING_PAYMENT_NOTIFICATIONS_ACCOUNT_ID:'shop',
    });
    const {quote,path} = await request();
    expect((await req(path+'/pay-link',{},true)).status).toBe(409);
    expect((await quote(40789)).status).toBe(200);
    const quotes = sent.filter(mail => mail.to === 'buyer@example.test' && /ready to confirm/.test(mail.subject));
    expect(quotes).toHaveLength(1);
    expect(quotes[0].html).toContain('GoSend from Ubud costs Rp40.789');
    expect(quotes[0].html).toContain('Total Rp265.789');
    expect(quotes[0].html).not.toMatch(/PayPal|USD|Foreign test|Example lane|Test only/);
    expect(row('SELECT count(*) AS n FROM shipping_payment_notifications').n).toBe(0);
    const shared = await req(path+'/pay-link',{},true);
    expect(shared.status).toBe(200);
    expect(shared.body.pay_url).toBe((await tracking()).body.payment.pay_url);
    expect(shared.body.pay_url).toContain('currency=IDR');
    expect(shared.body.pay_url).toContain('amount=265789');
  });

  it('refuses to promise stock that sold before the quote and leaves no partial hold', async () => {
    const {request, tracking, db, holds} = await shop();
    const {quote} = await request();
    db.sqlite.exec("UPDATE products SET stock_grams=0 WHERE id='tea'");
    expect((await quote(40000)).status).toBe(409);
    expect((await tracking()).body.payment).toBeNull();
    expect(holds()).toBe(0);
  });
});
