import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { describe, expect, it } from 'vitest';
import { seedFromMigrations } from './helpers/migratedSqlite';
import { SqliteD1 } from './helpers/sqliteD1';

/** Everything in a database, in order: schema objects, settings and every row with its rowid. */
function contents(db: DatabaseSync) {
  const objects = db.prepare('SELECT type, name, tbl_name, sql FROM sqlite_schema ORDER BY rowid').all();
  const tables = objects.filter(o => o.type === 'table' && o.sql && !/VIRTUAL|WITHOUT ROWID/i.test(String(o.sql))).map(o => String(o.name));
  const rows = Object.fromEntries(tables.map(name => [name, db.prepare(`SELECT rowid AS _row, * FROM "${name}"`).all()]));
  return { objects, rows, foreignKeys: db.prepare('PRAGMA foreign_keys').get() };
}
// A default of datetime('now') may land in another second between two builds.
const withoutClock = (value: unknown) => JSON.stringify(value, (_key, v) =>
  typeof v === 'string' ? v.replace(/^\d{4}-\d\d-\d\d[ T]\d\d:\d\d:\d\d(\.\d+)?Z?$/, 'time') : v, 1);

describe('a copied test database', () => {
  it('holds exactly what loading schema.sql into an empty database gives', () => {
    const fresh = new DatabaseSync(':memory:');
    fresh.exec('PRAGMA foreign_keys = ON');
    fresh.exec(readFileSync('worker/schema.sql', 'utf8'));
    const copy = new SqliteD1();
    expect(withoutClock(contents(copy.sqlite))).toBe(withoutClock(contents(fresh)));
    fresh.close(); copy.close();
  });

  it('is private: what one test writes, the next never sees', () => {
    const first = seedFromMigrations().db;
    const second = seedFromMigrations().db;
    first.exec("INSERT INTO accounts (id, slug, name) VALUES ('mine', 'mine', 'Mine')");
    first.exec('DROP TABLE exchange_rates');
    const third = seedFromMigrations().db;
    for (const db of [second, third]) {
      expect(db.prepare("SELECT count(*) AS n FROM accounts WHERE id = 'mine'").get()).toEqual({ n: 0 });
      expect(() => db.prepare('SELECT * FROM exchange_rates')).not.toThrow();
      db.close();
    }
    first.close();
  });

  it('keeps ledgers that stop at different migrations apart', () => {
    const has = (through?: string) => {
      const { db, applied } = seedFromMigrations({ through });
      const tables = db.prepare("SELECT count(*) AS n FROM sqlite_schema WHERE type = 'table'").get() as { n: number };
      db.close();
      return { tables: tables.n, applied: applied.length };
    };
    const early = has('0017');
    const all = has();
    expect(all.applied).toBeGreaterThan(early.applied);
    expect(all.tables).toBeGreaterThan(early.tables);
    expect(has('0017')).toEqual(early);
  });
});
