import { expect, test } from './fixtures';

test('a stalled startup offers a manual reload and a late download can still finish', async ({ page }) => {
  await page.clock.install();
  let release!: () => void;
  const blocked = new Promise<void>(resolve => { release = resolve; });
  await page.route('**/api/**', route => route.fulfill({ json: [] }));
  await page.route(/\/(src\/index\.tsx|assets\/index-[\w-]+\.js)(\?.*)?$/, async route => {
    await blocked;
    await route.continue();
  });
  try {
    await page.goto('/privacy', { waitUntil: 'commit' });
    await expect(page.locator('#app-loading')).toBeVisible();
    await page.waitForFunction(() => document.readyState !== 'loading');
    await page.clock.fastForward(20_001);
    await expect(page.getByRole('button', { name: 'Reload Teajia' })).toBeVisible({ timeout: 2000 });
  } finally {
    release();
  }
  await expect(page.getByText('What we keep', { exact: true })).toBeVisible({ timeout: 15000 });
  await expect(page.locator('#app-loading')).toHaveCount(0);
});

test('an error that is not Teajia’s own never offers a reload while the page loads', async ({ page }) => {
  let release!: () => void;
  const blocked = new Promise<void>(resolve => { release = resolve; });
  await page.route('**/api/**', route => route.fulfill({ json: [] }));
  await page.route(/\/(src\/index\.tsx|assets\/index-[\w-]+\.js)(\?.*)?$/, async route => {
    await blocked;
    await route.continue();
  });
  try {
    await page.goto('/privacy', { waitUntil: 'commit' });
    await page.waitForFunction(() => typeof (window as unknown as { offerBootRetry?: unknown }).offerBootRetry === 'function');
    // What an in-app browser or an extension does: its own throw and rejection.
    await page.evaluate(() => {
      window.dispatchEvent(new ErrorEvent('error', { message: 'injected', filename: 'https://example.com/inject.js' }));
      window.dispatchEvent(new Event('unhandledrejection'));
    });
    await expect(page.locator('#app-loading')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Reload Teajia' })).toHaveCount(0);
  } finally {
    release();
  }
  await expect(page.getByText('What we keep', { exact: true })).toBeVisible({ timeout: 15000 });
});
