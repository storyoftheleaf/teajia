import { expect, stubBrowserServices, test, type BrowserContext, type Page } from '../fixtures';
import { BALI, REVIEW_API, REVIEW_SITE, call, login, signIn, type Session } from './helpers';

test.use({ launchOptions: { args: ['--mute-audio'] } });
const YUAN_BUYER = 'rv-quote-buyer';

async function localOnly(context: BrowserContext) {
  await context.route('**/*', route => [REVIEW_SITE, REVIEW_API].includes(new URL(route.request().url()).origin)
    ? route.continue() : route.abort());
  await stubBrowserServices(context);
}

async function quantityAndPrice(page: Page, person: Session, invoiceId: string, otherId: string, tea: string, free: boolean) {
  const path = '/api/invoices/' + invoiceId + '/items';
  const detail = await call(page, person, path);
  expect(detail.status).toBe(200);
  expect(detail.body).toHaveLength(1);
  expect(detail.body[0]).toMatchObject({ custom_name: tea, quantity: 100, quantity_unit: 'g' });
  expect(detail.body[0].price_at_sale * 7.1).toBeCloseTo(1.8, 8);
  expect(detail.body[0].price_at_sale * 100 * 7.1).toBeCloseTo(180, 8);
  const list = await call(page, person, '/api/invoices');
  expect(list.status).toBe(200);
  expect(list.body.find((invoice: { id: string }) => invoice.id === invoiceId)).toMatchObject({
    payment_status: 'unpaid', display_currency: 'Yuan', shipping_cost_usd: free ? 0 : null,
  });
  expect(list.body.some((invoice: { id: string }) => invoice.id === otherId)).toBe(false);
  const other = await call(page, person, '/api/invoices/' + otherId + '/items');
  expect(other.status).toBe(404);
  return path;
}

