import { expect, stubBrowserServices, test, type Page } from '../fixtures';
import { BALI, REVIEW_API, REVIEW_SITE, call, signIn } from './helpers';

test.beforeEach(async ({ context }, testInfo) => {
  test.skip(!testInfo.project.name.startsWith('phone-'), 'exercise Stock on a phone');
  expect(new URL(REVIEW_SITE).hostname).toBe('localhost');
  expect(new URL(REVIEW_API).hostname).toBe('127.0.0.1');
  await context.route('**/*', route => [REVIEW_SITE, REVIEW_API].includes(new URL(route.request().url()).origin)
    ? route.continue() : route.abort());
  await stubBrowserServices(context);
});

async function openFixtureTeaStock(page: Page) {
  const owner = await signIn(page, 'owner', { account: BALI });
  const tea = 'Fixture exact count ' + crypto.randomUUID().slice(0, 8);
  const stock = 80.125;
  const created = await call(page, owner, '/api/products', {
    method: 'POST', data: {
      product_name: tea, type: 'White', status: 'Active', stock_grams: stock,
      cost_amount: 15, cost_currency: 'Yuan', fixed_retail_price_usd: 0.5,
      is_public: false, shown_in_shop: false,
    },
  });
  expect(created.status, JSON.stringify(created.body)).toBe(201);
  const id = created.body.id as string;
  const row = page.getByTestId('stock-phone').getByRole('button', { name: new RegExp('^' + tea) });
  const open = async () => {
    // A single supplier has no Groups rail. Search also finds this exact tea
    // when another supplier has already been added by a different walk.
    await page.getByRole('button', { name: 'Search stock', exact: true }).tap();
    await page.getByRole('textbox', { name: 'Search stock', exact: true }).fill(tea);
    await expect(row).toBeVisible({ timeout: 20_000 });
    await row.tap();
  };
  await page.goto('/admin/stock');
  await open();
  const sheet = page.getByRole('region', { name: tea + ', at a glance' });
  const path = '/api/products/' + id + '/movements';
  return { owner, id, tea, stock, open, path, sheet };
}

test('confirming the current phone count keeps the exact fractional grams', async ({ page }) => {
  const { owner, id, tea, stock, path } = await openFixtureTeaStock(page);
  const count = page.getByRole('button', { name: 'Type a new count for ' + tea });
  await expect(count).toHaveText('80.125g');
  const plus = page.getByRole('button', { name: 'Add some ' + tea, exact: true });
  const countBox = (await count.boundingBox())!;
  const plusBox = (await plus.boundingBox())!;
  expect(countBox.x + countBox.width).toBeLessThanOrEqual(plusBox.x);
  await count.tap();
  const amount = page.getByRole('textbox', { name: 'What is on the shelf' });
  await expect.soft(amount).toHaveValue(String(stock));
  await expect.poll(() => amount.evaluate(input => input.scrollWidth - input.clientWidth)).toBeLessThanOrEqual(1);
  const [recorded] = await Promise.all([
    page.waitForResponse(response => new URL(response.url()).pathname === path),
    amount.press('Enter'),
  ]);
  expect(recorded.status(), await recorded.text()).toBe(201);
  expect.soft(recorded.request().postDataJSON()).toMatchObject({
    movement_type: 'recount', expected_balance: stock, balance: stock, unit: 'g',
  });
  expect.soft(await recorded.json()).toMatchObject({ after_balance: stock });
  const ledger = await call(page, owner, '/api/stock-ledger?product_id=' + id);
  expect(ledger.status).toBe(200);
  expect(ledger.body.entries[0]).toMatchObject({ delta: 0, balance_after: stock });
});

test('an interrupted phone stock movement is still identifiable after reloading the list', async ({ page }) => {
  const { owner, id, tea, stock, open, path, sheet } = await openFixtureTeaStock(page);
  await sheet.getByRole('button', { name: 'Take some ' + tea + ' out' }).tap();
  const amount = sheet.getByRole('textbox', { name: 'How much went out' });
  await amount.fill('5.125');
  await expect(sheet.getByText('leaves 75 g', { exact: true })).toBeVisible();
  const requests: unknown[] = [];
  await page.route('**' + path, async route => {
    if (route.request().method() !== 'POST') return route.continue();
    requests.push(route.request().postDataJSON());
    if (requests.length > 1) return route.continue();
    const response = await route.fetch();
    expect(response.status()).toBe(201);
    expect(await response.json()).toMatchObject({ after_balance: stock - 5.125 });
    return route.fulfill({
      status: 502, json: { error: 'Fixture stock movement reply lost' },
      headers: { 'Access-Control-Allow-Origin': REVIEW_SITE },
    });
  });
  const [interrupted] = await Promise.all([
    page.waitForResponse(response => new URL(response.url()).pathname === path),
    amount.press('Enter'),
  ]);
  expect(interrupted.status()).toBe(502);
  await expect(sheet.getByRole('alert')).toContainText('Fixture stock movement reply lost');
  await page.reload();
  await open();
  const retry = sheet.getByRole('button', { name: 'Retry original movement', exact: true });
  await expect(retry).toBeEnabled();
  const [confirmed] = await Promise.all([
    page.waitForResponse(response => new URL(response.url()).pathname === path),
    retry.click(),
  ]);
  expect(confirmed.status()).toBe(200);
  expect(requests).toHaveLength(2);
  expect(requests[1]).toEqual(requests[0]);
  await expect(retry).toHaveCount(0);
  const ledger = await call(page, owner, '/api/stock-ledger?product_id=' + id);
  expect(ledger.status).toBe(200);
  expect(ledger.body.entries.filter((entry: { movement_type: string }) => entry.movement_type === 'sample_use'))
    .toMatchObject([{ delta: -5.125, balance_after: 75 }]);
});
