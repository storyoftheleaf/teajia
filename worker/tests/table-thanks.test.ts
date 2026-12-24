// One thank-you for a whole table (Adrian, 2026-12-24). The host says who came,
// what was poured and a few words; reads it over; says yes; and one link opens
// it for anyone he sends it to, with no account. Held here: nothing opens
// before that yes or after it is taken back, nothing already on the table is
// lost, and a guest never sees who else came, an address or a tea's source.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import worker from '../src/index';
import { thanksGuestErasureStatements } from '../src/tableThanksGuests';
import { SqliteD1, seedIdentity, signedToken } from './helpers/sqliteD1';
import { jpegFixture } from './helpers/jpegFixture';

const SECRET = 'table-thanks-secret';
const allow = { limit: async () => ({ success: true }) };
let db: SqliteD1;
let bucket: Map<string, Uint8Array>;

function product(id: string, accountId: string, name: string, chinese: string | null, shown: 0 | 1) {
  db.sqlite.prepare(`INSERT INTO products (id, account_id, product_name, given_name, chinese_name, type, year, status, is_public, shown_in_shop,
      stock_grams, cost_amount, cost_currency, slug, vendor)
    VALUES (?, ?, ?, ?, ?, 'Oolong', 2015, 'Active', ?, ?, 500, 120, 'Yuan', ?, 'Secret Seller')`)
    .run(id, accountId, name, name, chinese, shown, shown, `${id}-slug`);
}
function guest(id: string, name: string, phone: string | null = null, photoConsent: 0 | null = null) {
  db.sqlite.prepare(`INSERT INTO event_attendees (id, account_id, event_id, full_name, email, phone_number, magic_token, status, photo_consent)
    VALUES (?, 'cy-home', 't', ?, ?, ?, ?, 'confirmed', ?)`).run(id, name, `${id}@guest.test`, phone, `magic-${id}`, photoConsent);
  db.sqlite.prepare(`INSERT INTO event_party_members (id, account_id, event_id, participation_id, full_name, is_primary, seat_status)
    VALUES (?, 'cy-home', 't', ?, ?, 1, 'confirmed')`).run(`seat-${id}`, id, name);
}

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn(() => { throw new Error('Nothing may be sent'); }));
  db = new SqliteD1('migrations');
  bucket = new Map();
  seedIdentity(db, { userId: 'shop', accountId: 'platform-home', platformRole: 'platform_owner' });
  db.sqlite.prepare(`UPDATE accounts SET is_platform_owner = 1 WHERE id = 'platform-home'`).run();
  for (const who of ['cy', 'bo']) {
    seedIdentity(db, { userId: who, accountId: `${who}-unused`, publicEnabled: false });
    db.sqlite.prepare(`UPDATE users SET host_approved_at = '2026-11-26T00:00:00Z' WHERE id = ?`).run(who);
    db.sqlite.prepare(`INSERT INTO accounts (id, slug, name, kind, status, public_enabled, owner_user_id, personal_inventory_user_id, host_approved_at)
      VALUES (?, ?, ?, 'master', 'active', 0, ?, ?, '2026-11-26T00:00:00Z')`).run(`${who}-home`, `${who}-home`, who, who, who);
    db.sqlite.prepare(`INSERT INTO account_members (account_id, user_id, role, status) VALUES (?, ?, 'owner', 'active')`).run(`${who}-home`, who);
  }
  db.sqlite.prepare(`INSERT INTO events (id, account_id, slug, title, event_date, total_capacity, timezone, door,
      requires_approval, public_visibility, network_discovery, host_user_id, status, lifecycle_status, address_text, map_link)
    VALUES ('t', 'cy-home', 'slug-t', 'A quiet table', ?, 8, 'Asia/Makassar', 'link', 0, 'unlisted', 0, 'cy', 'active', 'published', '12 Secret Lane', 'https://maps.test/secret')`)
    .run(new Date(Date.now() - 2 * 86400000).toISOString());
  product('duck', 'platform-home', 'Duck Shit Dan Cong', '鴨屎香', 1);
  product('honey', 'platform-home', 'Honey Orchid Dan Cong', '蜜蘭香', 1);
  product('own', 'cy-home', 'Grandfather Liu Bao', null, 0);
});
afterEach(() => { vi.unstubAllGlobals(); db.close(); });

