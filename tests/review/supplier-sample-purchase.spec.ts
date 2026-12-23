import { expect, stubBrowserServices, test } from '../fixtures';
import { BALI, call, REVIEW_API, REVIEW_SITE, signIn } from './helpers';

test('a fractional supplier sample and its purchased stock arrive independently', async ({ page, context }, info) => {
  expect(new URL(REVIEW_SITE).hostname).toBe('localhost');
  expect(new URL(REVIEW_API).hostname).toBe('127.0.0.1');
  await context.route('**/*', route => [REVIEW_SITE, REVIEW_API].includes(new URL(route.request().url()).origin)
    ? route.continue() : route.abort());
  await stubBrowserServices(context);
  const owner = await signIn(page, 'owner', { account: BALI });
  const suffix = crypto.randomUUID().slice(0, 6);
  const vendor = 'Fixture Supplier ' + suffix;
  const name = 'Independent sample tea ' + suffix;
  const created = await call(page, owner, '/api/customers', { method: 'POST', data: { name: vendor, type: 'supplier', tags: ['vendor'] } });
  expect(created.status).toBe(201);

  await page.goto('/admin/compass');
  await expect(page.getByRole('tab', { name: 'Source', exact: true })).toHaveAttribute('aria-selected', 'true');
  await page.getByPlaceholder('Tea name').filter({ visible: true }).fill(name);
  await page.getByTestId('curate-supplier-header').getByRole('button', { name: /^Vendor/ }).click();
  await page.getByRole('textbox', { name: 'Type a name' }).fill(vendor);
  await page.getByRole('button', { name: vendor, exact: true }).click();
  await page.getByRole('button', { name: 'Currency', exact: true }).filter({ visible: true }).click();
  await page.getByRole('dialog', { name: 'Quote currency' }).getByRole('button', { name: 'CN¥ · CNY', exact: true }).click();
  await page.getByLabel('Price', { exact: true }).filter({ visible: true }).fill('80');
  await page.getByRole('spinbutton', { name: 'Grams', exact: true }).filter({ visible: true }).fill('100');
  const openSample = page.getByTestId('capture-action-footer').getByRole('button', { name: 'Sample', exact: true });
  await openSample.click();
  await page.getByRole('button', { name: 'It is here', exact: true }).click();
  await expect(page.getByRole('spinbutton', { name: 'Received quantity' })).toBeVisible();
  await openSample.click();
  await page.getByRole('button', { name: 'Draft supplier order', exact: true }).filter({ visible: true }).first().click();
  await page.getByLabel('Purchase quantity').filter({ visible: true }).fill('250');
  const savePath = /\/api\/compass\/entries\/[^/]+\/save$/;
  let releaseDraft!: () => void;
  const draftHeld = new Promise<void>(resolve => { releaseDraft = resolve; });
  let draftSaved = false;
  await page.route(savePath, async route => {
    const saved = await route.fetch();
    draftSaved = saved.ok();
    await draftHeld;
    await route.fulfill({ response: saved });
  }, { times: 1 });
  const draftReply = page.waitForResponse(response => savePath.test(new URL(response.url()).pathname), { timeout: 25000 });
  const reviewSample = page.getByRole('button', { name: 'Review sample receipt', exact: true });
  try {
    await page.getByRole('button', { name: 'Add to order draft', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Review supplier order', exact: true })).toBeVisible();
    await expect.poll(() => draftSaved).toBe(true);

    await openSample.click();
    await page.getByRole('spinbutton', { name: 'Received quantity' }).fill('8.25');
    await expect(page.getByRole('button', { name: 'Saving…', exact: true })).toBeDisabled();
  } finally {
    releaseDraft();
  }
  expect((await draftReply).ok()).toBe(true);
  await expect(page.getByRole('button', { name: 'Saving…', exact: true })).toHaveCount(0);
  await expect(openSample).toHaveAttribute('aria-expanded', 'true', { timeout: 4000 });
  await expect(reviewSample).toBeEnabled({ timeout: 4000 });
  let heldSampleId: string | undefined;
  let dropSampleReply = true;
  const keys: string[] = [];
  await page.route('**/api/compass/entries/*/receipt-proposals', async route => {
    if (route.request().method() !== 'POST') return route.continue();
    keys.push(route.request().postDataJSON().idempotency_key);
    if (!dropSampleReply) return route.continue();
    if (!heldSampleId) {
      const committed = await route.fetch();
      expect(committed.ok()).toBe(true);
      heldSampleId = (await committed.json()).id;
    }
    await route.fulfill({ status: 502, json: { error: 'Fixture lost the committed reply' }, headers: { 'Access-Control-Allow-Origin': REVIEW_SITE } });
  });
  await reviewSample.click();
  const retry = page.getByRole('button', { name: 'Retry receipt', exact: true });
  await expect(retry).toBeVisible();
  expect(heldSampleId).toBeTruthy();
  dropSampleReply = false;
  const samplePost = page.waitForResponse(response => /\/api\/compass\/entries\/[^/]+\/receipt-proposals$/.test(new URL(response.url()).pathname)
    && response.request().method() === 'POST');
  await retry.click();
  const sampleResponse = await samplePost;
  expect(sampleResponse.ok()).toBe(true);
  const sample = await sampleResponse.json();
  expect(sample).toMatchObject({ id: heldSampleId, purpose: 'sample', quantity: 8.25, unit: 'g' });
  expect(keys.length).toBeGreaterThanOrEqual(2);
  expect(new Set(keys).size).toBe(1);
  const acceptedResponse = page.waitForResponse(response => new URL(response.url()).pathname.endsWith(`/receipt-proposals/${sample.id}/accept`));
  await page.getByRole('dialog', { name: 'Confirm sample receipt' }).getByRole('button', { name: 'Record 8.25 g', exact: true }).click();
  const accepted = await (await acceptedResponse).json();
  expect(accepted.proposal.status).toBe('accepted');
  const exactQuery = new URLSearchParams({ status: 'all', compass_entry_id: sample.compass_entry_id, idempotency_key: keys[0] });
  expect((await call(page, owner, '/api/curate/receipt-proposals?' + exactQuery)).body.pending)
    .toMatchObject([{ id: sample.id, status: 'accepted' }]);
  await expect(page.getByRole('link', { name: 'Open tea in Library' })).toBeVisible();
  const readHolding = async () => (await call(page, owner, '/api/curate/holdings?tea_id=' + sample.compass_entry_id)).body[0];
  const readSampleProduct = async () => (await call(page, owner, '/api/products/' + accepted.product_id)).body;
  await expect.poll(readHolding).toMatchObject({ stock_grams: 0, sample_grams: 8.25 });
  expect(await readSampleProduct()).toMatchObject({ inventory_purpose: 'sample', stock_grams_exact: 8.25, is_public: 0 });

  await page.getByRole('tab', { name: 'Orders', exact: true }).click();
  await expect(page.getByRole('spinbutton', { name: 'Quantity for ' + name })).toHaveValue('250');
  const placed = page.waitForResponse(response => new URL(response.url()).pathname === '/api/purchase-orders' && response.request().method() === 'POST');
  await page.getByRole('button', { name: 'Save supplier order', exact: true }).click();
  const orderResponse = await placed;
  expect(orderResponse.ok()).toBe(true);
  const order = await orderResponse.json();
  expect(JSON.parse(orderResponse.request().postDataJSON().items_json)).toMatchObject([{ name, quantity: 250, pricePerUnit: 0.8, currency: 'Yuan' }]);
  expect(order.receipt_id).toBeTruthy();

  await page.goto('/admin/stock?incoming=1&receipt=' + order.receipt_id);
  await expect(page.getByRole('heading', { name: 'Receipt details' })).toBeVisible();
  await page.getByLabel('Quantity received for ' + name).fill('37.125');
  await page.getByRole('button', { name: 'Receive', exact: true }).click();
  await expect(page.locator('.purchase-tracking-item').filter({ hasText: name })).toContainText('Coming 212.875 g');
  await expect.poll(readHolding).toMatchObject({ stock_grams: 37.125, sample_grams: 8.25 });
  expect(await readSampleProduct()).toMatchObject({ inventory_purpose: 'sample', stock_grams_exact: 8.25 });
  const productId = order.lines[0].product_id as string;
  const stock = await call(page, owner, '/api/stock-ledger?product_id=' + productId);
  expect(stock.body.entries.filter((row: { inventory_receipt_line_id: string }) => row.inventory_receipt_line_id === order.lines[0].receipt_line_id)).toMatchObject([{ delta: 37.125 }]);

  await page.goto('/admin/stock');
  const phone = info.project.name.startsWith('phone-');
  if (phone) {
    await page.getByRole('combobox', { name: 'Show teas' }).selectOption({ label: 'Samples' });
    const sampleGroup = page.getByTestId('samples-phone').getByRole('region', { name: vendor, exact: true });
    await expect(sampleGroup.getByText('1 sample · 8.25 g', { exact: true })).toBeVisible();
    await sampleGroup.getByRole('button', { name: 'Open ' + name, exact: true }).click();
  } else {
    await page.getByRole('navigation', { name: 'Where teas are on their path' }).getByRole('button', { name: /^Samples\b/ }).click();
    const sampleGroup = page.locator(`[data-stock-group="${vendor}"]`);
    await expect(sampleGroup.getByText('1 tea', { exact: true })).toBeVisible();
    await expect(sampleGroup.getByText('8.25 g', { exact: true })).toBeVisible();
    await sampleGroup.getByRole('button', { name: 'Expand ' + vendor, exact: true }).click();
    await expect(sampleGroup.getByText(name, { exact: true })).toBeVisible();
    await expect(sampleGroup).toContainText('on the way, 212.875 g');
    await expect(sampleGroup.locator('[data-stock-column="stockGrams"]')).toContainText('¥');
  }
  // The free sample's acquisition is separate from the supplier's quote for future orders.
  const amount = (phone ? 'Cost of ' : 'Quote for ') + name;
  const basis = (phone ? 'Grams that cost is for, ' : 'Grams the quote is for, ') + name;
  await expect(page.getByRole('button', { name: amount, exact: true })).toHaveText('80');
  await expect(page.getByRole('button', { name: basis, exact: true })).toHaveText(phone ? '100' : '100 g');
  const original = await readSampleProduct();
  for (const [label, value] of [[amount, '0'], [basis, '125']]) {
    await page.getByRole('button', { name: label, exact: true }).click();
    const editor = page.getByRole('textbox', { name: label, exact: true });
    await editor.fill(value);
    await editor.press('Enter');
  }
  await expect.poll(readHolding, { timeout: 15000 }).toMatchObject({
    entry: { price_amount: 0, price_currency: 'Yuan', price_per_unit_grams: 125 }, stock_grams: 37.125, sample_grams: 8.25,
  });
  expect(await readSampleProduct()).toMatchObject({
    cost_amount: original.cost_amount, cost_currency: original.cost_currency,
    quantity_purchased: original.quantity_purchased, stock_grams_exact: 8.25,
  });
});
