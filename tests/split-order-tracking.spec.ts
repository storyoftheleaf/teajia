import { test, expect } from './fixtures';

const trackingToken = 'private-split-tracking';
const invoices = [
  { invoice_id: 'original', invoice_number: 'TJ-001', status: 'Confirmed' },
  { invoice_id: 'split/child', invoice_number: 'TJ-002', status: 'Confirmed' },
];

test('one private order link selects split invoice items, balance and payment report', async ({ page }) => {
  const selections: Array<string | null> = [];
  await page.route(`**/api/inquiries/${trackingToken}*`, route => {
    const selected = new URL(route.request().url()).searchParams.get('invoice');
    selections.push(selected);
    const child = selected === 'split/child';
    const invoice = invoices[child ? 1 : 0];
    return route.fulfill({ json: {
      ref_number: 'ORDER-001', invoice_id: invoice.invoice_id, invoice_number: invoice.invoice_number,
      invoices, order: invoice, created_at: '2026-11-19T00:00:00Z', currency: 'USD',
      items_json: '[]', total_estimate_usd: 30,
      invoice_items: [{ id: child ? 'child-line' : 'original-line', name: child ? 'Moved oolong' : 'Original green tea', quantity: 50, quantity_unit: 'g', unit_price_usd: 0.2, line_total_usd: child ? 10 : 20 }],
      payment: { total_usd: child ? 10 : 20, paid_usd: 0, outstanding_usd: child ? 10 : 20, has_methods: true, pay_url: `/pay/tea?amount=${child ? 10 : 20}&ref=${invoice.invoice_number}`, claims_pending: 0 },
      journey: { stage: 'awaiting_payment', label: 'Awaiting payment', detail: null, at: null },
    } });
  });
  await page.route(`**/api/orders/${trackingToken}/payment-claim`, route => route.fulfill({ json: { claim_id: 'claim-child', claims_pending: 1 } }));
  await page.goto(`/order/${trackingToken}`, { waitUntil: 'domcontentloaded' });
  await expect(page.getByText('Original green tea', { exact: true })).toBeVisible();
  const invoiceLinks = page.getByRole('region', { name: 'Invoices for this order' });
  await expect(invoiceLinks.getByRole('link', { name: 'TJ-001 Confirmed' })).toHaveAttribute('aria-current', 'page');
  await invoiceLinks.getByRole('link', { name: 'TJ-002 Confirmed' }).click();
  await expect(page).toHaveURL(/invoice=split%2Fchild$/);
  await expect(page.getByText('Moved oolong', { exact: true })).toBeVisible();
  await expect(page.getByText('Original green tea', { exact: true })).toHaveCount(0);
  await expect(page.getByTestId('order-pay-link')).toHaveAttribute('href', '/pay/tea?amount=10&ref=TJ-002');
  await page.getByTestId('order-payment-claim-open').click();
  await expect(page.getByTestId('order-payment-claim-amount')).toHaveValue('10.00');
  const claimRequest = page.waitForRequest(request => request.url().endsWith(`/api/orders/${trackingToken}/payment-claim`));
  await page.getByTestId('order-payment-claim-send').click();
  expect((await claimRequest).postDataJSON()).toMatchObject({ invoice_id: 'split/child', amount: 10, currency: 'USD' });
  expect(selections).toContain(null);
  expect(selections).toContain('split/child');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.getByRole('button', { name: 'Sign in to keep this order' }).click();
  await expect(page).toHaveURL(/\/signin\?/);
  expect(new URL(page.url()).searchParams.get('returnTo')).toBe(`/order/${trackingToken}?invoice=split%2Fchild`);
});

