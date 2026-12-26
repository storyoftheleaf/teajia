import { restoreLegacyShipping } from './helpers/legacyShipping';
import {afterEach,describe,expect,it,vi} from 'vitest';
import worker from '../src/index';
import {SqliteD1,seedIdentity,signedToken} from './helpers/sqliteD1';
const secret='paypal-test-only';const dbs:SqliteD1[]=[];
afterEach(()=>{vi.unstubAllGlobals();for(const db of dbs.splice(0))db.close();});
async function fixture(shippingLater=false){
 const db=new SqliteD1('migrations');dbs.push(db);seedIdentity(db,{userId:'owner',accountId:'shop',accountSlug:'teajia-bali',bundles:['sell']});seedIdentity(db,{userId:'other',accountId:'foreign',bundles:['sell']});
 db.exec(`UPDATE accounts SET owner_user_id='owner',default_shipping_rate_per_kg=0,default_shipping_rate_currency='USD' WHERE id='shop';INSERT INTO exchange_rates(currency,rate_to_usd) VALUES('USD',1);INSERT INTO products(id,account_id,type,product_name,form,cost_amount,cost_currency,quantity_purchased,stock_grams,is_public,shown_in_shop,status,stock_known_at) VALUES('tea','shop','Red','Sandbox tea','Loose',20,'USD',300,1000,1,1,'Active',datetime('now'));`);
 const env={DB:db,JWT_SECRET:secret,PAYPAL_LIVE_WEBHOOK_ID:'WEBHOOKID',APP_URL:'https://teajia.com',PAYPAL_LIVE_ENABLED:'true',PAYPAL_LIVE_ACCOUNT_ID:'shop',PAYPAL_LIVE_CLIENT_ID:'test-client',PAYPAL_LIVE_CLIENT_SECRET:'test-secret',PAYPAL_LIVE_MERCHANT_ID:'TESTMERCHANT',INQUIRY_LIMITER:{limit:async()=>({success:true})}};
 const auth=await signedToken(secret,{sub:'owner',email:'owner@example.test',active_account_id:'shop',role:'owner'});
 const request=(path:string,body?:object,admin=false,method=body?'POST':'GET')=>worker.fetch(new Request('https://api.teajia.com'+path,{method,headers:{'Content-Type':'application/json',...(admin?{Authorization:'Bearer '+auth,'X-Teajia-Account':'shop'}:{})},body:body&&JSON.stringify(body)}),env as any,{} as any);
 const token='sandboxprivateordertoken'+crypto.randomUUID().replaceAll('-','');
 const created=await request('/api/inquiries',{source:'website',store_slug:'teajia-bali',tracking_token:token,ref_number:'TEST-'+crypto.randomUUID().slice(0,8),customer_name:'Sandbox buyer',customer_contact:'test@example.test',customer_location:'Austin, TX 78701, United States',delivery_address:'123 Test St',delivery_city:'Austin',delivery_state:'TX',delivery_country:'US',us_shipping_postcode:'78701',delivery_method:'international',currency:'USD',total_estimate_usd:14,items:[{id:'tea',name:'Sandbox tea',category:'tea',storeSlug:'teajia-bali',quantityGrams:50,packGrams:25,packs:2,pricePerGram:.28,totalPrice:14}]});expect(created.status).toBe(201);const createdBody=await created.json() as any;const id=createdBody.invoice_id;const creation=await(await request('/api/inquiries/'+token)).json() as any;const initial=db.sqlite.prepare('SELECT status,order_payment_deadline FROM invoices WHERE id=?').get(id)!;db.sqlite.prepare("UPDATE invoices SET delivery_address=? WHERE id=?").run('123 Test St\nAustin, TX 78701\nUnited States',id);
 expect((await request('/api/orders/'+token+'/paypal',{invoice_id:id})).status).toBe(409);
 expect(db.sqlite.prepare('SELECT count(*) AS n FROM stock_holds WHERE invoice_id=?').get(id)!.n).toBe(0);
 expect((await request('/api/invoices/'+id,{shipping_cost_usd:shippingLater?0:4,status:'Pending'},true,'PUT')).status).toBe(200);
 if(shippingLater)restoreLegacyShipping(db,id);
 let attempt='';let captured=false;let receiptStatus='COMPLETED';let capturedAmount=shippingLater?'14.00':'18.00';let captureCalls=0;let orderCount=0;let providerAmount=capturedAmount;let currentOrder='TESTORDER123456789';
 const order=()=>({id:currentOrder,status:captured?'COMPLETED':'APPROVED',purchase_units:[{custom_id:attempt,payee:{merchant_id:'TESTMERCHANT'},amount:{currency_code:'USD',value:providerAmount},...(captured?{payments:{captures:[{id:orderCount>1?'TESTCAPTURE2234567':'TESTCAPTURE1234567',status:receiptStatus,amount:{currency_code:'USD',value:capturedAmount}}]}}:{})}]});
 const provider=vi.fn(async(url:any,options?:RequestInit)=>{const path=new URL(String(url));expect(path.origin).toBe('https://api-m.paypal.com');if(path.pathname.endsWith('/token'))return Response.json({access_token:'test-access'});if(path.pathname==='/v2/checkout/orders'){const payload=JSON.parse(String(options?.body));attempt=payload.purchase_units[0].custom_id;if(shippingLater&&orderCount===0)expect(payload.purchase_units[0].description).toContain('Shipping is quoted and charged separately later.');expect(payload.purchase_units[0].amount.value).toBe(shippingLater?(orderCount===0?'14.00':'4.00'):'18.00');providerAmount=payload.purchase_units[0].amount.value;capturedAmount=providerAmount;captured=false;orderCount++;currentOrder=orderCount>1?'TESTORDER223456789':'TESTORDER123456789';return Response.json({id:currentOrder,links:[{rel:'payer-action',href:'https://www.paypal.com/checkoutnow?token='+currentOrder}]});}if(path.pathname.endsWith('/capture')){captureCalls++;captured=true;}return Response.json(order());});vi.stubGlobal('fetch',provider);
 const path='/api/orders/'+token+'/paypal';
 const create=()=>request(path,{invoice_id:id,amount:0.01});const capture=(orderId='TESTORDER123456789')=>request(path+'/capture',{invoice_id:id,order_id:orderId});
 return{db,env,request,id,token,path,create,capture,provider,initial,creation,createdBody,captureCalls:()=>captureCalls,setReceipt:(status:string,amount='18.00')=>{receiptStatus=status;capturedAmount=amount;}};
}
describe('production PayPal to the real invoice ledger',()=>{
 it('waits for acceptance even with live PayPal, known stock and no bank details',async()=>{
  const f=await fixture();
  expect(f.initial).toEqual({status:'Draft',order_payment_deadline:null});
  expect(f.createdBody).not.toHaveProperty('checkout_payment_deadline');
  expect(f.createdBody.shipping_quote_requested).toBe(true);
  expect(f.creation).toMatchObject({payment:null,order:{quote_before_payment:true}});
  expect(f.db.sqlite.prepare('SELECT COUNT(*) AS n FROM payment_methods').get()!.n).toBe(0);
  expect(await(await f.request(f.path)).json()).toMatchObject({enabled:true,outstanding_usd:18});
 });
 it('pays tea first and later shipping through separate PayPal captures without a second stock deduction',async()=>{
  const f=await fixture(true);expect(await(await f.request(f.path)).json()).toMatchObject({enabled:true,outstanding_usd:14});await f.create();
  expect(await(await f.capture()).json()).toMatchObject({state:'completed',paid_usd:14,outstanding_usd:0});
  expect((await f.request('/api/rpc/ship-invoice',{invoice_id:f.id},true)).status).toBe(409);
  expect((await f.request('/api/invoices/'+f.id,{shipping_cost_usd:4},true,'PUT')).status).toBe(200);
  expect(await(await f.request(f.path)).json()).toMatchObject({enabled:true,outstanding_usd:4});
  expect(await(await f.create()).json()).toMatchObject({order_id:'TESTORDER223456789'});
  for(let i=0;i<2;i++)expect(await(await f.capture('TESTORDER223456789')).json()).toMatchObject({state:'completed',paid_usd:18,outstanding_usd:0});
  expect(f.captureCalls()).toBe(2);expect(f.db.sqlite.prepare('SELECT COUNT(*) AS n FROM invoice_payments').get()!.n).toBe(2);
  expect(f.db.sqlite.prepare('SELECT COUNT(*) AS n FROM stock_ledger WHERE source_invoice_id=?').get(f.id)!.n).toBe(1);
  expect(f.db.sqlite.prepare("SELECT stock_grams FROM products WHERE id='tea'").get()!.stock_grams).toBe(950);
 });

 it('automatically confirms a verified capture and deducts test stock once, including repeat return',async()=>{
  const f=await fixture();expect(await (await f.request(f.path)).json()).toMatchObject({enabled:true,outstanding_usd:18});expect((await f.create()).status).toBe(201);
  for(let i=0;i<2;i++){const r=await f.capture();expect(r.status).toBe(200);expect(await r.json()).toMatchObject({state:'completed',payment_status:'paid',paid_usd:18,outstanding_usd:0});}
  expect(f.captureCalls()).toBe(1);expect(f.db.sqlite.prepare('SELECT COUNT(*) AS n FROM invoice_payments WHERE invoice_id=? AND status=\'confirmed\'').get(f.id)!.n).toBe(1);
  expect(f.db.sqlite.prepare("SELECT stock_grams FROM products WHERE id='tea'").get()!.stock_grams).toBe(950);
  expect(f.db.sqlite.prepare('SELECT COUNT(*) AS n FROM stock_ledger WHERE source_invoice_id=?').get(f.id)!.n).toBe(1);
  const view=await (await f.request('/api/inquiries/'+f.token)).json() as any;expect(view.payment).toMatchObject({paid_usd:18,outstanding_usd:0});expect(JSON.stringify(view)).not.toContain('test-secret');
 });
 it.each(['quote','expired','cancelled'])('refuses capture after %s without moving money',async change=>{
  const f=await fixture();await f.create();
  if(change==='quote')expect((await f.request('/api/invoices/'+f.id,{shipping_cost_usd:8},true,'PUT')).status).toBe(200);
  if(change==='expired')f.db.exec(`UPDATE stock_holds SET expires_at='2000-01-01';UPDATE invoices SET order_payment_deadline='2000-01-01' WHERE id='${f.id}'`);
  if(change==='cancelled')f.db.exec(`UPDATE invoices SET status='Void' WHERE id='${f.id}'`);
  expect((await f.capture()).status).toBe(409);expect(f.captureCalls()).toBe(0);expect(f.db.sqlite.prepare('SELECT COUNT(*) AS n FROM invoice_payments').get()!.n).toBe(0);
 });
 it('leaves pending provider money unpaid, then reconciles a completed receipt on retry',async()=>{
  const f=await fixture();await f.create();f.setReceipt('PENDING');expect(await (await f.capture()).json()).toMatchObject({state:'pending'});expect(f.db.sqlite.prepare('SELECT COUNT(*) AS n FROM invoice_payments').get()!.n).toBe(0);
  f.setReceipt('COMPLETED');expect(await (await f.capture()).json()).toMatchObject({state:'completed',payment_status:'paid'});expect(f.captureCalls()).toBe(1);
 });
 it('reconciles an already completed provider receipt after the local hold expires',async()=>{
  const f=await fixture();await f.create();f.setReceipt('PENDING');expect(await (await f.capture()).json()).toMatchObject({state:'pending'});
  f.db.exec(`UPDATE stock_holds SET expires_at='2000-01-01';UPDATE invoices SET order_payment_deadline='2000-01-01' WHERE id='${f.id}'`);
  f.setReceipt('COMPLETED');expect(await (await f.request(f.path+'?invoice='+f.id+'&order_id=TESTORDER123456789')).json()).toMatchObject({enabled:true});
  expect(await (await f.capture()).json()).toMatchObject({state:'completed',payment_status:'paid'});expect(f.captureCalls()).toBe(1);
 });
 it('asks for a refund when PayPal clears a slow payment after the order was cancelled',async()=>{
  const f=await fixture();await f.create();f.setReceipt('PENDING');expect(await (await f.capture()).json()).toMatchObject({state:'pending'});
  expect(await (await f.request('/api/rpc/cancel-invoice',{invoice_id:f.id},true)).json()).toMatchObject({success:true,refund_required:false});
  f.setReceipt('COMPLETED');
  for(let i=0;i<2;i++){const late=await f.capture();expect(late.status).toBe(200);expect(await late.json()).toMatchObject({state:'completed',order_cancelled:true,refund_due_usd:18,refund_required:true});}
  expect(f.db.sqlite.prepare('SELECT status,refund_required FROM invoices WHERE id=?').get(f.id)).toMatchObject({status:'Void',refund_required:1});
  expect(f.db.sqlite.prepare("SELECT COUNT(*) AS n FROM activity_logs WHERE action='PAYPAL_PAID_AFTER_CANCELLATION'").get()!.n).toBe(1);
  expect(f.db.sqlite.prepare("SELECT stock_grams FROM products WHERE id='tea'").get()!.stock_grams).toBe(1000);
  const listed=async()=>((await (await f.request('/api/invoices',undefined,true)).json()) as any[]).find(row=>row.id===f.id);
  expect(await listed()).toMatchObject({refund_due_usd:18});
  const refund=(amount_usd:number,request_id:string)=>f.request('/api/invoices/'+f.id+'/refunds',{amount_usd,request_id},true);
  expect(await (await refund(8,'made-up-part-refund')).json()).toMatchObject({refunded_usd:8,refund_due_usd:10,refund_required:true});
  expect((await refund(11,'made-up-too-much')).status).toBe(409);
  expect(await (await refund(10,'made-up-last-refund')).json()).toMatchObject({refund_due_usd:0,refund_required:false});
  // PayPal repeats its notices. A finished refund must not be asked for again.
  expect(await (await f.capture()).json()).toMatchObject({refund_due_usd:0,refund_required:false});
  expect(f.db.sqlite.prepare('SELECT refund_required FROM invoices WHERE id=?').get(f.id)!.refund_required).toBe(0);
  expect(await listed()).toMatchObject({refund_due_usd:0,refunded_usd:18});
 });
 it('does not settle a wrong captured amount',async()=>{
  const f=await fixture();await f.create();f.setReceipt('COMPLETED','0.01');expect((await f.capture()).status).toBe(409);expect(f.db.sqlite.prepare('SELECT COUNT(*) AS n FROM invoice_payments').get()!.n).toBe(0);
 });
 it('rejects foreign selection and unknown order without provider calls',async()=>{
  const f=await fixture();expect((await f.request(f.path,{invoice_id:'foreign-invoice'})).status).toBe(404);expect((await f.capture()).status).toBe(404);expect(f.provider).not.toHaveBeenCalled();
 });
 it('stays disabled unless the recovery webhook is configured',async()=>{
  const f=await fixture();delete (f.env as any).PAYPAL_LIVE_WEBHOOK_ID;
  expect(await(await f.request(f.path)).json()).toEqual({enabled:false});expect(f.provider).not.toHaveBeenCalled();
 });
 it('captures and reconciles through verified webhook without a browser return',async()=>{
  const f=await fixture(true);await f.create();
  const original=f.provider.getMockImplementation()!;
  f.provider.mockImplementation(async(url:any,options?:RequestInit)=>String(url).endsWith('/verify-webhook-signature')?Response.json({verification_status:'SUCCESS'}):original(url,options));
  const event={id:'WH-EVENT',event_type:'CHECKOUT.ORDER.APPROVED',resource:{id:'TESTORDER123456789'}};
  const webhook=()=>worker.fetch(new Request('https://api.teajia.com/api/paypal/webhook',{method:'POST',headers:{'Content-Type':'application/json','paypal-auth-algo':'SHA256withRSA','paypal-cert-url':'https://api.paypal.com/cert','paypal-transmission-id':'TEST','paypal-transmission-sig':'TEST','paypal-transmission-time':new Date().toISOString()},body:JSON.stringify(event)}),f.env as any,{} as any);
  for(let i=0;i<2;i++)expect((await webhook()).status).toBe(200);
  expect(f.captureCalls()).toBe(1);expect(f.db.sqlite.prepare('SELECT COUNT(*) AS n FROM invoice_payments').get()!.n).toBe(1);
  expect(f.db.sqlite.prepare("SELECT method_label FROM invoice_payments").get()!.method_label).toBe('PayPal');
  expect(f.db.sqlite.prepare("SELECT stock_grams FROM products WHERE id='tea'").get()!.stock_grams).toBe(950);
 });
 it('never calls capture for an unverified webhook',async()=>{
  const f=await fixture(true);await f.create();f.provider.mockResolvedValue(Response.json({verification_status:'FAILURE'}));
  const response=await f.request('/api/paypal/webhook',{event_type:'CHECKOUT.ORDER.APPROVED',resource:{id:'TESTORDER123456789'}});
  expect(response.status).toBe(400);expect(f.captureCalls()).toBe(0);expect(f.db.sqlite.prepare('SELECT COUNT(*) AS n FROM invoice_payments').get()!.n).toBe(0);
 });
});
