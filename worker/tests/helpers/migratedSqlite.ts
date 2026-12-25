import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { databaseFromTemplate, templateKey } from './databaseTemplate.ts';

/**
 * Build a scratch database the way the LIVE one was built.
 *
 * `worker/schema.sql` is a hand-maintained description of the database and it
 * has been wrong about at least one column default for months: it says
 * `products.shipping_rate_per_kg REAL DEFAULT NULL` while the live column,
 * created by migration `0000`, says `DEFAULT 0`. A test seeded from schema.sql
 * therefore asks a friendlier question than production does, and passes while
 * every new tea ships free.
 *
 * The migrations are the record of what actually ran, so anything asking "what
 * does the live table DO" seeds from here instead. Applied in filename order,
 * one statement at a time: `0000` is a dump of the live schema taken in August
 * 2026, so the feature migrations numbered below it re-add columns it already
 * carries. Wrangler tolerated that on the way through because those ALTERs had
 * already applied before the dump existed; here the duplicate is skipped and
 * everything else still has to succeed.
 */

export const MIGRATIONS_DIR = fileURLToPath(new URL('../../migrations', import.meta.url));

export function migrationFiles(dir = MIGRATIONS_DIR): string[] {
  return readdirSync(dir).filter(file => file.endsWith('.sql')).sort();
}

/**
 * Split on semicolons outside strings/comments. Trigger bodies may contain
 * semicolons before their final END; retain those in the same statement.
 */
export function splitStatements(sql: string): string[] {
  const statements: string[] = [];
  let buffer = '';
  let index = 0;
  while (index < sql.length) {
    const character = sql[index];
    if (character === "'") {
      let end = index + 1;
      while (end < sql.length) {
        if (sql[end] === "'") {
          if (sql[end + 1] === "'") { end += 2; continue; }
          break;
        }
        end += 1;
      }
      buffer += sql.slice(index, end + 1);
      index = end + 1;
      continue;
    }
    if (character === '-' && sql[index + 1] === '-') {
      const newline = sql.indexOf('\n', index);
      const end = newline === -1 ? sql.length : newline;
      buffer += sql.slice(index, end);
      index = end;
      continue;
    }
    if (character === ';') {
      const trimmed = buffer.trim();
      if (/\bCREATE\s+TRIGGER\b/i.test(trimmed) && /\bBEGIN\b/i.test(trimmed) && !/\bEND\s*$/i.test(trimmed)) {
        buffer += ';'; index += 1; continue;
      }
      statements.push(buffer); buffer = ''; index += 1; continue;
    }
    buffer += character;
    index += 1;
  }
  if (buffer.trim()) statements.push(buffer);
  return statements
    .map(statement => statement.trim())
    .filter(statement => statement
      && !statement.split('\n').every(line => line.trim() === '' || line.trim().startsWith('--')));
}

export interface MigratedDatabase {
  db: DatabaseSync;
  /** Statements skipped because the 0000 dump already carried the column. */
  readonly skipped: string[];
  /** Files applied, in the order wrangler would apply them. */
  applied: string[];
}

/**
 * @param through highest migration number to apply, as a four-character string.
 *        `'0017'` gives the database as it stands before `0018` runs.
 */
export function seedFromMigrations(
  { through = '9999', dir = MIGRATIONS_DIR }: { through?: string; dir?: string } = {},
): MigratedDatabase {
  const files = ledger(dir, through);
  const key = templateKey('migrations', ...files.flatMap(file => [file.name, file.sql]));
  const db = databaseFromTemplate(key, fresh => { replay(fresh, files); });
  // A copied database opens with foreign keys on, whatever its template had.
  db.exec('PRAGMA foreign_keys = OFF');
  return {
    db,
    applied: files.map(file => file.name),
    // Asked for by one test, so replayed when asked rather than kept with every copy.
    get skipped() {
      const scratch = new DatabaseSync(':memory:');
      try { return replay(scratch, files); } finally { scratch.close(); }
    },
  };
}

interface MigrationFile { name: string; sql: string }

/** The live ledger is read once per test file; a test's own folder every time, since it may change. */
let liveLedger: MigrationFile[] | undefined;
function ledger(dir: string, through: string): MigrationFile[] {
  const read = () => migrationFiles(dir).map(name => ({ name, sql: readFileSync(join(dir, name), 'utf8') }));
  const files = dir === MIGRATIONS_DIR ? (liveLedger ??= read()) : read();
  return files.filter(file => file.name.slice(0, 4) <= through);
}

/** Runs the ledger into `db` and returns the statements it skipped. */
function replay(db: DatabaseSync, files: MigrationFile[]): string[] {
  // OFF for the seed only. The 0000 dump lists tables alphabetically, so a
  // foreign key can name a table that does not exist yet.
  db.exec('PRAGMA foreign_keys = OFF');
  const skipped: string[] = [];
  for (const { name, sql } of files) {
    for (const statement of splitStatements(sql)) {
      try {
        db.exec(statement);
      } catch (error) {
        const message = String((error as Error).message ?? error);
        if (/duplicate column name|already exists/i.test(message)) {
          skipped.push(`${name}: ${message}`);
          continue;
        }
        throw new Error(`${name}: ${message}\n--- statement ---\n${statement.slice(0, 400)}`);
      }
    }
  }
  return skipped;
}

export interface ColumnInfo { name: string; type: string; notnull: number; dflt_value: string | null; pk: number }

export function tableInfo(db: DatabaseSync, table: string): ColumnInfo[] {
  return db.prepare(`PRAGMA table_info(${table})`).all() as unknown as ColumnInfo[];
}

export function columnDefault(db: DatabaseSync, table: string, column: string): string | null {
  const found = tableInfo(db, table).find(info => info.name === column);
  if (!found) throw new Error(`${table}.${column} does not exist`);
  return found.dflt_value;
}

/** Every index and trigger sqlite_master holds for a table, autoindexes included. */
export function schemaObjects(db: DatabaseSync, table: string) {
  return db.prepare(
    `SELECT type, name, sql FROM sqlite_master
      WHERE tbl_name = ? AND type IN ('index', 'trigger')
      ORDER BY type, name`,
  ).all(table) as unknown as Array<{ type: string; name: string; sql: string | null }>;
}

interface ForeignKeyRow { id: number; seq: number; table: string; from: string; to: string; on_delete: string }

/**
 * Every table with a foreign key pointing at one of `parents`, read from
 * `PRAGMA foreign_key_list` rather than hand-typed. A hand-typed list can
 * claim completeness it does not have: `worker/tests/the-table-stops-saying-
 * free-migration.test.ts` once named seven children of `products` /
 * `product_listings` while the pragma finds fifteen edges across thirteen
 * tables, and the comment beside the seven claimed it was "every table",
 * which was not true.
 */
export function foreignKeyChildren(
  db: DatabaseSync, parents: string[],
): Array<{ table: string; from: string; onDelete: string }> {
  const tables = db.prepare(
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name",
  ).all() as unknown as Array<{ name: string }>;
  const edges: Array<{ table: string; from: string; onDelete: string }> = [];
  for (const { name } of tables) {
    const foreignKeys = db.prepare(`PRAGMA foreign_key_list(${name})`).all() as unknown as ForeignKeyRow[];
    for (const fk of foreignKeys) {
      if (parents.includes(fk.table)) edges.push({ table: name, from: fk.from, onDelete: fk.on_delete });
    }
  }
  return edges;
}
