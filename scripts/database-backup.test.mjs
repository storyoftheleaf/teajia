import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { compare, completeSql, planBackup, restore, slots } from './database-backup.mjs';

const LIVE = `
CREATE TABLE teas (id TEXT PRIMARY KEY, name TEXT NOT NULL, grams REAL);
CREATE TABLE notes (id INTEGER PRIMARY KEY, tea_id TEXT REFERENCES teas(id), body TEXT);
CREATE TABLE empty_one (id TEXT);
CREATE VIRTUAL TABLE notes_fts USING fts5(body, content='notes', content_rowid='id');
CREATE UNIQUE INDEX teas_name ON teas(name);
CREATE VIEW heavy AS SELECT * FROM teas WHERE grams > 10;
CREATE TRIGGER notes_ai AFTER INSERT ON notes BEGIN
  INSERT INTO notes_fts(rowid, body) VALUES (new.id, new.body); UPDATE teas SET grams = grams - 1 WHERE id = new.tea_id; END;
INSERT INTO teas VALUES ('t1', 'Liu Bao; "old" one''s', 50), ('t2', '六堡', NULL);
INSERT INTO notes VALUES (1, 't1', 'camphor and rain'), (2, 't2', 'line
break; here');`;

/** What wrangler d1 export writes: tables and rows, nothing else. */
function exportLike(db, tables) {
  const value = v => v === null ? 'NULL' : typeof v === 'number' ? String(v) : `'${v.replaceAll("'", "''")}'`;
  return ['PRAGMA defer_foreign_keys=TRUE;', ...tables.flatMap(name => [
    `${db.prepare('SELECT sql FROM sqlite_master WHERE name = ?').get(name).sql};`,
    ...db.prepare(`SELECT * FROM "${name}"`).all().map(row => `INSERT INTO "${name}" VALUES(${Object.values(row).map(value).join(',')});`),
  ])].join('\n');
}

function live() {
  const db = new DatabaseSync(':memory:');
  db.exec(LIVE);
  const plan = planBackup(db.prepare('SELECT type, name, tbl_name, sql FROM sqlite_master').all());
  const counts = Object.fromEntries(plan.tables.map(t => [t, Number(db.prepare(`SELECT COUNT(*) n FROM "${t}"`).get().n)]));
  return { db, plan, counts, sql: completeSql(exportLike(db, plan.tables), plan) };
}

test('copies ordinary tables and leaves the search table to be made again', () => {
  const { plan } = live();
  assert.deepEqual(plan.tables, ['empty_one', 'notes', 'teas']);
  assert.deepEqual(plan.virtual.map(v => v.name), ['notes_fts']);
  assert.deepEqual(plan.after.map(o => o.name), ['teas_name', 'heavy', 'notes_ai']);
});

test('a copy restores whole: rows, search, index, view, and a trigger that did not run twice', async () => {
  const { plan, counts, sql } = live();
  const dir = mkdtempSync(join(tmpdir(), 'backup-test-'));
  try {
    const file = join(dir, 'restored.sqlite');
    assert.deepEqual(compare(plan, await restore(sql, file), counts, counts), []);
    const db = new DatabaseSync(file);
    assert.equal(db.prepare("SELECT grams FROM teas WHERE id = 't1'").get().grams, 49);
    assert.equal(db.prepare("SELECT rowid FROM notes_fts WHERE notes_fts MATCH 'camphor'").get().rowid, 1);
    assert.equal(db.prepare('SELECT name FROM heavy').get().name, 'Liu Bao; "old" one\'s');
    assert.throws(() => db.exec("INSERT INTO teas VALUES ('t3', '六堡', 1)"), /UNIQUE/);
    db.close();
    await assert.rejects(restore(sql, file), /already exists/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('a copy missing rows, a table or an index is refused', async () => {
  const { plan, counts, sql } = live();
  const short = await restore(sql.replace(/INSERT INTO "teas" VALUES\('t2'.*\n/, ''), ':memory:');
  assert.match(compare(plan, short, counts, counts).join(), /teas does not hold/);
  const bare = await restore(sql.replace(/CREATE UNIQUE INDEX.*\n/, ''), ':memory:');
  assert.match(compare(plan, bare, counts, counts).join(), /index teas_name is missing/);
  const gone = { ...short, counts: { notes: 2, empty_one: 0 } };
  assert.match(compare(plan, gone, counts, counts).join(), /teas is missing/);
});

test('a copy that will not load never quotes a row', async () => {
  const broken = `CREATE TABLE people (name TEXT);\nINSERT INTO people VALUES('Private Person);`;
  await assert.rejects(restore(broken, ':memory:'), error => !error.message.includes('Private'));
});

test('a row written while the copy is taken is not a failure', async () => {
  const { plan, counts, sql } = live();
  const restored = await restore(sql, ':memory:');
  assert.deepEqual(compare(plan, restored, counts, { ...counts, teas: counts.teas + 1 }), []);
});

test('keeps by day of the month and by month', () => {
  assert.deepEqual(slots(new Date('2026-12-24T19:00:00Z')), ['db-backups/day-24.sql.gz', 'db-backups/month-12.sql.gz']);
});

test('the copy never leaves as a public run artifact', () => {
  const workflow = readFileSync(new URL('../.github/workflows/database-backup.yml', import.meta.url), 'utf8');
  assert.doesNotMatch(workflow, /upload-artifact|pull_request/);
});
