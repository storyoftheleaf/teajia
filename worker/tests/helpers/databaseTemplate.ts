import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdtempSync, renameSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

/**
 * Build a scratch database once, then hand every test its own copy of the file.
 *
 * Replaying the migration ledger takes about half a second of a processor and
 * loading schema.sql about a fifth, and nearly every worker test asks for a
 * new database. On 2026-12-24 that was most of what the worker suite did.
 * Copying the finished file takes milliseconds, and because the copy is byte
 * for byte the file the build produced, a test cannot tell the difference.
 *
 * Templates live in the run's own folder (tests/helpers/databaseTemplateRun.ts
 * makes it and removes it), so nothing built by one run is ever read by the
 * next: a `datetime('now')` inside a migration is minutes old at most.
 */
const runFolder = process.env.TEAJIA_DATABASE_TEMPLATES
  ?? (() => {
    const own = mkdtempSync(join(tmpdir(), 'teajia-db-'));
    process.once('exit', () => rmSync(own, { recursive: true, force: true }));
    return own;
  })();

let copies = 0;
const uniquePath = (name: string) => join(runFolder, `${name}-${process.pid}-${copies++}.sqlite`);

// A scratch database never has to survive a crash, so nothing waits on the disk.
const UNSAFE_BUT_FAST = 'PRAGMA journal_mode = MEMORY; PRAGMA synchronous = OFF; PRAGMA temp_store = MEMORY;';

/** The name for a template: everything its contents depend on, hashed. */
export function templateKey(...parts: string[]): string {
  const hash = createHash('sha256');
  for (const part of parts) hash.update(`${part.length}:`).update(part);
  return hash.digest('hex').slice(0, 32);
}

/**
 * @param key   from `templateKey`, naming every input `build` reads.
 * @param build fills an empty database; runs once per key per test run.
 */
export function databaseFromTemplate(key: string, build: (db: DatabaseSync) => void): DatabaseSync {
  const template = join(runFolder, `template-${key}.sqlite`);
  if (!existsSync(template)) {
    // Built under its own name and renamed when whole: another test process
    // sees either no template or a finished one, never half of one.
    const building = uniquePath('building');
    const db = new DatabaseSync(building);
    try {
      db.exec(UNSAFE_BUT_FAST);
      build(db);
      db.close();
      renameSync(building, template);
    } catch (error) {
      if (db.isOpen) db.close();
      rmSync(building, { force: true });
      throw error;
    }
  }
  const copy = uniquePath('copy');
  copyFileSync(template, copy);
  const db = new DatabaseSync(copy);
  db.exec(UNSAFE_BUT_FAST);
  // The open handle keeps the data; the name can go now, so a test that never
  // closes its database leaves nothing behind. Windows refuses, and there the
  // run folder's removal cleans up.
  try { rmSync(copy); } catch { /* still open on Windows */ }
  return db;
}
