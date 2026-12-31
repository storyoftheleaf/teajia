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

test('the growing regions open as a map: into a region, into a place, and Back all the way out', async ({ page, isMobile }) => {
  // Straight cuts, so a machine without a graphics card is not asked to fly.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/wisdom/regions');
  const map = page.locator('.region-map');
  // A browser that cannot draw the land shows the list alone.
  test.skip(await page.evaluate(() => !document.createElement('canvas').getContext('webgl2')), 'no WebGL2 here');
  // A phone's small map has no room for every name (some stand as dots), so it is tapped in the list under it.
  const taiwan = isMobile
    ? page.getByRole('navigation', { name: 'Regions on the map' }).getByRole('button', { name: /^Taiwan/ })
    : page.locator('[data-land-pin="taiwan"] b');
  await taiwan.click({ timeout: 20_000 });
  await expect(page).toHaveURL(/at=taiwan/);
  await expect(map).toHaveAttribute('data-in', '');
  await page.locator('.region-map-beside').getByRole('button', { name: /^Alishan/ }).click();
  await expect(page).toHaveURL(/at=alishan/);
  await expect(page.locator('.region-story h2')).toContainText('Alishan');
  await page.goBack();
  await expect(page).toHaveURL(/at=taiwan/);
  await page.goBack();
  await expect(page).not.toHaveURL(/at=/);
  await expect(map).not.toHaveAttribute('data-in', '');
  await expect(page.getByRole('heading', { level: 1, name: 'Growing Regions' })).toBeVisible();
});
