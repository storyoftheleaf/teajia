import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { openTeaTable } from './helpers/launch4Switches';

const picture = readFileSync(join(process.cwd(), 'public', 'icon-192.png'));

// The Tea Table (Launch 4, K1 and K2; https://github.com/storyoftheleaf/teajia/blob/4eb502f99c40509176472e9fede440243d23e3ef/todo/plans/tea-table.md), with mocked
// routes, at 390 by 844 and on a desktop. The Tea Table is closed until Adrian
// ships Launch 4. Closed, /tea-table is not registered, so it answers as an
// address nobody made (A4 review, finding 12), and the old /tea-feed leads
// home. The open walk serves the switch open (tests/helpers/launch4Switches.ts)
// unless the site was started with VITE_TEA_TABLE_OPEN=true, in which case the
// closed test is skipped.

const open = process.env.VITE_TEA_TABLE_OPEN !== 'false';

function fakeJWT(payload: object): string {
  const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
  return `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode(payload)}.signature`;
}
const token = fakeJWT({ sub: 'mei', email: 'mei@example.test', name: 'Mei', role: 'member', exp: Math.floor(Date.now() / 1000) + 86_400 });

const TASTING = {
  kind: 'tasting', id: 'journal-1', at: '2026-11-25 09:00:00',
  person: { name: 'Mei', path: '/people/mei' },
  tea: { name: 'Old Tree Red', chinese_name: null, path: '/shop/product/old-tree-red?store=teajia-bali', type: 'Red' },
  words: [{ date: '2026-11-24T08:00:00Z', text: 'Honey on the lid, and a long dry finish.' }],
  photographs: [],
};
const RECAP = {
  kind: 'recap', id: 'event-1', at: '2026-11-24 18:00:00', slug: 'autumn-sit', title: 'Autumn sit',
  session_date: '2026-11-20T18:00:00Z', host: 'Teajia Bali', writing: 'We poured three oolongs by the window.',
  teas: ['Dancong', 'Tieguanyin'], tea_type: 'Oolong',
};
const HELD = { ...RECAP, id: 'event-held', slug: 'held-sit', title: 'The long table', at: '2026-11-10 18:00:00' };
const EARLIER = { ...TASTING, id: 'journal-old', at: '2026-10-02 09:00:00', tea: { ...TASTING.tea, name: 'Spring Dancong' }, words: [{ date: null, text: 'Bright and floral.' }] };

type State = { kept: string[]; mine: string[]; requests: string[]; held: boolean; tookOff: string[] };

async function prepare(page: Page, state: State, { signedIn = false, width = 390, height = 844 } = {}) {
  await page.setViewportSize({ width, height });
  if (signedIn) await page.addInitScript(value => localStorage.setItem('teajia_token', value), token);
  await page.route('**/api/**', async route => {
    const request = route.request();
    const url = new URL(request.url());
    const { pathname } = url;
    const method = request.method();
    if (pathname === '/api/tea-table') {
      state.requests.push(url.search);
      const before = url.searchParams.get('before');
      const show = url.searchParams.get('show') ?? 'all';
      const pick = (items: any[]) => items.filter(item => !state.tookOff.includes(item.id))
        .filter(item => show === 'all' || (show === 'tastings' ? item.kind === 'tasting' : item.kind === 'recap'));
      if (before) return route.fulfill({ json: { held: [], items: pick([EARLIER]), earlier: null } });
      return route.fulfill({ json: { held: state.held ? pick([HELD]) : [], items: pick([TASTING, RECAP]), earlier: RECAP.at } });
    }
    if (pathname === '/api/tea-table/me') {
      const all = [TASTING, RECAP, HELD, EARLIER];
      return route.fulfill({ json: { kept: all.filter(item => state.kept.includes(`${item.kind}:${item.id}`)), mine: state.mine } });
    }
    const keep = pathname.match(/^\/api\/tea-table\/keeps\/(\w+)\/([^/]+)$/);
    if (keep) {
      const key = `${keep[1]}:${keep[2]}`;
      state.kept = method === 'PUT' ? [...state.kept, key] : state.kept.filter(k => k !== key);
      return route.fulfill({ json: { kind: keep[1], id: keep[2], kept: method === 'PUT' } });
    }
    const takeOff = pathname.match(/^\/api\/tea-table\/mine\/tasting\/([^/]+)$/);
    if (takeOff && method === 'DELETE') {
      state.tookOff.push(takeOff[1]);
      return route.fulfill({ json: { kind: 'tasting', id: takeOff[1], on_table: false } });
    }
    if (pathname === '/api/events') {
      return route.fulfill({ json: [{ id: 'next', slug: 'winter-sit', title: 'Winter sit', eventDate: '2099-01-15T18:00:00Z' }] });
    }
    if (pathname === '/api/auth/me') {
      return signedIn ? route.fulfill({ json: { user: { id: 'mei', email: 'mei@example.test', name: 'Mei' } } }) : route.fulfill({ status: 401, json: {} });
    }
    return route.fulfill({ status: 404, json: { error: 'Not found' } });
  });
}

