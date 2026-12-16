import { afterEach, describe, expect, it } from 'vitest';
import worker from '../src/index';
import { notebookRoutes } from '../src/notebook';
import { SqliteD1, seedIdentity } from './helpers/sqliteD1';

/*
 * The notebook keeps whatever a person shares, whole (Adrian, 2026-12-16).
 * Through the real /mcp route: keep_this and list_kept, private to the caller,
 * open to a read-only token because a keep writes only to the caller's own
 * notebook. Then the page's own routes.
 */

const SHOP = 'acc-notebook';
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
    VALUES (?,?,?,?,'notebook',?,?,?,'account_owner')`)
    .run(`tok-${userId}`, SHOP, userId, `${userId}@test.dev`, await tokenHash(token), token.slice(0, 8), JSON.stringify(scopes));
}

async function makeDb() {
  const db = new SqliteD1('migrations');
  databases.push(db);
  seedIdentity(db, { userId: 'adrian', accountId: SHOP, role: 'owner' });
  seedIdentity(db, { userId: 'mei', accountId: SHOP, role: 'staff' });
  await addToken(db, 'tjmcp_notebook_adrian', 'adrian', ['inventory:read']);
  await addToken(db, 'tjmcp_notebook_meiiii', 'mei', ['inventory:read']);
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

const ADRIAN = 'tjmcp_notebook_adrian';
const MEI = 'tjmcp_notebook_meiiii';

describe('keep_this and list_kept', () => {
  it('keeps his exact words with what they are about, in one step, and reads them back', async () => {
    const db = await makeDb();
    const words = 'The Bulang from Lao Zhang tastes like walking into a forest after rain.\nI want people to sit with it.';
    const kept = await call(db, ADRIAN, 'keep_this', {
      words, about: [{ kind: 'tea', label: "Lao Zhang's Bulang", ref: 'T13' }, { kind: 'person', label: 'Lao Zhang' }],
      source_label: 'Make Teajia a joyful content machine',
    });
    expect(kept).toMatchObject({ kept: true, where: '/account/notebook' });
    expect(kept.entry).toMatchObject({ kind: 'words', words, source: 'assistant', source_label: 'Make Teajia a joyful content machine' });
    expect(db.sqlite.prepare('SELECT user_id, account_id, kept_by_token FROM notebook_entries').all())
      .toEqual([{ user_id: 'adrian', account_id: SHOP, kept_by_token: 'tok-adrian' }]);

    await call(db, ADRIAN, 'keep_this', { kind: 'photo', media_url: 'https://media.teajia.co/a.jpg', words: 'The courtyard at Enki', about: [{ kind: 'space', label: 'Enki' }] });
    expect((await call(db, ADRIAN, 'list_kept')).count).toBe(2);
    const byTea = await call(db, ADRIAN, 'list_kept', { about: 't13' });
    expect(byTea.entries.map((e: any) => e.kind)).toEqual(['words']);
    expect((await call(db, ADRIAN, 'list_kept', { kind: 'photo' })).entries[0].about).toEqual([{ kind: 'space', label: 'Enki' }]);
  });

  it('keeps each person\'s notebook to themselves', async () => {
    const db = await makeDb();
    await call(db, ADRIAN, 'keep_this', { words: 'Only mine.' });
    expect(await call(db, MEI, 'list_kept')).toMatchObject({ count: 0 });
  });

  it('refuses what cannot be kept as said, and keeps nothing', async () => {
    const db = await makeDb();
    expect(await call(db, ADRIAN, 'keep_this', { words: '   ' })).toMatchObject({ error: 'words_required' });
    expect(await call(db, ADRIAN, 'keep_this', { kind: 'photo' })).toMatchObject({ error: 'media_url_required' });
    expect(await call(db, ADRIAN, 'keep_this', { kind: 'film', media_url: 'http://plain.example/a.mp4' })).toMatchObject({ error: 'invalid_media_url' });
    expect(await call(db, ADRIAN, 'keep_this', { words: 'x', about: [{ kind: 'planet', label: 'Mars' }] })).toMatchObject({ error: 'invalid_about' });
    expect(db.sqlite.prepare('SELECT COUNT(*) AS n FROM notebook_entries').get()).toEqual({ n: 0 });
  });
});

describe('the notebook page routes', () => {
  const routes = notebookRoutes<{ DB: D1Database }>({
    requireUser: async request => {
      const userId = request.headers.get('Test-User');
      return userId ? { userId } : { error: new Response(null, { status: 401 }) };
    },
  });
  const route = (method: string) => routes.find(([m]) => m === method)![2];

  it('keeps what is written or spoken on the page, and lists it for that person only', async () => {
    const db = await makeDb();
    const env = { DB: db as unknown as D1Database };
    const post = (user: string | null, body: unknown) => route('POST')(new Request('https://t.test/api/me/notebook', {
      method: 'POST', headers: user ? { 'Test-User': user } : {}, body: JSON.stringify(body),
    }), env, {});
    expect((await post(null, { words: 'hi' })).status).toBe(401);
    expect((await post('adrian', { words: '' })).status).toBe(400);
    const spoken = await (await post('adrian', { words: 'Said at the table.', source: 'voice' })).json() as any;
    expect(spoken.entry).toMatchObject({ source: 'voice', words: 'Said at the table.' });
    // The page cannot claim an assistant kept it.
    const typed = await (await post('adrian', { words: 'Typed.', source: 'assistant' })).json() as any;
    expect(typed.entry.source).toBe('site');
    const list = await (await route('GET')(new Request('https://t.test/api/me/notebook', { headers: { 'Test-User': 'adrian' } }), env, {})).json() as any;
    expect(list.entries).toHaveLength(2);
    const mei = await (await route('GET')(new Request('https://t.test/api/me/notebook', { headers: { 'Test-User': 'mei' } }), env, {})).json() as any;
    expect(mei.entries).toHaveLength(0);
  });
});