for (const freight of ['pending', 'free'] as const) {
  test('100 g at 1.80 Yuan reaches each shop invoice with freight ' + freight, async ({ page, context, browser }, testInfo) => {
    test.skip(!testInfo.project.name.startsWith('phone-'), 'exercise the wholesale quote on a phone');
    expect(new URL(REVIEW_SITE).hostname).toBe('localhost');
    expect(new URL(REVIEW_API).hostname).toBe('127.0.0.1');
    await localOnly(context);
    const width = testInfo.project.name.replace('phone-', '');
    const tea = 'Fixture Yuan tea ' + width + ' ' + freight;
    const buyer = await signIn(page, 'buyerquote', { account: YUAN_BUYER });
    const supplierContext = await browser.newContext({ baseURL: REVIEW_SITE, viewport: page.viewportSize()!, isMobile: true, hasTouch: true });
    try {
      await localOnly(supplierContext);
      const supplierPage = await supplierContext.newPage();
      const owner = { ...await login(supplierPage, 'owner'), account: BALI };
      const scoped = await call(supplierPage, owner, '/api/accounts/switch', { method: 'POST', data: { account_id: BALI } });
      expect(scoped.status).toBe(200);
      const supplier = { token: scoped.body.token as string, account: BALI };
      await supplierContext.addInitScript(({ token, account }) => {
        localStorage.setItem('teajia_token', token);
        localStorage.setItem('teajia_active_account', account);
      }, supplier);

      await page.goto('/admin/network?tab=wholesale', { waitUntil: 'domcontentloaded' });
      await page.getByRole('button', { name: /^Start a new order/ }).click();
      await page.getByRole('button', { name: /Add a tea/ }).click();
      const teas = page.getByRole('dialog', { name: 'Add teas' });
      await teas.getByRole('searchbox', { name: 'Search teas' }).fill(tea);
      const row = teas.getByTestId('tea-pick-row').filter({ hasText: tea });
      await expect(row).toContainText(/1\.80\/g/);
      await row.getByRole('button', { name: /Choose another amount/ }).click();
      await row.getByTestId('tea-pick-amounts').getByRole('button', { name: /^100/ }).click();
      await teas.getByRole('button', { name: 'Done' }).click();
      await expect(page.getByRole('spinbutton', { name: 'Quantity in grams for ' + tea })).toHaveValue('100');
      await page.getByRole('textbox', { name: 'Shipping address' }).fill('Fixture wholesale delivery');
      await page.getByRole('button', { name: 'Save draft', exact: true }).click();
      await expect(page.getByText(/^Saved /)).toBeVisible();
      await page.getByRole('button', { name: /^Submit to Sandbox Bali/ }).last().click();
      await expect(page.getByText(/Submit this order to Sandbox Bali for.*180\.00.*shipping\?/)).toBeVisible();
      await page.getByRole('button', { name: /^Confirm/ }).click();
      await expect(page.getByRole('heading', { name: /^WHOLESALE ORDER.*SUBMITTED$/i })).toBeVisible({ timeout: 30_000 });
      const timeline = new URL(page.url()).pathname;
      const orderId = timeline.split('/').at(-2)!;
      const apiPath = '/api/wholesale/orders/' + orderId;
      const firstQuote = await call(page, buyer, apiPath);
      expect(firstQuote.body.order).toMatchObject({
        currency: 'Yuan', shipping_amount: null,
        invoice_id_buyer: null, invoice_id_supplier: null,
      });
      expect(firstQuote.body.order.subtotal_amount).toBeCloseTo(180, 8);
      expect(firstQuote.body.order.total_amount).toBeCloseTo(180, 8);
      expect(firstQuote.body.items[0]).toMatchObject({ grams: 100, unit_price_currency: 'Yuan' });
      expect(firstQuote.body.items[0].line_total).toBeCloseTo(180, 8);
      expect(firstQuote.body.items[0].unit_price_amount).toBeCloseTo(1.8, 8);

      await supplierPage.goto(timeline, { waitUntil: 'domcontentloaded' });
      await supplierPage.getByRole('button', { name: 'Confirm this order', exact: true }).click({ timeout: 30_000 });
      if (freight === 'free') {
        await supplierPage.getByRole('spinbutton', { name: 'Shipping amount (Yuan, optional)' }).fill('0');
      }
      await supplierPage.getByRole('button', { name: 'Confirm order', exact: true }).click();
      await expect(supplierPage.getByRole('heading', { name: /^WHOLESALE ORDER.*CONFIRMED$/i })).toBeVisible();
      await expect(supplierPage.getByText(freight === 'free' ? 'Yuan 0.00' : 'Quote pending', { exact: true })).toBeVisible();
      await supplierPage.getByLabel('Carrier', { exact: true }).fill('Fixture freight');
      await supplierPage.getByLabel('Tracking #', { exact: true }).fill('FIXTURE-YUAN-COUNT');
      await supplierPage.getByRole('button', { name: 'Mark as shipped', exact: true }).click();
      await supplierPage.getByRole('button', { name: 'Confirm', exact: true }).click();
      await expect(supplierPage.getByRole('heading', { name: /^WHOLESALE ORDER.*SHIPPED$/i })).toBeVisible();
      await page.reload();
      await page.getByRole('button', { name: 'Record stock receipt', exact: true }).click();
      await page.getByRole('button', { name: 'Confirm stock receipt', exact: true }).click();
      await expect(page.getByRole('heading', { name: /^WHOLESALE ORDER.*RECEIVED$/i })).toBeVisible();
      await page.getByRole('button', { name: 'Confirm invoicing', exact: true }).click();
      await page.getByRole('button', { name: 'Create invoices', exact: true }).click();
      await expect(page.getByRole('button', { name: 'Open →' })).toBeVisible();
      const received = await call(page, buyer, apiPath);
      expect(received.body.order).toMatchObject({
        shipping_amount: freight === 'free' ? 0 : null,
        invoice_id_buyer: expect.any(String), invoice_id_supplier: expect.any(String),
      });
      expect(received.body.order.subtotal_amount).toBeCloseTo(180, 8);
      expect(received.body.order.total_amount).toBeCloseTo(180, 8);
      const { invoice_id_buyer, invoice_id_supplier } = received.body.order;
      const buyerItems = await quantityAndPrice(page, buyer, invoice_id_buyer, invoice_id_supplier, tea, freight === 'free');
      const supplierItems = await quantityAndPrice(supplierPage, supplier, invoice_id_supplier, invoice_id_buyer, tea, freight === 'free');
      await supplierPage.reload();
      await expect(supplierPage.getByRole('heading', { name: /^WHOLESALE ORDER.*RECEIVED$/i })).toBeVisible();
      for (const [openedBy, id, path, oldText] of [
        [page, invoice_id_buyer, buyerItems, 'Your incoming invoice'],
        [supplierPage, invoice_id_supplier, supplierItems, "Sandbox Bali's outgoing invoice"],
      ] as const) {
        const row = openedBy.getByText(oldText, { exact: true }).locator('..');
        await expect.soft(openedBy.getByRole('button', { name: /^Open/ })).toHaveCount(1);
        await row.getByRole('button', { name: /^Open/ }).click();
        await expect.soft(openedBy).toHaveURL(new RegExp('[?&]invoice=' + id + '(?:&|$)'));
        const invoice = openedBy.getByRole('article', { name: 'Order details' });
        await expect(invoice).toBeVisible({ timeout: 30_000 });
        await expect.soft(invoice.getByText(tea, { exact: true }).first()).toBeVisible();
        expect((await call(openedBy, openedBy === page ? buyer : supplier, path)).status).toBe(200);
      }
    } finally {
      await supplierContext.close();
    }
  });
}