async function call(path: string, init: { who?: string; method?: string; body?: unknown; headers?: Record<string, string> } = {}) {
  const headers = new Headers({ 'CF-Connecting-IP': '203.0.113.9', ...init.headers });
  if (init.who) headers.set('Authorization', `Bearer ${await signedToken(SECRET, { sub: init.who, email: `${init.who}@host.test`, active_account_id: `${init.who}-home`, role: 'user' })}`);
  const form = init.body instanceof FormData;
  if (init.body !== undefined && !form) headers.set('Content-Type', 'application/json');
  return worker.fetch(new Request(`https://worker.test${path}`, {
    method: init.method ?? 'GET', headers, body: form ? init.body as FormData : init.body === undefined ? undefined : JSON.stringify(init.body),
  }), {
    DB: db, JWT_SECRET: SECRET, APP_URL: 'https://hosts.test', FEW_HOSTS_OPEN: 'true', ANYONE_HOSTS_OPEN: 'true', YOUR_TABLE_PAGE_OPEN: 'true',
    AFTER_SIT_LIMITER: allow, RSVP_LIMITER: allow, PROVIDER_LIMITER: allow,
    ATLAS_BUCKET: {
      put: async (key: string, bytes: Uint8Array) => { bucket.set(key, bytes); },
      get: async (key: string) => (bucket.has(key) ? { body: bucket.get(key) } : null),
      delete: async (key: string) => { bucket.delete(key); },
    },
  } as never, { waitUntil: () => undefined } as never);
}
const T = '/api/me/tables/t/thanks';
const read = async (response: Response) => ({ status: response.status, body: await response.json() as any });
const plan = async (body: unknown) => read(await call(`${T}/plan`, { who: 'cy', method: 'POST', body }));
const save = async (body: unknown) => read(await call(T, { who: 'cy', method: 'PUT', body }));
const open = async (value: boolean) => read(await call(`${T}/open`, { who: 'cy', method: 'PUT', body: { open: value } }));
const came = () => db.sqlite.prepare(`SELECT full_name, phone_number, attended FROM event_attendees WHERE event_id = 't' ORDER BY full_name`).all() as any[];
const menu = () => db.sqlite.prepare(`SELECT product_id, custom_name FROM event_tea_menu WHERE event_id = 't' ORDER BY brew_order`).all() as any[];
const said = { came: ['Mei', { name: 'Ketut', phone: '+62 811 222 333' }], teas: ['the duck shit', '蜜蘭香', 'Ketut’s jasmine'], words: 'Thank you for sitting with me.' };

