import { expect, stubBrowserServices, test, type Page } from '../fixtures';
import { BALI, REVIEW_API, REVIEW_SITE, call, login } from './helpers';

test.beforeEach(async ({ context }, testInfo) => {
  test.skip(!testInfo.project.name.startsWith('phone-'), 'exercise the invoice payment form on a phone');
  expect(new URL(REVIEW_SITE).hostname).toBe('localhost');
  expect(new URL(REVIEW_API).hostname).toBe('127.0.0.1');
  await context.route('**/*', route => [REVIEW_SITE, REVIEW_API].includes(new URL(route.request().url()).origin)
    ? route.continue() : route.abort());
  await stubBrowserServices(context);
});

async function openInvoicePayment(page: Page) {
  const owner = await login(page, 'owner');
  const scoped = await call(page, owner, '/api/accounts/switch', { method: 'POST', data: { account_id: BALI } });
  expect(scoped.status).toBe(200);
  const session = { token: scoped.body.token as string, account: BALI };
  await page.context().addInitScript(token => {
    if (!localStorage.getItem('teajia_token')) localStorage.setItem('teajia_token', token);
  }, session.token);
  const product = await call(page, session, '/api/products', {
    method: 'POST',
    data: {
      product_name: 'Fixture invoice tea ' + crypto.randomUUID().slice(0, 8),
      type: 'White', status: 'Active', stock_grams: 100,
      cost_amount: 15, cost_currency: 'Yuan', fixed_retail_price_usd: 0.5,
      is_public: false, shown_in_shop: false,
    },
  });
  expect(product.status, JSON.stringify(product.body)).toBe(201);
  const productId = product.body.id as string;
  const created = await call(page, session, '/api/invoices', {
    method: 'POST',
    data: {
      invoice: { customer_name: 'Fixture payment buyer', display_currency: 'USD', status: 'Pending' },
      lineItems: [{ product_id: productId, quantity: 40, price_at_sale: 0.5 }],
    },
  });
  expect(created.status, JSON.stringify(created.body)).toBe(201);
  const id = created.body.id as string;
  await page.goto('/admin/activity?tab=orders&invoice=' + id);
  const amount = page.getByRole('textbox', { name: 'Amount (USD)', exact: true });
  await expect(amount).toHaveValue('20.00');
  return {
    amount, id, productId, session, path: '/api/invoices/' + id + '/payments',
    save: page.getByRole('button', { name: /^(Record payment|Retry payment)$/ }),
  };
}

for (const { paid, balance } of [{ paid: 14, balance: 6 }, { paid: 20, balance: 0 }]) {
  test(`a recorded ${paid} USD payment can be replayed after reload with a ${balance} USD balance`, async ({ page }) => {
    const { amount, id, productId, session, path, save } = await openInvoicePayment(page);
    await amount.fill(String(paid));
    await page.getByRole('textbox', { name: 'Reference', exact: true }).fill('Fixture payment retry');
    let committed: { payment_id: string } | undefined;
    const keys: string[] = [];
    await page.route('**' + path, async route => {
      if (route.request().method() !== 'POST') return route.continue();
      keys.push(route.request().postDataJSON().request_id);
      if (committed) return route.continue();
      const response = await route.fetch();
      expect(response.status()).toBe(201);
      committed = await response.json();
      await route.fulfill({
        status: 502,
        json: { error: 'Fixture lost the recorded payment reply' },
        headers: { 'Access-Control-Allow-Origin': REVIEW_SITE },
      });
    });
    await save.click();
    await expect(page.getByRole('alert').filter({ hasText: 'Fixture lost the recorded payment reply' })).toBeVisible({ timeout: 15_000 });
    expect(committed?.payment_id).toBeTruthy();

    await page.reload();
    await expect(amount).toHaveValue(String(paid));
    await expect(page.getByRole('textbox', { name: 'Reference', exact: true })).toHaveValue('Fixture payment retry');
    await expect(page.getByText('$' + balance.toFixed(2), { exact: true }).first()).toBeVisible();
    const [reply] = await Promise.all([
      page.waitForResponse(response => new URL(response.url()).pathname === path && response.request().method() === 'POST', { timeout: 5000 }),
      save.click(),
    ]);
    expect(reply.status()).toBe(200);
    expect(await reply.json()).toMatchObject({ payment_id: committed!.payment_id, idempotent: true });
    expect(new Set(keys).size).toBe(1);

    const payments = await call(page, session, path);
    expect(payments.status).toBe(200);
    expect(payments.body).toMatchObject([{ id: committed!.payment_id, amount_usd: paid, status: 'confirmed' }]);
    if (balance > 0) {
      await expect(amount).toHaveValue(balance.toFixed(2));
      await expect(save).toBeEnabled();
    } else {
      await expect(page.getByText('Nothing outstanding on this order.', { exact: true })).toBeVisible({ timeout: 15_000 });
    }
    const stock = await call(page, session, '/api/stock-ledger?product_id=' + productId);
    expect(stock.status).toBe(200);
    const movements = stock.body.entries.filter((row: { source_invoice_id: string }) => row.source_invoice_id === id);
    expect(movements).toMatchObject(balance ? [] : [{ delta: -40 }]);
  });
}

test('a confirmed payment refusal leaves the seller free to correct an amount', async ({ page }) => {
  const { amount, session, path, save } = await openInvoicePayment(page);
  await amount.fill('12');
  let refusalKey: string | undefined;
  await page.route('**' + path, async route => {
    if (route.request().method() !== 'POST' || refusalKey) return route.continue();
    refusalKey = route.request().postDataJSON().request_id;
    await route.fulfill({
      status: 422,
      json: { error: 'Fixture payment needs an amended amount' },
      headers: { 'Access-Control-Allow-Origin': REVIEW_SITE },
    });
  });
  await save.click();
  await expect(page.getByRole('alert').filter({ hasText: 'Fixture payment needs an amended amount' })).toBeVisible({ timeout: 15_000 });
  await amount.fill('4.25');
  const [reply] = await Promise.all([
    page.waitForResponse(response => new URL(response.url()).pathname === path && response.request().method() === 'POST', { timeout: 5000 }),
    save.click(),
  ]);
  expect(reply.status()).toBe(201);
  expect(reply.request().postDataJSON().request_id).not.toBe(refusalKey);
  const payments = await call(page, session, path);
  expect(payments.body).toMatchObject([{ amount_usd: 4.25, status: 'confirmed' }]);
});