const fresh = (): State => ({ kept: [], mine: [], requests: [], held: false, tookOff: [] });

async function expectQuietAndFitting(page: Page) {
  const text = await page.getByTestId('tea-table-page').innerText();
  expect(text).not.toMatch(/\b(likes?|comments?|repl(y|ies)|follow(ers?|ing)?|views?|kept by|trending|popular|for you|feed)\b/i);
  for (const piece of await page.getByTestId('tea-table-piece').all()) {
    // The kicker carries the day; nothing else on a tasting is a number (no score, no count).
    const words = (await piece.innerText()).replace(await piece.getByTestId('tea-table-kicker').innerText(), '');
    if (/Tasted by/.test(words)) expect(words).not.toMatch(/\d/);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
}

test.describe('the Tea Table, closed', () => {
  test.skip(open, 'The Tea Table is open in this run');
  test('its address answers as one nobody made, and the old one leads home', async ({ page }) => {
    const state = fresh();
    await prepare(page, state);
    await page.goto('/tea-table');
    await expect(page).toHaveURL(/\/tea-table$/);
    await expect(page.getByText('Page not found')).toBeVisible();
    await expect(page.getByTestId('tea-table-page')).toHaveCount(0);
    expect(state.requests).toEqual([]);
    await page.goto('/tea-feed');
    await expect(page).toHaveURL(/\/$/);
  });
});

test.describe('the Tea Table, open', () => {
  test.beforeEach(async ({ page }) => { if (!open) await openTeaTable(page); });

  test('a signed-out visitor sees what was put on the table, newest first, with nothing counted', async ({ page }) => {
    await prepare(page, fresh());
    await page.goto('/tea-table');
    await expect(page.getByRole('heading', { level: 1, name: 'The Tea Table' })).toBeVisible();
    const pieces = page.getByTestId('tea-table-piece');
    await expect(pieces).toHaveCount(2);
    await expect(pieces.nth(0)).toContainText('Old Tree Red');
    await expect(pieces.nth(0)).toContainText('Honey on the lid');
    await expect(pieces.nth(0).getByRole('link', { name: 'Mei' })).toHaveAttribute('href', '/people/mei');
    await expect(pieces.nth(1)).toContainText('Autumn sit');
    await expect(pieces.nth(1).getByRole('link', { name: /Autumn sit/ })).toHaveAttribute('href', '/event/autumn-sit/recap');
    await expect(pieces.nth(0).getByTestId('tea-table-kicker')).toHaveText(/^A tasting · 25 November/);
    await expect(pieces.nth(1).getByTestId('tea-table-kicker')).toHaveText(/^A sit · 20 November/);
    // The table shows what has happened, never what is coming.
    await expect(page.getByTestId('tea-table-next-session')).toHaveCount(0);
    await expect(page.getByTestId('tea-table-page')).not.toContainText('Winter sit');
    // No tab row first thing (Adrian, 2026-12-15): the rest of the section is words at the foot.
    await expect(page.getByTestId('tea-table-views')).toHaveCount(0);
    const foot = page.getByTestId('tea-table-foot');
    await expect(foot.getByRole('link', { name: 'Tables', exact: true })).toHaveAttribute('href', '/events');
    await expect(foot.getByRole('link', { name: 'The people' })).toHaveAttribute('href', '/people');
    await expect(foot.getByRole('link', { name: /on Instagram/ })).toHaveAttribute('href', /instagram\.com/);
    await expectQuietAndFitting(page);
  });

  test('the old address forwards to the Tea Table', async ({ page }) => {
    await prepare(page, fresh());
    await page.goto('/tea-feed');
    await expect(page).toHaveURL(/\/tea-table$/);
    await expect(page.getByRole('heading', { level: 1, name: 'The Tea Table' })).toBeVisible();
  });

  test('a held piece sits above the rest', async ({ page }) => {
    await prepare(page, { ...fresh(), held: true });
    await page.goto('/tea-table');
    const held = page.getByTestId('tea-table-held');
    await expect(held.getByTestId('tea-table-piece')).toHaveCount(1);
    await expect(held).toContainText('The long table');
    const first = page.getByTestId('tea-table-piece').first();
    await expect(first).toContainText('The long table');
    await expect(held).not.toContainText(/held|pinned|featured/i);
  });

  test('"Earlier" is a step: back returns to where you were; the view is a refinement', async ({ page }) => {
    const state = fresh();
    await prepare(page, state);
    await page.goto('/tea-table');
    await expect(page.getByTestId('tea-table-piece')).toHaveCount(2);
    await page.getByTestId('tea-table-earlier').click();
    await expect(page).toHaveURL(/before=/);
    await expect(page.getByTestId('tea-table-piece')).toHaveCount(1);
    await expect(page.getByTestId('tea-table-piece')).toContainText('Spring Dancong');
    await page.goBack();
    await expect(page).toHaveURL(/\/tea-table$/);
    await expect(page.getByTestId('tea-table-piece')).toHaveCount(2);

    await page.getByTestId('tea-table-show').getByRole('button', { name: 'Tastings' }).click();
    await expect(page).toHaveURL(/show=tastings/);
    await expect(page.getByTestId('tea-table-piece')).toHaveCount(1);
    expect(state.requests).toContain('?show=tastings');
    // A refinement replaced the entry: back leaves the page rather than undoing the view.
    await page.goBack();
    await expect(page).not.toHaveURL(/show=tastings/);
  });

  test('signed out, Keep leads to sign in and back', async ({ page }) => {
    await prepare(page, fresh());
    await page.goto('/tea-table');
    await page.getByTestId('tea-table-keep').first().click();
    await expect(page).toHaveURL(/\/signin\?returnTo=%2Ftea-table/);
  });

  test('signed in, a piece is kept privately, and the author takes their own off', async ({ page, isMobile }) => {
    const state = { ...fresh(), mine: ['tasting:journal-1'] };
    await prepare(page, state, { signedIn: true });
    await page.goto('/tea-table');
    const tasting = page.getByTestId('tea-table-piece').first();
    // A sit has no Keep of its own (Adrian, 2026-12-15): its teas are saved one by one.
    await expect(page.getByTestId('tea-table-piece').nth(1).getByTestId('tea-table-keep')).toHaveCount(0);
    const keep = tasting.getByTestId('tea-table-keep');
    await expect(keep).toHaveText('Keep');
    const box = await keep.boundingBox();
    // 44 by 44 on a touch screen; a mouse keeps the smaller size (--tap-min in tokens.css).
    if (isMobile) expect(box && box.width >= 44 && box.height >= 44).toBe(true);
    await keep.click();
    await expect(keep).toHaveText('Kept');
    await expect(keep).toHaveAttribute('aria-pressed', 'true');
    expect(state.kept).toEqual(['tasting:journal-1']);
    // Nothing on the piece says how many kept it.
    await expect(tasting).not.toContainText(/\d+ (people|keeps?)/);

    const own = page.getByTestId('tea-table-piece').first();
    await expect(own.getByTestId('tea-table-report')).toHaveCount(0);
    await own.getByTestId('tea-table-take-off').click();
    await expect(own.getByText('Take it off the table?')).toBeVisible();
    await own.getByTestId('tea-table-take-off-yes').click();
    await expect(page.getByTestId('tea-table-piece')).toHaveCount(1);
    expect(state.tookOff).toEqual(['journal-1']);
    await expectQuietAndFitting(page);
  });

  async function prepareTeaRecap(page: Page) {
    await prepare(page, fresh(), { signedIn: true, width: 320 });
    const product = { id: 'tea-1', product_name: 'Moonlight White', type: 'White', status: 'Active' };
    await page.route('**/api/public/sit-recaps/autumn-sit', route => route.fulfill({ json: { recap: {
      slug: 'autumn-sit', title: 'Autumn sit', event_date: '2026-11-20', people: [], note: null, galleryPhoto: null, guestBook: [], table: [],
      teas: [{ kind: 'tea', id: 'tea-1', items: [], name: product.product_name, type: 'White', place: 'Fujian', offer: { product } }],
    } } }));
    return product;
  }

  test('a recap row keeps the same collection action as the card', async ({ page }) => {
    const product = await prepareTeaRecap(page);
    await page.goto('/event/autumn-sit/recap');
    const row = page.getByTestId('session-tea-row').filter({ hasText: product.product_name });
    await row.getByRole('button', { name: 'Keep Moonlight White', exact: true }).click();
    await expect(row.getByText('Kept for you')).toBeVisible();
    await row.getByRole('button', { name: 'Add to a collection' }).click();
    await expect(page.getByTestId('save-picker')).toBeVisible();
  });

  test('keeping a tea on a narrow card leaves its name in place and its collection action visible', async ({ page }) => {
    const product = await prepareTeaRecap(page);
    await page.goto('/tea-table');
    const card = page.getByTestId('session-tea-card');
    const name = card.getByText(product.product_name, { exact: true });
    await expect(name).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    const before = await name.boundingBox();
    await card.getByTestId('session-tea-save').click();
    const add = card.getByRole('button', { name: 'Add to a collection' });
    await expect(add).toBeVisible();
    expect((await name.boundingBox())?.width).toEqual(before?.width);
    expect(await card.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    await add.click();
    await expect(page.getByTestId('save-picker')).toBeVisible();
  });

  test('on a desktop the page fits and reads the same', async ({ page }) => {
    await prepare(page, fresh(), { width: 1280, height: 800 });
    await page.goto('/tea-table');
    await expect(page.getByTestId('tea-table-piece')).toHaveCount(2);
    await expectQuietAndFitting(page);
  });

  test('someone who sat there adds a photo, says what is in it, and it is on the table at once', async ({ page }) => {
    await prepare(page, fresh(), { signedIn: true });
    const sent: { words: string | null; tags: string | null }[] = [];
    const photo = { src: '/photos/tea-spaces/bonsai-heart-table.webp', alt: 'The third steep', by: { name: 'Mei', part: 'guest' } };
    const recap = (added: boolean) => ({ recap: {
      slug: 'autumn-sit', title: 'Autumn sit', event_date: '2026-11-20', people: [], note: null, galleryPhoto: null, guestBook: [],
      teas: [{ kind: 'name', id: 'm1', name: 'Dancong', items: [] }],
      table: added ? [{ ...photo, words: 'The third steep', tags: ['Dancong', 'Ana'] }] : [],
    } });
    await page.route('**/api/public/sit-recaps/autumn-sit', route => route.fulfill({ json: recap(sent.length > 0) }));
    await page.route('**/api/me/sit-recaps/autumn-sit/guest-book', route => route.fulfill({ json: {
      seated: true, teas: [{ id: 'm1', name: 'Dancong' }], own: null,
      tags: { teas: [{ id: 'm1', name: 'Dancong' }], space: { id: 'space-1', name: 'Heart of the Bonsai' }, people: [{ id: 'seat-ana', name: 'Ana' }, { id: 'seat-mei', name: 'Mei' }] },
    } }));
    await page.route('**/api/me/sit-recaps/autumn-sit/photos', async route => {
      const body = route.request().postDataBuffer()?.toString('latin1') ?? '';
      const field = (name: string) => body.match(new RegExp(`name="${name}"\\r\\n\\r\\n([^\\r]*)`))?.[1] ?? null;
      sent.push({ words: field('words'), tags: field('tags') });
      return route.fulfill({ status: 201, json: { id: 'perm-1' } });
    });
    await page.goto('/tea-table');
    const sit = page.getByTestId('tea-table-piece').filter({ hasText: 'Autumn sit' });
    await sit.getByTestId('sit-add-photo-picker').setInputFiles({ name: 'cup.png', mimeType: 'image/png', buffer: picture });
    const editor = page.getByRole('dialog', { name: 'Edit photo' });
    await expect(editor).toBeVisible();
    await editor.locator('.crop-bar__save').click();
    const form = page.getByTestId('sit-add-photo-form');
    await expect(form).toBeVisible();
    await form.getByRole('button', { name: 'Dancong' }).click();
    await form.getByRole('button', { name: 'Ana' }).click();
    await expect(form.getByRole('button', { name: 'Ana' })).toHaveAttribute('aria-pressed', 'true');
    await form.getByLabel('A line, if you like').fill('The third steep');
    await form.getByTestId('sit-add-photo-send').click();
    await expect(sit.getByText('Your photo is on the table.')).toBeVisible();
    expect(sent).toEqual([{ words: 'The third steep', tags: JSON.stringify([{ kind: 'tea', ref: 'm1' }, { kind: 'person', ref: 'seat-ana' }]) }]);
    await sit.getByRole('button', { name: 'Open The third steep' }).click();
    await expect(page.getByText('Dancong · Ana')).toBeVisible();
  });
});
