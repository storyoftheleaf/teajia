import { expect, test } from './fixtures';
import { injectAuth, mockInventoryApi } from './helpers/inventoryMocks';

test('all suggestion filters fit and a late reply cannot replace a newer selection', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await injectAuth(page);
  await mockInventoryApi(page);
  let release!: () => void;
  const held = new Promise<void>(resolve => { release = resolve; });
  let failOnce = true;
  await page.route('**/api/suggestions/incoming**', async route => {
    const status = new URL(route.request().url()).searchParams.get('status');
    if (status === 'partial') {
      await held;
      return route.fulfill({ json: { suggestions: [{ id: 'old', profile_name: 'Older reply', fields: [] }] } });
    }
    if (status === 'withdrawn' && failOnce) {
      failOnce = false;
      return route.fulfill({ status: 503, json: { error: 'Temporarily unavailable' } });
    }
    return route.fulfill({ json: { suggestions: [] } });
  });

  await page.goto('/admin/network/suggestions');
  const empty = page.getByText(/Quiet for now/);
  await expect(empty).toHaveCount(1);
  const filters = page.getByRole('group', { name: 'Suggestion status' });
  const filter = (name: string) => filters.getByRole('button', { name, exact: true });
  await page.evaluate(() => document.fonts.ready);
  for (const name of ['Pending', 'Partial', 'Resolved', 'Withdrawn']) {
    await expect(filter(name)).toBeInViewport({ ratio: 1 });
  }
  try {
    const started = page.waitForRequest('**/api/suggestions/incoming?status=partial');
    await filter('Partial').click();
    await started;
    await filter('Resolved').click();
    await expect(page.getByText('No resolved suggestions.')).toBeVisible();
    const finished = page.waitForResponse('**/api/suggestions/incoming?status=partial');
    release();
    await (await finished).finished();
    await expect(filter('Resolved')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByText('Older reply')).toHaveCount(0);
    await expect(page.getByText('No resolved suggestions.')).toBeVisible();
  } finally {
    release();
  }
  await filter('Withdrawn').click();
  await expect(page.getByText('Couldn’t load suggestions.')).toBeVisible();
  await expect(empty).toHaveCount(0);
  await expect(page.getByText('No withdrawn suggestions.')).toHaveCount(0);
  await page.getByRole('button', { name: 'Try again', exact: true }).click();
  await expect(page.getByText('No withdrawn suggestions.')).toBeVisible();
});
