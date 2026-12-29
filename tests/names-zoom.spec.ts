import { expect, test } from './fixtures';

test.use({ serviceWorkers: 'block' });

test.beforeEach(async ({ page, baseURL }) => {
  const origin = new URL(baseURL!).origin;
  await page.route('**/*', route => {
    const { pathname, origin: requestedOrigin } = new URL(route.request().url());
    if (requestedOrigin !== origin) return route.abort();
    if (pathname === '/api/public/wisdom/states') return route.fulfill({ json: { states: [] } });
    if (pathname.endsWith('/state')) return route.fulfill({ json: { public_state: 'inherit', is_public: true } });
    if (pathname.startsWith('/api/')) return route.fulfill({ json: [] });
    return route.continue();
  });
});

test('a name opened from a link scrolls all the way out onto its place in the list, then the page scrolls on', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 540 });
  await page.goto('/wisdom/type/yancha?name=da-hong-pao');
  const names = page.locator('.names-zoom');
  await expect(names).toHaveAttribute('data-deep', '', { timeout: 20_000 });
  // The case that broke: the list is below the window, so the names shrink towards somewhere the pointer is not.
  expect(await page.locator('.names-zoom-hold').evaluate(list => list.getBoundingClientRect().top)).toBeGreaterThan(540);
  await page.mouse.move(640, 200);
  await expect(async () => {
    await page.mouse.wheel(0, 60);
    await expect(names).not.toHaveAttribute('data-in', '', { timeout: 50 });
  }).toPass({ intervals: [16], timeout: 15_000 });
  await expect(page).not.toHaveURL(/name=/);
  await expect(page.locator('.names-zoom-row[data-open]')).toBeInViewport();
  const landed = await page.evaluate(() => window.scrollY);
  await page.waitForTimeout(300);
  await page.mouse.wheel(0, 300);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(landed + 100);
});
