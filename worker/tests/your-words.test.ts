import { afterEach, describe, expect, it, vi } from 'vitest';
import worker from '../src/index';
import { SqliteD1, seedIdentity, signedToken } from './helpers/sqliteD1';
import { exactLine } from '../src/yourWords';
import { readWaitingTeaNotes } from '../src/teaNotes';
import type { TeaWords } from '../../src/lib/yourWords';

// "The place that all the words are saved ... so I can read them, highlight
// direct quotes, or just use AI to go through them" (Adrian, 2026-12-22).

const databases: SqliteD1[] = [];
afterEach(() => { databases.splice(0).forEach(db => db.close()); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

const LONG = 'The moment this tea hit my lips, I dropped into a state of appreciation.\n\nIt expresses a ginseng richness.';

async function shop() {
  const db = new SqliteD1('migrations'); databases.push(db);
  for (const userId of ['adrian', 'colleague']) seedIdentity(db, { userId, accountId: 'shop', bundles: ['catalog'] });
  const run = (sql: string, ...binds: any[]) => db.sqlite.prepare(sql).run(...binds);
  run("UPDATE account_members SET role = 'staff' WHERE user_id = 'colleague'");
  const { email } = db.sqlite.prepare("SELECT email FROM users WHERE id = 'adrian'").get() as { email: string };
  const page = JSON.stringify({ flavor: ['earthy'], notes: [{ id: 'p', text: LONG, starred: true }, { id: 'q', text: 'A guest said this', starred: true, sourceAuthor: 'Mei' }] });
  run("INSERT INTO products (id, account_id, product_name, given_name, type, status, tasting) VALUES ('shou', 'shop', 'Shou', 'Ginseng Shou', 'Shou', 'Active', ?)", page);
  run("INSERT INTO products (id, account_id, product_name, type, status) VALUES ('oolong', 'shop', 'Oolong', 'Oolong', 'Active')");
  const tasting = { notes: [{ id: 'n1', text: LONG, capturedAt: '2026-12-20T08:00:00Z' }, { id: 'n2', text: 'Words from a friend', sourceAuthor: 'Mei' }] };
  run('INSERT INTO customer_tasting_journal (id, account_id, user_id, product_id, product_name, note, tastings, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    'j1', 'shop', email, 'shou', 'Shou', JSON.stringify({ tasting, personalNote: `${LONG}\nWords from a friend` }), JSON.stringify([{ createdAt: '2026-12-20T08:00:00Z', tasting }]), '2026-12-20 08:00:00');
  const note = (id: string, tea: string, text: string, at: string, who = 'adrian') => run("INSERT INTO notes (id, account_id, tea_key, text, source_type, author_id, author_name, created_at) VALUES (?, 'shop', ?, ?, 'voice', ?, 'You', ?)", id, tea, text, who, at);
  note('good', 'oolong', 'It does taste very good.', '2026-12-15T10:00:00Z');
  note('ask', 'oolong', 'Give me all the numbers of the other cakes', '2026-12-14T10:00:00Z');
  note('theirs', 'oolong', 'Not his', '2026-12-16T10:00:00Z', 'colleague');
  const env = { DB: db, JWT_SECRET: 'fixture', ANTHROPIC_API_KEY: 'key', PROVIDER_LIMITER: { limit: async () => ({ success: true }) } };
  const call = async (method: string, path: string, body?: unknown, user = 'adrian') => worker.fetch(new Request(`https://test.dev/api/your-words${path}`, {
    method, body: body === undefined ? undefined : JSON.stringify(body),
    headers: { Authorization: `Bearer ${await signedToken('fixture', { sub: user, active_account_id: 'shop' })}`, 'X-Teajia-Account': 'shop', 'Content-Type': 'application/json' },
  }), env as never, {} as never);
  const words = async (user?: string) => ((await (await call('GET', '', undefined, user)).json()) as { teas: TeaWords[] }).teas;
  /** The next answer the reader gives; the body it was asked with comes back. */
  const reader = (answer: unknown, stop = 'end_turn') => {
    const asked: any[] = [];
    vi.stubGlobal('fetch', vi.fn(async (_url: string, init: RequestInit) => { asked.push(JSON.parse(String(init.body))); return Response.json({ stop_reason: stop, content: [{ type: 'text', text: JSON.stringify(answer) }] }); }));
    return asked;
  };
  const sort = async (tea: string, ...note_ids: string[]) => (await call('POST', '/sort-tea', { tea, note_ids })).json();
  return { db, run, env, call, words, reader, sort, note };
}

describe('your words', () => {
  it('gathers one person\'s words by tea, once each, and leaves out what others said', async () => {
    const { words } = await shop();
    const teas = await words();
    expect(teas.map(tea => [tea.name, tea.pieces.map(piece => [piece.text, piece.how, piece.onPage])])).toEqual([
      ['Ginseng Shou', [[LONG, 'tasting', true]]],
      ['Oolong', [['It does taste very good.', 'voice', false], ['Give me all the numbers of the other cakes', 'voice', false]]],
    ]);
    expect((await words('colleague')).map(tea => tea.pieces.map(piece => piece.text))).toEqual([['Not his']]);
  });

  it('keeps highlights on the words, joined, wherever the same words are kept', async () => {
    const { call, words, run } = await shop();
    const [{ pieces: [piece] }] = await words();
    const start = LONG.indexOf('ginseng');
    const marks = [{ start, quote: 'ginseng rich' }, { start: start + 8, quote: 'richness' }];
    expect(await (await call('PUT', '/highlights', { piece: piece.id, marks })).json()).toEqual({ marks: [{ start, quote: 'ginseng richness' }] });
    expect((await call('PUT', '/highlights', { piece: piece.id, marks }, 'colleague')).status).toBe(404);
    expect((await call('PUT', '/highlights', { piece: 'note:theirs', marks })).status).toBe(404);
    // Tasted again: the same words now stand in another place of that tasting.
    const again = JSON.stringify({ tasting: { notes: [{ id: 'new', text: `${LONG} Still.` }] } });
    run("UPDATE customer_tasting_journal SET note = ?, tastings = '[]' WHERE id = 'j1'", again);
    expect((await words()).find(tea => tea.id === 'shou')!.pieces.find(item => item.how === 'tasting')!.marks).toEqual([{ start, quote: 'ginseng richness' }]);
    // A changed text keeps a highlight whose words remain.
    await call('PUT', '/highlights', { piece: 'note:good', marks: [{ start: 8, quote: 'taste very good' }] });
    run("UPDATE notes SET text = 'Truly, it does taste very good.' WHERE id = 'good'");
    expect((await words())[1].pieces[0].marks).toEqual([{ start: 15, quote: 'taste very good' }]);
    await call('PUT', '/highlights', { piece: 'note:good', marks: [] });
    expect((await words())[1].pieces[0].marks).toEqual([]);
  });

  it('sets practical requests apart, once, and a choice by hand stands', async () => {
    const { call, words, reader, env, sort } = await shop();
    const asked = reader({ practical: [1] });
    expect(await sort('oolong', 'good', 'ask', 'theirs')).toEqual({ sorted: ['good', 'ask'], practical: ['ask'] });
    expect(asked[0].messages[0].content).not.toContain('Not his');
    expect((await words())[1].pieces.map(piece => piece.practical)).toEqual([false, true]);
    expect((await readWaitingTeaNotes(env as never, 'shop', 'adrian')).flatMap(tea => tea.notes.map(note => note.note_id))).toEqual(['good']);
    expect((await call('PUT', '/practical', { note_id: 'ask', practical: false })).status).toBe(200);
    expect((await call('PUT', '/practical', { note_id: 'theirs', practical: true })).status).toBe(404);
    expect(await sort('oolong', 'good', 'ask')).toEqual({ sorted: [], practical: [] });
    expect(asked).toHaveLength(1);
    expect((await words())[1].pieces[1].practical).toBe(false);
  });

  it('refuses legacy and malformed selections without sending any words', async () => {
    const { call, reader } = await shop();
    const asked = reader({ practical: [] });
    const selection = { tea: 'oolong', note_ids: ['good'] };
    expect((await call('POST', '/sort')).status).toBe(404);
    expect((await call('POST', '/sort', selection)).status).toBe(404);
    for (const body of [
      undefined, null, {}, { tea: 'oolong' }, { note_ids: ['good'] }, { ...selection, all: true },
      ...['', ' ', 42, 'sample:', 'other:Unfiled'].map(tea => ({ ...selection, tea })),
      ...[[], 'good', [null], [''], ['good', ' '], ['good', 'good'], ['good', 42], ['good', ...Array.from({ length: 100 }, (_, n) => String(n))]]
        .map(note_ids => ({ ...selection, note_ids })),
    ]) expect((await call('POST', '/sort-tea', body)).status).toBe(400);
    expect(asked).toHaveLength(0);
  });

  it('sends just the chosen visible notes on one tea for the signed-in writer and shop', async () => {
    const { db, run, note, reader, sort, words } = await shop();
    const asked = reader({ practical: [] });
    seedIdentity(db, { accountId: 'second', userId: 'adrian' });
    for (const id of ['deleted', 'copy', 'second-shop', 'late']) note(id, 'oolong', id, '2026-12-19T10:00:00Z');
    run("UPDATE notes SET source_type = 'manual' WHERE id = 'ask'");
    run("UPDATE notes SET deleted = 1 WHERE id = 'deleted'");
    run("UPDATE notes SET source_type = 'tasting' WHERE id = 'copy'");
    run("UPDATE notes SET account_id = 'second' WHERE id = 'second-shop'");
    note('blank', 'oolong', '   ', '2026-12-19T10:00:00Z');
    note('duplicate', 'oolong', 'It does taste   very good.', '2026-12-12T10:00:00Z');
    note('wrong-tea', 'shou', 'Quietly sweet', '2026-12-13T10:00:00Z');
    note('loose', 'missing', 'Loose words', '2026-12-11T10:00:00Z');
    expect((await words()).find(tea => tea.id === 'oolong')!.pieces.map(piece => piece.noteId)).toEqual(['late', 'good', 'ask']);
    const excluded = ['gone', 'deleted', 'blank', 'copy', 'duplicate', 'theirs', 'wrong-tea', 'second-shop', 'loose'];
    expect(await sort('oolong', ...excluded)).toEqual({ sorted: [], practical: [] });
    expect(await sort('missing', 'loose')).toEqual({ sorted: [], practical: [] });
    expect(asked).toHaveLength(0);
    expect(await sort('oolong', 'ask', ...excluded)).toEqual({ sorted: ['ask'], practical: [] });
    expect(asked).toHaveLength(1);
    expect(JSON.parse(asked[0].messages[0].content)).toEqual([{ n: 0, note: 'Give me all the numbers of the other cakes' }]);
    expect(db.sqlite.prepare('SELECT id FROM notes WHERE practical IS NOT NULL').all()).toEqual([{ id: 'ask' }]);
  });

  it('accepts 100 notes without filling the batch from the rest of the tea', async () => {
    const { note, reader, sort } = await shop();
    const asked = reader({ practical: [99] });
    const ids = Array.from({ length: 100 }, (_, n) => 'manual-' + n);
    ids.forEach(id => note(id, 'oolong', id, '2026-12-13T10:00:00Z'));
    expect(await sort('oolong', ...ids)).toEqual({ sorted: ids, practical: [ids[99]] });
    expect(asked).toHaveLength(1);
    expect(JSON.parse(asked[0].messages[0].content)).toHaveLength(100);
  });

  it('sorts a sample by its visible id and follows it into Stock without accepting the old id', async () => {
    const { run, reader, sort, words } = await shop();
    const asked = reader({ practical: [0] });
    run("INSERT INTO tea_compass_entries (id, account_id, user_id, name) VALUES ('bud', 'shop', 'adrian', 'Rain bud')");
    run("UPDATE notes SET tea_key = NULL, compass_entry_id = 'bud' WHERE id IN ('good', 'ask')");
    expect((await words()).find(tea => tea.sampleId === 'bud')!.id).toBe('sample:bud');
    expect(await sort('sample:bud', 'good')).toEqual({ sorted: ['good'], practical: ['good'] });
    run("UPDATE tea_compass_entries SET draft_product_id = 'shou' WHERE id = 'bud'");
    expect((await words()).find(tea => tea.sampleId === 'bud')!.id).toBe('shou');
    expect(await sort('sample:bud', 'ask')).toEqual({ sorted: [], practical: [] });
    expect(asked).toHaveLength(1);
    expect(await sort('shou', 'ask')).toEqual({ sorted: ['ask'], practical: ['ask'] });
    expect(asked).toHaveLength(2);
  });

  it('keeps manual choices and discards stale results while the reader is working', async () => {
    const { db, run, call, note, sort } = await shop();
    note('edited', 'oolong', 'Earlier', '2026-12-13T10:00:00Z');
    note('moved', 'oolong', 'Now elsewhere', '2026-12-12T10:00:00Z');
    const during = vi.fn(async () => {
      await call('PUT', '/practical', { note_id: 'good', practical: false });
      run("UPDATE notes SET text = 'New words' WHERE id = 'edited'");
      run("UPDATE notes SET tea_key = 'shou' WHERE id = 'moved'");
      return Response.json({ stop_reason: 'end_turn', content: [{ type: 'text', text: JSON.stringify({ practical: [0, 1, 2, 3] }) }] });
    });
    vi.stubGlobal('fetch', during);
    expect(await sort('oolong', 'good', 'ask', 'edited', 'moved')).toEqual({ sorted: ['ask'], practical: ['ask'] });
    expect(during).toHaveBeenCalledOnce();
    expect(db.sqlite.prepare('SELECT id, practical FROM notes WHERE practical IS NOT NULL ORDER BY id').all()).toEqual([
      { id: 'ask', practical: 1 }, { id: 'good', practical: 0 },
    ]);
  });

  it('keeps provider and permission checks and leaves notes untouched on a failed answer', async () => {
    const { db, env, call, reader } = await shop();
    const body = { tea: 'oolong', note_ids: ['good'] };
    const asked = reader({ practical: [0] }, 'refusal');
    seedIdentity(db, { accountId: 'shop', userId: 'visitor', role: 'staff', bundles: [] });
    expect((await call('POST', '/sort-tea', body, 'visitor')).status).toBe(403);
    expect((await call('POST', '/sort-tea', body)).status).toBe(502);
    env.PROVIDER_LIMITER.limit = async () => ({ success: false });
    expect((await call('POST', '/sort-tea', body)).status).toBe(429);
    env.ANTHROPIC_API_KEY = '';
    expect((await call('POST', '/sort-tea', body)).status).toBe(503);
    expect(asked).toHaveLength(1);
    expect(db.sqlite.prepare("SELECT practical FROM notes WHERE id = 'good'").get()).toEqual({ practical: null });
  });

  it('keeps a subject under its own name, its points marked as Claude\'s and never sent as his words', async () => {
    const { env, words, reader, call, db } = await shop();
    const sync = async (notes: unknown[], user = 'adrian') => worker.fetch(new Request('https://test.dev/api/notes/sync', {
      method: 'POST', body: JSON.stringify({ notes }),
      headers: { Authorization: `Bearer ${await signedToken('fixture', { sub: user, active_account_id: 'shop' })}`, 'X-Teajia-Account': 'shop', 'Content-Type': 'application/json' },
    }), env as never, {} as never);
    const said = (id: string, text: string, subject_point: string, created_at: string) => ({ id, text, source_type: 'voice', author_name: 'You', created_at, subject: 'Weather words', subject_point });
    const first = said('w1', 'It rained on the roof all night.', 'Rain comes first', '2026-10-01T08:00:00Z');
    expect((await sync([first, said('w2', 'Then the sun came through.', 'Sun comes second', '2026-11-01T08:00:00Z')])).status).toBe(200);
    // A phone that knows nothing of subjects saves the note again: its place stays.
    const { subject: _subject, subject_point: _point, ...old } = first;
    await sync([old]);
    const subject = (await words()).find(tea => tea.id === 'subject:Weather words')!;
    expect([subject.name, subject.productId, subject.pieces.map(piece => [piece.text, piece.point, piece.at])]).toEqual(['Weather words', null, [
      ['It rained on the roof all night.', 'Rain comes first', '2026-10-01T08:00:00Z'], ['Then the sun came through.', 'Sun comes second', '2026-11-01T08:00:00Z'],
    ]]);
    // Words added later join their point; words without one never read as under it.
    await sync([said('w3', 'The gutter sang.', 'Rain comes first', '2026-12-01T08:00:00Z'), { ...said('w4', 'Only grey.', '', '2026-12-02T08:00:00Z') }, { ...said('w5', 'Fog in this cup.', 'Fog', '2026-12-03T08:00:00Z'), tea_key: 'oolong' }]);
    const place = async () => (await words()).find(tea => tea.id === 'subject:Weather words')!.pieces.map(piece => [piece.noteId, piece.point]);
    expect(await place()).toEqual([['w4', undefined], ['w1', 'Rain comes first'], ['w3', 'Rain comes first'], ['w2', 'Sun comes second']]);
    expect((await words()).find(tea => tea.id === 'oolong')!.pieces.find(piece => piece.noteId === 'w5')!.point).toBeUndefined();
    // Changed words lose the point that was made from the old ones.
    await sync([{ ...old, id: 'w3', text: 'The gutter was silent.' }]);
    expect(await place()).toContainEqual(['w3', undefined]);
    expect(db.sqlite.prepare("SELECT DISTINCT visibility FROM notes WHERE subject IS NOT NULL").all()).toEqual([{ visibility: 'private' }]);
    expect(JSON.stringify(await words('colleague'))).not.toContain('rained');
    const asked = reader({ say: 'Rain.', lines: [] });
    await call('POST', '/ask', { kind: 'ask', question: 'What of the weather?' });
    expect(JSON.stringify(asked[0])).toContain('rained on the roof');
    expect(JSON.stringify(asked[0])).not.toContain('Rain comes first');
  });

  it('answers only with lines that are really there', async () => {
    const { call, reader } = await shop();
    const asked = reader({ say: 'In one place.', lines: [{ n: 0, line: 'I dropped into a state of appreciation.' }, { n: 0, line: 'I floated away.' }, { n: 9, line: 'It does taste very good.' }] });
    const answer = await (await call('POST', '/ask', { kind: 'ask', question: 'How does it feel?' })).json();
    expect(answer).toEqual({ say: 'In one place.', lines: [{ tea: 'shou', name: 'Ginseng Shou', at: '2026-12-20 08:00:00', quote: 'I dropped into a state of appreciation.' }] });
    expect(JSON.stringify(asked[0])).not.toContain('Not his');
    await call('POST', '/ask', { kind: 'best', tea: 'oolong' });
    expect(JSON.stringify(asked[1].system)).not.toContain('dropped into');
    expect((await call('POST', '/ask', { kind: 'write', tea: 'nowhere' })).status).toBe(404);
    expect((await call('POST', '/ask', { kind: 'ask', question: ' ' })).status).toBe(400);
    reader({ say: 'Half', lines: [] }, 'max_tokens');
    expect((await call('POST', '/ask', { kind: 'ask', question: 'Again?' })).status).toBe(502);
  });

  it('finds a line through curly quotes and line breaks', () => {
    expect(exactLine('It’s a\nbeautiful feeling (yes).', "It's a beautiful feeling (yes).")).toBe('It’s a\nbeautiful feeling (yes).');
    expect(exactLine('Rain.', 'Sun.')).toBeNull();
  });
});