for (const state of ['awaiting', 'confirmed', 'free', 'draft'] as const) {
  test(`customer delivery breakdown stays explicit when ${state}`, async ({ page }, testInfo) => {
    const shipping = state === 'free' ? 0 : 4;
    const total = 14 + shipping;
    const paid = state === 'confirmed' ? total : 0;
    await page.route('**/api/inquiries/delivery-breakdown', route => route.fulfill({ json: {
      ref_number: 'TEST-GOJEK-001', invoice_id: 'test-invoice', created_at: '2026-11-19T00:00:00Z', currency: 'USD',
      order: { invoice_id: 'test-invoice', invoice_number: 'TEST-001', status: state === 'draft' ? 'Draft' : 'Pending', shipping_destination: 'Gojek delivery · Ubud, Bali', shipping_cost_usd: shipping },
      invoice_items: [{ id: 'line', name: 'Test tea', quantity: 50, quantity_unit: 'g', unit_price_usd: .28, line_total_usd: 14 }],
      items_json: '[]', total_estimate_usd: 14,
      payment: { total_usd: total, paid_usd: paid, outstanding_usd: total - paid, has_methods: false, pay_url: null },
      journey: { stage: state === 'confirmed' ? 'paid' : 'awaiting_payment', label: state === 'confirmed' ? 'Paid in full' : 'Awaiting payment', detail: null, at: null },
    } }));
    await page.goto('/order/delivery-breakdown', { waitUntil: 'domcontentloaded' });
    const heading = page.getByRole('heading', { name: 'Order TEST-GOJEK-001', exact: true });
    await expect(heading).toBeVisible();
    const block = heading.locator('..').locator('..');
    const delivery = block.locator('dl > div').filter({ has: page.locator('dt', { hasText: /^Delivery$/ }) });
    if (state === 'draft') await expect(delivery).toHaveCount(0);
    else await expect(delivery.locator('dd')).toHaveText(`$${shipping}`);
    await expect(block.locator('dl > div').filter({ has: page.locator('dt', { hasText: /^Invoice total$/ }) }).locator('dd')).toHaveText(`$${total}`);
    await expect(block.locator('dl > div').filter({ has: page.locator('dt', { hasText: /^Paid$/ }) }).locator('dd')).toHaveText(`$${paid}`);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await block.screenshot({ path: testInfo.outputPath(`delivery-${state}.png`) });
  });
}


test('returning to a tracking tab refreshes the selected invoice and removes its pay link when cancelled', async ({ page }) => {
  let cancelled = false;
  const selected: Array<string | null> = [];
  await page.route(`**/api/inquiries/${trackingToken}*`, route => {
    selected.push(new URL(route.request().url()).searchParams.get('invoice'));
    return route.fulfill({ json: {
      ref_number: 'ORDER-001', invoice_id: 'split/child', invoice_number: 'TJ-002',
      invoices, order: { ...invoices[1], status: cancelled ? 'Void' : 'Confirmed' },
      created_at: '2026-11-19T00:00:00Z', currency: 'USD', items_json: '[]',
      total_estimate_usd: 10, invoice_items: [],
      payment: { total_usd: 10, paid_usd: 0, outstanding_usd: 10, has_methods: true, pay_url: '/pay/tea?amount=10', claims_pending: 0 },
      journey: { stage: 'awaiting_payment', label: 'Awaiting payment', detail: null, at: null },
    } });
  });
  await page.goto(`/order/${trackingToken}?invoice=split%2Fchild`);
  await expect(page.getByTestId('order-pay-link')).toBeVisible();
  cancelled = true;
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect(page.getByTestId('order-pay-link')).toHaveCount(0);
  expect(selected.length).toBeGreaterThanOrEqual(2);
  expect(selected).toEqual(selected.map(() => 'split/child'));
});

