import { test, expect, type Page } from './fixtures';
import { injectAuth, mockInventoryApi } from './helpers/inventoryMocks';

async function openOrders(page: Page, saved?: number) {
  const draft = {
    id: 'request', invoice_number: 'TEST-123', customer_name: 'Morgan Guest',
    created_at: '2026-12-10T12:00:00Z', source_inquiry_id: 'website', fulfillment_method: 'us_shipping',
    delivery_address: '12 Example Lane\nAustin, TX 78701\nUnited States', display_currency: 'USD',
    status: 'Draft', quote_before_payment: true, shipping_quote_status: saved === undefined ? 'requested' : 'confirmed',
    shipping_quote_revision: saved === undefined ? 0 : 1, shipping_cost_usd: saved === undefined ? 0 : saved,
    computed_total: 40, inventory_deducted: false, payment_status: 'unpaid',
  };
  const writes: Record<string, unknown>[] = [];
  const edits: Record<string, unknown>[] = [];
  const paymentActions: string[] = [];
  const changeQuote = (shipping: number) => {
    draft.shipping_quote_status = 'confirmed';
    draft.shipping_cost_usd = shipping;
    draft.shipping_quote_revision++;
  };
  await injectAuth(page);
  await page.route('**/api/**', route => route.fulfill({ json: [] }));
  await mockInventoryApi(page);
  await page.route('**/api/admin/inquiries**', route => route.fulfill({ json: { inquiries: [] } }));
  await page.route('**/api/invoices?**', route => route.fulfill({ json: [draft] }));
  await page.route('**/api/invoices/request/items', route => {
    if (route.request().method() === 'PUT') {
      edits.push(route.request().postDataJSON());
      return route.fulfill({ json: { success: true } });
    }
    return route.fulfill({ json: [{ id: 'line-1', custom_name: 'Tea', quantity: 40, quantity_unit: 'g', price_at_sale: 1 }] });
  });
  await page.route('**/api/invoices/request', route => {
    const body = route.request().postDataJSON();
    writes.push(body);
    if (body.expected_shipping_quote_revision !== draft.shipping_quote_revision) {
      return route.fulfill({ status: 409, json: { error: 'The shipping quote has changed.', code: 'shipping_quote_changed' } });
    }
    if ('shipping_cost_usd' in body) changeQuote(body.shipping_cost_usd);
    if (body.status === 'Pending') {
      draft.status = 'Pending';
      draft.quote_before_payment = false;
    }
    return route.fulfill({ json: { success: true } });
  });
  await page.route(/\/api\/invoices\/request\/(pay-link|shipping-notification|payments)$/, route => {
    paymentActions.push(route.request().url());
    return route.fulfill({ json: [] });
  });
  await page.route('**/api/admin/sends/invoice/request', route => route.fulfill({ json: {
    kind: 'invoice', teas: [{ name: 'Tea', amount: '40g', price_usd: 40, saved_by: [], tasted_by: [] }],
    money: { total_usd: 40 + draft.shipping_cost_usd, shipping_usd: draft.shipping_cost_usd, paid_usd: 0, claimed_usd: 0, payments: [] },
    opens: { times: 0, signed_in: [] }, kept_by: [], orders: [],
  } }));
  await page.goto('/admin/activity?tab=orders');
  const row = page.getByTestId('sales-row');
  const sheet = page.getByRole('article', { name: 'Order details' });
  const quote = sheet.getByLabel('Shipping quote (USD)');
  const accept = sheet.getByRole('button', { name: 'Accept order', exact: true });
  await row.getByRole('button', { name: saved === undefined ? 'Shipping' : 'Review', exact: true }).click();
  await expect(quote).toBeVisible();
  return { row, sheet, quote, accept, writes, paymentActions, edits, changeQuote };
}

