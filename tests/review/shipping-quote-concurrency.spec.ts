import { expect, test, type Page } from '../fixtures';
import { BALI, REVIEW_API, REVIEW_SITE, call, login } from './helpers';

test.use({ launchOptions: { args: ['--mute-audio'] }, serviceWorkers: 'block' });

test('stale shipping tabs preserve the latest quote and the original invoice balance', async ({ page, context }, info) => {
  test.skip(!info.project.name.startsWith('phone-'), 'exercise the order sheet on both phone widths');
  expect(new URL(REVIEW_SITE).hostname).toBe('localhost');
  expect(new URL(REVIEW_API).hostname).toBe('127.0.0.1');
  await context.route('**/*', route => [REVIEW_SITE, REVIEW_API].includes(new URL(route.request().url()).origin)
    ? route.continue() : route.abort());
  const operator = await login(page, 'owner');
  const scope = await call(page, operator, '/api/accounts/switch', { method: 'POST', data: { account_id: BALI } });
  expect(scope.status).toBe(200);
  const session = { token: scope.body.token as string, account: BALI };
  await context.addInitScript(token => {
    if (!localStorage.getItem('teajia_token')) localStorage.setItem('teajia_token', token);
  }, session.token);
  const created = await call(page, session, '/api/invoices', { method: 'POST', data: {
    invoice: { customer_name: 'Fixture shipping buyer', display_currency: 'USD', status: 'Pending', shipping_cost_usd: 7.25 },
    lineItems: [{ product_id: 'ft-tea-white', quantity: 40, price_at_sale: 0.5 }],
  } });
  expect(created.status, JSON.stringify(created.body)).toBe(201);
  const id = created.body.id as string;
  const apiPath = '/api/invoices/' + id;
  const current = async () => (await call(page, session, '/api/invoices')).body.find((row: { id: string }) => row.id === id);
  const invoice = await current();
  const quote = (tab: Page) => tab.getByLabel('Shipping quote (USD)');
  const record = (tab: Page) => tab.getByTestId('send-record').filter({ visible: true });
  const save = async (tab: Page) => {
    const [response] = await Promise.all([
      tab.waitForResponse(reply => new URL(reply.url()).pathname === apiPath && reply.request().method() === 'PUT', { timeout: 20_000 }),
      tab.getByRole('button', { name: 'Save shipping', exact: true }).click(),
    ]);
    return response;
  };
  const trackingTab = await context.newPage();
  const quoteTab = await context.newPage();
  for (const tab of [page, trackingTab, quoteTab]) {
    await tab.goto('/admin/activity?tab=orders&invoice=' + id, { waitUntil: 'domcontentloaded' });
    await expect(quote(tab)).toHaveValue('7.25', { timeout: 30_000 });
    await expect(record(tab).getByText('Shipping $7.25', { exact: true })).toBeVisible({ timeout: 25_000 });
  }
  await quote(page).fill('12.50');
  expect((await save(page)).status()).toBe(200);
  await expect.poll(current).toMatchObject({ shipping_cost_usd: 12.5, shipping_quote_revision: invoice.shipping_quote_revision + 1 });
  await expect(quote(trackingTab)).toHaveValue('7.25');
  await trackingTab.getByLabel('Tracking number (optional)').fill('FIXTURE-TRACK');
  const delivery = await save(trackingTab);
  expect(delivery.status()).toBe(200);
  expect.soft(delivery.request().postDataJSON()).not.toHaveProperty('shipping_cost_usd');
  expect.soft(await current()).toMatchObject({ invoice_number: invoice.invoice_number, shipping_cost_usd: 12.5,
    shipping_quote_revision: invoice.shipping_quote_revision + 1, tracking_number: 'FIXTURE-TRACK' });

  await expect(quote(quoteTab)).toHaveValue('7.25');
  await quote(quoteTab).fill('9');
  const stale = await save(quoteTab);
  expect.soft(stale.status()).toBe(409);
  expect.soft(await current()).toMatchObject({ shipping_cost_usd: 12.5, shipping_quote_revision: invoice.shipping_quote_revision + 1,
    tracking_number: 'FIXTURE-TRACK', payment: { outstanding_usd: 32.5 } });
  await expect.soft(quoteTab.getByRole('alert')).toContainText(/shipping quote has changed/i);
  await expect.soft(quote(quoteTab)).toHaveValue('12.5');
  for (const tab of [page, trackingTab, quoteTab]) {
    await expect(record(tab).getByText('Shipping $12.50', { exact: true })).toBeVisible();
    await expect(record(tab).getByText('$32.50', { exact: true })).toBeVisible();
  }
  await quoteTab.screenshot({ path: info.outputPath('shipping-quote-conflict.png') });
});
