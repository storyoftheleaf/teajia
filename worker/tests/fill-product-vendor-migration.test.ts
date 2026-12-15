import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { seedFromMigrations, splitStatements } from './helpers/migratedSqlite';

/**
 * Migration 0186 fills the seller on shop records that have none, from the
 * Curate tea they came from (Adrian, 2026-12-15). It leaves a record that names
 * its own seller, a record whose Curate teas disagree, and a seller that does
 * not exist in the account alone.
 */

const migration = readFileSync(new URL('../migrations/0186_fill_product_vendor_from_curate.sql', import.meta.url), 'utf8');
const ACC = 'acc_a';

function seed() {
  const { db } = seedFromMigrations({ through: '0185' });
  const customer = (id: string, name: string, account = ACC) =>
    db.prepare('INSERT INTO customers (id, account_id, name) VALUES (?, ?, ?)').run(id, account, name);
  const product = (id: string, vendorId: string | null, vendor: string | null, source: string | null = null) =>
    db.prepare("INSERT INTO products (id, account_id, type, product_name, vendor_id, vendor, source_compass_entry_id, status) VALUES (?, ?, 'Oolong', ?, ?, ?, ?, 'Active')")
      .run(id, ACC, id, vendorId, vendor, source);
  const entry = (id: string, vendorId: string | null, draft: string | null, linked: string | null = null) =>
    db.prepare("INSERT INTO tea_compass_entries (id, account_id, vendor_id, linked_customer_id, draft_product_id) VALUES (?, ?, ?, ?, ?)")
      .run(id, ACC, vendorId, linked, draft);
  customer('huang', 'Huang Wei');
  customer('lao', 'Lao Zhang');
  customer('elsewhere', 'Other shop', 'acc_b');
  product('dancong', null, null);
  entry('e-dancong', 'huang', 'dancong');
  product('by-source', '', 'Typed by hand', 'e-source');
  entry('e-source', null, null, 'lao');
  product('own-seller', 'lao', 'Lao Zhang');
  entry('e-own', 'huang', 'own-seller');
  product('two-sellers', null, null);
  entry('e-two-a', 'huang', 'two-sellers');
  entry('e-two-b', 'lao', 'two-sellers');
  product('foreign', null, null);
  entry('e-foreign', 'elsewhere', 'foreign');
  product('no-curate', null, null);
  return db;
}

describe('0186 fills the missing seller from Curate', () => {
  it('fills only the records with no seller and one clear Curate seller', () => {
    const db = seed();
    db.exec('PRAGMA foreign_keys = ON');
    for (const statement of splitStatements(migration)) db.exec(statement);
    const rows = Object.fromEntries((db.prepare('SELECT id, vendor_id, vendor FROM products ORDER BY id').all() as { id: string; vendor_id: string | null; vendor: string | null }[])
      .map(row => [row.id, [row.vendor_id, row.vendor]]));
    expect(rows).toEqual({
      dancong: ['huang', 'Huang Wei'],
      'by-source': ['lao', 'Typed by hand'],
      'own-seller': ['lao', 'Lao Zhang'],
      'two-sellers': [null, null],
      foreign: [null, null],
      'no-curate': [null, null],
    });
  });
});
