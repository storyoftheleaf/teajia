import { afterEach, describe, expect, it } from 'vitest';
import { SqliteD1 } from './helpers/sqliteD1';

// The plant and the place are picked on the Curate tea (0180) and follow it to
// its shop record (0181), so the tea page can say them (Adrian, 2026-12-15).
const databases: SqliteD1[] = [];
afterEach(() => { while (databases.length) databases.pop()!.close(); });

describe.each(['schema', 'migrations'] as const)('a Curate tea\'s plant and place reach its shop record (%s)', source => {
  it('copies every change, with who says so, to the product made from it, and to nothing else', () => {
    const db = new SqliteD1(source === 'schema' ? true : 'migrations');
    databases.push(db);
    const sql = db.sqlite;
    sql.prepare(`INSERT INTO tea_compass_entries (id, account_id, name, category) VALUES ('tea-1', 'acct', 'Mother Tree Dancong', 'tea')`).run();
    sql.prepare(`INSERT INTO products (id, account_id, type, product_name, source_compass_entry_id) VALUES ('p-1', 'acct', 'Oolong', 'Mother Tree Dancong', 'tea-1')`).run();
    sql.prepare(`INSERT INTO products (id, account_id, type, product_name) VALUES ('p-2', 'acct', 'Oolong', 'Another tea')`).run();
    sql.prepare(`UPDATE tea_compass_entries SET plant_kind = 'mother_tree', plant_kind_source = 'seller', plant_age_years = 300, plant_age_source = 'seller', place_mountain = 'phoenix-mountain', place_mountain_source = 'checked' WHERE id = 'tea-1'`).run();
    const row = (id: string) => sql.prepare(`SELECT plant_kind, plant_kind_source, plant_age_years, plant_age_source, place_mountain, place_mountain_source FROM products WHERE id = ?`).get(id);
    expect(row('p-1')).toEqual({ plant_kind: 'mother_tree', plant_kind_source: 'seller', plant_age_years: 300, plant_age_source: 'seller', place_mountain: 'phoenix-mountain', place_mountain_source: 'checked' });
    expect(row('p-2')).toEqual({ plant_kind: null, plant_kind_source: null, plant_age_years: null, plant_age_source: null, place_mountain: null, place_mountain_source: null });
    expect(() => sql.prepare(`UPDATE tea_compass_entries SET plant_kind = 'ancient' WHERE id = 'tea-1'`).run()).toThrow();
  });
});
