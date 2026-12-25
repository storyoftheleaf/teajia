import { describe, expect, it } from 'vitest';
import { SqliteD1, seedIdentity } from './helpers/sqliteD1';
import { teaPathTools } from '../src/mcpTools/teaPathTool';

// One read for where a tea stands from intake to buyable (Adrian, 2026-12-15).
const auth = { accountId: 'a', userId: 'owner', userEmail: 'owner@test.dev', tokenId: 't', creatorTier: 'account_owner' } as any;
const call = (db: SqliteD1, tea: string, who = auth) => teaPathTools.handlers.tea_path({ DB: db } as any, who, { tea }) as Promise<any>;

function setup() {
  const db = new SqliteD1('migrations');
  seedIdentity(db, { accountId: 'a', userId: 'owner', role: 'owner' });
  db.sqlite.prepare("INSERT INTO customers(id,account_id,name,type,tags,city) VALUES ('v','a','Hazel Wen','vendor','[\"vendor\"]','Guangzhou')").run();
  db.sqlite.prepare(`INSERT INTO tea_compass_entries(id,account_id,user_id,name,chinese_name,type,vendor_id,vendor_name,decision,status,shop_name)
    VALUES ('tea','a','owner','Chen Nian Mu Shu Dancong','陳年母樹單丛','Oolong','v','Hazel Wen','selected','in_stock','Jilong Kan Mother Tree Dancong')`).run();
  return db;
}

describe('tea_path', () => {
  it('finds a tea by its code and walks it to its next step with the tool and the screen', async () => {
    const db = setup();
    const code = (db.sqlite.prepare("SELECT code FROM curate_vendor_short_codes WHERE vendor_id='v'").get() as any)?.code;
    const number = (db.sqlite.prepare("SELECT vendor_tea_number n FROM tea_compass_entries WHERE id='tea'").get() as any)?.n;
    const result = await call(db, `${code}T${number}`);
    expect(result.tea).toMatchObject({ curate_tea_id: 'tea', code: `${code}T${number}`, name: 'Chen Nian Mu Shu Dancong', given_name: 'Jilong Kan Mother Tree Dancong', chinese_name: '陳年母樹單丛', vendor: { id: 'v', code, name: 'Hazel Wen' } });
    expect(result.stock).toBeNull();
    expect(result.next).toMatchObject({ step: 'taste', stop: 2, stop_name: 'Taste and pick' });
    expect(result.stops[0]).toMatchObject({ stop: 1, name: 'Bring it in', done: true });
    expect(result.next.open).toContain('/admin/stock?view=samples&panel=curate%3Atea');
  });

  it('follows the tea into Stock: amount, cost, price, photo and the shop', async () => {
    const db = setup();
    db.sqlite.prepare(`INSERT INTO products(id,account_id,type,product_name,given_name,chinese_name,status,is_public,shown_in_shop,stock_grams,cost_amount,cost_currency,quantity_purchased,fixed_retail_price_usd,description,source_compass_entry_id,vendor_id)
      VALUES ('p','a','Oolong','Chen Nian Mu Shu Dancong','Jilong Kan Mother Tree Dancong','陳年母樹單丛','Draft',0,0,240,450,'Yuan',250,0.82,'Words.','tea','v')`).run();
    db.sqlite.exec(`UPDATE tea_compass_entries SET tasting='{"score":8,"notes":"orchid"}', draft_product_id='p' WHERE id='tea'`);
    const result = await call(db, 'Jilong');
    expect(result.tea.product_id).toBe('p');
    expect(result.stock).toMatchObject({ amount: 240, unit: 'g', shop_price_per_gram_usd: 0.82, price_is_his_own: true, on_the_shop: false });
    expect(result.steps.find((s: any) => s.step === 'priced')).toMatchObject({ done: true });
    // Told through the schema before the photo and the shop (Adrian, 2026-12-16).
    expect(result.next).toMatchObject({ step: 'entry', tools: ['/tea-wisdom'] });
    expect(result.next.open).toBe('https://www.teajia.com/admin/stock?panel=p');
  });

  it('starts from a Stock tea with no Library card and asks whose tea it is', async () => {
    const db = setup();
    db.sqlite.prepare(`INSERT INTO products(id,account_id,type,product_name,status,is_public,shown_in_shop,stock_grams)
      VALUES ('solo','a','Shou','Old Brick','Active',1,1,100)`).run();
    const result = await call(db, 'solo');
    expect(result.tea).toMatchObject({ product_id: 'solo', curate_tea_id: null, vendor: null });
    expect(result.steps.map((s: any) => s.step)).not.toContain('taste');
    expect(result.stops[1]).toMatchObject({ name: 'Taste and pick', skipped: true });
    expect(result.stops[0]).toMatchObject({ done: false });
    expect(result.before_anything[0]).toMatch(/Whose tea/);
  });

  it('ends a private tea at its cost', async () => {
    const db = setup();
    db.sqlite.prepare(`INSERT INTO products(id,account_id,type,product_name,status,stock_grams,cost_amount,cost_currency,quantity_purchased,inventory_purpose,is_personal)
      VALUES ('mine','a','Shou','Cabinet Brick','Active',100,10,'Yuan',100,'personal',1)`).run();
    const result = await call(db, 'mine');
    expect(result.steps.map((s: any) => s.step)).not.toContain('writeup');
    expect(result.next.said).toMatch(/private tea/);
  });

  it('answers a reader without Curate management with nothing', async () => {
    const db = setup();
    seedIdentity(db, { accountId: 'a', userId: 'viewer', role: 'viewer' });
    expect(await call(db, 'tea', { ...auth, userId: 'viewer' })).toEqual({ error: 'curate_management_required' });
  });
});

describe('the vendor picked on a Curate tea reaches its Stock record (0186)', () => {
  it('fills an empty vendor, follows a change, and leaves a vendor set by hand', async () => {
    const db = setup();
    db.sqlite.prepare("INSERT INTO customers(id,account_id,name,type,tags) VALUES ('w','a','Lao Cheng','vendor','[\"vendor\"]'),('x','a','Someone else','vendor','[\"vendor\"]')").run();
    db.sqlite.prepare(`INSERT INTO products(id,account_id,type,product_name,status,source_compass_entry_id) VALUES ('p','a','Oolong','Tea','Draft','tea')`).run();
    db.sqlite.exec("UPDATE tea_compass_entries SET vendor_id = 'v' WHERE id = 'tea'");
    db.sqlite.exec("UPDATE tea_compass_entries SET vendor_id = NULL WHERE id = 'tea'");
    db.sqlite.exec("UPDATE products SET vendor_id = NULL WHERE id = 'p'");
    db.sqlite.exec("UPDATE tea_compass_entries SET vendor_id = 'v' WHERE id = 'tea'");
    expect(db.sqlite.prepare("SELECT vendor_id, vendor FROM products WHERE id='p'").get()).toMatchObject({ vendor_id: 'v', vendor: 'Hazel Wen' });
    db.sqlite.exec("UPDATE tea_compass_entries SET vendor_id = 'w' WHERE id = 'tea'");
    expect(db.sqlite.prepare("SELECT vendor_id FROM products WHERE id='p'").get()).toMatchObject({ vendor_id: 'w' });
    db.sqlite.exec("UPDATE products SET vendor_id = 'x' WHERE id = 'p'");
    db.sqlite.exec("UPDATE tea_compass_entries SET vendor_id = 'v' WHERE id = 'tea'");
    expect(db.sqlite.prepare("SELECT vendor_id FROM products WHERE id='p'").get()).toMatchObject({ vendor_id: 'x' });
  });
});
