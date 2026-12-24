/**
 * Launch 2, slice H6: a tea for the table, at phone size, with mocked routes
 * (https://github.com/storyoftheleaf/teajia/blob/4eb502f99c40509176472e9fede440243d23e3ef/todo/plans/guests-and-tea-masters-launch-2-run.md, "Sol, H6").
 *
 * The page exists only while Launch 2 is open, so this spec needs a site
 * started with VITE_FEW_HOSTS_OPEN=true and is skipped otherwise.
 */
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';

test.skip(process.env.VITE_FEW_HOSTS_OPEN !== 'true', 'Needs a site started with VITE_FEW_HOSTS_OPEN=true');
test.use({ viewport: { width: 390, height: 844 } });

const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
const token = [encode({ alg: 'HS256', typ: 'JWT' }), encode({
  sub: 'ana', email: 'ana@example.test', name: 'Ana Host', role: 'user', memberships: [],
  active_account_id: null, exp: Math.floor(Date.now() / 1000) + 3600,
}), 'signature'].join('.');

// A small photograph, 8 by 6 pixels.
const PHOTO = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAgAAAAGCAIAAABxZ0isAAAAEUlEQVR4nGNoSHDAihgGUgIA33c2AWgCUREAAAAASUVORK5CYII=',
  'base64',
);
const PHOTO_URL = 'https://media.teajia.co/accounts/ana-personal/host-teas/t-ana/framed.jpg';

type Tea = {
  id: string; name: string; source: 'shop' | 'chest' | 'name'; product_id: string | null;
  brew_order: number; from: string | null; photo_url: string | null;
};

const SHOP = [{ id: 'p-shou', given_name: 'Shou Brick', type: 'Shou', year: '2015', category: 'tea', is_public: 1, status: 'Active' }];
const CHEST = [{ source: 'chest', id: 'p-ana', name: 'Shoulder of the mountain oolong', type: 'Oolong', year: null }];

function tableState() {
  return {
    table: {
      id: 't-ana', slug: 'ana-next', title: 'Ana’s next table', event_date: new Date(Date.now() + 7 * 86400000).toISOString(),
      timezone: 'Asia/Makassar', door: 'request', seats: 4, seats_taken: 0, lifecycle_status: 'published',
      requires_approval: 1, public_visibility: 'unlisted', link: 'https://teajia.test/event/ana-next',
    },
    guests: [],
    teas: [] as Tea[],
    doors: ['request', 'link'],
  };
}

async function openTeas(page: Page, state: ReturnType<typeof tableState>, saves: unknown[]) {
  let made = 0;
  await page.addInitScript(jwt => localStorage.setItem('teajia_token', jwt), token);
  await page.route('https://media.teajia.co/**', route => route.fulfill({ contentType: 'image/png', body: PHOTO }));
  await page.route('**/api/**', async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.pathname === '/api/me/tables/t-ana' && request.method() === 'GET') return route.fulfill({ json: state });
    if (/^\/api\/s\/[^/]+\/products$/.test(url.pathname)) return route.fulfill({ json: { products: SHOP } });
    if (url.pathname === '/api/me/tables/t-ana/reading') return route.fulfill({ json: { reading: null, pieces: [] } });
    if (url.pathname === '/api/me/tables/t-ana/tea-search') return route.fulfill({ json: { matches: CHEST } });
    if (url.pathname === '/api/me/tables/t-ana/teas' && request.method() === 'PUT') {
      const body = request.postDataJSON() as { teas: Array<Partial<Tea>> };
      saves.push(body.teas);
      state.teas = body.teas.map((tea, index) => ({
        id: tea.id ?? `m-${++made}`, name: tea.name!, source: tea.source ?? 'name', product_id: tea.product_id ?? null,
        brew_order: index + 1, from: tea.from ?? null, photo_url: tea.photo_url ?? null,
      }));
      return route.fulfill({ json: { teas: state.teas } });
    }
    if (url.pathname === '/api/me/tables/t-ana/teas/photo' && request.method() === 'POST') {
      return route.fulfill({ status: 201, json: { url: PHOTO_URL } });
    }
    if (url.pathname === '/api/me/hosting') return route.fulfill({ json: { approved: true, account_id: 'ana-personal', doors: ['request', 'link'] } });
    return route.fulfill({ json: {} });
  });
  await page.goto('/account/host/t-ana?part=teas');
  await expect(page.getByRole('heading', { name: 'Teas', level: 2 })).toBeVisible();
}

