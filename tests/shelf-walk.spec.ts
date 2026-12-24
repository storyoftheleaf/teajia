import { expect, test } from './fixtures';
import { injectAuth, mockInventoryApi, MOCK_PRODUCTS } from './helpers/inventoryMocks';

const [first, second] = MOCK_PRODUCTS.slice(0, 2).map((tea, index) => ({
  ...tea, vendor: 'Chen Family', type: 'Red', status: 'Draft', is_personal: 0, recheck_stock: 0, stock_grams: 0, stock_verified_at: null, stock_known_at: null, product_name: `Walk tea ${index + 1}`, given_name: `Walk tea ${index + 1}`,
}));

test('the shelf walk reads a count as it is said, saves it with its places and opens the next tea', async ({ page }) => {
  let split: unknown = null;
  let count: unknown = null;
  await page.route('**/api/**', route => route.fulfill({ json: [] }));
  await injectAuth(page);
  await mockInventoryApi(page);
  await page.route('**/api/products', route => route.fulfill({ json: [first, second] }));
  await page.route('**/api/products/*/stock-places', async route => {
    if (route.request().method() === 'PUT') { split = route.request().postDataJSON(); return route.fulfill({ json: {} }); }
    return route.fulfill({ json: { stock_places: { total: 0, unit: 'g', not_placed: 0, places: [{ id: 's', name: 'The shop', amount: 0 }, { id: 'h', name: 'The house', amount: 0 }] } } });
  });
  await page.route('**/api/products/*/movements', route => { count = route.request().postDataJSON(); return route.fulfill({ json: { id: 'm1', after_balance: 640 } }); });

  await page.goto('/admin/stock/walk');
  await page.getByTestId('walk-start').click();
  await expect(page.getByRole('heading', { name: 'Walk tea 1' })).toBeVisible();
  await expect(page.getByTestId('walk-save')).toBeDisabled();
  await page.getByLabel('Grams here').fill('two bags of 250 grams in the shop, and 140 at the house');
  await expect(page.getByTestId('walk-says')).toHaveText('500 g at The shop, 140 g at The house. 640 g in all');
  await page.getByTestId('walk-save').click();

  await expect(page.getByRole('heading', { name: 'Walk tea 2' })).toBeVisible();
  expect(count).toMatchObject({ movement_type: 'recount', unit: 'g', expected_balance: 0, balance: 640 });
  expect(split).toMatchObject({ expected_total: 640, amounts: [{ place_id: 's', amount: 500 }, { place_id: 'h', amount: 140 }] });
  await page.goBack();
  await expect(page.getByRole('heading', { name: 'Walk tea 1' })).toBeVisible();
});
