#!/usr/bin/env node
/**
 * A nightly copy of the live database that has been restored before it is kept.
 *
 *   node scripts/database-backup.mjs            copy, restore, compare, keep
 *   node scripts/database-backup.mjs --check F  restore a kept copy (.sql.gz) into a new local file and check it
 *
 * Cloudflare can rewind the live database about 30 days, but only over the top
 * of the live one, and nobody can open a rewind to see whether it is good.
 * This is a whole copy in one SQL file: it opens in any SQLite and loads into a
 * new D1 database (docs/claude/deploy-and-secrets.md, "Backups").
 *
 * - `wrangler d1 export` refuses a database with a search table in it and
 *   writes no indexes, triggers or views. So ordinary tables are named one by
 *   one, and the rest is read from sqlite_master and added after the rows. The
 *   search table's words are rebuilt from the notes, never copied.
 * - A copy is kept only after it was restored into an empty file, passed
 *   SQLite's own checks and held as many rows as live. A failure turns the
 *   run red and leaves every earlier copy where it was.
 * - Copies live in the private bucket under db-backups/, in slots named by day
 *   of the month and by month, so 31 days and 12 months are kept and nothing
 *   ever has to be deleted. The Tea Atlas door cannot name that folder
 *   (worker/src/atlas.ts, SHAPES).
 *
 * The repository and its run logs are public, and the copy holds customers'
 * details: nothing here prints a row, and the file never becomes a run artifact.
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { chmodSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync, gzipSync } from 'node:zlib';

const WORKER_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'worker');
const DB = 'teajia-db';
const BUCKET = 'teajia-atlas-private';
const PREFIX = 'db-backups';

const quoted = name => `"${String(name).replaceAll('"', '""')}"`;
const isVirtual = object => /^\s*CREATE\s+VIRTUAL\s+TABLE/i.test(object.sql ?? '');

/** Which tables hold rows to copy, and what has to be made again after them. */
export function planBackup(objects) {
  const virtual = objects.filter(o => o.type === 'table' && isVirtual(o));
  const internal = name => /^(sqlite_|_cf_)/.test(name) || virtual.some(v => name.startsWith(`${v.name}_`));
  const own = objects.filter(o => o.sql && !internal(o.name));
  return {
    tables: own.filter(o => o.type === 'table' && !isVirtual(o)).map(o => o.name).sort(),
    virtual,
    after: ['index', 'view', 'trigger'].flatMap(type => own.filter(o => o.type === type && !internal(o.tbl_name))),
  };
}

/** The export (tables and rows), then everything an export leaves out. */
export function completeSql(exported, plan) {
  const lines = [exported.trimEnd()];
  for (const table of plan.virtual) {
    lines.push(`${table.sql};`);
    if (/\bfts5\b/i.test(table.sql) && /\bcontent\s*=\s*['"]?\w/i.test(table.sql)) {
      lines.push(`INSERT INTO ${quoted(table.name)}(${quoted(table.name)}) VALUES('rebuild');`);
    }
  }
  for (const object of plan.after) lines.push(`${object.sql};`);
  return `${lines.join('\n')}\n`;
}

/** Restore the SQL into a new, empty file and say what came out. Never opens an existing one. */
export async function restore(sql, file) {
  if (file !== ':memory:' && existsSync(file)) throw new Error('A restore goes into a new file; this one already exists.');
  const { DatabaseSync } = await import('node:sqlite');
  const db = new DatabaseSync(file, { enableForeignKeyConstraints: false });
  try {
    // SQLite's message can quote the statement it stopped on, rows and all.
    try { db.exec(`BEGIN;\n${sql}\nCOMMIT;`); }
    catch (error) { throw new Error(`The copy did not load (SQLite error ${error.errcode ?? 'unknown'}).`); }
    const integrity = db.prepare('PRAGMA integrity_check').all().map(row => row.integrity_check);
    const objects = db.prepare('SELECT type, name, tbl_name, sql FROM sqlite_master').all();
    const counts = Object.fromEntries(planBackup(objects).tables
      .map(name => [name, Number(db.prepare(`SELECT COUNT(*) AS n FROM ${quoted(name)}`).get().n)]));
    return { integrity, objects, counts };
  } finally { db.close(); }
}

/**
 * What is wrong with a restored copy; empty means good. Live is counted before
 * and after the export, since a sale may land while it runs: a table must hold
 * a number between the two.
 */
export function compare(plan, restored, before, after) {
  const problems = [];
  if (restored.integrity.join() !== 'ok') problems.push('SQLite integrity check failed');
  for (const name of plan.tables) {
    const n = restored.counts[name];
    if (n === undefined) { problems.push(`${name} is missing`); continue; }
    if (n < Math.min(before[name], after[name]) || n > Math.max(before[name], after[name])) problems.push(`${name} does not hold the rows live holds`);
  }
  const made = new Set(restored.objects.map(o => `${o.type} ${o.name}`));
  for (const object of [...plan.virtual, ...plan.after]) {
    if (!made.has(`${object.type} ${object.name}`)) problems.push(`${object.type} ${object.name} is missing`);
  }
  return problems;
}

/** 31 daily slots and 12 monthly ones; the month's slot is written on every run, so it holds the month's last copy. */
export function slots(date) {
  const [, month, day] = date.toISOString().slice(0, 10).split('-');
  return [`${PREFIX}/day-${day}.sql.gz`, `${PREFIX}/month-${month}.sql.gz`];
}

function wrangler(args) {
  try {
    return execFileSync('npx', ['wrangler', ...args], { cwd: WORKER_DIR, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] });
  } catch (error) {
    // The command's own error line only: never its output, which can carry rows.
    const line = String(error.stderr || '').split('\n').find(l => /ERROR/.test(l)) ?? 'no error line';
    throw new Error(`wrangler ${args.slice(0, 3).join(' ')} failed: ${line.replace(/\u001b\[[0-9;]*m/g, '').slice(0, 200)}`);
  }
}

