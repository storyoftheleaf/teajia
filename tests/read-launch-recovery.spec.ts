import { expect, tapFloor, test } from './fixtures';

test.use({ serviceWorkers: 'block', contextOptions: { reducedMotion: 'reduce' }, launchOptions: { args: ['--mute-audio'] } });

const curatedPath = '/read/porcelain-and-tea';

test.beforeEach(async ({ page, baseURL }) => {
  const origin = new URL(baseURL!).origin;
  await page.route('**/*', route => {
    const { pathname, origin: requestedOrigin } = new URL(route.request().url());
    if (requestedOrigin !== origin) return route.abort();
    if (pathname.startsWith('/api/media/') || pathname === '/api/public/read/publish-state' || pathname === '/api/read/session') {
      return route.fallback();
    }
    if (pathname === '/api/read/editorial-issue') return route.fulfill({ json: { story: null } });
    if (pathname.startsWith('/api/')) return route.fulfill({ json: [] });
    return route.continue();
  });
});

test('a failed publication check offers a retry, and a withdrawal still conceals the story', async ({ page }) => {
  let available = false;
  let published = true;
  await page.route('**/api/public/read/publish-state', route => available
    ? route.fulfill({ json: { states: { [curatedPath]: published ? 'live' : 'draft' } } })
    : route.fulfill({ status: 503, json: { error: 'Temporary outage' } }));
  const retry = page.getByRole('button', { name: 'Try again' });
  const link = page.locator(`a[href="${curatedPath}"]`).first();
  await page.goto('/read');
  await expect(retry).toBeVisible();
  await expect(link).toHaveCount(0);
  available = true;
  await retry.click();
  await expect(link).toBeVisible();

  available = false;
  await page.goto(curatedPath);
  await expect(retry).toBeVisible();
  await expect(page.getByText('Yan Jinwen')).toHaveCount(0);
  available = true;
  published = false;
  await retry.click();
  await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();
  await expect(page.getByText('Yan Jinwen')).toHaveCount(0);
  await expect(retry).toHaveCount(0);
});

test('the article stays on Read when the publication check is slow or drops once', async ({ page }) => {
  let checks = 0;
  await page.route('**/api/public/read/publish-state', async route => {
    checks += 1;
    if (checks === 1) return route.abort('connectionreset');
    // Longer than the 2.5 seconds that once emptied the page.
    await new Promise(resolve => setTimeout(resolve, 3000));
    return route.fulfill({ json: { states: {} } });
  });
  await page.goto('/read');
  await expect(page.locator(`a.tj-index-row[href="${curatedPath}"]`)).toBeVisible({ timeout: 8000 });
  await expect(page.getByRole('button', { name: 'Try again' })).toHaveCount(0);
  expect(checks).toBe(2);
});

test('a contributor story can recover after a service failure without offering to retry a missing story', async ({ page }) => {
  let status = 503;
  const slug = 'paper-window-fixture';
  const title = 'A Paper Window';
  await page.route('**/api/articles/' + slug, route => route.fulfill({ status, json: status === 200
    ? { id: slug, slug, title, layout_template: 'immersive_scroll', status: 'published', tags: [],
        blocks: [{ type: 'cover', title }, { type: 'paragraph', text: 'The window filled with light.' }] }
    : { error: 'Unavailable' } }));
  const retry = page.getByRole('button', { name: 'Try again' });
  await page.goto('/article/' + slug);
  const unavailable = page.getByRole('heading', { level: 1, name: 'Article not found', exact: true });
  await expect(unavailable).toBeVisible();
  await expect(retry).toBeVisible();
  status = 200;
  await retry.click();
  await expect(page).toHaveTitle(title + ' · Teajia');
  status = 404;
  await page.reload();
  await expect(unavailable).toBeVisible();
  await expect(retry).toHaveCount(0);
  await expect(page.getByText(title)).toHaveCount(0);
});

