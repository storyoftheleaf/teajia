import {afterEach,describe,expect,it} from 'vitest';
import worker from '../src/index';
import {SqliteD1,seedIdentity,signedToken} from './helpers/sqliteD1';
const secret='customer-order-detail';const databases:SqliteD1[]=[];
afterEach(()=>databases.splice(0).forEach(db=>db.close()));
function seed(){const db=new SqliteD1();databases.push(db);seedIdentity(db,{userId:'buyer',accountId:'buyer-home'});seedIdentity(db,{userId:'seller',accountId:'shop'});seedIdentity(db,{userId:'other',accountId:'other-home'});
 db.sqlite.exec(`UPDATE accounts SET whatsapp_number='+62800',contact_email='orders@store.test' WHERE id='shop';
 INSERT INTO customers(id,account_id,name,user_id,email) VALUES('buyer-customer','shop','Buyer','buyer','buyer@test.dev'),('other-customer','shop','Other','other','other@test.dev');
 INSERT INTO products(id,account_id,type,product_name,cost_amount,cost_currency,quantity_purchased,stock_grams) VALUES('tea','shop','Oolong','Oolong',4,'USD',100,100);
 INSERT INTO invoices(id,account_id,invoice_number,customer_id,status,display_currency,shipping_cost_usd,fulfilled_at) VALUES('owned','shop','S-1','buyer-customer','Filled','USD',3,'2026-07-03T04:05:06Z'),('draft','shop','S-2','buyer-customer','Draft','USD',0,NULL),('void','shop','S-3','buyer-customer','Void','USD',0,NULL),('unowned','shop','S-4','other-customer','Filled','USD',0,NULL);
 INSERT INTO invoice_line_items(id,account_id,invoice_id,product_id,quantity,price_at_sale,quantity_unit) VALUES('line-1','shop','owned','tea',2,4,'g');
 INSERT INTO invoice_line_items(id,account_id,invoice_id,custom_name,quantity,price_at_sale,quantity_unit) VALUES('line-2','shop','owned','Tea tin',1,5,'unit');`);return db;}
async function get(db:SqliteD1,id?:string,user='buyer'){const token=await signedToken(secret,{sub:user,email:`${user}@test.dev`,name:user,active_account_id:user==='buyer'?'buyer-home':'other-home'});return worker.fetch(new Request(`https://app.test/api/me/orders${id?`/${id}`:''}`,{headers:{Authorization:`Bearer ${token}`}}),{DB:db,JWT_SECRET:secret} as never,{} as never);}
describe('customer order history across stores',()=>{
 it('keeps the receipt readable but only offers an available tea from its selling shop', async () => {
   const db = seed();
   db.sqlite.exec(`
     UPDATE accounts SET slug='original-shop', public_enabled=1, status='active' WHERE id='shop';
     UPDATE products SET is_public=1, shown_in_shop=1, status='Active' WHERE id='tea';
   `);
   async function readReceipt(available: boolean) {
     const response = await get(db, 'owned');
     expect(response.status).toBe(200);
     expect(await response.json()).toMatchObject({
       shop_slug: 'original-shop',
       items: [{ name: 'Oolong', available }, { name: 'Tea tin', available: false }],
     });
   }
   await readReceipt(true);
   db.sqlite.exec("UPDATE products SET stock_grams=0 WHERE id='tea'");
   await readReceipt(false);
   db.sqlite.exec("UPDATE products SET stock_grams=100, shown_in_shop=0 WHERE id='tea'");
   await readReceipt(false);
   db.sqlite.exec("UPDATE products SET shown_in_shop=1 WHERE id='tea'; UPDATE accounts SET public_enabled=0 WHERE id='shop'");
   await readReceipt(false);
 });
 it('returns only owned lines, actual selling-store contacts and agreed units without seller membership',async()=>{const db=seed();const r=await get(db,'owned');expect(r.status).toBe(200);const detail=await r.json() as any;expect(detail).toMatchObject({id:'owned',account_id:'shop',subtotal_amount_usd:13,shipping_amount_usd:3,total_amount_usd:16,contact:{whatsapp:'+62800',email:'orders@store.test'}});expect(detail.items.map((line:any)=>[line.name,line.quantity,line.quantity_unit,line.line_total_usd])).toEqual([['Oolong',2,'g',8],['Tea tin',1,'unit',5]]);const list=await (await get(db)).json() as any;expect(list.orders.map((row:any)=>row.id).sort()).toEqual(['draft','owned','void']);});
 it('calls a tea by the name the invoice and the shop show',async()=>{const db=seed();db.sqlite.exec("UPDATE products SET given_name='Quiet Cliff' WHERE id='tea'");const detail=await(await get(db,'owned')).json() as any;expect(detail.items.map((line:any)=>line.name)).toEqual(['Quiet Cliff','Tea tin']);});
 it.each(['draft','void'])('keeps the linked %s visible',async id=>{expect((await get(seed(),id)).status).toBe(200);});
 it('does not disclose another buyer order or lines',async()=>{const db=seed();expect((await get(db,'unowned')).status).toBe(404);expect((await get(db,'owned','other')).status).toBe(404);});
 it('scopes line totals to the selling account even when a foreign row names the same invoice',async()=>{const db=seed();db.sqlite.exec("INSERT INTO invoice_line_items(id,account_id,invoice_id,custom_name,quantity,price_at_sale) VALUES('foreign-line','other-home','owned','Foreign',1,100)");const list=await (await get(db)).json() as any;expect(list.orders.find((row:any)=>row.id==='owned').total_amount_usd).toBe(16);const detail=await(await get(db,'owned')).json() as any;expect(detail.total_amount_usd).toBe(16);expect(detail.items).toHaveLength(2);});
 it('keeps legacy phone matching inside a proven account membership',async()=>{const db=seed();db.sqlite.exec("UPDATE users SET phone='+1 (23)' WHERE id='buyer';INSERT INTO invoices(id,account_id,invoice_number,customer_whatsapp,status) VALUES('legacy-home','buyer-home','L-1','123','Pending'),('legacy-other','shop','L-2','123','Pending')");const list=await (await get(db)).json() as any;expect(list.orders.map((row:any)=>row.id)).toContain('legacy-home');expect(list.orders.map((row:any)=>row.id)).not.toContain('legacy-other');expect((await get(db,'legacy-other')).status).toBe(404);});
 it('requires an authenticated customer session',async()=>{const db=seed();const response=await worker.fetch(new Request('https://app.test/api/me/orders'),{DB:db,JWT_SECRET:secret} as never,{} as never);expect(response.status).toBe(401);});
});