function query(sql) {
  const out = wrangler(['d1', 'execute', DB, '--remote', '--json', '--command', sql]);
  const start = out.indexOf('[');
  if (start === -1) throw new Error('wrangler answered without JSON');
  return JSON.parse(out.slice(start)).flatMap(result => result.results ?? []);
}

function liveCounts(tables) {
  const rows = [];
  for (let i = 0; i < tables.length; i += 60) {
    rows.push(...query(tables.slice(i, i + 60).map(name => `SELECT '${name}' AS name, COUNT(*) AS n FROM ${quoted(name)}`).join(';')));
  }
  return Object.fromEntries(rows.map(row => [row.name, Number(row.n)]));
}

const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');

async function backup() {
  const dir = mkdtempSync(join(tmpdir(), 'teajia-backup-'));
  chmodSync(dir, 0o700);
  try {
    const plan = planBackup(query('SELECT type, name, tbl_name, sql FROM sqlite_master'));
    if (plan.tables.length < 100) throw new Error('Live lists far fewer tables than it should; nothing was kept.');
    const before = liveCounts(plan.tables);
    const exported = join(dir, 'export.sql');
    wrangler(['d1', 'export', DB, '--remote', ...plan.tables.flatMap(name => ['--table', name]), '--output', exported]);
    const after = liveCounts(plan.tables);
    const sql = completeSql(readFileSync(exported, 'utf8'), plan);

    const restored = await restore(sql, join(dir, 'restored.sqlite'));
    const problems = compare(plan, restored, before, after);
    if (problems.length) throw new Error(`The copy did not restore whole, so it was not kept:\n- ${problems.join('\n- ')}`);

    const packed = join(dir, 'backup.sql.gz');
    writeFileSync(packed, gzipSync(sql, { level: 9 }), { mode: 0o600 });
    for (const key of slots(new Date())) {
      wrangler(['r2', 'object', 'put', `${BUCKET}/${key}`, '--file', packed, '--content-type', 'application/gzip', '--remote']);
      const back = join(dir, 'back.sql.gz');
      rmSync(back, { force: true });
      wrangler(['r2', 'object', 'get', `${BUCKET}/${key}`, '--file', back, '--remote']);
      if (sha256(readFileSync(back)) !== sha256(readFileSync(packed))) throw new Error(`${key} did not come back as it was sent`);
      console.log(`Kept ${key}`);
    }
    console.log(`Restored and compared with live: ${plan.tables.length} tables, every row counted, ${plan.after.length} indexes, views and triggers.`);
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

async function check(file) {
  // Beside the copy, never inside whatever folder the command was run from.
  process.umask(0o077);
  const target = resolve(dirname(file), `restored-${Date.now()}.sqlite`);
  const restored = await restore(gunzipSync(readFileSync(file)).toString('utf8'), target);
  console.log(`Restored into ${target}`);
  console.log(`Integrity: ${restored.integrity.join(', ')}. ${Object.keys(restored.counts).length} tables, ${Object.values(restored.counts).reduce((a, b) => a + b, 0)} rows.`);
  if (restored.integrity.join() !== 'ok') process.exitCode = 1;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const at = process.argv.indexOf('--check');
  const run = at === -1 ? backup() : check(process.argv[at + 1]);
  run.catch(error => { console.error(error.message); process.exitCode = 1; });
}