test('paid receipt opens the selected seller and returns to the exact private invoice', async ({ page }) => {
  const privatePath = '/order/test-buyer-tracking-token-9876543210?invoice=paid-test';
  const productPath = '/shop/product/receipt-oolong?store=receipt-seller';
  await page.route('**/api/inquiries/test-buyer-tracking-token-9876543210?invoice=paid-test', route => route.fulfill({ json: {
    ref_number: 'RECEIPT-001', invoice_id: 'paid-test', created_at: '2026-11-19T00:00:00Z', currency: 'USD',
    order: { invoice_id: 'paid-test', invoice_number: 'SHOP-001', status: 'Filled' },
    invoice_items: [
      { id: 'listed', name: 'Receipt Oolong', quantity: 50, line_total_usd: 10, reorder_path: productPath },
      { id: 'withdrawn', name: 'Withdrawn Tea', quantity: 50, line_total_usd: 10, reorder_path: null },
    ],
    items_json: '[]', total_estimate_usd: 20,
    payment: { total_usd: 20, paid_usd: 20, outstanding_usd: 0, has_methods: false, pay_url: null },
    journey: { stage: 'paid', label: 'Paid in full', detail: null, at: null },
  } }));
  await page.route('**/api/s/receipt-seller/products/receipt-oolong', route => route.fulfill({ json: {
    id: 'listed-product', slug: 'receipt-oolong', type: 'Oolong', product_name: 'Receipt Oolong',
    stock_grams: 400, status: 'Active', retail_price_per_gram_usd: 0.2,
  } }));

  await page.goto(privatePath, { waitUntil: 'domcontentloaded' });
  await expect(page.getByText('Withdrawn Tea', { exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Withdrawn Tea', exact: true })).toHaveCount(0);
  const tea = page.getByRole('link', { name: 'Receipt Oolong', exact: true });
  await expect(tea).toHaveAttribute('href', productPath);
  await tea.click();
  await expect(page).toHaveURL(productPath);
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await expect(page).toHaveURL(privatePath);
  await expect(tea).toBeVisible();
});

test('invoice tea uses the seller returned by pay access for repeat orders', async ({ page }) => {
  const seller = 'receipt-seller';
  const token = 'facefacefacefacefacefacefaceface';
  await page.route('**/api/public/people/receipt-person/pay-access*', route => route.fulfill({ json: {
    access: 'open', contributor: { id: 'receipt-person', display_name: 'Invoice maker' },
    invoice: {
      invoice_number: 'SHOP-001', shop_slug: seller, shop_name: 'Receipt Seller',
      outstanding_usd: 0, paid: true, total_usd: 10, paid_usd: 10,
      lines: [
        { product_id: 'invoice-tea', name: 'Receipt Oolong', type: 'Oolong', unit: 'g', quantity: 50, line_total_usd: 10 },
        { product_id: 'private-tea', name: 'Private Oolong', type: 'Oolong', unit: 'g', quantity: 50, line_total_usd: 0 },
      ],
    },
  } }));
  await page.route('**/api/public/people/receipt-person/payment-methods*', route => route.fulfill({ json: { methods: [] } }));
  await page.route(`**/api/s/${seller}/products/invoice-tea`, route => route.fulfill({ json: {
    id: 'invoice-tea', slug: 'receipt-oolong', type: 'Oolong', product_name: 'Receipt Oolong',
    stock_grams: 400, status: 'Active', retail_price_per_gram_usd: 0.2,
  } }));

  await page.route(`**/api/s/${seller}/products/private-tea`, route => route.fulfill({ status: 404, json: { error: 'Product not found' } }));

  await page.goto(`/people/receipt-person/pay?account=another-store&t=${token}`, { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: 'View Receipt Oolong' }).click();
  const tea = page.getByTestId('link-tea-page');
  await tea.getByRole('button', { name: 'Add to order', exact: true }).first().click();
  await expect.poll(() => page.evaluate(() => {
    const store = JSON.parse(localStorage.getItem('teajia-storage') || '{}');
    return store.state?.publicCart[0]?.storeSlug;
  })).toBe(seller);
  await tea.getByRole('button', { name: 'Back', exact: true }).click();
  await expect(tea).toHaveCount(0);

  const privateLookup = page.waitForResponse(response => response.url().endsWith(`/api/s/${seller}/products/private-tea`));
  await page.getByRole('button', { name: 'View Private Oolong' }).click();
  expect((await privateLookup).status()).toBe(404);
  await expect(tea.getByRole('heading', { name: 'Private Oolong', exact: true })).toBeVisible();
  await expect(tea.getByRole('button', { name: /^(Add to order|Share)$/ })).toHaveCount(0);
});
