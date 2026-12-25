import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import worker from '../src/index';
import { SqliteD1, seedIdentity, signedToken } from './helpers/sqliteD1';

// Tea spaces, step 3: one page of spaces. A shown tea house by its name, with
// its spaces; a host's own space only once they turn it on, and then by its
// name, area, words and photographs, with whose it is: the area, never the
// point (Adrian, 2026-12-04).

const SECRET = 'tea-spaces-page-secret';
let db: SqliteD1;

beforeEach(() => {
  db = new SqliteD1('migrations');
  seedIdentity(db, { userId: 'mei', accountId: 'mei-home' });
  seedIdentity(db, { userId: 'owner', accountId: 'shop' });
  seedIdentity(db, { userId: 'house-owner', accountId: 'house' });
  seedIdentity(db, { userId: 'hidden-owner', accountId: 'hidden-house' });
  db.exec(`
    UPDATE accounts SET personal_inventory_user_id = 'mei', owner_user_id = 'mei', host_approved_at = '2026-11-27' WHERE id = 'mei-home';
    UPDATE users SET host_approved_at = '2026-11-27' WHERE id = 'mei';
    UPDATE accounts SET name = 'The Leaf House', slug = 'the-leaf-house' WHERE id = 'house';
    UPDATE accounts SET name = 'Not Yet House', slug = 'not-yet' WHERE id = 'hidden-house';
    INSERT INTO tea_house_pages (house_account_id, account_id, is_shown, position) VALUES ('house', 'shop', 1, 0), ('hidden-house', 'shop', 0, 1);
    INSERT INTO venues (id, account_id, name, address) VALUES ('v1', 'house', 'The Leaf House', '1 Jalan House');
    INSERT INTO venue_spaces (id, account_id, venue_id, name, sort_order) VALUES
      ('vs2', 'house', 'v1', 'The quiet room', 2), ('vs1', 'house', 'v1', 'The long table', 1);
    INSERT INTO contributors (id, account_id, user_id, display_name, is_published, links) VALUES
      ('mei-lin', 'shop', 'mei', 'Mei Lin', 1, '[]');
    INSERT INTO saved_locations (id, name, address, map_link, account_id, is_host_table, area_hint, shown_on_spaces) VALUES
      ('garden', 'The garden room', '12 Jalan Secret', 'https://maps.example/secret', 'mei-home', 1, 'Ubud, near the market', 0),
      ('tearoom', 'The tea room', '12 Jalan Secret', NULL, 'mei-home', 1, 'Ubud, by the river', 0);
  `);
});
afterEach(() => db.close());

async function send(path: string, init: { method?: string; body?: unknown; user?: string } = {}) {
  const headers = new Headers();
  if (init.user) {
    headers.set('Authorization', `Bearer ${await signedToken(SECRET, {
      sub: init.user, email: `${init.user}@test.dev`, name: init.user, active_account_id: `${init.user}-home`, platform_role: null,
    })}`);
  }
  if (init.body !== undefined) headers.set('Content-Type', 'application/json');
  return worker.fetch(new Request(`https://worker.test${path}`, {
    method: init.method ?? 'GET', headers, body: init.body === undefined ? undefined : JSON.stringify(init.body),
  }), { DB: db, JWT_SECRET: SECRET } as never, { waitUntil() {} } as never);
}

