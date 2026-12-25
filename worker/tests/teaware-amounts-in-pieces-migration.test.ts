import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { describe, expect, it } from 'vitest';

/** Migration 0210 copies the 75 public teaware amounts from the grams column to the piece count. */
const schema = readFileSync(new URL('../schema.sql', import.meta.url), 'utf8');
const migration = readFileSync(new URL('../migrations/0210_teaware_amounts_in_pieces.sql', import.meta.url), 'utf8');
const ids = [...migration.matchAll(/'([0-9a-f-]{36})'/g)].map(match => match[1]);

interface Seed { id: string; account?: string; type?: string; grams: number | null; pieces?: number | null; verified?: string | null }

function run(rows: Seed[]) {
  const db = new DatabaseSync(':memory:');
  db.exec(schema);
  const insert = db.prepare(`INSERT INTO products (id, account_id, type, product_name, stock_grams, quantity_units, stock_verified_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)`);
  for (const r of rows) insert.run(r.id, r.account ?? 'acc_teajia_bali', r.type ?? 'Teaware', `Piece ${r.id}`, r.grams, r.pieces ?? null, r.verified ?? null);
  db.exec(migration);
  db.exec(migration); // a second run changes nothing
  return new Map((db.prepare('SELECT id, stock_grams, quantity_units, stock_verified_at FROM products').all() as any[])
    .map(row => [row.id, [row.stock_grams, row.quantity_units, row.stock_verified_at]]));
}

describe('0210: teaware amounts in pieces', () => {
  it('fills the empty count of all 75 pieces and leaves them uncounted', () => {
    expect(new Set(ids).size).toBe(75);
    const after = run(ids.map((id, at) => ({ id, grams: (at % 3) + 1 })));
    ids.forEach((id, at) => expect(after.get(id)).toEqual([(at % 3) + 1, (at % 3) + 1, null]));
  });

  it('leaves a counted or sold out piece, a tea, another shop and unlisted teaware alone', () => {
    const after = run([
      { id: ids[0], grams: 1, pieces: 4, verified: '2026-12-25' },
      { id: ids[1], grams: 1, pieces: 0 },
      { id: ids[2], grams: null },
      { id: ids[3], grams: 2, type: 'Oolong' },
      { id: ids[4], grams: 2, account: 'acc_other' },
      { id: 'draft-pot', grams: 2 },
    ]);
    expect([ids[0], ids[1], ids[2], ids[3], ids[4], 'draft-pot'].map(id => after.get(id)![1])).toEqual([4, 0, null, null, null, null]);
  });
});
