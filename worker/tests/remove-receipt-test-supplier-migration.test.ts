import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { seedFromMigrations, splitStatements } from './helpers/migratedSqlite';

/**
 * Migration 0169 deletes "Receipt Test Supplier 181615" and everything under
 * it: three cancelled test purchases, their receipts and lines, the test
 * arrivals and count-backs, and three archived test products. It must leave a
 * real supplier's rows alone, and must not fail the deploy when a test
 * product turns out to be referenced by something real.
 */

const migration = readFileSync(new URL('../migrations/0169_remove_receipt_test_supplier.sql', import.meta.url), 'utf8');
const ACC = 'acc_teajia_bali';
const TEST = 'Receipt Test Supplier 181615';
const TEAS = ['edf193ef-0f66-4342-a83e-61aec07588be', '36055270-6207-43ea-98ea-2a15157b6c26', '76e193ed-aacb-4df9-8c4d-3934cf6a143f'];
const POS = ['3fabd121-b067-4f9c-8687-388bdb549bbe', '6fb79558-22a3-40ec-a534-449dd2d4474d', '72ca0489-1518-4bbd-aba9-ad2f886377c6'];

function seed() {
  const { db } = seedFromMigrations({ through: '0168' });
  // Seeded with keys off (no users or accounts needed); the migration runs with them on, as D1 does.
  const add = (po: string, tea: string, vendor: string, name: string, withArrival: boolean) => {
    const product = `holding_${ACC}_${tea}`;
    const receipt = `po_${po}`;
    db.prepare("INSERT INTO products (id, account_id, type, product_name, vendor, status, stock_grams) VALUES (?, ?, 'Oolong', ?, ?, 'Archived', 0)").run(product, ACC, name, vendor);
    db.prepare("INSERT INTO inventory_receipts (id, account_id, state, vendor_name, source_kind, source_ref, created_by_user_id, idempotency_key, request_fingerprint) VALUES (?, ?, 'cancelled', ?, 'purchase_order', ?, 'u', ?, 'f')").run(receipt, ACC, vendor, po, `purchase:${po}`);
    db.prepare("INSERT INTO purchase_orders (id, account_id, vendor_name, status, receipt_id, created_at, updated_at) VALUES (?, ?, ?, 'cancelled', ?, '2026-11-19', '2026-11-19')").run(po, ACC, vendor, receipt);
    db.prepare("INSERT INTO inventory_receipt_lines (id, receipt_id, account_id, product_id, expected_quantity, unit, intended_purpose, source_kind) VALUES (?, ?, ?, ?, 250, 'g', 'working', 'purchase_order')").run(`${receipt}_0`, receipt, ACC, product);
    if (withArrival) {
      db.prepare("INSERT INTO stock_ledger (id, account_id, product_id, delta, balance_after, reason, inventory_receipt_line_id) VALUES (?, ?, ?, 100, 100, 'RECEIPT', ?)").run(`in_${po}`, ACC, product, `${receipt}_0`);
      db.prepare("INSERT INTO stock_ledger (id, account_id, product_id, delta, balance_after, reason) VALUES (?, ?, ?, -100, 0, 'RECOUNT')").run(`out_${po}`, ACC, product);
    }
  };
  add(POS[0], TEAS[0], TEST, 'Source closure 2cokwdqk9f · TEST ONLY', true);
  add(POS[1], TEAS[1], TEST, 'Receipt Retry Verification 192025 · TEST ONLY', true);
  add(POS[2], TEAS[2], TEST, 'Receipt Retry Verification 181615 · TEST ONLY', false);
  add('real-po', 'real-tea', 'Lao Zhang', 'Real tea', true);
  return db;
}

function run(db: ReturnType<typeof seed>) {
  db.exec('PRAGMA foreign_keys = ON');
  for (const statement of splitStatements(migration)) db.exec(statement);
}

const count = (db: ReturnType<typeof seed>, sql: string) => (db.prepare(sql).get() as { n: number }).n;

describe('0169 removes the receipt test supplier', () => {
  it('deletes every test row and keeps the real supplier', () => {
    const db = seed();
    run(db);
    expect(count(db, `SELECT COUNT(*) n FROM purchase_orders WHERE vendor_name = '${TEST}'`)).toBe(0);
    expect(count(db, `SELECT COUNT(*) n FROM inventory_receipts WHERE vendor_name = '${TEST}'`)).toBe(0);
    expect(count(db, `SELECT COUNT(*) n FROM products WHERE vendor = '${TEST}'`)).toBe(0);
    expect(count(db, "SELECT COUNT(*) n FROM inventory_receipt_lines WHERE receipt_id LIKE 'po_%' AND receipt_id <> 'po_real-po'")).toBe(0);
    expect(count(db, "SELECT COUNT(*) n FROM stock_ledger WHERE id NOT LIKE '%real-po'")).toBe(0);
    expect(count(db, "SELECT COUNT(*) n FROM purchase_orders WHERE id = 'real-po'")).toBe(1);
    expect(count(db, "SELECT COUNT(*) n FROM inventory_receipt_lines WHERE receipt_id = 'po_real-po'")).toBe(1);
    expect(count(db, "SELECT COUNT(*) n FROM stock_ledger WHERE id LIKE '%real-po'")).toBe(2);
    expect(count(db, `SELECT COUNT(*) n FROM products WHERE id = 'holding_${ACC}_real-tea'`)).toBe(1);
  });

  it('leaves a test product something real points at, without failing', () => {
    const db = seed();
    db.prepare("INSERT INTO product_impressions (id, account_id, product_id, candidate_id, text, attribution_name, published_by) VALUES ('seen', ?, ?, 'c', 't', 'a', 'u')").run(ACC, `holding_${ACC}_${TEAS[2]}`);
    expect(() => run(db)).not.toThrow();
    expect(count(db, `SELECT COUNT(*) n FROM products WHERE vendor = '${TEST}'`)).toBe(1);
    expect(count(db, `SELECT COUNT(*) n FROM purchase_orders WHERE vendor_name = '${TEST}'`)).toBe(0);
  });

  it('does nothing a second time', () => {
    const db = seed();
    run(db);
    expect(() => run(db)).not.toThrow();
  });
});
