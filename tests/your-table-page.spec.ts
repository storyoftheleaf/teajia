import type { Page, Route } from '@playwright/test';
import { expect, test } from './fixtures';
import { primaryNav } from './helpers/navigation';

// Launch 4, Your Table as a page (https://github.com/storyoftheleaf/teajia/blob/4eb502f99c40509176472e9fede440243d23e3ef/todo/plans/guests-and-tea-masters-launch-4-run.md,
// K8; https://github.com/storyoftheleaf/teajia/blob/4eb502f99c40509176472e9fede440243d23e3ef/todo/plans/your-table.md). At 390 by 844 and on the desk, with mocked
// routes. The page is closed until Adrian says yes at the gate: with
// VITE_YOUR_TABLE_PAGE_OPEN=true on the site these walk the page and each of
// its views once; without it they prove /account is the overlay it was.

const pageOpen = process.env.VITE_YOUR_TABLE_PAGE_OPEN !== 'false';

const SIZES = [
  { name: 'phone', width: 390, height: 844 },
  { name: 'desk', width: 1280, height: 900 },
] as const;

function fakeJWT(payload: object): string {
  const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
  return `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode(payload)}.signature`;
}

const MEMBERSHIPS = [
  { account_id: 'acct-home', account_name: 'Home Table', role: 'member', slug: 'home-table', bundles: [] },
  { account_id: 'acct-second', account_name: 'Second Table', role: 'member', slug: 'second-table', bundles: [] },
];

type State = {
  shares: Record<string, 'private' | 'page' | 'offered'>;
  shareWrites: Array<{ productId: string; share_state: string }>;
  shareReads: number;
};

async function prepare(page: Page, size: { width: number; height: number }, { signedIn = true, name = 'Mei Reader', memberships = MEMBERSHIPS } = {}) {
  const token = fakeJWT({
    sub: 'reader', email: 'reader@example.test', name, role: 'member',
    exp: Math.floor(Date.now() / 1000) + 86_400,
    active_account_id: 'acct-home',
    memberships,
  });
  await page.setViewportSize({ width: size.width, height: size.height });
  const state: State = { shares: { 'tea-shared': 'page' }, shareWrites: [], shareReads: 0 };
  if (signedIn) {
    await page.addInitScript(({ value, memberships }) => {
      localStorage.setItem('teajia_token', value);
      if (!sessionStorage.getItem('your-table-seeded')) {
        localStorage.setItem('teajia-storage', JSON.stringify({ version: 2, state: {
          memberships, activeAccountId: 'acct-home', activeUserId: 'reader',
          tastingJournal: [
            { id: 'journal-tea-quiet', accountId: 'acct-home', productId: 'tea-quiet', productName: 'Quiet Oolong', productType: 'Oolong',
              createdAt: '2026-11-21T00:00:00.000Z', synced: true, note: { tasting: {}, updatedAt: '2026-11-21T00:00:00.000Z' },
              tastings: [{ id: 'sit-quiet', createdAt: '2026-11-21T00:00:00.000Z', tasting: {} }] },
            { id: 'journal-tea-shared', accountId: 'acct-home', productId: 'tea-shared', productName: 'Shared Red', productType: 'Red',
              createdAt: '2026-11-20T00:00:00.000Z', synced: true, note: { tasting: {}, updatedAt: '2026-11-20T00:00:00.000Z' },
              tastings: [{ id: 'sit-shared', createdAt: '2026-11-20T00:00:00.000Z', tasting: {} }] },
          ],
        } }));
        sessionStorage.setItem('your-table-seeded', '1');
      }
    }, { value: token, memberships });
  }
  await page.route('**/api/**', async route => {
    const request = route.request();
    const { pathname } = new URL(request.url());
    const method = request.method();
    if (pathname === '/api/auth/refresh') return route.fulfill({ json: { token } });
    if (pathname === '/api/auth/me') return route.fulfill({ json: { id: 'reader', email: 'reader@example.test', name, role: 'member' } });
    if (pathname === '/api/family/tasting-shares') {
      state.shareReads += 1;
      if (!pageOpen) return route.fulfill({ status: 404, json: { error: 'Not found' } });
      return route.fulfill({ json: { shares: Object.entries(state.shares).map(([product_id, share_state]) => ({ product_id, share_state })) } });
    }
    const mine = pathname.match(/^\/api\/family\/teas\/([^/]+)\/mine$/);
    if (mine) {
      return route.fulfill({ json: { product_id: mine[1], photographs: [], cover_photograph_id: null, tasting_share_state: state.shares[mine[1]] ?? 'private', remaining: 6 } });
    }
    const share = pathname.match(/^\/api\/family\/teas\/([^/]+)\/share$/);
    if (share && method === 'PUT') {
      const body = request.postDataJSON() as { share_state: 'private' | 'page' | 'offered' };
      state.shareWrites.push({ productId: share[1], share_state: body.share_state });
      state.shares[share[1]] = body.share_state;
      return route.fulfill({ json: { product_id: share[1], journal_entry_id: `journal-${share[1]}`, share_state: body.share_state, photographs_updated: 0, page_id: 'p1', page_path: '/people/p1', page_created: false, on_tea_table: true } });
    }
    if (pathname === '/api/tasting-journal' || pathname === '/api/tasting-journal/sync') return route.fulfill({ json: { entries: [] } });
    if (/^\/api\/s\/[^/]+\/events$/.test(pathname)) return route.fulfill({ json: [] });
    if (pathname === '/api/me/cellar') return route.fulfill({ json: { items: [] } });
    if (pathname === '/api/me/shelf') return route.fulfill({ json: { enabled: false, slug: null, title: null, whatsapp: null } });
    if (pathname === '/api/user/favorites') return route.fulfill({ json: { favorites: [] } });
    if (pathname.startsWith('/api/accounts/')) return route.fulfill({ json: { id: 'acct-home', name: 'Home Table' } });
    return route.fulfill({ json: {} });
  });
  return state;
}

