import { expect, test } from '../fixtures';
import { BALI, REVIEW_API, REVIEW_SITE, call, signIn } from './helpers';

test.use({ launchOptions: { args: ['--mute-audio'] }, serviceWorkers: 'block' });
test('Stock Cards shows the counted weight below one gram and above', async ({ page, context }, info) => {
  test.skip(!info.project.name.startsWith('phone-'), 'exercise both phone widths');
  expect(new URL(REVIEW_SITE).hostname).toBe('localhost');
  expect(new URL(REVIEW_API).hostname).toBe('127.0.0.1');
  await context.route('**/*', route => [REVIEW_SITE, REVIEW_API].includes(new URL(route.request().url()).origin)
    ? route.continue() : route.abort());
  const owner = await signIn(page, 'owner', { account: BALI });
  const countedTeas = [];
  const batch = 'Fixture counted tea ' + crypto.randomUUID().slice(0, 8);
  for (const grams of [0.375, 73.125]) {
    const created = await call(page, owner, '/api/products', { method: 'POST', data: {
      product_name: batch + ' ' + grams,
      type: 'White', status: 'Active', stock_grams: grams, cost_amount: 15,
      cost_currency: 'Yuan', fixed_retail_price_usd: 0.5, is_public: false, shown_in_shop: false,
    } });
    expect(created.status).toBe(201);
    const id = created.body.id as string;
    const recounted = await call(page, owner, '/api/products/' + id + '/movements', { method: 'POST', data: {
      idempotency_key: crypto.randomUUID(), movement_type: 'recount', unit: 'g', balance: grams, expected_balance: grams,
    } });
    expect(recounted.status, JSON.stringify(recounted.body)).toBe(201);
    expect(recounted.body.after_balance).toBe(grams);
    countedTeas.push({ id, grams });
  }
  await page.goto('/admin/stock', { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: 'View options', exact: true }).tap();
  await page.getByRole('button', { name: 'Cards', exact: true }).tap();
  // The first supplier selected in a populated shop need not own either card.
  await page.getByRole('button', { name: 'Search stock', exact: true }).tap();
  await page.getByRole('textbox', { name: 'Search stock', exact: true }).fill(batch);
  for (const { id, grams } of countedTeas) {
    await expect(page.getByTestId('stock-card-' + id).getByText(grams + ' g on hand', { exact: true })).toBeVisible();
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.getByTestId('stock-card-' + countedTeas[0].id).screenshot({ path: info.outputPath('exact-stock-card.png') });
});
