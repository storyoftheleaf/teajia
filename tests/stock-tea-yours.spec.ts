import { expect, test } from './fixtures';
import { injectAuth, mockInventoryApi, MOCK_PRODUCTS } from './helpers/inventoryMocks';

const tea = MOCK_PRODUCTS[1];
const tasting = { quality: 8, basicTastes: ['Sweet'], notes: [] };

test('a tea holds what a person says and tastes on its own side, newest first', async ({ page }) => {
  await page.route('**/api/**', route => route.fulfill({ json: [] }));
  await injectAuth(page);
  await mockInventoryApi(page);
  await page.route('**/api/products', route => route.fulfill({ json: MOCK_PRODUCTS.slice(0, 8) }));
  await page.route('**/api/wisdom-entry-requests', route => route.fulfill({ json: { to_write: [], ready_to_list: [] } }));
  await page.route('**/api/tasting-journal', route => route.fulfill({ json: [{
    id: 'journal-1', product_id: tea.id, product_name: tea.product_name, product_type: tea.type, created_at: '2026-01-10T09:00:00Z',
    note: { tasting, personalNote: 'The roast has settled.', updatedAt: '2026-01-10T09:00:00Z' },
    tastings: [{ id: 'sitting-1', createdAt: '2026-01-10T09:00:00Z', tasting }],
  }] }));
  await page.goto('/admin/stock?fold=-');

  const phone = page.viewportSize()!.width < 768;
  // The phone opens on one supplier; All shows every tea.
  if (phone) await page.getByTestId('stock-phone-strip').getByRole('button', { name: /^All/ }).click();
  await page.getByText(tea.product_name, { exact: true }).filter({ visible: true }).first().click();
  const side = phone ? page.getByRole('region', { name: `${tea.product_name}, at a glance` }) : page.getByTestId('stock-tea-rail');
  await expect(side.getByTestId('tea-notes')).toHaveCount(0);
  await side.getByRole('button', { name: 'Yours', exact: true }).click();
  await expect(page).toHaveURL(/side=yours/);

  const yours = side.getByTestId('tea-notes');
  await expect(yours.getByText('Talk about this tea')).toBeVisible();
  await expect(yours.getByRole('button', { name: 'Taste', exact: true })).toBeVisible();
  await expect(yours.getByRole('button', { name: 'Photo', exact: true })).toBeVisible();
  await expect(yours.getByText('Tasted, 8/10')).toBeVisible();
  await expect(yours.getByText('The roast has settled.')).toBeVisible();

  await yours.getByRole('button', { name: 'Type', exact: true }).click();
  await yours.getByLabel('Add a note').fill('Cinnamon bark, the kind you peel yourself.');
  await yours.getByRole('button', { name: 'Keep these words' }).click();
  await expect(yours.getByRole('listitem').first()).toContainText('Cinnamon bark');
  await expect(yours.getByRole('listitem').nth(1)).toContainText('The roast has settled.');

  await yours.getByRole('button', { name: 'Taste', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Save tasting' })).toBeVisible();
});

test("a card's microphone opens the tea on the side its recorder is on", async ({ page }) => {
  await page.route('**/api/**', route => route.fulfill({ json: [] }));
  await injectAuth(page);
  await mockInventoryApi(page);
  await page.addInitScript(() => localStorage.setItem('teajia-stock-layout', 'cards'));
  await page.route('**/api/products', route => route.fulfill({ json: MOCK_PRODUCTS.slice(0, 8) }));
  await page.goto('/admin/stock?fold=-');
  if (page.viewportSize()!.width < 768) await page.getByTestId('stock-phone-strip').getByRole('button', { name: /^All/ }).click();
  await page.getByRole('button', { name: `Talk about ${tea.product_name}` }).first().click();
  await expect(page).toHaveURL(/side=yours/);
  await expect(page.getByTestId('tea-notes').filter({ visible: true })).toBeVisible();
});
