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
  return { db, run, env, call, words, reader };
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
    const { call, words, reader, env } = await shop();
    const asked = reader({ practical: [0] });
    await words();
    await call('PUT', '/highlights', { piece: 'note:good', marks: [{ start: 8, quote: 'taste very good' }] });
    expect((await call('PUT', '/practical', { note_id: 'good', practical: true })).status).toBe(200);
    expect((await call('POST', '/sort')).status).toBe(400);
    expect(asked).toHaveLength(0);
    expect(await (await call('POST', '/sort', { note_ids: ['ask', 'theirs', 'good'] })).json()).toEqual({ sorted: ['ask'], practical: ['ask'] });
    expect(asked[0].messages[0].content).not.toContain('Not his');
    expect(asked[0].messages[0].content).not.toContain('taste very good');
    expect((await words())[1].pieces.map(piece => piece.practical)).toEqual([true, true]);
    await call('PUT', '/practical', { note_id: 'good', practical: false });
    expect((await readWaitingTeaNotes(env as never, 'shop', 'adrian')).flatMap(tea => tea.notes.map(note => note.note_id))).toEqual(['good']);
    expect((await call('PUT', '/practical', { note_id: 'ask', practical: false })).status).toBe(200);
    expect((await call('PUT', '/practical', { note_id: 'theirs', practical: true })).status).toBe(404);
    await call('POST', '/sort', { note_ids: ['good', 'ask'] });
    expect(asked).toHaveLength(1);
    expect((await words())[1].pieces[1].practical).toBe(false);
  });

  it('answers only with lines that are really there', async () => {
    const { call, reader, words } = await shop();
    const asked = reader({ say: 'In one place.', lines: [{ n: 0, line: 'I dropped into a state of appreciation.' }, { n: 0, line: 'I floated away.' }, { n: 9, line: 'It does taste very good.' }] });
    const answer = await (await call('POST', '/ask', { kind: 'ask', question: 'How does it feel?', tea: 'shou' })).json();
    expect(answer).toEqual({ say: 'In one place.', lines: [{ tea: 'shou', pieceId: (await words())[0].pieces[0].id, name: 'Ginseng Shou', at: '2026-12-20 08:00:00', quote: 'I dropped into a state of appreciation.' }] });
    expect(JSON.stringify(asked[0])).not.toContain('Not his');
    expect((await call('POST', '/ask', { kind: 'ask', question: 'Unscoped' })).status).toBe(400);
    expect((await call('POST', '/ask', { kind: 'best', tea: 'oolong' })).status).toBe(404);
    expect(asked).toHaveLength(1);
    await call('PUT', '/practical', { note_id: 'good', practical: false });
    await call('POST', '/ask', { kind: 'best', tea: 'oolong' });
    expect(JSON.stringify(asked[1].system)).not.toContain('dropped into');
    expect((await call('POST', '/ask', { kind: 'write', tea: 'nowhere' })).status).toBe(404);
    expect((await call('POST', '/ask', { kind: 'ask', question: ' ' })).status).toBe(400);
    reader({ say: 'Half', lines: [] }, 'max_tokens');
    expect((await call('POST', '/ask', { kind: 'ask', question: 'Again?', tea: 'shou' })).status).toBe(502);
  });

  it('keeps identical tasting lines tied to each exact source and withholds unrelated text', async () => {
    const { call, reader, run } = await shop();
    const sitting = (id: string, text: string, createdAt: string) => ({
      id, createdAt, tasting: { notes: [{ id: 'impression', text, capturedAt: createdAt }] },
    });
    run("UPDATE customer_tasting_journal SET tastings = ? WHERE id = 'j1'", JSON.stringify([
      sitting('newer', 'soft  wood finish', '2026-12-23T08:00:00Z'),
      sitting('older', 'soft  wood finish', '2026-12-22T08:00:00Z'),
      sitting('operations', 'Supplier is Private Orchard and the cost is 99.', '2026-12-24T08:00:00Z'),
      sitting('long', `${'x'.repeat(1500)} outside the excerpt`, '2026-12-21T08:00:00Z'),
    ]));
    const asked = reader({ say: 'Grounded.', lines: [
      { n: 1, line: 'soft wood finish' }, { n: 1, line: 'soft wood finish' }, { n: 0, line: 'soft wood finish' }, { n: 2, line: 'outside the excerpt' },
    ] });
    const response = await (await call('POST', '/ask', { kind: 'ask', tea: 'shou', question: 'What did I taste?' })).json() as any;
    expect(response.lines.map((line: { pieceId: string; quote: string }) => [line.pieceId, line.quote])).toEqual([
      ['tasting:j1:sitting:older:impression', 'soft  wood finish'],
      ['tasting:j1:sitting:newer:impression', 'soft  wood finish'],
    ]);
    const sent = JSON.stringify(asked[0]);
    expect(sent).not.toMatch(/Private Orchard|It does taste very good|outside the excerpt|2026-12-22|cache_control|tasting:older/);
    reader({ say: 'Invented draft.', lines: [{ n: 2, line: 'outside the excerpt' }] });
    expect(await (await call('POST', '/ask', { kind: 'write', tea: 'shou' })).json()).toEqual({
      say: 'No source line could be verified for this answer.', lines: [],
    });
  });

  it('keeps two identified sittings within one journal row and carries over the legacy highlight', async () => {
    const { call, reader, words, run } = await shop();
    const text = 'soft wood finish';
    const sitting = (id: string, date: string) => ({
      id, createdAt: date, tasting: { notes: [{ id: `note-${id}`, text, capturedAt: date }] },
    });
    const older = sitting('older', '2026-12-22T08:00:00Z');
    const newer = sitting('newer', '2026-12-23T08:00:00Z');
    run("UPDATE customer_tasting_journal SET tastings = ? WHERE id = 'j1'", JSON.stringify([older, newer]));
    run("INSERT INTO word_highlights (account_id, user_id, piece_id, marks) VALUES ('shop', 'adrian', 'tasting:j1:sitting-0', ?)",
      JSON.stringify([{ start: 0, quote: 'soft wood' }]));
    expect((await words())[0].pieces.filter(piece => piece.text === text).map(piece => [piece.id, piece.marks])).toEqual([
      ['tasting:j1:sitting:newer:note-newer', []],
      ['tasting:j1:sitting:older:note-older', [{ start: 0, quote: 'soft wood' }]],
    ]);
    reader({ say: 'From the older sitting.', lines: [{ n: 1, line: text }] });
    const response = await (await call('POST', '/ask', { kind: 'best', tea: 'shou' })).json() as any;
    expect(response.lines[0].pieceId).toBe('tasting:j1:sitting:older:note-older');
  });

  it('finds a line through curly quotes and line breaks', () => {
    expect(exactLine('It’s a\nbeautiful feeling (yes).', "It's a beautiful feeling (yes).")).toBe('It’s a\nbeautiful feeling (yes).');
    expect(exactLine('Rain.', 'Sun.')).toBeNull();
  });
});