async function noSideScroll(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
}

const teaNames = (page: Page) => page.locator('[data-host-tea] p').filter({ hasText: /^\d+\. / });

test('a shop tea, a chest tea and a typed name are added, one is taken off, and the order holds after reload', async ({ page }) => {
  const saves: unknown[] = [];
  const state = tableState();
  await openTeas(page, state, saves);
  await expect(page.getByText('No teas listed. That is fine.')).toBeVisible();
  await noSideScroll(page);

  await page.getByRole('button', { name: 'Add a tea', exact: true }).click();
  const list = page.getByRole('dialog', { name: 'Teas for the table' });
  await expect(list.getByTestId('tea-pick-row')).toHaveCount(2);
  await expect(list).not.toContainText(/\$|left/i);
  const field = list.getByRole('searchbox', { name: 'Search teas' });
  await field.pressSequentially('shoulder');
  await expect(field).toHaveValue('shoulder');
  await expect(page).toHaveURL(url => url.searchParams.get('host_tea_q') === 'shoulder');
  await expect(list.getByTestId('tea-pick-row')).toHaveCount(1);
  await expect(list.getByTestId('tea-pick-row')).toContainText('Your Tea Chest');
  await noSideScroll(page);

  await field.fill('');
  await list.getByRole('button', { name: 'Add Shou Brick' }).click();
  await expect(list.getByRole('button', { name: 'Take Shou Brick off' })).toBeEnabled();
  await expect(teaNames(page)).toHaveText(['1. Shou Brick']);
  await list.getByRole('button', { name: 'Add Shoulder of the mountain oolong' }).click();
  await expect(teaNames(page)).toHaveText(['1. Shou Brick', '2. Shoulder of the mountain oolong']);

  await field.pressSequentially('Spring green from Mei');
  await expect(field).toHaveValue('Spring green from Mei');
  await list.getByRole('button', { name: 'Add “Spring green from Mei” as written' }).click();
  await expect(teaNames(page)).toHaveText(['1. Shou Brick', '2. Shoulder of the mountain oolong', '3. Spring green from Mei']);
  await expect(field).toHaveValue('');
  await expect(page).toHaveURL(url => !url.searchParams.has('host_tea_q'));
  await list.getByRole('button', { name: 'Done' }).click();
  await expect(list).toHaveCount(0);
  expect(saves.at(-1)).toEqual([
    expect.objectContaining({ source: 'shop', product_id: 'p-shou', name: 'Shou Brick' }),
    expect.objectContaining({ source: 'chest', product_id: 'p-ana', name: 'Shoulder of the mountain oolong' }),
    expect.objectContaining({ source: 'name', name: 'Spring green from Mei' }),
  ]);

  // No price, stock or cost on this screen.
  await expect(page.locator('[data-host-part="teas"]')).not.toContainText(/\$|price|stock|cost|grams/i);

  await page.getByRole('button', { name: 'Take Shoulder of the mountain oolong off the table' }).click();
  await expect(teaNames(page)).toHaveText(['1. Shou Brick', '2. Spring green from Mei']);
  await noSideScroll(page);

  await page.reload();
  await expect(teaNames(page)).toHaveText(['1. Shou Brick', '2. Spring green from Mei']);
  await noSideScroll(page);
});

test('a slow tea save leaves the next name intact and never reopens a closed picker', async ({ page }) => {
  const saves: unknown[] = [];
  await openTeas(page, tableState(), saves);
  const add = page.getByRole('button', { name: 'Add a tea', exact: true });
  await add.click();
  const list = page.getByRole('dialog', { name: 'Teas for the table' });
  const field = list.getByRole('searchbox', { name: 'Search teas' });
  for (const [name, next] of [['Spring Jade', 'Silver mist'], ['Silver mist', '']]) {
    let release!: () => void;
    const held = new Promise<void>(resolve => { release = resolve; });
    await page.route('**/api/me/tables/t-ana/teas', async route => {
      await held;
      await route.fallback();
    }, { times: 1 });
    try {
      await field.fill(name);
      await list.getByRole('button', { name: 'Add “' + name + '” as written' }).click();
      await expect(list.getByRole('status').filter({ hasText: 'Saving' })).toBeVisible();
      if (next) {
        await field.fill(next);
        await expect(page).toHaveURL(url => url.searchParams.get('host_tea_q') === next);
      } else {
        await page.goBack();
        await expect(list).toHaveCount(0);
      }
    } finally {
      release();
    }
    await expect(teaNames(page).last()).toContainText(name);
    if (next) {
      await expect(list.getByRole('status').filter({ hasText: 'Added' })).toContainText(name);
      await expect(field).toHaveValue(next);
      await expect(page).toHaveURL(url => url.searchParams.get('host_tea_q') === next);
    } else {
      await expect(list).toHaveCount(0);
      await expect(page).toHaveURL(url => !url.searchParams.has('host_tea'));
    }
  }
  expect(saves).toHaveLength(2);
});