for (const amount of [12.5, 0]) {
  test(`staff save $${amount} shipping before accepting one full payment`, async ({ page }, info) => {
    const { row, sheet, quote, accept, writes, paymentActions } = await openOrders(page);
    const save = sheet.getByRole('button', { name: 'Save shipping', exact: true });
    await expect(row).toContainText('Shipping quote needed');
    await expect(quote).toHaveValue('');
    await expect(sheet).toContainText('Austin, TX 78701');
    await expect(sheet).toContainText('Subtotal $40.00');
    await expect(page.getByRole('button', { name: /^(Accept|Mark paid|Remind|Copy link|WhatsApp)/ })).toHaveCount(0);
    await save.click();
    await expect(sheet.getByRole('alert')).toContainText('Enter a shipping quote');
    await quote.fill('0.001');
    await save.click();
    await expect(sheet.getByRole('alert')).toContainText('dollars and cents');
    expect(writes).toEqual([]);
    await quote.fill(amount.toFixed(2));
    await save.click();
    await expect(accept).toBeEnabled();
    await expect(sheet).toContainText(`Shipping $${amount.toFixed(2)}`);
    await expect(sheet).toContainText(`Total $${(40 + amount).toFixed(2)}`);
    await expect(sheet).toContainText('24 hours');
    await expect(sheet).toContainText('pays once on their private order page');
    await expect(sheet.getByTestId('send-next-move')).toHaveCount(0);
    await expect(sheet.getByText('not paid yet', { exact: true })).toHaveCount(0);
    await quote.press('Enter');
    expect(writes).toEqual([{ shipping_cost_usd: amount, expected_shipping_quote_revision: 0 }]);
    expect(paymentActions).toEqual([]);
    expect(await sheet.evaluate(el => el.scrollWidth <= el.clientWidth && document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await accept.scrollIntoViewIfNeeded();
    await page.screenshot({ path: info.outputPath('review-shipping.png'), animations: 'disabled' });
    await accept.click();
    await expect(sheet.getByTestId('send-next-move')).toBeVisible();
    expect(writes).toEqual([
      { shipping_cost_usd: amount, expected_shipping_quote_revision: 0 },
      { status: 'Pending', expected_shipping_quote_revision: 1 },
    ]);
  });
}

test('a new edit or another operator’s quote requires a fresh review', async ({ page }) => {
  const { sheet, quote, accept, writes, changeQuote } = await openOrders(page, 10);
  await expect(sheet).toContainText('Total $50.00');
  await quote.fill('15');
  await expect(page.getByRole('button', { name: /^Accept/ })).toHaveCount(0);
  await sheet.getByRole('button', { name: 'Save shipping' }).click();
  await expect(sheet).toContainText('Total $55.00');
  changeQuote(20);
  await accept.click();
  await expect(sheet).toContainText('Total $60.00');
  await expect(quote).toHaveValue('20');
  expect(writes).toEqual([
    { shipping_cost_usd: 15, expected_shipping_quote_revision: 1 },
    { status: 'Pending', expected_shipping_quote_revision: 2 },
  ]);
  await accept.click();
  await expect(sheet.getByTestId('send-next-move')).toBeVisible();
  expect(writes[2]).toEqual({ status: 'Pending', expected_shipping_quote_revision: 3 });
});

test('editing the invoice cannot confirm the default zero or share a payment link', async ({ page }) => {
  const { sheet, quote, writes, paymentActions, edits } = await openOrders(page);
  await sheet.getByRole('button', { name: 'Edit', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByText('Before shipping')).toBeVisible();
  await expect(dialog.getByLabel('Shipping (USD)', { exact: true })).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Save changes' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(quote).toHaveValue('');
  expect(edits).toHaveLength(1);
  expect(edits[0]).not.toHaveProperty('shipping_cost_usd');
  expect(writes).toEqual([]);
  expect(paymentActions).toEqual([]);
});

test('adding to an open draft leaves the quote and the buyer’s payment link alone', async ({ page, isMobile }) => {
  const { writes, edits, paymentActions } = await openOrders(page);
  await page.getByRole('button', { name: 'Invoice', exact: true }).click();
  await page.getByTestId('invoice-number').click();
  await page.getByTestId('open-invoice-row').click();
  const dialog = page.getByRole('dialog', { name: 'Invoice TEST-123', exact: true });
  if (isMobile) await dialog.getByTestId('invoice-review').click();
  await expect(dialog.getByText('Before shipping')).toBeVisible();
  await expect(dialog.getByTestId('invoice-save-and-send')).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Save to TEST-123' }).click();
  await expect(dialog).toHaveCount(0);
  expect(edits).toHaveLength(1);
  expect(edits[0]).not.toHaveProperty('shipping_cost_usd');
  expect(writes).toEqual([]);
  expect(paymentActions).toEqual([]);
});
