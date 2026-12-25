import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync, type StatementSync } from 'node:sqlite';
import { databaseFromTemplate, templateKey } from './databaseTemplate';
import { seedFromMigrations } from './migratedSqlite';

class SqliteStatement {
  private values: unknown[] = [];

  constructor(private readonly statement: StatementSync, private readonly sql: string) {}

  bind(...values: unknown[]) {
    assertD1BindLimits(this.sql, values);
    this.values = values;
    return this;
  }

  first<T = Record<string, unknown>>() {
    return (this.statement.get(...this.values) as T | undefined) ?? null;
  }

  all<T = Record<string, unknown>>() {
    return { results: this.statement.all(...this.values) as T[], success: true };
  }

  run() {
    if (this.statement.columns().length > 0) return { success: true, results: this.statement.all(...this.values), meta: { changes: 0 } };
    const result = this.statement.run(...this.values);
    return { success: true, meta: { changes: Number(result.changes), last_row_id: Number(result.lastInsertRowid) } };
  }
}

/**
 * Where a test database gets its shape.
 *
 * `'schema'` reads `worker/schema.sql`, which is the hand-maintained
 * description of the database and the right choice for almost everything.
 *
 * `'migrations'` replays the migration ledger instead, which is what the live
 * database was actually built from. Reach for it when the question is what a
 * column DOES rather than what the file says it does: the two are known to
 * disagree, and they disagree in the direction that costs money. schema.sql
 * says `products.shipping_rate_per_kg REAL DEFAULT NULL`; the live column, from
 * migration 0000, says `DEFAULT 0`, so a test seeded from schema.sql asks a
 * friendlier question than production does and passes while every new tea ships
 * free.
 */
export type SchemaSource = boolean | 'schema' | 'migrations';

export class SqliteD1 {
  readonly sqlite: DatabaseSync;

  /**
   * @param through with `'migrations'`, the highest migration to apply, as a
   *        four-character string. Pinning it is how a test keeps asking the
   *        question it was written for: a guard against a dangerous default
   *        cannot fail once a later migration has removed that default, and a
   *        test that cannot fail is not looking at the code.
   */
  constructor(schema: SchemaSource = true, through?: string, migrationDir?: string) {
    if (schema === 'migrations') {
      this.sqlite = seedFromMigrations({ through, dir: migrationDir }).db;
      // Back on, having been off for the seed: the 0000 dump lists its tables
      // alphabetically, so a foreign key can name one that does not exist yet.
      this.sqlite.exec('PRAGMA foreign_keys = ON');
      return;
    }
    if (schema) {
      const sql = readFileSync(join(process.cwd(), 'worker/schema.sql'), 'utf8');
      this.sqlite = databaseFromTemplate(templateKey('schema', sql), fresh => {
        fresh.exec('PRAGMA foreign_keys = ON');
        fresh.exec(sql);
      });
    } else {
      this.sqlite = new DatabaseSync(':memory:');
    }
    this.sqlite.exec('PRAGMA foreign_keys = ON');
  }

  prepare(sql: string) {
    assertD1CompoundLimit(sql);
    return new SqliteStatement(this.sqlite.prepare(sql), sql);
  }

  batch(statements: SqliteStatement[]) {
    this.sqlite.exec('BEGIN IMMEDIATE');
    try {
      const results = statements.map(statement => statement.run());
      this.sqlite.exec('COMMIT');
      return results;
    } catch (error) {
      this.sqlite.exec('ROLLBACK');
      throw error;
    }
  }

  exec(sql: string) {
    this.sqlite.exec(sql);
  }

  close() {
    this.sqlite.close();
  }
}

/** D1 binds at most 100 values in one statement and takes a LIKE pattern of at
 *  most 50 bytes, where stock SQLite allows far more of both. A list with one
 *  mark per id passes here and fails live once the list grows, so the test
 *  database refuses it the way D1 does (use `idList` in worker/src/idList.ts). */
