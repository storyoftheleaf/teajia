import { afterEach, describe, expect, it, vi } from 'vitest';
import worker from '../src/index';
import { SqliteD1, seedIdentity, signedToken } from './helpers/sqliteD1';
import { readWaitingTeaNotes, setNotesUsed } from '../src/teaNotes';

// "How does it know that I left a note and it needs to be integrated?" (Adrian,
// 2026-12-22): a note waits until its words are used, and his alone to read.

const databases: SqliteD1[] = [];
afterEach(() => { databases.splice(0).forEach(db => db.close()); vi.restoreAllMocks(); });

function shop() {
  const db = new SqliteD1('migrations'); databases.push(db);
  for (const userId of ['adrian', 'colleague']) seedIdentity(db, { userId, accountId: 'shop', bundles: ['catalog'] });
  const tea = (id: string) => db.sqlite.prepare("INSERT INTO products (id, account_id, product_name, type, status) VALUES (?, 'shop', ?, 'Oolong', 'Active')").run(id, `Tea ${id}`);
  tea('oolong'); tea('other');
  const objects = new Map<string, ArrayBuffer>();
  const env = {
    DB: db, JWT_SECRET: 'fixture', AI: { run: async () => ({ text: 'Tastes of wet stone.' }) }, PROVIDER_LIMITER: { limit: async () => ({ success: true }) },
    MEDIA_BUCKET: {
      put: async (key: string, bytes: ArrayBuffer) => { objects.set(key, bytes); },
      head: async (key: string) => (objects.has(key) ? {} : null),
      get: async (key: string) => { const bytes = objects.get(key); return bytes ? { arrayBuffer: async () => bytes } : null; },
      delete: async (key: string) => { objects.delete(key); },
    },
  };
  const call = async (path: string, body: unknown, user = 'adrian') => worker.fetch(new Request(`https://test.dev${path}`, {
    method: 'POST', body: body instanceof FormData ? body : JSON.stringify(body),
    headers: { Authorization: `Bearer ${await signedToken('fixture', { sub: user, active_account_id: 'shop' })}`, 'X-Teajia-Account': 'shop', ...(body instanceof FormData ? {} : { 'Content-Type': 'application/json' }) },
  }), env as never, {} as never);
  const waiting = (user = 'adrian') => readWaitingTeaNotes(env as never, 'shop', user);
  return { db, env, objects, call, waiting };
}

describe('notes left on teas', () => {
  it('keeps a recording on a tea in Stock as a waiting note, with its sound, and once only', async () => {
    const { db, env, objects, call, waiting } = shop();
    const form = new FormData();
    form.set('file', new File([new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 1, 2])], 'note.webm', { type: 'audio/webm' }));
    const { recording_id: id } = await (await call('/api/transcribe', form)).json();
    const attach = (product_id: string, user?: string) => call(`/api/transcriptions/${id}/attach`, { product_id }, user);
    expect((await attach('missing')).status).toBe(404);
    expect((await attach('oolong', 'colleague')).status).toBe(404);
    expect((await attach('oolong')).status).toBe(200);
    expect((await attach('oolong')).status).toBe(200);
    expect((await attach('other')).status).toBe(409);
    expect(await waiting()).toMatchObject([{ product_id: 'oolong', name: 'Tea oolong', notes: [{ note_id: `recording-${id}`, words: 'Tastes of wet stone.', how: 'voice' }] }]);
    expect(await waiting('colleague')).toEqual([]);
    db.sqlite.prepare("UPDATE private_recordings SET expires_at = datetime('now', '-1 day')").run();
    await worker.scheduled({} as ScheduledEvent, env as never, {} as ExecutionContext);
    expect(objects.size).toBe(1);
  });

  it('stops waiting once used, and waits again when its words change or it is put back', async () => {
    const { env, call, waiting } = shop();
    const note = (text: string) => ({ notes: [{ id: 'typed', tea_key: 'oolong', text, source_type: 'manual', author_name: 'You', created_at: '2026-12-22T10:00:00Z' }] });
    expect((await call('/api/notes/sync', note('Good in the rain.'))).status).toBe(200);
    expect(await setNotesUsed(env as never, 'shop', 'colleague', ['typed'], true)).toEqual([]);
    const used = async (value: unknown) => (await call('/api/notes/used', { note_ids: ['typed'], used: value })).json();
    expect(await used(true)).toEqual({ changed: ['typed'] });
    expect(await waiting()).toEqual([]);
    await call('/api/notes/sync', note('Good in the rain.'));
    expect(await waiting()).toEqual([]);
    await call('/api/notes/sync', note('Good in the rain, with friends.'));
    expect(await waiting()).toHaveLength(1);
    await used(true);
    expect(await used(false)).toEqual({ changed: ['typed'] });
    expect(await waiting()).toHaveLength(1);
    expect((await call('/api/notes/used', { note_ids: ['typed'] })).status).toBe(400);
  });

  it('follows a sample into Stock, and leaves out tasting copies', async () => {
    const { db, waiting } = shop();
    db.sqlite.prepare("INSERT INTO tea_compass_entries (id, account_id, user_id, name) VALUES ('sample', 'shop', 'adrian', 'Rain bud')").run();
    const add = (id: string, type: string) => db.sqlite.prepare("INSERT INTO notes (id, account_id, compass_entry_id, text, source_type, author_id, author_name) VALUES (?, 'shop', 'sample', 'Words', ?, 'adrian', 'You')").run(id, type);
    add('spoken', 'voice'); add('copy', 'tasting');
    expect(await waiting()).toMatchObject([{ product_id: null, curate_tea_id: 'sample', name: 'Rain bud', notes: [{ note_id: 'spoken' }] }]);
    db.sqlite.prepare("UPDATE tea_compass_entries SET draft_product_id = 'oolong' WHERE id = 'sample'").run();
    expect(await waiting()).toMatchObject([{ product_id: 'oolong', curate_tea_id: 'sample' }]);
  });
});