describe('the tea spaces page', () => {
  it('names a shown house and its spaces, and leaves a host’s spaces off until they turn one on', async () => {
    expect(await (await send('/api/tea-spaces')).json()).toEqual({
      houses: [{ name: 'The Leaf House', slug: 'the-leaf-house', spaces: ['The long table', 'The quiet room'] }],
      spaces: [],
    });

    const on = await send('/api/me/your-table/garden/shown', { method: 'PUT', body: { shown: true }, user: 'mei' });
    expect(on.status, await on.clone().text()).toBe(200);
    expect((await on.json()).places.find((place: { id: string }) => place.id === 'garden')).toMatchObject({ shown: true });

    const page = await send('/api/tea-spaces');
    const text = await page.clone().text();
    expect((await page.json()).spaces).toEqual([
      { id: 'garden', name: 'The garden room', area: 'Ubud, near the market', line: null, room: null, table: null, pour: null, before: null, photos: [],
        keeper: null, keeper_links: [], teajia: null, served_by: { name: 'Mei Lin', slug: 'mei-lin' } },
    ]);
    for (const secret of ['Jalan', 'maps.example', 'by the river', 'The tea room', 'Not Yet House']) {
      expect(text).not.toContain(secret);
    }
  });

  it('undoing a tea space takes it off the page too', async () => {
    await send('/api/me/your-table/garden/shown', { method: 'PUT', body: { shown: true }, user: 'mei' });
    await send('/api/me/your-table?place_id=garden', { method: 'DELETE', user: 'mei' });
    expect((await (await send('/api/tea-spaces')).json()).spaces).toEqual([]);
  });

  it('only the owner turns a space on, and only a tea space', async () => {
    expect((await send('/api/me/your-table/garden/shown', { method: 'PUT', body: { shown: true }, user: 'owner' })).status).toBeGreaterThanOrEqual(400);
    expect((await send('/api/me/your-table/garden/shown', { method: 'PUT', body: { shown: true } })).status).toBe(401);
    expect((await send('/api/me/your-table/garden/shown', { method: 'PUT', body: { shown: 'yes' }, user: 'mei' })).status).toBe(400);
    expect(db.sqlite.prepare("SELECT shown_on_spaces FROM saved_locations WHERE id = 'garden'").get()).toEqual({ shown_on_spaces: 0 });
  });

  it('is not there while tea houses are closed', async () => {
    const closed = await worker.fetch(new Request('https://worker.test/api/tea-spaces'),
      { DB: db, TEA_HOUSES_OPEN: 'false' } as never, { waitUntil() {} } as never);
    expect(closed.status).toBe(404);
  });

  it('a space’s own page: words and photographs by its owner, shown only once turned on, its area but never the point', async () => {
    const write = await send('/api/me/your-table/garden/page', { method: 'PUT', user: 'mei', body: {
      line: 'A low table by a window onto the garden.', room: 'Plaster walls, one scroll.', table: 'Old elm.', pour: 'Gongfu, slowly.',
      before: 'Shoes off at the door, no scent please.', photos: ['/photos/tea-spaces/hall-arch.webp'], shown: true,
    } });
    expect(write.status, await write.clone().text()).toBe(200);
    expect(await write.json()).toMatchObject({ shown: true, name: 'The garden room', area: 'Ubud, near the market', page: { line: 'A low table by a window onto the garden.', photos: ['/photos/tea-spaces/hall-arch.webp'] } });

    const one = await send('/api/tea-spaces/garden');
    const text = await one.clone().text();
    expect((await one.json()).space).toEqual({
      id: 'garden', name: 'The garden room', area: 'Ubud, near the market', line: 'A low table by a window onto the garden.', room: 'Plaster walls, one scroll.',
      table: 'Old elm.', pour: 'Gongfu, slowly.', before: 'Shoes off at the door, no scent please.', photos: ['/photos/tea-spaces/hall-arch.webp'],
      keeper: null, keeper_links: [], teajia: null, served_by: { name: 'Mei Lin', slug: 'mei-lin' },
    });
    for (const secret of ['Jalan', 'maps.example']) expect(text).not.toContain(secret);
    expect((await send('/api/tea-spaces/tearoom')).status).toBe(404);
  });

  it('refuses another account’s photograph, a link in the words, and anyone but the owner', async () => {
    expect((await send('/api/me/your-table/garden/page', { method: 'PUT', user: 'mei', body: { photos: ['https://media.teajia.co/accounts/house/tea-space-pages/x.jpg'] } })).status).toBe(400);
    expect((await send('/api/me/your-table/garden/page', { method: 'PUT', user: 'mei', body: { photos: ['https://evil.example/x.jpg'] } })).status).toBe(400);
    expect((await send('/api/me/your-table/garden/page', { method: 'PUT', user: 'mei', body: { line: 'see https://x.example' } })).status).toBe(400);
    expect((await send('/api/me/your-table/garden/page', { method: 'PUT', user: 'owner', body: { line: 'Mine now' } })).status).toBeGreaterThanOrEqual(400);
    expect((await send('/api/me/your-table/garden/page', { method: 'PUT', body: { line: 'Mine now' } })).status).toBe(401);
    expect((await send('/api/me/your-table/garden/page', { method: 'PUT', user: 'mei', body: { photos: ['https://media.teajia.co/accounts/mei-home/tea-space-pages/a.jpg'] } })).status).toBe(200);
  });

  it('a space that is a house of its own names its keeper and links; only Teajia’s own people say what Teajia brought', async () => {
    const keeper = await send('/api/me/your-table/garden/page', { method: 'PUT', user: 'mei', body: {
      keeper: 'The Cliff House', keeper_links: ['https://cliff.example/', 'https://www.instagram.com/cliffhouse'], shown: true,
    } });
    expect(keeper.status, await keeper.clone().text()).toBe(200);
    expect((await send('/api/me/your-table/garden/page', { method: 'PUT', user: 'mei', body: { keeper_links: ['javascript:alert(1)'] } })).status).toBe(400);
    expect((await send('/api/me/your-table/garden/page', { method: 'PUT', user: 'mei', body: { keeper_links: ['http://cliff.example/'] } })).status).toBe(400);
    expect((await send('/api/me/your-table/garden/page', { method: 'PUT', user: 'mei', body: { teajia: 'Teajia set it up.' } })).status).toBe(403);
    expect((await (await send('/api/tea-spaces/garden')).json()).space).toMatchObject({
      keeper: 'The Cliff House', keeper_links: ['https://cliff.example/', 'https://www.instagram.com/cliffhouse'], teajia: null,
    });

    // Written straight into the row, it still shows only on the site's own people's spaces.
    db.exec("UPDATE tea_space_pages SET teajia = 'Teajia set it up.' WHERE place_id = 'garden'");
    expect((await (await send('/api/tea-spaces/garden')).json()).space.teajia).toBeNull();
    db.exec("UPDATE users SET platform_role = 'platform_owner' WHERE id = 'mei'");
    expect((await (await send('/api/tea-spaces/garden')).json()).space.teajia).toBe('Teajia set it up.');
    const own = await send('/api/me/your-table/garden/page', { method: 'PUT', user: 'mei', body: { teajia: 'Teajia trained the staff.' } });
    expect(own.status, await own.clone().text()).toBe(200);
    expect((await (await send('/api/tea-spaces/garden')).json()).space.teajia).toBe('Teajia trained the staff.');
  });

  it('a space Teajia set up carries its letter on its own page, written by Teajia’s own people alone', async () => {
    const letter = [
      { kind: 'photo', shape: 'cover', photo: '/photos/tea-spaces/hall-arch.webp' },
      { kind: 'words', kicker: 'The challenge', lead: ' To look after  thirty people. ' },
    ];
    const write = (body: object) => send('/api/me/your-table/garden/page', { method: 'PUT', user: 'mei', body });
    expect((await write({ letter })).status).toBe(403);
    db.exec("UPDATE users SET platform_role = 'platform_owner' WHERE id = 'mei'");
    for (const wrong of [
      [letter[1], letter[0]], [{ kind: 'words', kicker: 'Only a kicker' }], [{ ...letter[0], photo: 'https://evil.example/x.jpg' }],
      [{ kind: 'words', lead: 'see https://x.example' }], [{ kind: 'film' }], 'a letter',
    ]) expect((await write({ letter: wrong })).status, JSON.stringify(wrong)).toBe(400);
    expect((await write({ letter, shown: true })).status).toBe(200);
    // Another save leaves the letter as it is.
    expect((await write({ line: 'By the garden.' })).status).toBe(200);
    expect((await (await send('/api/tea-spaces/garden')).json()).space.letter).toEqual([
      { ...letter[0], heading: null, line: null },
      { kind: 'words', kicker: 'The challenge', lead: 'To look after thirty people.', text: null },
    ]);
    expect((await (await send('/api/tea-spaces')).json()).spaces[0]).not.toHaveProperty('letter');
    expect((await write({ letter: null })).status).toBe(200);
    expect((await (await send('/api/tea-spaces/garden')).json()).space).not.toHaveProperty('letter');
  });

  it('keeps a letter an assistant sent as one string, and refuses words that are not a list', async () => {
    db.exec("UPDATE users SET platform_role = 'platform_owner' WHERE id = 'mei'");
    const hash = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('tjmcp_letter')))]
      .map(value => value.toString(16).padStart(2, '0')).join('');
    db.sqlite.prepare(`INSERT INTO mcp_tokens (id, account_id, user_id, user_email, label, token_hash, token_prefix, scopes, creator_tier)
      VALUES ('tok', 'mei-home', 'mei', 'mei@test.dev', 'letter', ?, 'tjmcp_le', '["catalog:write"]', 'account_owner')`).run(hash);
    const tool = async (args: object) => {
      const response = await worker.fetch(new Request('https://worker.test/mcp', {
        method: 'POST', headers: { Authorization: 'Bearer tjmcp_letter', 'Content-Type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'set_my_tea_space_page', arguments: args } }),
      }), { DB: db, JWT_SECRET: SECRET } as never, { waitUntil() {} } as never);
      return JSON.parse((await response.json() as any).result.content[0].text);
    };
    const write = async (letter: string) => tool({ confirm: (await tool({ place_id: 'garden', letter })).confirmation_token });
    const kept = [{ kind: 'words', kicker: null, lead: 'By the sea.', text: null }];
    expect((await write(JSON.stringify([{ kind: 'words', lead: 'By the sea.' }]))).page.letter).toEqual(kept);
    for (const wrong of ['a letter', 'null']) expect(await write(wrong)).toMatchObject({ error: 'tea_space_letter' });
    expect((await (await send('/api/me/your-table/garden/page', { user: 'mei' })).json()).page.letter).toEqual(kept);
  });
});
