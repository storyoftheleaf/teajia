import { expect, stubBrowserServices, test } from '../fixtures';
import { BALI, REVIEW_API, REVIEW_SITE, call, login } from './helpers';

test.use({ timezoneId: 'Asia/Macau' });

test('changing sale terms preserves stored dates and lets the owner enter a local expiry', async ({ page, context }, testInfo) => {
  test.skip(!testInfo.project.name.startsWith('phone-'), 'exercise the Stock editor on a phone');
  expect(new URL(REVIEW_SITE).hostname).toBe('localhost');
  expect(new URL(REVIEW_API).hostname).toBe('127.0.0.1');
  await context.route('**/*', route => [REVIEW_SITE, REVIEW_API].includes(new URL(route.request().url()).origin)
    ? route.continue() : route.abort());
  await stubBrowserServices(context);

  const owner = await login(page, 'owner');
  const scoped = await call(page, owner, '/api/accounts/switch', { method: 'POST', data: { account_id: BALI } });
  expect(scoped.status).toBe(200);
  const session = { token: scoped.body.token as string, account: BALI };
  await context.addInitScript(token => localStorage.setItem('teajia_token', token), session.token);
  const product = 'ft-tea-white';
  const seller = 'Fixture shop staff 390';
  // The older row uses SQLite UTC text. The canonical expiry includes seconds.
  const startsAt = '2025-10-14 17:09:42';
  const expiresAt = '2098-01-02T17:49:14.456Z';
  const created = await call(page, session, '/api/sales/grants', {
    method: 'POST',
    data: { product_id: product, seller_user_id: 'rv-store-staff-390', price_floor: 0.4, starts_at: startsAt, expires_at: expiresAt },
  });
  expect(created.status).toBe(201);
  const grantPath = '/api/sales/grants/' + created.body.id;
  await page.goto('/admin/stock?panel=' + product);
  await page.getByRole('button', { name: /^Sales permissions/ }).click({ timeout: 15000 });
  const edit = page.getByRole('button', { name: 'Edit permission for ' + seller });
  await edit.click();
  await expect(page.getByLabel('Starts', { exact: true })).toHaveValue('2025-10-15T01:09');
  await expect(page.getByLabel('Expires', { exact: true })).toHaveValue('2098-01-03T01:49');
  await page.getByRole('spinbutton', { name: 'Price floor USD' }).fill('0.45');

  async function save() {
    const saved = page.waitForResponse(response => new URL(response.url()).pathname === grantPath && response.request().method() === 'PUT');
    await page.getByRole('button', { name: 'Save terms', exact: true }).click();
    const response = await saved;
    expect(response.ok()).toBe(true);
    return response.json();
  }

  expect(await save()).toMatchObject({ price_floor: 0.45, starts_at: startsAt, expires_at: expiresAt });
  await edit.click();
  await page.getByLabel('Expires', { exact: true }).fill('2098-01-06T02:00');
  expect(await save()).toMatchObject({ starts_at: startsAt, expires_at: '2098-01-05T18:00:00.000Z' });
});

test('the invoice tea picker respects same-day grant starts and expiries', async ({ page, context }, testInfo) => {
  test.skip(!testInfo.project.name.startsWith('phone-'), 'exercise the invoice picker on a phone');
  expect(new URL(REVIEW_SITE).hostname).toBe('localhost');
  expect(new URL(REVIEW_API).hostname).toBe('127.0.0.1');
  await context.route('**/*', route => [REVIEW_SITE, REVIEW_API].includes(new URL(route.request().url()).origin)
    ? route.continue() : route.abort());
  await stubBrowserServices(context);

  const owner = await login(page, 'owner');
  const scopedOwner = await call(page, owner, '/api/accounts/switch', { method: 'POST', data: { account_id: BALI } });
  expect(scopedOwner.status).toBe(200);
  const ownerSession = { token: scopedOwner.body.token as string, account: BALI };
  const seller = await login(page, 'storestaff320');
  const scopedSeller = await call(page, seller, '/api/accounts/switch', { method: 'POST', data: { account_id: BALI } });
  expect(scopedSeller.status).toBe(200);
  const sellerSession = { token: scopedSeller.body.token as string, account: BALI };
  await context.addInitScript(token => localStorage.setItem('teajia_token', token), sellerSession.token);

  const utcToday = new Date().toISOString().slice(0, 10) + 'T00:00:00.000Z';
  const batch = Date.now().toString(36);
  const started = 'Test white active ' + batch;
  const expired = 'Test white expired ' + batch;
  let startedProductId: string | undefined;
  let startedGrantId: string | undefined;
  for (const terms of [
    { productName: started, starts_at: utcToday, expires_at: null },
    { productName: expired, starts_at: null, expires_at: utcToday },
  ]) {
    const product = await call(page, ownerSession, '/api/products', {
      method: 'POST',
      data: {
        product_name: terms.productName, type: 'White', status: 'Active', stock_grams: 100,
        cost_amount: 15, cost_currency: 'Yuan', fixed_retail_price_usd: 0.5,
        owner_user_id: 'rv-stock-staff-320', is_public: false, shown_in_shop: false,
      },
    });
    expect(product.status, JSON.stringify(product.body)).toBe(201);
    const grant = await call(page, ownerSession, '/api/sales/grants', {
      method: 'POST',
      data: { product_id: product.body.id, seller_user_id: 'rv-store-staff-320', starts_at: terms.starts_at, expires_at: terms.expires_at },
    });
    expect(grant.status).toBe(201);
    if (terms.productName === started) {
      startedProductId = product.body.id;
      startedGrantId = grant.body.id;
    }
  }

  await page.goto('/admin/activity?tab=orders');
  await page.getByRole('button', { name: 'Invoice', exact: true }).click({ timeout: 15000 });
  const invoice = page.getByRole('dialog', { name: 'New invoice' });
  await invoice.getByRole('navigation', { name: 'Types of tea' }).getByRole('button', { name: 'White' }).click();
  await expect(invoice.getByText(started, { exact: true })).toBeVisible();
  await expect(invoice.getByText(expired, { exact: true })).toHaveCount(0);
  await invoice.getByRole('button', { name: '50 g of ' + started + '. Choose another amount' }).click();
  const weight = invoice.getByLabel('Another amount of ' + started, { exact: true });
  await weight.fill('25');
  await weight.press('Enter');
  await expect(invoice.getByRole('button', { name: '25 g of ' + started + '. Choose another amount' })).toBeVisible();
  await invoice.getByRole('textbox', { name: 'Customer name' }).fill('Fixture Date Buyer');
  await invoice.getByRole('button', { name: 'Review', exact: true }).click();
  const [draft] = await Promise.all([
    page.waitForResponse(response => new URL(response.url()).pathname === '/api/invoices' && response.request().method() === 'POST'),
    invoice.getByRole('button', { name: 'Save draft', exact: true }).click(),
  ]);
  expect(draft.status(), await draft.text()).toBe(201);
  const created = await draft.json();
  await expect(invoice).toHaveCount(0);
  const saved = await call(page, sellerSession, '/api/invoices/' + created.id + '/items');
  expect(saved.status).toBe(200);
  expect(saved.body).toMatchObject([{ product_id: startedProductId, sales_grant_id: startedGrantId, quantity: 25, price_at_sale: 0.6 }]);
});