describe('reading over what the host said', () => {
  it('matches guests and teas, says what is unsure, and writes nothing', async () => {
    guest('mei', 'Mei Lin');
    guest('tao', 'Tao Wu', '+62811000111');
    const { status, body } = await plan(said);
    expect(status, JSON.stringify(body)).toBe(200);
    expect(body.guests).toEqual([
      { name: 'Mei Lin', phone: null, attendee_id: 'mei' },
      { name: 'Ketut', phone: '+62811222333', attendee_id: null },
    ]);
    expect(body.absent).toEqual(['Tao Wu']);
    expect(body.teas.map((tea: any) => [tea.name, tea.source, tea.product_id])).toEqual([
      ['Duck Shit Dan Cong', 'shop', 'duck'], ['Honey Orchid Dan Cong', 'shop', 'honey'], ['Ketut’s jasmine', 'name', null],
    ]);
    expect(body.check.map((item: any) => item.kind).sort()).toEqual(['guest_no_number', 'not_named', 'tea_by_name', 'tea_unsure', 'tea_unsure']);
    expect(JSON.stringify(body)).not.toMatch(/Secret Seller|vendor/i);
    expect(menu()).toEqual([]);
    expect(came().map(row => row.attended)).toEqual([null, null]);
    expect(db.sqlite.prepare('SELECT count(*) n FROM table_thanks').get()).toEqual({ n: 0 });
  });

  it('finds a misspelt tea, a tea of the host’s own chest, and offers a weak match without choosing it', async () => {
    const { body } = await plan({ teas: ['Honey Orchad', 'grandfather liu bao', 'wild mountain orchid spring'] });
    expect(body.teas[0]).toMatchObject({ name: 'Honey Orchid Dan Cong', source: 'shop' });
    expect(body.teas[1]).toMatchObject({ product_id: 'own', source: 'chest' });
    expect(body.teas[2]).toMatchObject({ source: 'name', name: 'wild mountain orchid spring' });
    expect(body.teas[2].others.map((tea: any) => tea.id)).toContain('honey');
  });

  it('reminds the host of a guest who asked for no photographs, those added by hand not among them', async () => {
    guest('mei', 'Mei Lin', '+62811000999', 0);
    expect((await save({ came: ['Mei', 'Ketut'] })).status).toBe(200);
    expect((await plan({})).body.check.filter((item: any) => item.kind === 'no_photographs')).toEqual([{ kind: 'no_photographs', name: 'Mei Lin' }]);
  });

  it('asks which guest when two share a first name, and saves nothing until told', async () => {
    guest('mei', 'Mei Lin');
    guest('mei2', 'Mei Chen');
    expect((await plan({ came: ['Mei'] })).body.check).toContainEqual({ kind: 'guest_unsure', said: 'Mei', people: ['Mei Lin', 'Mei Chen'] });
    expect((await save({ came: ['Mei'], teas: ['duck shit'] })).body.code).toBe('table_thanks_guest_unsure');
    expect(menu()).toEqual([]);
    expect((await save({ came: ['Mei Chen'] })).status).toBe(200);
    expect(came().map(row => [row.full_name, row.attended])).toEqual([['Mei Chen', 1], ['Mei Lin', 0]]);
  });

  it('refuses a number someone unseated already has, before anything is saved', async () => {
    guest('tao', 'Tao Wu', '+62811000111');
    db.sqlite.prepare(`UPDATE event_attendees SET status = 'cancelled' WHERE id = 'tao'`).run();
    const body = { came: [{ name: 'Sari', phone: '+62 811 000 111' }], teas: ['duck shit'] };
    expect((await plan(body)).body.code).toBe('hosted_table_guest_known');
    expect((await save(body)).body.code).toBe('hosted_table_guest_known');
    expect(menu()).toEqual([]);
  });

  it('waits until the table has ended, and answers only its own host', async () => {
    expect((await call(T, { who: 'bo' })).status).toBe(404);
    expect((await call(T)).status).toBe(401);
    expect((await read(await call(T, { who: 'bo', method: 'PUT', body: said }))).status).toBe(404);
    db.sqlite.prepare(`UPDATE events SET event_date = ? WHERE id = 't'`).run(new Date(Date.now() + 86400000).toISOString());
    expect((await plan(said)).body.code).toBe('hosted_table_not_ended');
    expect((await save(said)).body.code).toBe('hosted_table_not_ended');
  });
});