async function noSideScroll(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
}

async function tapGlyph(page: Page) {
  await primaryNav(page).locator('button[aria-label="Your Table"], button[title="Your Table"]').first().click();
}

test.describe('Your Table as a page, open', () => {
  test.skip(!pageOpen, 'Your Table is not a page yet; run with VITE_YOUR_TABLE_PAGE_OPEN=true');

  for (const size of SIZES) {
    test(`${size.name}: the glyph opens /account as a page, the Ledger shows what is yours, back leaves`, async ({ page }) => {
      await prepare(page, size);
      await page.goto('/shop');
      await tapGlyph(page);
      await expect(page).toHaveURL(/\/account$/);
      const table = page.getByTestId('your-table-page');
      await expect(table).toBeVisible();
      await expect(table.getByRole('heading', { level: 1, name: 'Your Table' })).toBeVisible();
      // Not the overlay: nothing is laid over the page.
      await expect(page.locator('.z-panel-modal')).toHaveCount(0);
      const ledger = page.getByTestId('your-table-ledger');
      await expect(ledger.getByRole('heading', { name: 'Yours', exact: true })).toBeVisible();
      // The journal shows the last tasting itself, not a word for it.
      await expect(ledger.locator('[data-block="journal"]').getByText('Quiet Oolong')).toBeVisible();
      // A member who sells nothing and hosts nothing has no column of work.
      await expect(ledger.locator('[data-column="needs"]')).toHaveCount(0);
      // The Tea Chest opens from its own block; the foot keeps Settings.
      await expect(ledger.getByTestId('ledger-door-tea-chest')).toHaveCount(1);
      await expect(ledger.locator('[data-block="foot"]').getByRole('link', { name: 'Settings', exact: true })).toHaveCount(1);
      await noSideScroll(page);
      await page.goBack();
      await expect(page).toHaveURL(/\/shop$/);
    });

    test(`${size.name}: sessions and the table switcher are addresses of their own, and back walks them`, async ({ page }) => {
      await prepare(page, size);
      await page.goto('/account/sessions');
      const table = page.getByTestId('your-table-page');
      await expect(table.getByRole('heading', { level: 1, name: 'Tables' })).toBeVisible();
      await table.getByRole('button', { name: 'Past', exact: true }).click();
      await expect(page).toHaveURL(/\/account\/sessions\?when=past$/);
      await expect(table.getByText('No past tables yet.')).toHaveCount(0);
      await page.goBack();
      await expect(page).toHaveURL(/\/account\/sessions$/);
      await table.getByRole('button', { name: 'Back' }).click();
      await expect(page).toHaveURL(/\/account$/);

      await table.getByRole('button', { name: 'All your tables', exact: true }).click();
      await expect(page).toHaveURL(/\/account\/tea-houses$/);
      await expect(table.getByRole('heading', { level: 1, name: 'Switch table' })).toBeVisible();
      await expect(table.getByRole('button', { name: /^Second Table/ })).toBeVisible();
      await noSideScroll(page);
      await page.goBack();
      await expect(page).toHaveURL(/\/account$/);
    });

    test(`${size.name}: journal and Tea Chest open their own pages, and each tasting says where it is`, async ({ page }) => {
      const state = await prepare(page, size);
      await page.goto('/account');
      const ledger = page.getByTestId('your-table-ledger');
      await ledger.getByTestId('ledger-door-tea-chest').click();
      await expect(page).toHaveURL(/\/account\/cellar$/);
      await page.goBack();
      // The Add line opens the Tea Chest with its form ready, and back closes it.
      await ledger.locator('[data-block="add"]').getByRole('link', { name: 'A tea you own', exact: true }).click();
      await expect(page).toHaveURL(/\/account\/cellar\?add=1$/);
      await expect(page.getByPlaceholder('Tea name')).toBeVisible();
      await page.goBack();
      await expect(ledger.locator('[data-block="tea-chest"]').getByRole('link', { name: 'Add', exact: true })).toBeVisible();
      await ledger.locator('[data-block="journal"]').getByRole('link', { name: 'Write', exact: true }).click();
      await expect(page).toHaveURL(/\/account\/journal$/);

      const lines = page.getByTestId('journal-share-line');
      await expect(lines).toHaveCount(2);
      const quiet = page.getByRole('button', { name: /^Quiet Oolong: Private\./ });
      await expect(quiet).toHaveText('Private');
      await expect(page.getByRole('button', { name: /^Shared Red: On your page\./ })).toHaveText('On your page');
      // The tap floor: 44 on a touch screen, the mouse floor otherwise (--tap-min).
      const floor = await page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--tap-min')) || 44);
      const box = await quiet.boundingBox();
      expect(box && box.height >= floor - 0.5).toBe(true);
      // No counts on a line.
      for (const text of await lines.allInnerTexts()) expect(text).not.toMatch(/\d/);

      await quiet.click();
      await expect(page).toHaveURL(/share=tea-quiet/);
      const step = page.getByRole('dialog', { name: 'Share this tasting' });
      await expect(step).toBeVisible();
      await step.getByRole('button', { name: 'On my page and the Tea Table', exact: true }).click();
      await expect(step.getByRole('status')).toHaveText('On your page and the Tea Table.');
      expect(state.shareWrites).toEqual([{ productId: 'tea-quiet', share_state: 'page' }]);
      await step.getByRole('button', { name: 'Close' }).click();
      await expect(page.getByRole('button', { name: /^Quiet Oolong: On your page\./ })).toBeVisible();
      await noSideScroll(page);
    });
  }

  test('Your Table keeps the member and orders identifiable on a small phone and on desktop', async ({ page }) => {
    const name = 'Mei Reader with a very long family name';
    await prepare(page, { width: 320, height: 640 }, { name });
    await page.route('**/api/me/hosting', route => route.fulfill({ json: { doors: ['request'] } }));
    const numbers = ['TJ-00011', 'L5-GUEST-2', 'L5-GUEST-3', 'L5-GUEST-4'];
    const orders = ['TJ-00012', 'HOLD-ENDED', ...numbers, 'REPORTED'].map((invoice_number, i) => ({
      id: String(i), invoice_number, created_at: '2026-12-18', line_items_count: 1, currency: 'USD', total_amount_usd: 50,
      payment: invoice_number === 'HOLD-ENDED' ? { hold_expired: true } : invoice_number === 'REPORTED' ? { claims_pending: 1 }
        : invoice_number === 'TJ-00011' ? { outstanding_usd: 30 } : null,
      journey: invoice_number === 'TJ-00011' ? { stage: 'part_paid', label: 'Part paid' }
        : i ? { stage: 'awaiting_payment', label: 'Awaiting payment' } : { stage: 'paid', label: 'Paid in full' },
    }));
    await page.route('**/api/me/orders', route => route.fulfill({ json: { orders } }));
    await page.goto('/account');
    const ledger = page.getByTestId('your-table-ledger');
    await expect(ledger.getByTestId('ledger-lead')).toHaveText('four orders are waiting for your payment.');
    const asks = ledger.getByTestId('ledger-ask-pay');
    await expect(asks).toHaveCount(numbers.length);
    await expect(ledger.getByText('Stock hold expired', { exact: true })).toBeVisible();
    await expect(asks.first()).toContainText('Part paid');
    await expect(asks.first()).toContainText('Total $50.00');
    const doors = ledger.getByRole('navigation', { name: 'Add to your table' }).locator('a, button');
    await expect(doors).toHaveCount(4);

    for (const size of [{ width: 320, height: 640 }, ...SIZES]) {
      await page.setViewportSize({ width: size.width, height: size.height });
      await page.evaluate(() => document.fonts.ready);
      const avatar = (await ledger.getByRole('button', { name: 'Edit your photo' }).boundingBox())!;
      // The letters' own line: the name carries room under it for its tails (`.cut-line`), which its box counts.
      const label = await ledger.getByText(name).evaluate(el => {
        const box = el.getBoundingClientRect();
        const { paddingTop, paddingBottom } = getComputedStyle(el);
        return { x: box.x, y: box.y + parseFloat(paddingTop), height: box.height - parseFloat(paddingTop) - parseFloat(paddingBottom) };
      });
      expect(avatar.x + avatar.width).toBeLessThan(label.x);
      expect(Math.abs(avatar.y + avatar.height / 2 - label.y - label.height / 2)).toBeLessThan(1);
      const tops = await doors.evaluateAll(nodes => nodes.map(node => Math.round(node.getBoundingClientRect().top)));
      expect(tops[0]).toBe(tops[1]);
      expect(tops[2]).toBe(tops[3]);
      if (size.width >= 390) expect(tops[0]).toBe(tops[3]);
      const total = asks.first().getByText('Total $50.00', { exact: true });
      await expect(total).toBeVisible();
      expect(await total.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
      for (const [i, number] of numbers.entries()) {
        const title = asks.nth(i).getByText(number, { exact: false });
        await expect(title).toBeVisible();
        expect(await title.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
      }
      await noSideScroll(page);
    }
  });

  test('a question about a tea is answered in place, by a tap or in the owner\'s own words', async ({ page }) => {
    await prepare(page, SIZES[0]);
    const asked = {
      id: 'q1', about: 'Xiniu Tang Gushu', question: 'Does the wrapper say Pasha or Yiwu?', why: null,
      options: ['帕沙 Pasha', '易武 Yiwu'], answer: null as string | null, photo: null,
    };
    await page.route('**/api/me/needs-you', route => route.fulfill({ json: { waiting: 0, questions: [asked] } }));
    await page.route('**/api/me/questions/q1/answer', route => {
      asked.answer = (route.request().postDataJSON() as { answer: string }).answer;
      return route.fulfill({ json: { ok: true } });
    });
    await page.goto('/account');
    const row = page.getByTestId('ledger-ask-question');
    await row.getByRole('button', { name: 'Answer: Xiniu Tang Gushu' }).click();
    await row.getByRole('button', { name: '帕沙 Pasha' }).click();
    await expect(row).toContainText('You said: 帕沙 Pasha');
    await row.getByRole('button', { name: 'Change: Xiniu Tang Gushu' }).click();
    const own = row.getByRole('textbox');
    await expect(own).toHaveValue('');
    await own.fill('The wrapper is gone');
    await row.getByRole('button', { name: 'Save' }).click();
    await expect(row).toContainText('You said: The wrapper is gone');

    // Change should let the owner correct a saved sentence without retyping it.
    await page.setViewportSize({ width: 320, height: 740 });
    await page.reload();
    await row.getByRole('button', { name: 'Change: Xiniu Tang Gushu' }).click();
    await expect(own).toHaveValue('The wrapper is gone');
    await expect(row.getByRole('button', { name: 'Save' })).toBeDisabled();
    const sentence = 'The wrapper is gone. The date on the paper inside the cake is 2008.';
    await own.fill(sentence);
    await own.press('Enter');
    await expect(row).toContainText(sentence);
    await row.getByRole('button', { name: 'Change: Xiniu Tang Gushu' }).click();
    await expect(own).toHaveValue(sentence);
    expect(await own.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    await own.clear();
    await expect(own).toHaveValue('');
    await expect(row.getByRole('button', { name: 'Save' })).toBeDisabled();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });

  test('a late answer keeps the other draft open and a failed answer can be retried after Back', async ({ page }) => {
    await prepare(page, SIZES[0]);
    const first = {
      id: 'q1', about: 'Xiniu Tang Gushu', question: 'Does the wrapper say Pasha or Yiwu?', why: null,
      options: ['帕沙 Pasha', '易武 Yiwu'], answer: null as string | null, photo: null,
    };
    const second = { ...first, id: 'q2', about: 'Quiet Oolong', question: 'Is the wrapper still there?', options: [] };
    await page.route('**/api/me/needs-you', route => route.fulfill({ json: { waiting: 0, questions: [first, second] } }));
    const saves: Route[] = [];
    await page.route('**/api/me/questions/q1/answer', route => { saves.push(route); });
    await page.goto('/account');
    const rows = page.getByTestId('ledger-ask-question');
    const one = rows.filter({ hasText: first.about });
    const two = rows.filter({ hasText: second.about });
    await one.getByRole('button', { name: /^Answer:/ }).click();
    await one.getByRole('textbox').fill('The wrapper is gone');
    await one.getByRole('button', { name: 'Save' }).click();
    await expect.poll(() => saves.length).toBe(1);
    await two.getByRole('button', { name: /^Answer:/ }).click();
    await two.getByRole('textbox').fill('Still on the cake');
    await saves[0].fulfill({ status: 503, json: { error: 'Unavailable' } });

    await page.goBack();
    await expect(one.getByRole('alert')).toBeVisible();
    await expect(one.getByRole('textbox')).toHaveValue('The wrapper is gone');
    await one.getByRole('button', { name: 'Save' }).click();
    await expect.poll(() => saves.length).toBe(2);
    await page.goForward();
    await expect(two.getByRole('textbox')).toHaveValue('Still on the cake');
    first.answer = saves[1].request().postDataJSON().answer;
    await saves[1].fulfill({ json: { ok: true } });
    await expect(one).toContainText('You said: The wrapper is gone');
    await expect(page).toHaveURL(/question=q2$/);
    await expect(two.getByRole('textbox')).toHaveValue('Still on the cake');
    await page.goBack();
    await one.getByRole('textbox').fill('The label is gone');
    await one.getByRole('button', { name: 'Save' }).click();
    await expect.poll(() => saves.length).toBe(3);
    await one.getByRole('textbox').fill('Only the label is gone');
    first.answer = saves[2].request().postDataJSON().answer;
    await saves[2].fulfill({ json: { ok: true } });
    await expect(one).toContainText('You said: The label is gone');
    await expect(one.getByRole('textbox')).toHaveValue('Only the label is gone');
    await expect(one.getByRole('button', { name: 'Save' })).toBeEnabled();
  });

  test('long wrapper codes and full-length options stay inside a narrow question', async ({ page }) => {
    await prepare(page, { width: 320, height: 780 });
    const asked = {
      id: 'q1', about: 'Xiniu Tang Gushu · Spring 2008', question: 'Does the wrapper say ' + 'XiniuTangGushu'.repeat(3) + '?',
      why: 'Compare the label with ' + 'XiniuTangGushu'.repeat(4), options: ['帕沙易武'.repeat(6)], answer: null, photo: null,
    };
    await page.route('**/api/me/needs-you', route => route.fulfill({ json: { waiting: 0, questions: [asked] } }));
    await page.goto('/account');
    const row = page.getByTestId('ledger-ask-question');
    await row.getByRole('button', { name: /^Answer:/ }).click();
    await expect(row.getByRole('button', { name: asked.options[0] })).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    // The year distinguishes two lots. An owner must see it before choosing an answer.
    const name = row.getByText(asked.about, { exact: true });
    await expect(name).toBeVisible();
    expect(await name.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    expect(await row.locator('form, form p, form button').evaluateAll(elements =>
      elements.every(element => element.scrollWidth <= element.clientWidth))).toBe(true);
    await noSideScroll(page);
  });

  test('the table switcher keeps every typed character and restores locations on clear', async ({ page }) => {
    await prepare(page, SIZES[0]);
    await page.goto('/account/tea-houses');
    const search = page.getByPlaceholder(/search locations/i);
    const second = page.getByRole('button', { name: /^Second Table/ });
    await expect(second).toBeVisible();
    const history = await page.evaluate(() => window.history.length);
    await search.pressSequentially('Second Table');
    await expect(search).toHaveValue('Second Table');
    await expect(page).toHaveURL(url => url.searchParams.get('q') === 'Second Table');
    await expect(second).toBeVisible();

    await search.pressSequentially(' missing');
    await expect(page.getByText('No locations match "Second Table missing"')).toBeVisible();
    await expect(second).toHaveCount(0);
    await search.clear();
    await expect(page).toHaveURL(url => !url.searchParams.has('q'));
    await expect(page.getByText('Current', { exact: true })).toBeVisible();
    await expect(second).toBeVisible();
    expect(await page.evaluate(() => window.history.length)).toBe(history);
    await noSideScroll(page);
  });

  test('the table switcher shows each location once and keeps long names inside the button', async ({ page, browserName }) => {
    const longName = 'SnowMountain'.repeat(6);
    const longPlace = 'Highlands'.repeat(7).toLowerCase();
    const memberships = [
      ...MEMBERSHIPS,
      { ...MEMBERSHIPS[1], account_id: 'third', account_name: longName, role: 'staff', slug: 'tokyo' },
      { ...MEMBERSHIPS[1], account_id: 'fourth', account_name: 'Hilltop', role: 'viewer', slug: longPlace },
    ];
    await prepare(page, SIZES[0], { memberships });
    await page.goto('/account/tea-houses');
    const second = page.getByRole('button', { name: /^Second Table/ });
    const third = page.getByRole('button', { name: new RegExp('^' + longName) });
    const fourth = page.getByRole('button', { name: /^Hilltop/ });
    await expect(second).toHaveAccessibleName(/^Second Table member USD$/i);
    await expect(third).toHaveAccessibleName(new RegExp('^' + longName + ' staff Japan · JPY$', 'i'));
    await expect(fourth).toHaveAccessibleName(new RegExp('^Hilltop ' + longPlace + ' · USD$', 'i'));
    await expect(page.getByText('Current', { exact: true })).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    const narrow = { width: 320, height: 640 };
    for (const size of [narrow, ...SIZES, { ...narrow, fallback: true }]) {
      // Check a wide system font as well. Even the site font has different widths on Linux.
      if ('fallback' in size) {
        await page.addStyleTag({ content: '[data-testid="your-table-page"] button span { font-family: Verdana, system-ui, sans-serif !important; }' });
      }
      await page.setViewportSize(size);
      await page.getByPlaceholder(/search locations/i).press(browserName === 'webkit' ? 'Alt+Tab' : 'Tab');
      await expect(second).toBeFocused();
      const name = (await second.getByText('Second Table', { exact: true }).boundingBox())!;
      const role = (await second.getByText('member', { exact: true }).boundingBox())!;
      expect(Math.abs(name.y + name.height / 2 - role.y - role.height / 2)).toBeLessThan(1);
      const currency = (await second.getByText('USD', { exact: true }).boundingBox())!;
      expect(Math.abs(name.y + name.height / 2 - currency.y - currency.height / 2)).toBeLessThan(1);
      for (const button of [second, third, fourth]) {
        expect(await button.evaluate(row => row.scrollWidth <= row.clientWidth)).toBe(true);
      }
      await noSideScroll(page);
    }
  });

  test('the switcher does not report a failed search before a member has more tables', async ({ page }) => {
    await prepare(page, SIZES[0], { memberships: [] });
    await page.goto('/account/tea-houses');
    await expect(page.getByText('Current', { exact: true })).toBeVisible();
    await expect(page.getByText(/No locations match|All Locations \(0\)/)).toHaveCount(0);
    await expect(page.getByPlaceholder(/search locations/i)).toHaveCount(0);
  });

  test('signed out, /account is the reader view as a page', async ({ page }) => {
    await prepare(page, SIZES[0], { signedIn: false });
    await page.goto('/account');
    const table = page.getByTestId('your-table-page');
    await expect(table).toBeVisible();
    await expect(page.locator('.z-panel-modal')).toHaveCount(0);
    await expect(table.getByRole('heading', { level: 1, name: 'Your Table' })).toBeVisible();
    await noSideScroll(page);
  });
});

test.describe('Your Table as a page, closed', () => {
  test.skip(pageOpen, 'Your Table is a page on this server');

  for (const size of SIZES) {
    test(`${size.name}: /account is the overlay, as before, and the journal shows no share lines`, async ({ page }) => {
      const state = await prepare(page, size);
      await page.goto('/account');
      await expect(page.locator('.z-panel-modal')).toBeVisible();
      await expect(page.getByTestId('your-table-page')).toHaveCount(0);
      await expect(page.locator('.z-panel-modal').getByRole('heading', { name: 'Your Table' })).toBeVisible();
      for (const heading of ['On your table', 'Your path', 'Your tea houses']) {
        await expect(page.getByRole('heading', { name: heading, exact: true })).toHaveCount(0);
      }
      // The panel's own journal view still opens inside the overlay.
      await page.locator('.z-panel-modal').getByRole('button', { name: /^journal/ }).click();
      await expect(page).toHaveURL(/\/account$/);
      await expect(page.locator('.z-panel-modal').getByRole('heading', { name: 'Tasting journal' })).toBeVisible();

      await page.goto('/account/journal');
      await expect(page.getByText('Quiet Oolong').first()).toBeVisible();
      await expect(page.getByTestId('journal-share-line')).toHaveCount(0);
      expect(state.shareReads).toBe(0);

      await page.goto('/account/sessions');
      await expect(page.getByTestId('your-table-page')).toHaveCount(0);
    });
  }
});