export const D1_MAX_BINDS = 100;
export const D1_MAX_LIKE_BYTES = 50;
export function assertD1BindLimits(sql: string, values: unknown[]) {
  if (values.length > D1_MAX_BINDS) throw new Error(`too many SQL variables (D1 allows ${D1_MAX_BINDS}, this binds ${values.length})`);
  if (!/\bLIKE\s*(\(|\?)/i.test(sql)) return;
  for (const value of values) {
    if (typeof value === 'string' && /^%|%$/.test(value) && new TextEncoder().encode(value).length > D1_MAX_LIKE_BYTES) {
      throw new Error('LIKE or GLOB pattern too complex (D1 allows 50 bytes)');
    }
  }
}

/** D1 allows at most five terms in one compound SELECT (UNION, INTERSECT,
 *  EXCEPT), where stock SQLite allows 500. A statement past it passes here
 *  and fails live as "Database unavailable" (curate_promote_tea, 2026-12-15),
 *  so the test database refuses it the way D1 does. */
export const D1_MAX_COMPOUND_TERMS = 5;
export function assertD1CompoundLimit(sql: string) {
  const counts: number[] = [0];
  let quote: string | null = null;
  const upper = sql.toUpperCase();
  for (let i = 0; i < sql.length; i += 1) {
    const ch = sql[i];
    if (quote) { if (ch === quote) quote = null; continue; }
    if (ch === "'" || ch === '"' || ch === '`') { quote = ch; continue; }
    if (ch === '(') { counts.push(0); continue; }
    if (ch === ')') { counts.pop(); if (!counts.length) counts.push(0); continue; }
    for (const word of ['UNION', 'INTERSECT', 'EXCEPT']) {
      if (upper.startsWith(word, i) && !/\w/.test(sql[i - 1] ?? ' ') && !/\w/.test(sql[i + word.length] ?? ' ')) {
        counts[counts.length - 1] += 1;
        if (counts[counts.length - 1] + 1 > D1_MAX_COMPOUND_TERMS) throw new Error('too many terms in compound SELECT (D1 allows 5)');
      }
    }
  }
}

const encode = (value: object) => btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(value))));

export async function signedToken(secret: string, claims: Record<string, unknown>) {
  const header = encode({ alg: 'HS256', typ: 'JWT' });
  const now = Math.floor(Date.now() / 1000);
  const payload = encode({ iat: now, exp: now + 3600, session_version: 0, ...claims });
  const data = `${header}.${payload}`;
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const signature = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(data));
  return `${data}.${btoa(String.fromCharCode(...new Uint8Array(signature)))}`;
}

export function seedIdentity(db: SqliteD1, options: {
  userId?: string;
  accountId?: string;
  accountSlug?: string;
  role?: 'owner' | 'staff' | 'viewer';
  bundles?: string[];
  platformRole?: 'platform_owner' | 'platform_admin' | null;
  publicEnabled?: boolean;
} = {}) {
  const userId = options.userId ?? 'user-one';
  const accountId = options.accountId ?? 'acc-one';
  const accountSlug = options.accountSlug ?? accountId;
  db.sqlite.prepare(`INSERT OR IGNORE INTO accounts (id, slug, name, status, public_enabled)
    VALUES (?, ?, ?, 'active', ?)`).run(accountId, accountSlug, accountSlug, options.publicEnabled === false ? 0 : 1);
  db.sqlite.prepare(`INSERT OR IGNORE INTO users
    (id, email, name, password_hash, role, platform_role, session_version)
    VALUES (?, ?, ?, 'test', 'user', ?, 0)`).run(userId, `${userId}@test.dev`, userId, options.platformRole ?? null);
  db.sqlite.prepare(`INSERT OR REPLACE INTO account_members
    (id, account_id, user_id, role, permissions, status)
    VALUES (?, ?, ?, ?, ?, 'active')`).run(
      `member-${accountId}-${userId}`,
      accountId,
      userId,
      options.role ?? 'owner',
      JSON.stringify({ bundles: options.bundles ?? ['catalog', 'stock', 'publish'] }),
    );
  return { userId, accountId, email: `${userId}@test.dev` };
}
