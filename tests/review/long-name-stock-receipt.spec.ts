import { expect, stubBrowserServices, test } from '../fixtures';
import { BALI, REVIEW_API, REVIEW_SITE, call, signIn } from './helpers';

test('Source records a weighed sample with its full tea name in Stock', async ({ page, context }, testInfo) => {
  test.skip(!testInfo.project.name.startsWith('phone-'), 'exercise the Source and Stock sheets on a phone');
  expect(new URL(REVIEW_SITE).hostname).toBe('localhost');
  expect(new URL(REVIEW_API).hostname).toBe('127.0.0.1');
  await context.route('**/*', route => [REVIEW_SITE, REVIEW_API].includes(new URL(route.request().url()).origin)
    ? route.continue() : route.abort());
  await stubBrowserServices(context);

  const owner = await signIn(page, 'owner', { account: BALI });
  const suffix = crypto.randomUUID().slice(0, 6);
  const vendor = 'Fixture Garden ' + suffix;
  const name = 'Spring Old Tree White Tea From the Upper Garden Overlooking the Northern Slope ' + suffix;
  expect((await call(page, owner, '/api/customers', {
    method: 'POST', data: { name: vendor, type: 'supplier', tags: ['vendor'] },
  })).status).toBe(201);

  await page.goto('/admin/curate-parts');
  await expect(page.getByRole('tab', { name: 'Source', exact: true })).toHaveAttribute('aria-selected', 'true');
  await page.getByPlaceholder('Tea name').filter({ visible: true }).fill(name);
  await page.getByTestId('curate-supplier-header').getByRole('button', { name: /^Vendor/ }).click();
  await page.getByRole('textbox', { name: 'Type a name' }).fill(vendor);
  await page.getByRole('button', { name: vendor, exact: true }).click();
  await page.getByTestId('capture-action-footer').getByRole('button', { name: 'Sample', exact: true }).click();
  await page.getByRole('button', { name: 'It is here', exact: true }).click();
  await page.getByRole('spinbutton', { name: 'Received quantity' }).fill('42.125');
  await page.getByRole('button', { name: 'Review sample receipt', exact: true }).click();

  const accepted = page.waitForResponse(response => /\/api\/curate\/receipt-proposals\/[^/]+\/accept$/.test(new URL(response.url()).pathname));
  await page.getByRole('dialog', { name: 'Confirm sample receipt' }).getByRole('button', { name: 'Record 42.125 g', exact: true }).click();
  const response = await accepted;
  expect(response.ok()).toBe(true);
  const receipt = await response.json();
  const product = await call(page, owner, '/api/products/' + receipt.product_id);
  expect(product.body).toMatchObject({
    product_name: name, slug: name.toLowerCase().replaceAll(' ', '-'),
    inventory_purpose: 'sample', stock_grams_exact: 42.125, is_public: 0,
  });

  await page.goto('/admin/stock');
  await page.getByRole('combobox', { name: 'Show teas' }).selectOption({ label: 'Samples' });
  const group = page.getByTestId('samples-phone').getByRole('region', { name: vendor, exact: true });
  await expect(group.getByText('1 sample · 42.125 g', { exact: true })).toBeVisible();
  await expect(group.getByRole('button', { name: 'Open ' + name, exact: true })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  const selected = page.getByTestId('inventory-purpose-row').getByText('Samples', { exact: true }).filter({ visible: true });
  await expect(selected).toBeVisible();
  expect(await selected.evaluate(label => {
    const range = document.createRange();
    range.selectNodeContents(label);
    return range.getBoundingClientRect().width <= label.getBoundingClientRect().width;
  })).toBe(true);
  const stage = await page.getByRole('group', { name: 'Group teas by' }).getByRole('button', { name: 'Stage' }).boundingBox();
  const search = await page.getByRole('button', { name: 'Search stock', exact: true }).boundingBox();
  expect(stage!.x + stage!.width).toBeLessThanOrEqual(search!.x);
});
