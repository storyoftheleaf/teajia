import { expect, test } from './fixtures';
import { injectAuth, mockInventoryApi, MOCK_PRODUCTS } from './helpers/inventoryMocks';

test('a new tea comes in from the + without leaving Stock, and one left half filled is kept', async ({ page }) => {
  await page.route('**/api/**', route => route.fulfill({ json: [] }));
  await injectAuth(page);
  await mockInventoryApi(page);
  await page.route('**/api/products', route => route.fulfill({ json: MOCK_PRODUCTS.slice(0, 8) }));
  await page.route('**/api/wisdom-entry-requests', route => route.fulfill({ json: { to_write: [], ready_to_list: [] } }));
  await page.goto('/admin/stock?fold=-');

  if (page.viewportSize()!.width >= 768) await page.getByRole('button', { name: 'Add new tea', exact: true }).click();
  else {
    await page.getByRole('button', { name: 'Open inventory actions' }).click();
    await page.getByRole('button', { name: 'Add tea', exact: true }).click();
  }
  await expect(page).toHaveURL(/\/admin\/stock\?.*bring=1/);
  await page.getByRole('dialog', { name: 'Bring in' }).getByText('New tea', { exact: true }).click();
  await page.getByRole('button', { name: 'Not sure yet' }).click();

  const form = page.getByRole('dialog', { name: 'Bring in' });
  await form.getByPlaceholder('Tea name').fill('Rainy Day Shou');
  await expect(page).toHaveURL(/\/admin\/stock\?.*bring=[0-9a-f-]{36}/);
  await page.goBack();
  await expect(form).toHaveCount(0);
  await expect(page.getByText('Rainy Day Shou is in Samples')).toBeVisible();
  await expect(page).toHaveURL(/\/admin\/stock/);
});
