import { expect, test } from './fixtures';

// After a deploy, a tab opened on the old build asks for page files that no
// longer exist. On 2026-10-06 that put "Something went wrong" in front of a
// reader on /read/porcelain-and-tea, who had to press Reload. Now a page file
// that fails to load is asked for again in place (src/lib/lazyWithRetry.ts),
// and the error screen never shows. Where every retry fails too (CI's Chrome
// reloads here, as a browser that keeps a failed module fetch would), then the error boundary
// loads the newer build, once (reloadIntoNewerBuild, capped by its cooldown
// so it can never loop, which is what caused the flashing incident).

test('a page file that fails once recovers without the error screen, reloading at most once', async ({ page }) => {
  let blocked = 0;

  const sawErrorScreen: string[] = [];
  await page.goto('/');
  await page.waitForLoadState('networkidle');
  // The deploy lands while the tab is open: only now does the server say newer.
  await page.route(/\/version\.json/, route => route.fulfill({ json: { buildId: 'a-newer-build' } }));
  await page.evaluate(() => { sessionStorage.removeItem('versionReloadAt'); });

  // The home page may have fetched it already; the next request for the page's
  // own module fails, as a replaced file does.
  await page.route(/\/src\/pages\/ContributorsIndexPage\.tsx/, async route => {
    if (blocked === 0) {
      blocked += 1;
      return route.abort('failed');
    }
    return route.continue();
  });
  let reloads = 0;
  page.on('load', () => { reloads += 1; });
  await page.evaluate(() => { window.history.pushState({}, '', '/people'); window.dispatchEvent(new PopStateEvent('popstate')); });

  // Poll for the error screen while the recovery happens.
  const watch = setInterval(async () => {
    try {
      if (await page.getByText('Something went wrong').count()) sawErrorScreen.push('shown');
    } catch { /* page is mid-reload */ }
  }, 100);
  await expect(page).toHaveURL(/\/people$/);
  await expect(page.getByRole('heading', { level: 1, name: /The People/ })).toBeVisible({ timeout: 15_000 });
  clearInterval(watch);

  expect(blocked).toBe(1);
  expect(reloads).toBeLessThanOrEqual(1);
  expect(sawErrorScreen).toEqual([]);
  await expect(page).toHaveURL(/\/people$/);
  await expect(page.getByText('Something went wrong')).toHaveCount(0);
});
