import { afterEach, describe, expect, it } from 'vitest';
import worker from '../src/index';
import { SqliteD1, seedIdentity } from './helpers/sqliteD1';

/*
 * A talk with someone who wants a tea space becomes a private proposal, through
 * the real /mcp route and the page's own route. What matters: their quotes are
 * theirs, a price is only ever one the owner said, the talk is not kept, and
 * nobody reads a proposal without its open link.
 */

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

const OWNER = 'tjmcp_prop_owner';
const OTHER = 'tjmcp_prop_other';
const READER = 'tjmcp_prop_reads';

async function makeDb() {
  const db = new SqliteD1('migrations');
  databases.push(db);
  for (const [token, user, account, scopes] of [
    [OWNER, 'owner', 'acc-one', ['sales:write']], [OTHER, 'other', 'acc-two', ['sales:write']], [READER, 'reader', 'acc-one', ['sales:read']],
  ] as const) {
    seedIdentity(db, { userId: user, accountId: account, role: 'owner' });
    db.sqlite.prepare("UPDATE users SET platform_role = 'platform_owner' WHERE id = ?").run(user);
    db.sqlite.prepare(`INSERT INTO mcp_tokens (id,account_id,user_id,user_email,label,token_hash,token_prefix,scopes,creator_tier)
      VALUES (?,?,?,?,'proposals',?,?,?,'account_owner')`)
      .run(`tok-${user}`, account, user, `${user}@test.dev`, await tokenHash(token), token.slice(0, 8), JSON.stringify(scopes));
  }
  return db;
}

const send = (db: SqliteD1, request: Request) =>
  worker.fetch(request, { DB: new AsyncD1(db), APP_URL: 'https://www.teajia.com' } as any, { waitUntil() {}, passThroughOnException() {} } as any);

async function call(db: SqliteD1, name: string, args: Record<string, unknown> = {}, token = OWNER) {
  const response = await send(db, new Request('https://worker.test/mcp', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }),
  }));
  const body = await response.json() as any;
  if (body.error) return { rpcError: body.error };
  return JSON.parse(body.result?.content?.[0]?.text ?? '{}');
}
const read = (db: SqliteD1, url: string) => send(db, new Request(`https://worker.test/api/public/proposals/${url.split('/').pop()}`));

async function confirmed(db: SqliteD1, name: string, args: Record<string, unknown>) {
  const preview = await call(db, name, args);
  expect(preview.confirmation_token, JSON.stringify(preview)).toBeTruthy();
  return call(db, name, { confirm: preview.confirmation_token });
}

const TALK = "Mara: It's small, you know. I want people to go quiet when they step in. The old fig stays, my father planted it.";
const DRAFT = {
  client_name: 'Mara', title: 'A courtyard in Fremantle', talked_on: '2026-12-09', talk: TALK,
  heard: ['I want people to go quiet when they step in.'], purpose: 'Six people sit with tea at the end of the day.',
  kept: ['The old fig'], brings: [{ title: 'The look', words: 'One low table of old wood.', photo: '/photos/tea-spaces/intaaya-table.webp' }],
};
const draft = async (db: SqliteD1) => (await confirmed(db, 'write_space_proposal', DRAFT)).proposal_id as string;
const price = { amount: 0, currency: 'aud', said_by_owner: true };

