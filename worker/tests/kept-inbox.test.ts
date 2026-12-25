import { afterEach, describe, expect, it } from 'vitest';
import worker from '../src/index';
import { SqliteD1, seedIdentity } from './helpers/sqliteD1';

/*
 * The kept inbox (Adrian, 2026-12-16): what he shares in talks with Claude waits
 * here for AR Create, through the real /mcp route, private to the caller and open
 * to a read-only token, and once AR Create takes it only the trace remains.
 */

const SHOP = 'acc-kept';
const databases: SqliteD1[] = [];
afterEach(() => { while (databases.length) databases.pop()!.close(); });

class AsyncD1 {
  constructor(readonly inner: SqliteD1) {}
  prepare(sql: string) {
    const inner = this.inner.prepare(sql);
    const statement: any = {
      inner,
      bind: (...values: unknown[]) => { inner.bind(...values); return statement; },
      first: async () => inner.first(),
      all: async () => inner.all(),
      run: async () => inner.run(),
    };
    return statement;
  }
  batch(statements: any[]) { return this.inner.batch(statements.map(s => s.inner)); }
}

const tokenHash = async (token: string) =>
  [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token)))]
    .map(value => value.toString(16).padStart(2, '0')).join('');

async function addToken(db: SqliteD1, token: string, userId: string, scopes: string[]) {
  db.sqlite.prepare(`INSERT INTO mcp_tokens
    (id,account_id,user_id,user_email,label,token_hash,token_prefix,scopes,creator_tier)
    VALUES (?,?,?,?,'kept',?,?,?,'account_owner')`)
    .run(`tok-${userId}`, SHOP, userId, `${userId}@test.dev`, await tokenHash(token), token.slice(0, 8), JSON.stringify(scopes));
}

async function makeDb() {
  const db = new SqliteD1('migrations');
  databases.push(db);
  seedIdentity(db, { userId: 'adrian', accountId: SHOP, role: 'owner' });
  seedIdentity(db, { userId: 'mei', accountId: SHOP, role: 'staff' });
  await addToken(db, 'tjmcp_kept_adrian', 'adrian', ['inventory:read']);
  await addToken(db, 'tjmcp_kept_meiiii', 'mei', ['inventory:read']);
  return db;
}

async function call(db: SqliteD1, token: string, name: string, args: Record<string, unknown> = {}) {
  const response = await worker.fetch(new Request('https://worker.test/mcp', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }),
  }), { DB: new AsyncD1(db), APP_URL: 'https://www.teajia.com' } as any, { waitUntil() {}, passThroughOnException() {} } as any);
  const body = await response.json() as any;
  if (body.error) return { rpcError: body.error };
  return JSON.parse(body.result?.content?.[0]?.text ?? '{}');
}

const ADRIAN = 'tjmcp_kept_adrian';
const MEI = 'tjmcp_kept_meiiii';

describe('the kept inbox', () => {
  it('keeps his exact words for AR Create, lists what waits oldest first, and keeps only the trace once taken', async () => {
    const db = await makeDb();
    const words = 'The Bulang tastes like walking into a forest after rain.';
    const first = await call(db, ADRIAN, 'keep_this', {
      words, about: [{ type: 'tea', name: 'Bulang', id: 'T13' }, { type: 'person', name: 'Lao Cheng' }], said_where: 'Make Teajia a joyful content machine',
    });
    expect(first).toMatchObject({ kept: true, entry: { kind: 'words', words, said_where: 'Make Teajia a joyful content machine' } });
    await call(db, ADRIAN, 'keep_this', { kind: 'photo', media_url: 'https://media.teajia.co/a.jpg', words: 'The courtyard at Enki' });

    const waiting = await call(db, ADRIAN, 'list_kept');
    expect(waiting.entries.map((e: any) => e.kind)).toEqual(['words', 'photo']);

    const preview = await call(db, ADRIAN, 'mark_kept_taken', { kept_id: first.kept_id, ar_source_id: 'src_42', ar_source_hash: 'sha256:abc' });
    expect(preview.preview).toMatchObject({ action: 'mark_kept_taken', ar_source_id: 'src_42' });
    const done = await call(db, ADRIAN, 'mark_kept_taken', { kept_id: first.kept_id, ar_source_id: 'src_42', ar_source_hash: 'sha256:abc', confirm: preview.confirmation_token });
    expect(done).toMatchObject({ committed: true });
    expect(db.sqlite.prepare('SELECT words, media_url, ar_source_id, taken_at IS NOT NULL AS taken FROM kept_inbox WHERE id = ?').get(first.kept_id))
      .toEqual({ words: null, media_url: null, ar_source_id: 'src_42', taken: 1 });
    expect((await call(db, ADRIAN, 'list_kept')).count).toBe(1);
    expect((await call(db, ADRIAN, 'list_kept', { waiting: false })).count).toBe(2);
    expect(await call(db, ADRIAN, 'mark_kept_taken', { kept_id: first.kept_id, ar_source_id: 'src_42' })).toMatchObject({ error: 'already_taken' });
  });

  it('keeps each person\'s inbox to themselves', async () => {
    const db = await makeDb();
    const mine = await call(db, ADRIAN, 'keep_this', { words: 'Only mine.' });
    expect(await call(db, MEI, 'list_kept')).toMatchObject({ count: 0 });
    expect(await call(db, MEI, 'mark_kept_taken', { kept_id: mine.kept_id, ar_source_id: 'x' })).toMatchObject({ error: 'not_found' });
  });

  it('refuses what cannot be kept as said, and keeps nothing', async () => {
    const db = await makeDb();
    expect(await call(db, ADRIAN, 'keep_this', { words: '   ' })).toMatchObject({ error: 'words_required' });
    expect(await call(db, ADRIAN, 'keep_this', { kind: 'photo' })).toMatchObject({ error: 'media_url_required' });
    expect(await call(db, ADRIAN, 'keep_this', { kind: 'film', media_url: 'http://plain.example/a.mp4' })).toMatchObject({ error: 'invalid_media_url' });
    expect(await call(db, ADRIAN, 'keep_this', { words: 'x', about: [{ type: 'planet', name: 'Mars' }] })).toMatchObject({ error: 'invalid_about' });
    expect(db.sqlite.prepare('SELECT COUNT(*) AS n FROM kept_inbox').get()).toEqual({ n: 0 });
  });
});
