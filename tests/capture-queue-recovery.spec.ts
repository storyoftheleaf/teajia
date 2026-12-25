import { expect, tapFloor, test } from './fixtures';
import { injectAuth, mockInventoryApi } from './helpers/inventoryMocks';

test('Drafts only reports an empty queue after a successful product read', async ({ page }, testInfo) => {
  await injectAuth(page);
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (!['localhost', '127.0.0.1'].includes(url.hostname)) return route.abort();
    return url.pathname.startsWith('/api/') ? route.fulfill({ json: [] }) : route.fallback();
  });
  await mockInventoryApi(page);

  let available = false;
  let releaseRetry!: () => void;
  const retryPending = new Promise<void>(resolve => { releaseRetry = resolve; });
  const detail = 'Fixture internal database error';
  await page.route('**/api/products', async route => {
    if (!available) return route.fulfill({ status: 503, json: { error: detail } });
    await retryPending;
    return route.fallback();
  });

  await page.goto('/admin/capture');
  const heading = page.getByRole('heading', { level: 1, name: 'Drafts', exact: true });
  const empty = page.getByText('No drafts in the queue', { exact: true });
  const failure = page.getByRole('alert').filter({ hasText: 'Could not load drafts.' });
  await expect(failure).toBeVisible({ timeout: 15_000 });
  await expect(heading).toBeVisible();
  await expect(empty).toHaveCount(0);
  await expect(page.getByText(detail, { exact: false })).toHaveCount(0);
  const retry = failure.getByRole('button', { name: 'Try again' });
  expect((await retry.boundingBox())?.height).toBeGreaterThanOrEqual(tapFloor());
  await page.screenshot({ path: testInfo.outputPath('drafts-failed.png'), scale: 'css' });

  // The shared inventory fixture has active teas but no drafts.
  available = true;
  const read = page.waitForResponse('**/api/products');
  await retry.click();
  await expect(page.getByRole('status', { name: 'Opening Drafts' })).toBeVisible();
  await expect(empty).toHaveCount(0);
  releaseRetry();
  expect((await read).ok()).toBe(true);
  await expect(empty).toBeVisible();
  await expect(heading).toBeVisible();
  await expect(failure).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Bring in', exact: true }).last()).toBeInViewport();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: testInfo.outputPath('drafts-empty.png'), scale: 'css' });
});