test('Back from the Teaware tab restores focus to the shop link under the story', async ({ page }) => {
  await page.goto(curatedPath);
  const link = page.getByRole('navigation', { name: 'In the shop' })
    .getByRole('link', { name: 'Old tea ware in the shop' });
  await expect(link).toHaveAttribute('href', '/shop?tab=teaware');
  await page.evaluate(() => document.fonts.ready);
  await link.focus();
  await link.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
  const offset = await page.evaluate(() => window.scrollY);
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL('/shop?tab=teaware');
  await expect(page.getByRole('tab', { name: 'Teaware', exact: true })).toHaveAttribute('aria-selected', 'true');
  await page.goBack();
  await expect(page).toHaveURL(curatedPath);
  await expect(link).toBeFocused();
  await expect(link).toBeInViewport();
  await expect.poll(async () => Math.abs(await page.evaluate(() => window.scrollY) - offset)).toBeLessThanOrEqual(4);
  await page.keyboard.press('Tab');
  await expect(page.getByTestId('credit-subject').getByRole('link', { name: 'Yan Jinwen' })).toBeFocused();
});

test('article controls, bylines and oxidation figures stay inside a narrow reader', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/read/leaf-to-liquor');
  await expect(page.getByText(/^Every tea in the world/)).toBeAttached();
  await expect(page.getByRole('note').filter({ hasText: 'One bud, two leaves' })).toHaveCount(1);
  await expect(page.getByRole('main').getByRole('complementary')).toHaveCount(0);
  const cue = page.getByText('Begin reading', { exact: true });
  await expect(cue).toBeInViewport();
  expect(await cue.evaluate(el => {
    const bar = document.querySelector('.bottom-nav-bar')?.getBoundingClientRect();
    return !bar?.height || el.parentElement!.getBoundingClientRect().bottom <= bar.top;
  })).toBe(true);
  const figure = page.getByText('Post-ferment', { exact: true });
  await figure.scrollIntoViewIfNeeded();
  await page.evaluate(() => document.fonts.ready);
  expect(await figure.evaluate(el => el.getBoundingClientRect().right)).toBeLessThanOrEqual(320);
  const back = page.locator('nav > a[href="/read"]').filter({ hasText: /Teajia/i }).first();
  const bounds = await back.evaluate(el => ({
    end: el.querySelector('span')!.getBoundingClientRect().right,
    titleStart: el.nextElementSibling!.getBoundingClientRect().left,
  }));
  expect(bounds.end).toBeLessThan(bounds.titleStart);

  await page.goto('/read/leaf-to-liquor/gallery');
  const lastFamily = page.getByText('Dark', { exact: true });
  await expect(lastFamily).toBeAttached();
  expect(await lastFamily.evaluate(el => el.getBoundingClientRect().right)).toBeLessThanOrEqual(320);
  await page.goto('/read/leaf-to-liquor/folio');
  await expect(page.getByText('Oxidation', { exact: true })).toBeVisible();
  const figures = page.getByText('15–80%', { exact: true });
  await expect(figures).toHaveCount(2);
  for (const value of await figures.all()) {
    expect(await value.evaluate(el => {
      const text = document.createRange();
      text.selectNodeContents(el);
      return text.getClientRects().length;
    })).toBe(1);
  }

  await page.goto(curatedPath);
  const byline = page.locator('.tj-conv-byline a');
  await expect(byline).toHaveCount(2);
  for (const target of await byline.all()) {
    expect(await target.evaluate(el => el.getBoundingClientRect().height)).toBeGreaterThanOrEqual(tapFloor());
  }
  await page.goto('/read/rock-remembers');
  const share = page.getByTestId('read-share-bar');
  await expect(share).toBeVisible();
  expect(await share.evaluate(el => el.getBoundingClientRect().right)).toBeLessThanOrEqual(320);
  const articleBack = page.getByRole('link', { name: 'Back to Read', exact: true });
  expect(await articleBack.evaluate(el => el.getBoundingClientRect().height)).toBeGreaterThanOrEqual(tapFloor());
});
