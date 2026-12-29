import { expect, tapFloor, test } from './fixtures';

test.use({ serviceWorkers: 'block', contextOptions: { reducedMotion: 'reduce' } });

const plant = '/wisdom/cultivar/rou-gui';

test.beforeEach(async ({ page, baseURL }) => {
  const origin = new URL(baseURL!).origin;
  await page.route('**/*', route => {
    const { pathname, origin: requestedOrigin } = new URL(route.request().url());
    if (requestedOrigin !== origin) return route.abort();
    if (pathname.startsWith('/api/media/')) return route.fallback();
    if (pathname === '/api/public/wisdom/states') return route.fulfill({ json: { states: [] } });
    if (pathname.endsWith('/state')) return route.fulfill({ json: { public_state: 'inherit', is_public: true } });
    if (pathname.startsWith('/api/')) return route.fulfill({ json: [] });
    return route.continue();
  });
});

test('a named tea shows its other name just once even when its map plate is missing', async ({ page }) => {
  await page.goto('/wisdom/named/yun-shen-chu');
  await expect(page.getByText('Also written Deep in the Clouds', { exact: true })).toHaveCount(1);
});

test('map search clears the zoom controls and the last match stays reachable on a short phone', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/wisdom/map');
  const search = page.getByRole('searchbox', { name: 'Find in the web' });
  const zoom = page.getByRole('button', { name: 'Further', exact: true });
  await expect(search).toBeVisible();
  await expect(zoom).toBeVisible();
  for (const height of [568, 320]) {
    await page.setViewportSize({ width: height === 568 ? 320 : 568, height });
    const box = (await search.boundingBox())!;
    expect(box.x + box.width).toBeLessThan((await zoom.boundingBox())!.x);
    await search.fill('tea');
    const matches = page.getByRole('dialog', { name: 'The Wisdom web' }).getByRole('list').getByRole('button');
    await expect(matches.first()).toBeVisible();
    await matches.first().scrollIntoViewIfNeeded();
    await expect(matches.first()).toBeInViewport({ ratio: 1 });
    await matches.last().scrollIntoViewIfNeeded();
    await expect(matches.last()).toBeInViewport({ ratio: 1 });
    await search.clear();
  }
});

test('Wisdom heading levels follow the region title once its reference loads', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/wisdom/region/fuding');
  await expect(page.getByRole('heading', { name: 'Fuding', level: 1 })).toBeVisible();
  await expect(page.getByRole('heading', { name: /Sits in/i, level: 2 })).toBeVisible();
});

test('a long reference heading keeps its fact count inside the column on a small phone', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/wisdom/region/mengku-township-lincang');
  const headings = page.locator('article section[aria-labelledby^="reference-"] h2');
  await expect(headings.first()).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  const clipped = await headings.evaluateAll(items => items.flatMap(heading => {
    const bounds = heading.getBoundingClientRect();
    const count = heading.lastElementChild?.getBoundingClientRect();
    return count && count.right <= bounds.right + 1 && heading.scrollWidth <= heading.clientWidth + 1
      ? [] : [heading.textContent];
  }));
  expect(clipped).toEqual([]);
});

test('Glossary letters fit, clearing returns focus, and related entries are reachable by keyboard', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/wisdom/glossary');
  const letters = page.getByRole('group', { name: 'Filter by first letter' });
  const z = letters.getByRole('button', { name: 'Z', exact: true });
  await expect(z).toBeVisible();
  const sizes = await letters.getByRole('button').evaluateAll(buttons => buttons.map(button => {
    const { left, right, width, height } = button.getBoundingClientRect();
    return { left, right, width, height };
  }));
  expect(sizes.every(r => r.left >= 0 && r.right <= 320 && r.width >= tapFloor() && r.height >= tapFloor())).toBe(true);
  await z.click();
  await expect(z).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('heading', { name: 'Zisha' })).toBeVisible();

  const search = page.getByRole('textbox', { name: 'Search glossary' });
  await search.fill('green tea');
  await page.getByRole('button', { name: 'Clear search' }).press('Space');
  await expect(search).toBeFocused();
  await search.fill('green tea');
  await page.getByRole('button', { name: 'Green Tea', exact: true }).press('Enter');
  const link = page.getByRole('link', { name: 'Read in Wisdom' });
  await expect(link).toHaveAttribute('href', '/wisdom/family/green');
  await expect(page.locator('button a, button button')).toHaveCount(0);
  await page.getByRole('button', { name: /^Oxidation/ }).first().press('Enter');
  const entry = page.getByRole('heading', { name: 'Oxidation', exact: true }).getByRole('button');
  await expect(entry).toBeFocused();
  await expect(entry).toBeInViewport();
});

test('producer links in the Marks list stay separate from their mark at 320px', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/wisdom/marks');
  const producer = page.locator('main li a[href^="/wisdom/producer/"]').first();
  await expect(producer).toBeVisible();
  expect((await producer.boundingBox())!.height).toBeGreaterThanOrEqual(tapFloor());
  const target = await producer.getAttribute('href');
  await producer.click();
  await expect.poll(() => new URL(page.url()).pathname).toBe(target);
});

