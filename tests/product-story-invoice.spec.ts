import { expect, test, type Page } from './fixtures';
import { injectAuth, mockInventoryApi, MOCK_PRODUCTS } from './helpers/inventoryMocks';

async function visitProduct(page: Page, options: { pieces?: boolean; personal?: boolean; price?: number | null; eligible?: boolean } = {}) {
  const { pieces = false, personal = false, price = 0.25, eligible = true } = options;
  const product = {
    ...MOCK_PRODUCTS[0], given_name: pieces ? 'Ivory cup' : 'River tea',
    is_personal: personal ? 1 : 0, is_sample: 0, type: pieces ? 'Teaware' : 'Oolong',
    stock_grams: pieces ? null : 100, quantity_units: pieces ? 3 : null,
    retail_price_per_gram_usd: pieces ? null : price, fixed_retail_price_usd: pieces ? 12 : null,
  };
  const invoices: unknown[] = [];
  const writes: string[] = [];
  await page.route('**/api/**', route => route.fulfill({ json: [] }));
  await page.route(/^https?:\/\/(?!localhost:|127\.0\.0\.1:)/, route => route.abort());
  await injectAuth(page);
  await mockInventoryApi(page);
  await page.addInitScript(() => localStorage.setItem('teajia-storage', JSON.stringify({
    version: 6, state: { activeUserId: 'test-admin-uid', activeAccountId: 'acct-bali' },
  })));
  await page.route('**/api/products', route => route.fulfill({ json: [product, MOCK_PRODUCTS[1]] }));
  await page.route('**/api/products/' + product.id, route => route.fulfill({ json: product }));
  await page.route('**/api/sales/eligible-products', route => route.fulfill({ json: eligible ? [{
    product_id: product.id, product_name: product.given_name, owner_id: null, owner_name: null,
    physical_quantity: pieces ? 3 : 100, held_quantity: 0, available_quantity: pieces ? 3 : 100,
    quantity_unit: pieces ? 'unit' : 'g', price_floor: null, grant_id: null, permission_reason: 'account_owner',
  }] : [] }));
  await page.route('**/api/invoices', route => {
    if (route.request().method() !== 'POST') return route.fulfill({ json: [] });
    invoices.push(route.request().postDataJSON());
    return route.fulfill({ status: 201, json: { id: 'inv-1', invoice_number: 'INV-1' } });
  });
  page.on('request', request => {
    const { pathname } = new URL(request.url());
    if (/^\/api\/(products|stock-ledger|invoices|purchase-orders)\b/.test(pathname) && !['GET', 'OPTIONS'].includes(request.method())) writes.push(pathname);
  });
  await page.goto('/admin/products/' + product.id + '/story');
  await expect(page.getByText(product.given_name, { exact: true })).toBeVisible();
  const add = page.getByRole('button', { name: 'Add to invoice' });
  const invoice = page.getByRole('dialog', { name: 'New invoice' });
  return { product, add, invoice, invoices, writes };
}

for (const pieces of [false, true]) {
  test('Add to invoice carries ' + (pieces ? 'one piece' : 'ten grams') + ' into a customer draft', async ({ page, isMobile }) => {
    if (isMobile) await page.setViewportSize({ width: 320, height: 690 });
    const { product, add, invoice, invoices, writes } = await visitProduct(page, { pieces });
    await add.click();
    await expect(invoice).toBeVisible();
    await expect(page.getByPlaceholder('Vendor Name *')).toHaveCount(0);
    await expect(invoice.getByRole('button', { name: pieces ? /^1 piece Ivory cup/ : /^10 g River tea/ })).toBeVisible();
    await expect(invoice.getByRole('button', { name: 'Save draft', exact: true })).toBeInViewport({ ratio: 0.95 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    expect(writes).toEqual([]);
    await invoice.getByLabel('Customer name').fill('Test Buyer');
    await invoice.getByRole('button', { name: 'Save draft', exact: true }).click();
    await expect(invoice).toHaveCount(0);
    expect(invoices).toEqual([expect.objectContaining({
      invoice: expect.objectContaining({ customer_name: 'Test Buyer', status: 'Draft' }),
      lineItems: [expect.objectContaining({
        product_id: product.id, quantity: pieces ? 1 : 10, quantity_unit: pieces ? 'unit' : 'g', price_at_sale: pieces ? 12 : 0.25,
      })],
    })]);
    expect(writes).toEqual(['/api/invoices']);
    await expect(page).toHaveURL(/\/story$/);
  });
}

test('Back, Forward and Close leave a product and its stock untouched', async ({ page }) => {
  const { add, invoice, writes } = await visitProduct(page);
  await add.click();
  await expect(invoice).toBeVisible();
  await page.goBack();
  await expect(add).toBeVisible();
  await expect(invoice).toHaveCount(0);
  await page.goForward();
  await expect(invoice).toBeVisible();
  await invoice.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(page).toHaveURL(/\/story$/);
  await expect(invoice).toHaveCount(0);
  expect(writes).toEqual([]);
});

for (const unavailable of ['price', 'permission']) {
  test('a missing ' + unavailable + ' cannot create an invoice', async ({ page }) => {
    const { add, invoice, writes } = await visitProduct(page, unavailable === 'price' ? { price: null } : { eligible: false });
    const eligibility = page.waitForResponse('**/api/sales/eligible-products');
    await add.click();
    await eligibility;
    await invoice.getByLabel('Customer name').fill('Test Buyer');
    await invoice.getByRole('button', { name: 'Save draft', exact: true }).click();
    if (unavailable === 'price') await expect(page.getByText('Enter a positive quantity and a valid price for each item.').first()).toBeVisible();
    else await expect(invoice.getByRole('alert')).toContainText('no longer eligible');
    await expect(invoice).toBeVisible();
    expect(writes).toEqual([]);
  });
}

test('keyboard focus stays inside the invoice and returns to the product on Escape', async ({ page }) => {
  const { add, invoice, writes } = await visitProduct(page);
  await add.press('Enter');
  const close = invoice.getByRole('button', { name: 'Close', exact: true });
  await expect(close).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  expect(await invoice.evaluate(el => el.contains(document.activeElement))).toBe(true);
  await page.keyboard.press('Tab');
  await expect(close).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(invoice).toHaveCount(0);
  await expect(add).toBeFocused();
  expect(writes).toEqual([]);
});

test('private stock stays out of customer drafts', async ({ page }) => {
  const { add, writes } = await visitProduct(page, { personal: true });
  await expect(add).toHaveCount(0);
  expect(writes).toEqual([]);
});
