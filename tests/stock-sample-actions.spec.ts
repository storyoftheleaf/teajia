import { expect, test, type Page } from './fixtures';
import { fulfillHoldings } from './helpers/curateHoldings';
import { injectAuth, mockInventoryApi } from './helpers/inventoryMocks';

// A sample opened in Stock does what it does in Curate: Order, Share and the
// tags to print, each without leaving Stock.
const TEA = {
  id: 'sample-tea', account_id: 'acct', user_id: 'owner', name: 'Mountain Oolong', vendor_id: 'vendor', vendor_name: 'Lin',
  type: 'Oolong', sample_state: 'received', price_amount: 100, price_currency: 'Yuan', price_per_unit_grams: 500,
  status: 'noted', category: 'tea', created_at: '2026-10-01T00:00:00Z', updated_at: '2026-10-01T00:00:00Z',
};

async function openSample(page: Page) {
  await page.route('**/api/**', route => route.fulfill({ json: [] }));
  await injectAuth(page);
  await mockInventoryApi(page);
  await page.route('**/api/curate/holdings**', route => fulfillHoldings(route, [{
    entry: TEA, stock_grams: 0, sample_grams: 25,
    samples: [{ id: 'portion', name: 'Received portion', grams: 25, status: 'received', set_id: 'set', compass_entry_id: TEA.id }],
  }]));
  await page.route('**/api/compass/entries**', route => route.fulfill({ json: { entries: [TEA] } }));
  await page.route('**/api/purchase-orders/tracking', route => route.fulfill({ json: { rows: [] } }));
  await page.route('**/api/on-the-way/arrived', route => route.fulfill({ json: { arrived: [] } }));
  await page.goto(`/admin/stock?view=samples&fold=-&panel=${encodeURIComponent('curate:sample-tea')}`);
  const record = page.getByTestId('library-entry-detail').filter({ visible: true });
  await expect(record).toContainText('Mountain Oolong', { timeout: 15_000 });
  return record;
}

test('Order puts the sample\'s tea on the next order, and Back returns to the sample', async ({ page }) => {
  const record = await openSample(page);
  await record.getByRole('button', { name: 'Order', exact: true }).click();
  const add = page.getByTestId('way-add').filter({ visible: true });
  await expect(add.getByRole('heading', { name: 'Mountain Oolong' })).toBeVisible();
  await page.goBack();
  await expect(record).toBeVisible();

  await record.getByRole('button', { name: 'Order', exact: true }).click();
  await add.getByLabel(/is coming$/).fill('250');
  await add.getByRole('button', { name: 'Put on the next order' }).click();
  await expect(add).toHaveCount(0);
  await expect(page.getByLabel('How much Mountain Oolong to order').filter({ visible: true })).toHaveValue('250');
});

test('Share opens over the sample and Back closes it', async ({ page }) => {
  const record = await openSample(page);
  await record.getByRole('button', { name: 'Share', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Generate link' })).toBeVisible();
  // The sample's own sheet must not hold the taps.
  await page.getByRole('button', { name: 'Account', exact: true }).click();
  await page.getByPlaceholder('account-slug').fill('friend');
  await page.getByRole('button', { name: 'Link', exact: true }).click();
  await page.goBack();
  await expect(page.getByRole('button', { name: 'Generate link' })).toHaveCount(0);
  await expect(record).toBeVisible();
});

test('a tea joins the tags to print, and the list opens over Stock', async ({ page }) => {
  const record = await openSample(page);
  await record.getByRole('button', { name: 'Add to tags' }).click();
  await record.getByRole('button', { name: /^On tags to print/ }).click();
  const list = page.getByTestId('tea-tag-list');
  await expect(list).toContainText('Mountain Oolong');
  await expect(page).toHaveURL(/\/admin\/stock\?.*tags=1/);
  await list.getByRole('button', { name: 'Back', exact: true }).click();
  await expect(list).toHaveCount(0);
  await expect(record).toBeVisible();
});

test('a link that asks whose tea it is opens the faces over the sample, and one tap answers', async ({ page }) => {
  await openSample(page);
  await page.route('**/api/customers**', route => route.fulfill({ json: [{ id: 'vendor', name: 'Lin', tags: ['vendor'] }, { id: 'other', name: 'Mei', tags: ['vendor'] }] }));
  await page.goto('/admin/stock?view=samples&panel=curate:sample-tea&whose=1');
  await page.getByTestId('vendor-face-option').filter({ hasText: 'Mei' }).click();
  await expect(page.getByTestId('vendor-face-option')).toHaveCount(0);
  await expect(page.getByTestId('library-entry-detail').filter({ visible: true })).toContainText('Mei');
});