describe('saving it', () => {
  it('twice leaves one of everything, and a later addition keeps what was there', async () => {
    guest('mei', 'Mei Lin');
    expect((await save(said)).status).toBe(200);
    const once = [came(), menu()];
    expect((await save(said)).status).toBe(200);
    expect([came(), menu()]).toEqual(once);
    expect((await save({ came: ['Sari'], teas: ['Grandfather Liu Bao'] })).status).toBe(200);
    expect(came().map(row => [row.full_name, row.attended])).toEqual([['Ketut', 1], ['Mei Lin', 1], ['Sari', 1]]);
    expect(menu().map(row => row.product_id ?? row.custom_name)).toEqual(['duck', 'honey', 'Ketut’s jasmine', 'own']);
    expect((await read(await call(T, { who: 'cy' }))).body.page.note).toBe(said.words);
  });

  it('keeps a tea first kept as typed as one tea when it is said again', async () => {
    await save({ teas: [{ name: 'duck shit', as_typed: true }] });
    await save({ teas: ['duck shit'] });
    expect(menu()).toEqual([{ product_id: null, custom_name: 'duck shit' }]);
  });

  it('opens nothing and sends nothing', async () => {
    const { body } = await save(said);
    expect(body).toMatchObject({ open: false, link: null });
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe('the host’s yes, and the link', () => {
  const code = (link: string) => link.split('/').pop()!;

  it('is refused before the table is finished', async () => {
    expect((await open(true)).body.code).toBe('table_thanks_early');
  });

  it('opens one page for anyone, without names, address or source, and closes when taken back', async () => {
    await save(said);
    const opened = await open(true);
    expect(opened.body.link).toMatch(/^https:\/\/hosts\.test\/thanks\/[a-f0-9]{32}$/);
    const path = `/api/thanks/${code(opened.body.link)}`;
    const page = await read(await call(path));
    expect(page.status).toBe(200);
    expect(page.body).toMatchObject({ title: 'A quiet table', note: said.words, photos: [] });
    expect(page.body.teas).toHaveLength(3);
    // The tea a guest brought keeps the name the host gave it; the guest list never shows.
    const shown = JSON.stringify({ ...page.body, teas: page.body.teas.slice(0, 2) });
    expect(shown).not.toMatch(/Mei|Ketut|62 ?811|Secret|maps\.test|vendor|supplier|short_code|cost/i);

    expect((await open(false)).body).toMatchObject({ open: false, link: null });
    expect((await call(path)).status).toBe(404);
    expect((await open(true)).body.link).toBe(opened.body.link);
    db.sqlite.prepare(`UPDATE accounts SET status = 'suspended' WHERE id = 'cy-home'`).run();
    expect((await call(path)).status).toBe(404);
    expect((await call(`/api/thanks/${'0'.repeat(32)}`)).status).toBe(404);
  });

  it('shows a tea a pourer brought without their price or number', async () => {
    db.sqlite.prepare(`INSERT INTO gathering_pourers (id, event_id, event_account_id, token, invited_by_user_id, invited_name, status, whatsapp)
      VALUES ('p', 't', 'cy-home', 'token-p', 'cy', 'Dewi Lestari', 'yes', '+62899000111')`).run();
    db.sqlite.prepare(`INSERT INTO gathering_pourer_teas (id, pourer_id, event_id, name, offered, price_amount, price_currency, price_grams)
      VALUES ('pt', 'p', 't', 'Dewi’s white', 1, 90, 'USD', 50)`).run();
    await save(said);
    const link = (await open(true)).body.link;
    const { body } = await read(await call(`/api/thanks/${code(link)}`));
    expect(body.teas.at(-1)).toMatchObject({ name: 'Dewi’s white', by: 'Dewi' });
    expect(JSON.stringify(body)).not.toMatch(/Lestari|62899|"ask"|"price"/);
  });

  it('shows the host’s photographs only while the link is open, and a removed one is gone', async () => {
    await save(said);
    const form = new FormData();
    form.set('image', new File([jpegFixture(1200, 900)], 'table.jpg', { type: 'image/jpeg' }));
    const added = await read(await call(`${T}/photos`, { who: 'cy', method: 'POST', body: form }));
    expect(added.status, JSON.stringify(added.body)).toBe(201);
    const photo = added.body.page.photos[0];
    expect((await call(photo.src, { who: 'cy' })).status).toBe(200);
    expect((await call(photo.src, { who: 'bo' })).status).toBe(404);

    const link = (await open(true)).body.link;
    const shown = (await read(await call(`/api/thanks/${code(link)}`))).body.photos[0];
    const image = await call(shown.src);
    expect([image.status, image.headers.get('Content-Type')]).toEqual([200, 'image/jpeg']);
    await open(false);
    expect((await call(shown.src)).status).toBe(404);
    await open(true);
    expect((await call(photo.src, { who: 'cy', method: 'DELETE' })).status).toBe(200);
    expect((await call(shown.src)).status).toBe(404);
    expect(bucket.size).toBe(0);
  });
});

describe('what a guest does on the page', () => {
  let code = '';
  beforeEach(async () => {
    await save(said);
    code = (await open(true)).body.link.split('/').pop();
  });
  /** One guest on their own phone: the id it is given is the id it sends. */
  function phone(who?: string) {
    let held = '';
    return async (path: string, method = 'GET', body?: unknown) => {
      const answer = await read(await call(`/api/thanks/${code}${path}`, { who, method, body, headers: held ? { 'X-Teajia-Thanks-Guest': held } : {} }));
      if (answer.body.guest) held = answer.body.guest;
      return answer;
    };
  }
  const picture = () => {
    const form = new FormData();
    form.set('image', new File([jpegFixture(1200, 900)], 'mine.jpg', { type: 'image/jpeg' }));
    return form;
  };
  const host = async () => (await read(await call(T, { who: 'cy' }))).body;

  it('says they would come again with a name and a number, and only the host reads it', async () => {
    const lin = phone();
    expect((await lin('/me')).body).toEqual({ guest: null, name: null, come_again: false, kept: false, photos: [] });
    expect((await lin('/me', 'PUT', { name: 'Lin Tan', come_again: true })).body.code).toBe('table_thanks_reach');
    expect((await lin('/me', 'PUT', { name: 'Lin Tan', phone: '+62 811 555 666', come_again: true })).body).toMatchObject({ come_again: true, name: 'Lin Tan' });
    expect((await host()).come_again).toEqual([{ name: 'Lin Tan', phone: '+62811555666' }]);
    expect(JSON.stringify((await phone()('')).body)).not.toMatch(/Lin|555 ?666/);
    expect((await phone()('/me')).body.guest).toBeNull();
    await lin('/me', 'PUT', { come_again: false });
    expect((await host()).come_again).toEqual([]);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('keeps a guest’s photograph to themselves until the host shows it', async () => {
    const lin = phone();
    expect((await lin('/photos', 'POST', picture())).status).toBe(400);
    await lin('/me', 'PUT', { name: 'Lin Tan' });
    const added = await lin('/photos?may_post=1', 'POST', picture());
    expect(added.status, JSON.stringify(added.body)).toBe(201);
    const [mine] = added.body.photos;
    expect((await call(mine.src)).status).toBe(200);
    expect((await call(mine.src.split('?')[0])).status).toBe(404);
    expect((await phone()('')).body.photos).toEqual([]);
    expect((await host()).offered).toMatchObject([{ id: mine.id, by: 'Lin', shown: false, may_post: true }]);

    expect((await call(`${T}/photos/${mine.id}`, { who: 'bo', method: 'PUT', body: { shown: true } })).status).toBe(404);
    expect((await call(`${T}/photos/${mine.id}`, { who: 'cy', method: 'PUT', body: { shown: true } })).status).toBe(200);
    expect((await phone()('')).body.photos).toMatchObject([{ id: mine.id, by: 'Lin' }]);
    // Nobody else takes it down; its own guest does, bytes and all.
    expect((await phone()(`/photos/${mine.id}`, 'DELETE')).status).toBe(404);
    expect((await lin(`/photos/${mine.id}`, 'DELETE')).body.photos).toEqual([]);
    expect(bucket.size).toBe(0);
  });

  it('keeps the table in the account they make, and lists it with their tables while the link is open', async () => {
    const lin = phone();
    expect((await lin('/me', 'PUT', { keep: true })).status).toBe(401);
    const started = (await lin('/me', 'PUT', { name: 'Lin Tan' })).body.guest;
    const kept = await read(await call(`/api/thanks/${code}/me`, { who: 'bo', method: 'PUT', body: { keep: true }, headers: { 'X-Teajia-Thanks-Guest': started } }));
    expect(kept.body).toMatchObject({ guest: started, name: 'Lin Tan', kept: true });
    // The id left on the phone no longer opens what is now an account's.
    expect((await lin('/me')).body.guest).toBeNull();
    const seats = async () => (await read(await call('/api/me/seats', { who: 'bo' }))).body;
    expect((await seats()).past).toMatchObject([{ title: 'A quiet table', thanks: code }]);
    await open(false);
    expect((await seats()).past).toEqual([]);
  });

  it('puts the evening on the Tea table by the host’s own tap, and closes it again', async () => {
    const add = async (form: FormData) => (await read(await call(`${T}/photos`, { who: 'cy', method: 'POST', body: form }))).body;
    const post = async (body: unknown, who = 'cy') => read(await call(`${T}/post`, { who, method: 'PUT', body }));
    const table = async () => (await read(await call('/api/tea-table'))).body.items as any[];
    const recap = async () => read(await call('/api/public/sit-recaps/slug-t'));
    const lin = phone();
    await lin('/me', 'PUT', { name: 'Lin Tan' });
    const kept = (await lin('/photos', 'POST', picture())).body.photos[0].id;
    const both = (await lin('/photos?may_post=1', 'POST', picture())).body.photos;
    const agreed = both.find((photo: any) => photo.id !== kept).id;
    for (const id of [kept, agreed]) await call(`${T}/photos/${id}`, { who: 'cy', method: 'PUT', body: { shown: true } });
    const own = (await add(picture())).page.photos.find((photo: any) => !photo.by).id;

    // Only a host Adrian lists publicly, and only their own table.
    expect((await host()).post).toBeUndefined();
    expect((await post({ on: true, photos: [own] })).body.code).toBe('table_post_reach');
    db.sqlite.prepare(`UPDATE users SET host_reach = 'listed' WHERE id IN ('cy', 'bo')`).run();
    expect((await post({ on: true, photos: [own] }, 'bo')).status).toBe(404);
    expect((await host()).post).toEqual({ on: false, slug: 'slug-t', photos: [{ id: own, chosen: false }, { id: agreed, chosen: false }], no_photographs: [] });
    expect((await post({ on: true, photos: [] })).body.code).toBe('table_post_photos');
    // A guest who did not say the site may show it is never public, whatever the host sends.
    expect((await post({ on: true, photos: [own, kept] })).body.code).toBe('table_post_photos');
    expect(await table()).toEqual([]);
    expect((await recap()).status).toBe(404);

    expect((await post({ on: true, photos: [own, agreed] })).body.post).toMatchObject({ on: true, photos: [{ id: own, chosen: true }, { id: agreed, chosen: true }] });
    expect(await table()).toMatchObject([{ kind: 'recap', slug: 'slug-t', host: 'cy', writing: said.words }]);
    const shown = await recap();
    expect(shown.body.recap.table.map((photo: any) => photo.by?.name ?? null)).toEqual([null, 'Lin']);
    expect(JSON.stringify([shown.body, await table()])).not.toMatch(/Secret|Tan|Mei|62 ?811/);
    const src = shown.body.recap.table[1].src;
    expect((await call(src)).status).toBe(200);
    expect((await call(src.replace(agreed, kept))).status).toBe(404);
    // Still a table by its link: no list of tables carries it.
    expect(db.sqlite.prepare(`SELECT public_visibility v, network_discovery n FROM events WHERE id = 't'`).get()).toEqual({ v: 'unlisted', n: 0 });

    // Correcting the words from the table's page leaves the evening where it is.
    const corrected = await call('/api/me/tables/t/recap', { who: 'cy', method: 'PUT', body: { words: 'Two oolongs and rain.', publish: false } });
    expect(corrected.status).toBe(200);
    expect(await table()).toMatchObject([{ slug: 'slug-t', writing: 'Two oolongs and rain.' }]);

    // The guest takes theirs back, then the host takes the evening off.
    await lin(`/photos/${agreed}`, 'DELETE');
    expect((await call(src)).status).toBe(404);
    const ownSrc = shown.body.recap.table[0].src;
    expect((await post({ on: false })).body.post).toMatchObject({ on: false, photos: [{ id: own, chosen: false }] });
    expect((await call(ownSrc)).status).toBe(404);
    expect((await recap()).status).toBe(404);
    expect(await table()).toEqual([]);

    // What Teajia's owner took off stays off.
    db.sqlite.prepare(`UPDATE events SET tea_table_hidden_at = datetime('now') WHERE id = 't'`).run();
    expect((await post({ on: true, photos: [own] })).body.code).toBe('table_post_hidden');
    expect(fetch).not.toHaveBeenCalled();
  });

  it('goes when the guest’s account is erased, their photograph queued with it', async () => {
    const bo = phone('bo');
    await bo('/me', 'PUT', { name: 'Bo', keep: true });
    await bo('/photos', 'POST', picture());
    await db.batch(thanksGuestErasureStatements(db as never, 'bo') as never);
    const left = (table: string) => (db.sqlite.prepare(`SELECT COUNT(*) n FROM ${table}`).get() as { n: number }).n;
    expect([left('table_thanks_guests'), left('table_photos'), left('private_kept_photo_cleanup')]).toEqual([0, 0, 1]);
  });
});