for (const path of ['/wisdom', '/wisdom/cultivars']) {
  test(path + ' keeps search and grouping on Back and reload, without a history step per keystroke', async ({ page }) => {
    await page.goto(path);
    const search = page.locator('main input[type="search"]').first();
    await expect(search).toBeVisible();
    // Opening the front page's search is a step, so Back closes it. Typing is not.
    if (path === '/wisdom') await search.click();
    if (path === '/wisdom') await expect(page).toHaveURL(/[?&]q=/);
    const history = await page.evaluate(() => window.history.length);
    const alphabetical = page.getByRole('button', { name: 'A to Z' });
    if (path.endsWith('cultivars')) await alphabetical.click();
    await search.pressSequentially('Rou Gui');
    await expect(search).toHaveValue('Rou Gui');
    if (path.endsWith('cultivars')) {
      await expect.poll(() => Object.fromEntries(new URL(page.url()).searchParams)).toMatchObject({
        q: 'Rou Gui', view: 'alphabetical',
      });
    }
    expect(await page.evaluate(() => window.history.length)).toEqual(history);
    await page.locator(`a[href="${plant}"]`).first().click();
    await expect(page.getByRole('heading', { name: /Rou Gui/i }).first()).toBeVisible();
    await page.goBack();
    await expect(search).toHaveValue('Rou Gui');
    await page.reload();
    await expect(search).toHaveValue('Rou Gui');
    if (path.endsWith('cultivars')) await expect(alphabetical).toHaveAttribute('aria-pressed', 'true');
    await search.fill('z'.repeat(85));
    const noMatch = page.getByRole('status').filter({ hasText: /No .+(matches|answers)/ });
    await expect(noMatch).toBeVisible();
    expect(await noMatch.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    if (path === '/wisdom') await expect(noMatch.getByRole('link')).toHaveCount(0);
  });
}

test('search withholds unverified matches and honors hidden entries when access recovers', async ({ page }) => {
  let ready = false;
  await page.route('**/api/public/wisdom/states', route => ready
    // Rou Gui Xiang, the Dancong, answers to the same words, so both are hidden.
    ? route.fulfill({ json: { states: ['rou-gui', 'rou-gui-xiang'].map(node_id => ({ node_type: 'cultivar', node_id, public_state: 'hidden', is_public: false })) } })
    : route.fulfill({ status: 503, json: { error: 'Unavailable' } }));
  await page.goto('/wisdom?q=Rou%20Gui');
  const retry = page.getByRole('button', { name: 'Try again' });
  await expect(retry).toBeVisible();
  await expect(page.locator(`a[href="${plant}"]`)).toHaveCount(0);
  ready = true;
  await retry.click();
  // Other pages may still speak of the tea; its own page and its story are gone.
  await expect(retry).toHaveCount(0);
  await expect(page.locator('main a[href^="/wisdom/"]').first()).toBeVisible();
  await expect(page.locator(`a[href="${plant}"], a[href$="name=rou-gui"]`)).toHaveCount(0);
});

test('an active tea cannot uncover a hidden region, and inherited entries honor the public flag', async ({ page }) => {
  await page.route('**/api/products/public', route => route.fulfill({ json: [{
    id: 'fixture-tea', product_name: 'Synthetic Yunnan green', type: 'Green', origin_country: 'China',
    origin_region: 'Yunnan', status: 'Active', stock_grams: 200, retail_price_per_gram_usd: 0.5,
  }] }));
  await page.route('**/api/public/wisdom/region/yunnan/state', route =>
    route.fulfill({ json: { public_state: 'hidden', is_public: false } }));
  await page.route('**/api/public/wisdom/cultivar/rou-gui/state', route =>
    route.fulfill({ json: { public_state: 'inherit', is_public: false } }));
  for (const path of ['/wisdom/region/yunnan', plant]) {
    await page.goto(path);
    await expect(page.getByRole('heading', { name: 'This Wisdom entry is not public' })).toBeVisible();
    await expect(page.getByRole('main')).toHaveCount(1);
    await expect(page.getByRole('heading', { name: /Yunnan|Rou Gui/i })).toHaveCount(0);
  }
});

test('the front page answers the way people talk, and Back closes the search', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/wisdom');
  await expect(page.getByRole('link', { name: 'Read the legend of Da Hong Pao' })).toHaveAttribute('href', '/wisdom/type/yancha?name=da-hong-pao');
  const search = page.getByRole('searchbox');
  await search.click();
  await page.getByRole('link', { name: /^smoky/ }).click();
  await expect(search).toHaveValue('smoky');
  const first = page.locator('.wisdom-found').first();
  await expect(first).toContainText('Lapsang Souchong');
  await expect(first.locator('mark')).toHaveText('smoked');
  await page.goBack();
  await page.goBack();
  await expect(page).toHaveURL(/\/wisdom$/);
  await expect(page.getByRole('link', { name: 'Read the legend of Da Hong Pao' })).toBeVisible();
});
