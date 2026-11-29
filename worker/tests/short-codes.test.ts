import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SqliteD1, seedIdentity } from './helpers/sqliteD1';
import { curateIntakeTools } from '../src/mcpTools/curateIntake';
import { readVendorStructuredProfile } from '../src/curateVendorProfile';

/*
 * Adrian (2026-11-27): every vendor has a code like V1 and every tea or sample
 * a number within its vendor, so he can say "V1T12" instead of typing names.
 * The database hands the numbers out (migration 0155) whichever door adds the
 * tea, and never hands the same number out twice.
 */

const ACCOUNT = 'acc-codes';
type R = Record<string, any>;
const auth = { accountId: ACCOUNT, userId: 'adrian', userEmail: 'adrian@test.dev', tokenId: 'tok', creatorTier: 'account_owner' } as any;

function setup(through?: string) {
  const db = new SqliteD1('migrations', through);
  seedIdentity(db, { userId: 'adrian', accountId: ACCOUNT, role: 'owner' });
  const run = (sql: string, ...values: unknown[]) => db.sqlite.prepare(sql).run(...values);
  return { db, run, get: (sql: string, ...values: unknown[]) => db.sqlite.prepare(sql).get(...values) as R };
}

describe('short codes', () => {
  it('numbers vendors and their teas as they arrive, without reusing tea numbers', () => {
    const { db, run, get } = setup();
    run(`INSERT INTO customers(id,name,account_id,tags) VALUES ('huang','Huang Wei',?,'["vendor"]')`, ACCOUNT);
    run(`INSERT INTO customers(id,name,account_id,tags) VALUES ('lin','Lin',?,'["vendor"]')`, ACCOUNT);
    run(`INSERT INTO customers(id,name,account_id,tags) VALUES ('guest','A guest',?,'[]')`, ACCOUNT);
    expect(get('SELECT code FROM curate_vendor_short_codes WHERE vendor_id = ?', 'huang').code).toBe('V1');
    expect(get('SELECT code FROM curate_vendor_short_codes WHERE vendor_id = ?', 'lin').code).toBe('V2');
    expect(get('SELECT code FROM curate_vendor_short_codes WHERE vendor_id = ?', 'guest')).toBeUndefined();

    for (const id of ['a', 'b', 'c']) run(`INSERT INTO tea_compass_entries(id,user_id,account_id,name,vendor_id) VALUES (?,?,?,?, 'huang')`, id, 'adrian', ACCOUNT, `Tea ${id}`);
    run(`INSERT INTO tea_compass_entries(id,user_id,account_id,name,linked_customer_id) VALUES ('s','adrian',?,'Sample','lin')`, ACCOUNT);
    const number = (id: string) => get('SELECT vendor_tea_number AS n FROM tea_compass_entries WHERE id = ?', id)?.n;
    expect(['a', 'b', 'c', 's'].map(number)).toEqual([1, 2, 3, 1]);

    run(`DELETE FROM tea_compass_entries WHERE id = 'c'`);
    run(`INSERT INTO tea_compass_entries(id,user_id,account_id,name,vendor_id) VALUES ('d','adrian',?,'Tea d','huang')`, ACCOUNT);
    expect(number('d')).toBe(4);
    // An edit keeps the number; a move to another vendor takes that vendor's next.
    run(`UPDATE tea_compass_entries SET notes = 'tasted' WHERE id = 'a'`);
    expect(number('a')).toBe(1);
    run(`UPDATE tea_compass_entries SET vendor_id = 'lin' WHERE id = 'b'`);
    expect(number('b')).toBe(2);
    // A contact tagged vendor later gets the next V code.
    run(`UPDATE customers SET tags = '["vendor"]' WHERE id = 'guest'`);
    expect(get('SELECT code FROM curate_vendor_short_codes WHERE vendor_id = ?', 'guest').code).toBe('V3');
    db.close();
  });

  it('lets the agent find a tea or vendor by its code, typed codes included', async () => {
    const { db, run } = setup();
    run(`INSERT INTO customers(id,name,account_id,tags) VALUES ('huang','Huang Wei',?,'["vendor"]')`, ACCOUNT);
    run(`INSERT INTO customers(id,name,account_id,tags) VALUES ('lin','Lin',?,'["vendor"]')`, ACCOUNT);
    run(`INSERT INTO curate_vendor_profiles(vendor_id,account_id,vendor_code) VALUES ('lin',?,'LN2')`, ACCOUNT);
    for (const [id, vendor] of [['a', 'huang'], ['b', 'huang'], ['c', 'lin']]) run(`INSERT INTO tea_compass_entries(id,user_id,account_id,name,vendor_id) VALUES (?,?,?,?,?)`, id, 'adrian', ACCOUNT, `Tea ${id}`, vendor);
    const find = (query: string) => curateIntakeTools.handlers.curate_find({ DB: db } as any, auth, { query }) as Promise<R>;

    const one = await find('v1t2');
    expect(one.teas.map((t: R) => [t.id, t.code])).toEqual([['b', 'V1T2']]);
    expect((await find('V1')).teas.map((t: R) => t.id).sort()).toEqual(['a', 'b']);
    expect((await find('V1')).vendors.map((v: R) => [v.id, v.code])).toEqual([['huang', 'V1']]);
    // A code typed on the vendor page is shown, and the V code still works.
    expect((await find('LN2T1')).teas.map((t: R) => [t.id, t.code])).toEqual([['c', 'LN2T1']]);
    expect((await find('V2T1')).teas.map((t: R) => t.id)).toEqual(['c']);
    // Ordinary searches are untouched.
    expect((await find('Tea a')).teas.map((t: R) => t.id)).toEqual(['a']);
    db.close();
  });

  it('gives a new vendor the lowest free number, never one still held or typed by hand', () => {
    // Adrian (2026-11-29): "make sure there's no holes earlier in the list".
    const { db, run, get } = setup();
    const code = (id: string) => get('SELECT code FROM curate_vendor_short_codes WHERE vendor_id = ?', id)?.code;
    for (const id of ['a', 'b', 'c', 'd']) run(`INSERT INTO customers(id,name,account_id,tags) VALUES (?,?,?,'["vendor"]')`, id, id, ACCOUNT);
    expect(['a', 'b', 'c', 'd'].map(code)).toEqual(['V1', 'V2', 'V3', 'V4']);
    // V2 freed: the next vendor fills it.
    run(`DELETE FROM curate_vendor_short_codes WHERE vendor_id = 'b'`);
    run(`INSERT INTO customers(id,name,account_id,tags) VALUES ('e','e',?,'["vendor"]')`, ACCOUNT);
    expect(code('e')).toBe('V2');
    // An archived vendor keeps its number, so nobody else gets it.
    run(`UPDATE customers SET archived_at = datetime('now') WHERE id = 'c'`);
    run(`INSERT INTO customers(id,name,account_id,tags) VALUES ('f','f',?,'["vendor"]')`, ACCOUNT);
    expect(code('f')).toBe('V5');
    // A V code typed on a vendor page is held too, and letter codes do not count.
    run(`INSERT INTO customers(id,name,account_id,tags) VALUES ('g','g',?,'[]')`, ACCOUNT);
    run(`INSERT INTO curate_vendor_profiles(vendor_id,account_id,vendor_code) VALUES ('g',?,' v6 ')`, ACCOUNT);
    run(`INSERT INTO curate_vendor_profiles(vendor_id,account_id,vendor_code) VALUES ('d',?,'LKY')`, ACCOUNT);
    run(`INSERT INTO customers(id,name,account_id,tags) VALUES ('h','h',?,'[]')`, ACCOUNT);
    run(`INSERT INTO tea_compass_entries(id,user_id,account_id,name,vendor_id) VALUES ('t','adrian',?,'Tea','h')`, ACCOUNT);
    expect(code('h')).toBe('V7');
    // Another account counts on its own.
    run(`INSERT INTO customers(id,name,account_id,tags) VALUES ('x','x','acc-other','["vendor"]')`);
    expect(code('x')).toBe('V1');
    db.close();
  });

  it('0165 gives Huang Wei V1 and HangJia V27, once, in that shop only', () => {
    // Adrian (2026-11-29) chose "Huang Wei keeps V1, HangJia V27".
    const { db, run, get } = setup('0164');
    const shop = 'acc_teajia_bali', huang = '0e3a7a3e-7218-4231-b05e-8c31f01bc7b9', hang = '1556fb16-9e08-4345-aa5c-3f614b9841f2';
    run(`INSERT INTO curate_vendor_short_codes(vendor_id,account_id,code) VALUES (?,?,'V1'),(?,?,'V27'),('other',?,'V5')`, hang, shop, huang, shop, shop);
    run(`INSERT INTO curate_vendor_profiles(vendor_id,account_id,vendor_code) VALUES (?,?,'V1')`, huang, shop);
    const sql = readFileSync(new URL('../migrations/0165_huang_wei_keeps_v1.sql', import.meta.url), 'utf8');
    const state = () => ({
      huang: get('SELECT code FROM curate_vendor_short_codes WHERE vendor_id = ?', huang).code,
      hang: get('SELECT code FROM curate_vendor_short_codes WHERE vendor_id = ?', hang).code,
      typed: get('SELECT vendor_code FROM curate_vendor_profiles WHERE vendor_id = ?', huang).vendor_code,
      other: get(`SELECT code FROM curate_vendor_short_codes WHERE vendor_id = 'other'`).code,
    });
    db.sqlite.exec(sql);
    expect(state()).toEqual({ huang: 'V1', hang: 'V27', typed: null, other: 'V5' });
    db.sqlite.exec(sql);
    expect(state()).toEqual({ huang: 'V1', hang: 'V27', typed: null, other: 'V5' });
    db.close();
  });

  it('a merged vendor gives its number back, and an undone merge takes the lowest free one', () => {
    // Adrian (2026-11-29): "make sure that we are not skipping around numbers".
    const { db, run, get } = setup();
    const code = (id: string) => get('SELECT code FROM curate_vendor_short_codes WHERE vendor_id = ?', id)?.code;
    for (const id of ['a', 'b', 'c']) run(`INSERT INTO customers(id,name,account_id,tags) VALUES (?,?,?,'["vendor"]')`, id, id, ACCOUNT);
    run(`UPDATE customers SET merged_into_id = 'a', archived_at = datetime('now') WHERE id = 'b'`);
    expect(code('b')).toBeUndefined();
    run(`INSERT INTO customers(id,name,account_id,tags) VALUES ('d','d',?,'["vendor"]')`, ACCOUNT);
    expect(code('d')).toBe('V2');
    // Archived alone keeps its number.
    run(`UPDATE customers SET archived_at = datetime('now') WHERE id = 'c'`);
    expect(code('c')).toBe('V3');
    run(`UPDATE customers SET merged_into_id = NULL, archived_at = NULL WHERE id = 'b'`);
    expect(code('b')).toBe('V4');
    db.close();
  });

  it('numbers objects apart from teas, as V1O1, and finds them by that code', async () => {
    const { db, run, get } = setup();
    run(`INSERT INTO customers(id,name,account_id,tags) VALUES ('tb','Taobao',?,'["vendor"]')`, ACCOUNT);
    const add = (id: string, category: string) => run(`INSERT INTO tea_compass_entries(id,user_id,account_id,name,vendor_id,category) VALUES (?,?,?,?, 'tb', ?)`, id, 'adrian', ACCOUNT, `Piece ${id}`, category);
    add('t1', 'tea'); add('o1', 'teaware'); add('t2', 'tea'); add('o2', 'teaware');
    const number = (id: string) => get('SELECT vendor_tea_number AS n FROM tea_compass_entries WHERE id = ?', id)?.n;
    expect(['t1', 't2', 'o1', 'o2'].map(number)).toEqual([1, 2, 1, 2]);
    // A tea marked as an object takes the next object number, and back again the next tea number.
    run(`UPDATE tea_compass_entries SET category = 'teaware' WHERE id = 't2'`);
    expect(number('t2')).toBe(3);
    run(`UPDATE tea_compass_entries SET category = 'tea' WHERE id = 't2'`);
    expect(number('t2')).toBe(3);
    run(`UPDATE tea_compass_entries SET name = 'renamed' WHERE id = 'o1'`);
    expect(number('o1')).toBe(1);

    const find = (query: string) => curateIntakeTools.handlers.curate_find({ DB: db } as any, auth, { query }) as Promise<R>;
    const object = await find('V1O2');
    expect(object.teas.map((t: R) => [t.id, t.code])).toEqual([['o2', 'V1O2']]);
    const tea = await find('V1T1');
    expect(tea.teas.map((t: R) => [t.id, t.code])).toEqual([['t1', 'V1T1']]);
    db.close();
  });

  it('0167 gives objects already numbered as teas their own numbers, once', () => {
    const { db, run, get } = setup();
    run(`INSERT INTO customers(id,name,account_id,tags) VALUES ('tb','Taobao',?,'["vendor"]')`, ACCOUNT);
    run(`INSERT INTO tea_compass_entries(id,user_id,account_id,name,vendor_id,category,created_at) VALUES ('o1','adrian',?,'Pot','tb','teaware','2026-01-01')`, ACCOUNT);
    run(`INSERT INTO tea_compass_entries(id,user_id,account_id,name,vendor_id,category,created_at) VALUES ('o2','adrian',?,'Cup','tb','teaware','2026-02-01')`, ACCOUNT);
    // As before 0167: objects held tea numbers and there was no object counter.
    run(`UPDATE tea_compass_entries SET vendor_tea_number = 7 WHERE id = 'o1'`);
    run(`UPDATE tea_compass_entries SET vendor_tea_number = 9 WHERE id = 'o2'`);
    run(`DELETE FROM curate_code_counters WHERE scope LIKE 'object:%'`);
    const sql = readFileSync(new URL('../migrations/0167_objects_numbered_apart.sql', import.meta.url), 'utf8');
    const number = (id: string) => get('SELECT vendor_tea_number AS n FROM tea_compass_entries WHERE id = ?', id)?.n;
    db.sqlite.exec(sql);
    expect([number('o1'), number('o2')]).toEqual([1, 2]);
    run(`UPDATE tea_compass_entries SET vendor_tea_number = 2 WHERE id = 'o1'`);
    db.sqlite.exec(sql);
    expect([number('o1'), number('o2')]).toEqual([2, 2]);
    run(`INSERT INTO tea_compass_entries(id,user_id,account_id,name,vendor_id,category) VALUES ('o3','adrian',?,'Tray','tb','teaware')`, ACCOUNT);
    expect(number('o3')).toBe(3);
    db.close();
  });
  it('0168 removes only stale automatic reservations from existing records', () => {
    const { db, run } = setup('0167');
    for (const [id, account] of [['active', ACCOUNT], ['archived', ACCOUNT], ['departed', ACCOUNT], ['other', 'acc-other']]) {
      run(`INSERT INTO customers(id,name,account_id,tags) VALUES (?,?,?,'["vendor"]')`, id, id, account);
    }
    run("UPDATE customers SET archived_at=datetime('now') WHERE id='archived'");
    run(`INSERT INTO curate_vendor_profiles(vendor_id,account_id,vendor_code,story) VALUES ('departed',?,'V9','Keep this')`, ACCOUNT);
    run("DELETE FROM customers WHERE id='departed'");
    const codes = () => db.sqlite.prepare('SELECT vendor_id, code FROM curate_vendor_short_codes ORDER BY vendor_id').all();
    const profiles = () => db.sqlite.prepare('SELECT * FROM curate_vendor_profiles').all();
    for (const [id, category] of [['tea', 'tea'], ['pot', 'teaware'], ['cup', 'teaware']]) {
      run(`INSERT INTO tea_compass_entries(id,user_id,account_id,name,vendor_id,category) VALUES (?,?,?,?, 'active', ?)`, id, 'adrian', ACCOUNT, id, category);
    }
    const numbers = () => db.sqlite.prepare('SELECT id, category, vendor_tea_number FROM tea_compass_entries ORDER BY id').all();
    const counters = () => db.sqlite.prepare('SELECT * FROM curate_code_counters ORDER BY account_id, scope').all();
    const before = { profiles: profiles(), rows: numbers(), counters: counters() };
    expect(before.rows).toEqual([
      { id: 'cup', category: 'teaware', vendor_tea_number: 2 },
      { id: 'pot', category: 'teaware', vendor_tea_number: 1 },
      { id: 'tea', category: 'tea', vendor_tea_number: 1 },
    ]);
    expect(codes()).toEqual([
      { vendor_id: 'active', code: 'V1' }, { vendor_id: 'archived', code: 'V2' },
      { vendor_id: 'departed', code: 'V3' }, { vendor_id: 'other', code: 'V1' },
    ]);
    db.sqlite.exec(readFileSync(new URL('../migrations/0168_release_inactive_vendor_numbers.sql', import.meta.url), 'utf8'));
    expect(codes()).toEqual([
      { vendor_id: 'active', code: 'V1' }, { vendor_id: 'archived', code: 'V2' }, { vendor_id: 'other', code: 'V1' },
    ]);
    expect({ profiles: profiles(), rows: numbers(), counters: counters() }).toEqual(before);
    db.close();
  });

  it('releases the number on hard delete and never reallocates it to a stale tea link', () => {
    const { db, run, get } = setup();
    const code = (id: string) => get('SELECT code FROM curate_vendor_short_codes WHERE vendor_id = ?', id)?.code;
    run(`INSERT INTO customers(id,name,account_id,tags) VALUES ('old','Old',?,'["vendor"]')`, ACCOUNT);
    run("DELETE FROM customers WHERE id = 'old' AND account_id = ?", ACCOUNT);
    expect(code('old')).toBeUndefined();
    run(`INSERT INTO tea_compass_entries(id,user_id,account_id,name,vendor_id) VALUES ('stale','adrian',?,'Stale tea','old')`, ACCOUNT);
    expect(code('old')).toBeUndefined();
    run(`INSERT INTO tea_compass_entries(id,user_id,account_id,name,vendor_id,category) VALUES ('stale-pot','adrian',?,'Stale pot','old','teaware')`, ACCOUNT);
    expect(code('old')).toBeUndefined();
    expect(get("SELECT vendor_tea_number AS n FROM tea_compass_entries WHERE id='stale-pot'").n).toBe(1);
    run(`INSERT INTO customers(id,name,account_id,tags) VALUES ('new','New',?,'["vendor"]')`, ACCOUNT);
    expect(code('new')).toBe('V1');
    db.close();
  });

  it('keeps an inactive alias in its profile and only presents it when the number is available', async () => {
    const { db, run, get } = setup();
    const code = (id: string) => get('SELECT code FROM curate_vendor_short_codes WHERE vendor_id = ?', id)?.code;
    const find = (query: string) => curateIntakeTools.handlers.curate_find({ DB: db } as any, auth, { query }) as Promise<R>;
    for (const id of ['a', 'b']) run(`INSERT INTO customers(id,name,account_id,tags) VALUES (?,?,?,'["vendor"]')`, id, id, ACCOUNT);
    run(`INSERT INTO curate_vendor_profiles(vendor_id,account_id,vendor_code) VALUES ('b',?,'v2')`, ACCOUNT);
    run(`INSERT INTO tea_compass_entries(id,user_id,account_id,name,vendor_id) VALUES ('before','adrian',?,'Original tea','b')`, ACCOUNT);
    run("UPDATE customers SET merged_into_id='a' WHERE id='b'");
    run(`UPDATE customers SET tags='["vendor","test"]' WHERE id='b'`);
    run(`INSERT INTO tea_compass_entries(id,user_id,account_id,name,vendor_id) VALUES ('later','adrian',?,'New tea','b')`, ACCOUNT);
    run(`INSERT INTO tea_compass_entries(id,user_id,account_id,name,vendor_id) VALUES ('moved','adrian',?,'Moved tea','a')`, ACCOUNT);
    run(`UPDATE tea_compass_entries SET linked_customer_id='b' WHERE id='moved'`);
    expect(code('b')).toBeUndefined();
    run(`INSERT INTO customers(id,name,account_id,tags) VALUES ('c','New supplier',?,'["vendor"]')`, ACCOUNT);
    run(`INSERT INTO tea_compass_entries(id,user_id,account_id,name,vendor_id) VALUES ('next','adrian',?,'Assigned tea','c')`, ACCOUNT);
    expect(code('c')).toBe('V2');
    expect((await find('V2')).teas.map((tea: R) => tea.id)).toEqual(['next']);
    run("UPDATE customers SET merged_into_id=NULL WHERE id='b'");
    expect(code('b')).toBe('V3');
    expect(await readVendorStructuredProfile(db as never, { accountId: ACCOUNT }, 'b')).toMatchObject({
      vendor_code: 'v2', effective_vendor_code: null, short_code: 'V3',
    });
    expect((await find('V2')).teas.map((tea: R) => tea.id)).toEqual(['next']);
    expect((await find('V3')).teas.map((tea: R) => tea.id).sort()).toEqual(['before', 'later', 'moved']);
    db.close();
  });

});