describe('client proposals', () => {
  it('writes nothing until confirmed, names what the talk left open, and never keeps the talk', async () => {
    const db = await makeDb();
    const preview = await call(db, 'write_space_proposal', DRAFT);
    expect(preview.preview).toMatchObject({ action: 'new_proposal', still_open: ['steps', 'after', 'price'], client_sees_it_now: false });
    expect(db.sqlite.prepare('SELECT COUNT(*) AS n FROM client_proposals').get()).toEqual({ n: 0 });
    await call(db, 'write_space_proposal', { confirm: preview.confirmation_token });
    const kept = JSON.stringify([
      db.sqlite.prepare('SELECT * FROM client_proposals').all(),
      db.sqlite.prepare('SELECT * FROM mcp_confirmation_tickets').all(),
      db.sqlite.prepare('SELECT * FROM activity_logs').all(),
    ]);
    expect(kept).toContain('go quiet when they step in');
    expect(kept).not.toContain('my father planted it');
  });

  it.each([
    ['a quote they never said', { heard: ['I want a temple of silence.'] }, 'not_their_words'],
    ['a quote cut out of a longer word', { heard: ['eople to go quiet'] }, 'not_their_words'],
    ['a quote with no talk to check it against', { talk: undefined }, 'talk_required'],
    ['a price the owner did not say', { price: { amount: 18500, currency: 'AUD', said_by_owner: false } }, 'price_not_said'],
    ['a price with no currency the shop knows', { price: { ...price, currency: 'UNK' } }, 'price_currency'],
    ['an em dash', { purpose: 'Quiet \u2014 and tea.' }, 'no_em_dash'],
    ['another shop\'s photograph', { cover: 'https://media.teajia.co/accounts/acc-two/a.webp' }, 'photo_not_ours'],
    ['a day that does not exist', { talked_on: '2026-02-31' }, 'talked_on'],
    ['a space that is not shown', { like_space_id: 'nowhere' }, 'space_not_shown'],
  ])('refuses %s', async (_name, change, error) => {
    expect(await call(await makeDb(), 'write_space_proposal', { ...DRAFT, ...change })).toMatchObject({ error });
  });

  it('matches their words through commas, capitals and curly quotes', async () => {
    const preview = await call(await makeDb(), 'write_space_proposal', { ...DRAFT, heard: ['It\u2019s small you know'] });
    expect(preview.preview.proposal.heard).toEqual(['It\u2019s small you know']);
  });

  it('changes only the parts given, keeps a typed zero, and refuses to write over a newer version', async () => {
    const db = await makeDb();
    const id = await draft(db);
    const stale = await call(db, 'write_space_proposal', { proposal_id: id, purpose: 'Old idea.' });
    await confirmed(db, 'write_space_proposal', { proposal_id: id, price });
    expect(await call(db, 'write_space_proposal', { confirm: stale.confirmation_token })).toMatchObject({ error: 'proposal_changed' });
    const { proposal, still_open } = await call(db, 'get_space_proposal', { proposal_id: id });
    expect(proposal).toMatchObject({ purpose: DRAFT.purpose, heard: DRAFT.heard, price: { amount: 0, currency: 'AUD' } });
    expect(still_open).toEqual(['steps', 'after']);
  });

  it('opens to its link only, follows a change on the same link, and is gone once closed', async () => {
    const db = await makeDb();
    const id = await draft(db);
    expect((await call(db, 'list_space_proposals')).proposals[0].url).toBeNull();
    const { url } = await confirmed(db, 'share_space_proposal', { proposal_id: id });
    expect(url).toMatch(/^https:\/\/www\.teajia\.com\/proposal\/[0-9a-f]{32}$/);
    expect((await confirmed(db, 'share_space_proposal', { proposal_id: id })).url).toBe(url);

    await confirmed(db, 'write_space_proposal', { proposal_id: id, title: 'The fig courtyard' });
    const response = await read(db, url);
    expect(response.headers.get('X-Robots-Tag')).toContain('noindex');
    expect(response.headers.get('Cache-Control')).toBe('private, no-store');
    const { proposal } = await response.json() as any;
    expect(proposal).toMatchObject({ client_name: 'Mara', title: 'The fig courtyard', price: null, like: null });
    expect(Object.keys(proposal).sort()).toEqual(
      ['after', 'brings', 'client_name', 'cover', 'heard', 'kept', 'like', 'price', 'purpose', 'steps', 'talked_on', 'title', 'whatsapp']);

    await confirmed(db, 'share_space_proposal', { proposal_id: id, close: true });
    expect((await read(db, url)).status).toBe(404);
    expect((await confirmed(db, 'share_space_proposal', { proposal_id: id })).url).not.toBe(url);
  });

  it('will not share a proposal that does not say what the space is for', async () => {
    const db = await makeDb();
    const id = await draft(db);
    await confirmed(db, 'write_space_proposal', { proposal_id: id, purpose: null });
    expect(await call(db, 'share_space_proposal', { proposal_id: id })).toMatchObject({ error: 'proposal_unfinished' });
  });

  it('is Teajia’s alone: another shop’s owner has none of it', async () => {
    const db = await makeDb();
    const id = await draft(db);
    db.sqlite.exec("UPDATE users SET platform_role = NULL WHERE id = 'owner'");
    for (const [tool, args] of [['write_space_proposal', DRAFT], ['list_space_proposals', {}], ['get_space_proposal', { proposal_id: id }], ['share_space_proposal', { proposal_id: id }]] as const) {
      expect(await call(db, tool, args), tool).not.toHaveProperty('confirmation_token');
      expect(JSON.stringify(await call(db, tool, args)), tool).not.toContain('Mara');
    }
  });

  it('shows a space beside it only when Teajia set it up', async () => {
    const db = await makeDb();
    db.sqlite.exec(`UPDATE accounts SET personal_inventory_user_id = 'other', owner_user_id = 'other' WHERE id = 'acc-two';
      INSERT INTO saved_locations (id, account_id, name, address, is_host_table, shown_on_spaces) VALUES ('hall', 'acc-two', 'Hall', '', 1, 1);
      INSERT INTO tea_space_pages (place_id, account_id, line) VALUES ('hall', 'acc-two', 'By the sea.')`);
    expect(await call(db, 'write_space_proposal', { ...DRAFT, like_space_id: 'hall' })).toMatchObject({ error: 'space_not_shown' });
    db.sqlite.exec("UPDATE tea_space_pages SET keeper = 'Hall House'");
    const { proposal_id } = await confirmed(db, 'write_space_proposal', { ...DRAFT, like_space_id: 'hall' });
    const { url } = await confirmed(db, 'share_space_proposal', { proposal_id });
    expect((await (await read(db, url)).json() as any).proposal.like).toEqual({ id: 'hall', name: 'Hall', line: 'By the sea.', photo: null });
  });

  it('stays inside its own shop, and a read-only key cannot write', async () => {
    const db = await makeDb();
    const id = await draft(db);
    expect((await call(db, 'list_space_proposals', {}, OTHER)).proposals).toEqual([]);
    for (const tool of ['get_space_proposal', 'share_space_proposal', 'write_space_proposal']) {
      expect(await call(db, tool, { proposal_id: id }, OTHER)).toMatchObject({ error: 'proposal_not_found' });
    }
    expect((await call(db, 'get_space_proposal', { proposal_id: id }, READER)).proposal.title).toBe(DRAFT.title);
    expect(JSON.stringify(await call(db, 'write_space_proposal', DRAFT, READER))).toMatch(/scope/i);
  });
});
