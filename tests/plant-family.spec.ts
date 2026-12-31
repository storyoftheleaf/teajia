import { expect, test } from './fixtures';

test.use({ serviceWorkers: 'block', contextOptions: { reducedMotion: 'reduce' } });

test.beforeEach(async ({ page, baseURL }) => {
  const origin = new URL(baseURL!).origin;
  await page.route('**/*', route => {
    const { pathname, origin: requestedOrigin } = new URL(route.request().url());
    if (pathname === '/api/public/wisdom/states') return route.fulfill({ json: { states: [] } });
    if (requestedOrigin !== origin) return route.abort();
    if (pathname.startsWith('/api/')) return route.fulfill({ json: [] });
    return route.continue();
  });
});

const sideways = (page: import('@playwright/test').Page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

test('the ring holds every plant; a home and a plant open as steps that Back walks', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/wisdom/cultivars');
  await page.getByRole('button', { name: 'Family' }).click();
  const ring = page.getByRole('group', { name: 'The family tree of the tea plants' });
  await expect(ring).toBeVisible();
  const total = Number((await page.getByText(/^\d+ cultivars$/).innerText()).split(' ')[0]);
  expect(await ring.locator('.plant-mark:not(.hollow)').count()).toBe(total);

  await ring.getByRole('link', { name: 'Taiwan' }).click();
  await expect(page).toHaveURL(/home=taiwan/);
  const name = page.locator('[data-row="jin-xuan"] b');
  await expect(name).toBeVisible();
  await name.click();
  await expect(page).toHaveURL(/plant=jin-xuan/);
  const card = page.getByRole('complementary').filter({ hasText: 'Mother' });
  await expect(card.getByRole('link', { name: 'Open its page' })).toHaveAttribute('href', '/wisdom/cultivar/jin-xuan');
  // Each line is drawn between its two names.
  await expect(page.locator('.lines [data-tie="jin-xuan|tai-nong-8"][data-lit]')).toHaveCount(1);

  await page.goBack();
  await expect(page).toHaveURL(/home=taiwan/);
  await page.goBack();
  await expect(ring).toBeVisible();
  await page.getByRole('searchbox').fill('asahi');
  await page.getByRole('link', { name: 'Asahi', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Japan' })).toBeVisible();
});

test('on a narrow phone the card opens under its name and nothing runs sideways', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/wisdom/cultivars?view=family');
  await expect(page.locator('.plant-rings')).toBeVisible();
  expect(await sideways(page)).toBeLessThanOrEqual(0);
  for (const home of ['Japan', 'Taiwan']) {
    await page.locator('.plant-homes').getByRole('link', { name: home }).click();
    await expect(page.getByRole('heading', { name: home, level: 2 })).toBeInViewport();
    expect(await sideways(page)).toBeLessThanOrEqual(0);
  }
  await page.locator('[data-row="jin-xuan"]').click();
  await expect(page.locator('[data-row="jin-xuan"] + .plant-card-in')).toBeInViewport();
  expect(await sideways(page)).toBeLessThanOrEqual(0);
});
