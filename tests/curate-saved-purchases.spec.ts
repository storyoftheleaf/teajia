import { expect as playwrightExpect, test } from './fixtures';
import { installCompassHarness } from './helpers/compassHarness';

const expect = playwrightExpect.configure({ timeout: 15_000 });
const oldOrders = '/admin/compass/v2?tab=orders';
const savedPurchases = '/admin/purchase-orders?view=received';

test('a fresh owner can open purchase history from an old Curate Orders link', async ({ page }) => {
  await installCompassHarness(page);
  await page.route('**/api/purchase-orders/tracking', route => route.fulfill({ json: { rows: [] } }));
  await page.goto(oldOrders);
  await expect(page).toHaveURL(/\/admin\/compass\?tab=buying$/);
  await expect(page.getByText('No orders yet. Tap Order on a tea.').filter({ visible: true })).toBeVisible();
  const historyLink = page.getByRole('link', { name: 'View saved purchases' }).filter({ visible: true });
  await expect(historyLink).toBeVisible();
  await historyLink.click();
  await expect(page).toHaveURL(url => url.pathname + url.search === savedPurchases);
  await expect(page.getByRole('button', { name: /^History/ })).toHaveAttribute('aria-pressed', 'true');
  await page.goBack();
  await expect(page).toHaveURL(/\/admin\/compass\?tab=buying$/);
});

test('staff with Catalog and Stock can open saved purchases from Curate Orders', async ({ page }) => {
  await installCompassHarness(page, { staffBundles: ['catalog', 'stock'] });
  await page.goto(oldOrders);
  await expect(page.getByRole('link', { name: 'View saved purchases' }).filter({ visible: true })).toHaveAttribute('href', savedPurchases);
});

test('Catalog-only staff cannot open saved purchases', async ({ page }) => {
  await installCompassHarness(page, { staffBundles: ['catalog'] });
  await page.goto(oldOrders);
  await expect(page.getByText('No orders yet. Tap Order on a tea.').filter({ visible: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'View saved purchases' })).toHaveCount(0);
  await page.goto(savedPurchases);
  await expect(page.getByText('Access Restricted', { exact: true })).toBeVisible();
});
