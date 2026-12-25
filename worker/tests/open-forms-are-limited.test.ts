import { afterEach, describe, expect, it } from 'vitest';
import worker from '../src/index';
import { SqliteD1, seedIdentity } from './helpers/sqliteD1';

/**
 * Three forms take a write from someone who is not signed in: a sample tasting,
 * a verdict on a table card, and interest in an event. Each one is limited per
 * network and refuses an oversized body before anything is written.
 */

const databases: SqliteD1[] = [];
afterEach(() => databases.splice(0).forEach(db => db.close()));

function seed() {
  const db = new SqliteD1('migrations');
  databases.push(db);
  seedIdentity(db, { userId: 'owner', accountId: 'shop' });
  db.sqlite.exec(`
    INSERT INTO tea_sample_sets (id, name, account_id) VALUES ('set', 'Samples', 'shop');
    INSERT INTO tea_samples (id, name, set_id, status, account_id) VALUES ('sample', 'Gaoshan', 'set', 'received', 'shop');
    INSERT INTO events (id, slug, title, event_date, account_id) VALUES ('event', 'open-table', 'Open table', '2999-01-01', 'shop');
    INSERT INTO table_share_tokens (id, token, source_entry_id, account_id, created_by_user_id, expires_at, created_at)
      VALUES ('row', 'card', 'entry', 'shop', 'owner', '2999-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z');
  `);
  return db;
}

const forms = [
  { path: '/api/samples/sample/tastings', table: 'tea_sample_tastings', ok: 201,
    body: { verdict: 'like' }, big: { personalNote: 'x'.repeat(70_000) } },
  { path: '/api/t/card/verdict', table: 'anonymous_verdicts', ok: 200,
    body: { browser_token: 'phone', verdict: 'like' }, big: { notes: 'x'.repeat(70_000) } },
  { path: '/api/events/open-table/interest', table: 'interest_signups', ok: 201,
    body: { name: 'Guest', email: 'guest@example.com' }, big: { name: 'x'.repeat(9_000) } },
];

async function send(db: SqliteD1, path: string, body: string, limit?: (o: { key: string }) => Promise<{ success: boolean }>) {
  const env = { DB: db, JWT_SECRET: 'open-forms-secret', ...(limit ? { AFTER_SIT_LIMITER: { limit } } : {}) };
  const response = await worker.fetch(new Request(`https://app.test${path}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '203.0.113.7' }, body,
  }), env as never, {} as never);
  return response.status;
}

const allow = async () => ({ success: true });

describe.each(forms)('$path', ({ path, table, ok, body, big }) => {
  const count = (db: SqliteD1) => (db.sqlite.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get() as { n: number }).n;

  it('saves an ordinary entry and counts it against the sender\'s network', async () => {
    const db = seed();
    const keys: string[] = [];
    expect(await send(db, path, JSON.stringify(body), async ({ key }) => { keys.push(key); return { success: true }; })).toBe(ok);
    expect(count(db)).toBe(1);
    expect(keys).toHaveLength(1);
    expect(keys[0]).toContain('203.0.113.7');
  });

  it('writes nothing once the limit is reached, or when the limiter is missing', async () => {
    const db = seed();
    expect(await send(db, path, JSON.stringify(body), async () => ({ success: false }))).toBe(429);
    expect(await send(db, path, JSON.stringify(body))).toBe(503);
    expect(count(db)).toBe(0);
  });

  it('writes nothing for an oversized or unreadable body', async () => {
    const db = seed();
    expect(await send(db, path, JSON.stringify({ ...body, ...big }), allow)).toBe(413);
    expect(await send(db, path, 'not json', allow)).toBe(400);
    expect(count(db)).toBe(0);
  });
});