test('where a tea is from and its photograph are optional, and the photograph opens in the photo editor first', async ({ page }) => {
  const saves: unknown[] = [];
  const state = tableState();
  state.teas = [{ id: 'm-1', name: 'Spring green from Mei', source: 'name', product_id: null, brew_order: 1, from: null, photo_url: null }];
  await openTeas(page, state, saves);
  const row = page.locator('[data-host-tea="m-1"]');
  await expect(row.getByLabel('Where it is from')).toHaveValue('');

  await row.getByLabel('Where it is from').fill('A garden above Lishan');
  await row.getByLabel('Where it is from').blur();
  await expect(page.getByRole('status').filter({ hasText: 'Saved.' })).toBeVisible();
  expect(saves.at(-1)).toEqual([expect.objectContaining({ id: 'm-1', from: 'A garden above Lishan' })]);

  await row.locator('[data-host-tea-photo-input="m-1"]').setInputFiles({ name: 'tea.png', mimeType: 'image/png', buffer: PHOTO });
  const editor = page.getByRole('dialog');
  await expect(editor).toBeVisible();
  await editor.getByRole('button', { name: 'Use photo' }).click();
  await expect(row.getByRole('img', { name: 'Photograph of Spring green from Mei' })).toHaveAttribute('src', PHOTO_URL);
  expect(saves.at(-1)).toEqual([expect.objectContaining({ id: 'm-1', from: 'A garden above Lishan', photo_url: PHOTO_URL })]);
  await noSideScroll(page);
});

test('a missing source can be retried and a delayed save accepts one choice', async ({ page }) => {
  const saves: unknown[] = [];
  await openTeas(page, tableState(), saves);
  let readFailed = true;
  await page.route('**/api/me/tables/t-ana/tea-search', route => readFailed
    ? route.fulfill({ status: 503, json: { error: 'Synthetic read interruption' } })
    : route.fallback());
  let release!: () => void;
  const held = new Promise<void>(resolve => { release = resolve; });
  let writes = 0;
  await page.route('**/api/me/tables/t-ana/teas', async route => {
    if (++writes === 1) return route.fulfill({ status: 503, json: { error: 'Synthetic write interruption' } });
    await held;
    await route.fallback();
  });

  await page.getByRole('button', { name: 'Add a tea', exact: true }).click();
  const list = page.getByRole('dialog', { name: 'Teas for the table' });
  const add = list.getByRole('button', { name: 'Add Shou Brick' });
  const other = list.getByRole('button', { name: /Add Shoulder of the mountain/ });
  const done = list.getByRole('button', { name: 'Done' });
  await expect(add).toBeEnabled();
  await expect(list.getByRole('alert')).toContainText('Tea Chest');
  readFailed = false;
  await list.getByRole('button', { name: 'Try again' }).click();
  await expect(other).toBeEnabled();
  await expect(list.getByRole('alert')).toHaveCount(0);
  await add.click();
  await expect(list.getByRole('status')).toHaveText('Couldn’t save. Try again.');
  await expect(add).toHaveAttribute('aria-pressed', 'false');
  try {
    await add.click();
    await expect(list.getByRole('status')).toHaveText('Saving…');
    await expect(other).toBeDisabled();
    await expect(done).toBeDisabled();
  } finally {
    release();
  }
  await expect(list.getByRole('status')).toHaveText('Added Shou Brick.');
  await done.click();
  expect(writes).toBe(2);
  expect(saves).toHaveLength(1);
  await expect(teaNames(page)).toHaveText(['1. Shou Brick']);
});
