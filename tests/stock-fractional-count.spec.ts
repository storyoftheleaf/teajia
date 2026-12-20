import { expect, test, type Page } from './fixtures';
import { injectAuth, mockInventoryApi, MOCK_PRODUCTS } from './helpers/inventoryMocks';

test.use({
  serviceWorkers: 'block',
  launchOptions: { args: ['--mute-audio'] },
});

const holding = {
  ...MOCK_PRODUCTS[1],
  vendor: 'Fixture source',
  stock_grams: 80.125,
  stock_known_at: '2026-01-01T00:00:00Z',
};

async function openStock(page: Page, layout: 'table' | 'cards') {
  await page.route('**/*', route => ['localhost', '127.0.0.1'].includes(new URL(route.request().url()).hostname)
    ? route.fallback() : route.abort());
  await page.route('**/api/**', route => route.fulfill({ json: [] }));
  await injectAuth(page);
  await mockInventoryApi(page);
  await page.route('**/api/products', route => route.fulfill({ json: [holding] }));
  await page.addInitScript(layout => localStorage.setItem('teajia-stock-layout', layout), layout);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/admin/stock');
}

test('the current phone recount submits the exact recorded weight', async ({ page }) => {
  await openStock(page, 'table');
  await page.route('**/api/products/' + holding.id + '/movements', route =>
    route.fulfill({ status: 201, json: { after_balance: holding.stock_grams } }));
  const supplier = page.getByRole('region', { name: holding.vendor, exact: true });
  await supplier.getByRole('button', { name: /^Fixture source/ }).click();
  await page.getByText(holding.product_name, { exact: true }).first().click();
  await page.getByRole('button', { name: 'Type a new count for ' + holding.product_name }).click();

  const amount = page.getByRole('textbox', { name: 'What is on the shelf' });
  await expect(amount).toHaveValue(String(holding.stock_grams));
  const [recorded] = await Promise.all([
    page.waitForResponse(response => new URL(response.url()).pathname === '/api/products/' + holding.id + '/movements'),
    amount.press('Enter'),
  ]);
  expect(recorded.request().postDataJSON()).toMatchObject({
    movement_type: 'recount', unit: 'g', balance: holding.stock_grams, expected_balance: holding.stock_grams,
  });
});

test('the Stock card displays the exact recorded weight', async ({ page }) => {
  await openStock(page, 'cards');
  const weight = page.getByTestId('stock-card-' + holding.id)
    .getByText('On hand · g', { exact: true }).locator('..').locator('strong');
  await expect(weight).toHaveText(String(holding.stock_grams));
});
