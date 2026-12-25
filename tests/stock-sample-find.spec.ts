import { expect, test, type Page } from './fixtures';
import { fulfillHoldings } from './helpers/curateHoldings';
import { injectAuth, mockInventoryApi } from './helpers/inventoryMocks';

// Curate's Library filters, in Stock's Samples: what is missing, the verdict,
// when it was added, and the trip and place a tea was met on.
const tea = (id: string, name: string, more: Record<string, unknown> = {}) => ({
  id, account_id: 'acct', user_id: 'owner', name, vendor_id: 'vendor', vendor_name: 'Lin', type: 'Oolong', sample_state: 'received',
  price_amount: 100, price_currency: 'Yuan', price_per_unit_grams: 500, status: 'noted', category: 'tea',
  created_at: '2026-10-01T00:00:00Z', updated_at: '2026-10-01T00:00:00Z', ...more,
});
const TEAS = [
  tea('high', 'Mountain Oolong', { journey_id: 'trip', visit_id: 'visit', verdict: 'love', vendor_tea_number: 4 }),
  tea('low', 'River Red', { price_amount: null, type: 'Red' }),
  tea('gone', 'Harbour Dark', { decision: 'passed_on', type: 'Dark' }),
];

async function openSamples(page: Page, more = '') {
  await page.route('**/api/**', route => route.fulfill({ json: [] }));
  await injectAuth(page);
  await mockInventoryApi(page);
  await page.route('**/api/curate/holdings**', route => fulfillHoldings(route, TEAS.map(entry => ({ entry, stock_grams: 0, sample_grams: 25, samples: [] }))));
  await page.route('**/api/compass/entries**', route => route.fulfill({ json: { entries: TEAS } }));
  await page.route('**/api/curate/journeys', route => route.fulfill({ json: { journeys: [{ id: 'trip', account_id: 'acct', name: 'Autumn hills', year: 2026 }, { id: 'other', account_id: 'acct', name: 'Never met', year: 2025 }] } }));
  await page.route('**/api/curate/visits**', route => route.fulfill({ json: { visits: [{ id: 'visit', account_id: 'acct', place: 'Pine market', vendor_name: 'Lin' }] } }));
  await page.goto(`/admin/stock?view=samples&fold=-${more}`);
}
const named = (page: Page, name: string) => page.getByText(name, { exact: true }).filter({ visible: true });
const options = async (page: Page) => {
  await page.getByRole('button', { name: 'View options' }).filter({ visible: true }).click();
  return page.getByRole('dialog', { name: 'View options' });
};

test('the words in View options narrow Samples, and Clear all brings every sample back', async ({ page }, info) => {
  await openSamples(page);
  await expect(named(page, 'Mountain Oolong').first()).toBeVisible();
  await expect(named(page, 'River Red').first()).toBeVisible();
  const sheet = await options(page);
  await sheet.getByRole('group', { name: 'Missing' }).getByRole('button', { name: 'Price' }).click();
  await expect(page).toHaveURL(/missing=price/);
  await expect(sheet.getByRole('group', { name: 'Trip' }).getByRole('button')).toHaveText(['Autumn hills 2026']);
  await page.keyboard.press('Escape');
  await expect(sheet).toHaveCount(0);
  await expect(named(page, 'Mountain Oolong')).toHaveCount(0);
  await expect(named(page, 'River Red').first()).toBeVisible();
  await expect(page.getByTestId('stock-active-filters').filter({ visible: true })).toContainText('Missing: Price');
  await page.getByRole('button', { name: 'Clear all' }).filter({ visible: true }).click();
  await expect(page).not.toHaveURL(/missing=/);
  if (!info.project.name.startsWith('Mobile')) await expect(named(page, 'Mountain Oolong').first()).toBeVisible();
});

for (const [address, kept, left] of [['&verdict=love', 'Mountain Oolong', 'River Red'], ['&trip=trip', 'Mountain Oolong', 'River Red'], ['&visit=visit', 'Mountain Oolong', 'River Red'], ['&step=archived', 'Harbour Dark', 'River Red']]) {
  test(`${address} opens the samples it names`, async ({ page }) => {
    await openSamples(page, address);
    await expect(named(page, kept).first()).toBeVisible();
    await expect(named(page, left)).toHaveCount(0);
  });
}

test('a search finds a sample by the trip and the place it was met on', async ({ page }) => {
  await openSamples(page);
  await expect(named(page, 'River Red').first()).toBeVisible();
  const box = page.getByRole('searchbox').or(page.getByRole('textbox', { name: /Search/ })).filter({ visible: true });
  if (!await box.count()) await page.getByRole('button', { name: /^Search/ }).filter({ visible: true }).first().click();
  for (const words of ['Autumn hills', 'pine market']) {
    await box.first().fill(words);
    await expect(named(page, 'Mountain Oolong').first()).toBeVisible();
    await expect(named(page, 'River Red')).toHaveCount(0);
  }
});
