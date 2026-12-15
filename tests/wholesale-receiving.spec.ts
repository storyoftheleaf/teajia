import { expect, stubBrowserServices, test, type Page } from './fixtures';

type Bundle = 'stock' | 'sell';
type Shipment = { status: 'shipped' | 'received'; invoiced: boolean };
const listPath = '/admin/activity?tab=wholesale';
const orderPath = '/admin/network/wholesale/order-1/timeline';
const buyer = { id: 'buyer', name: 'North Studio', slug: 'north-studio', currency_default: 'USD' };
const supplier = { id: 'supplier', name: 'Cloud Tea Farm', slug: 'cloud-tea-farm', currency_default: 'USD' };

async function signIn(page: Page, bundle: Bundle, shipment: Shipment, account = buyer) {
  const memberships = [{ account_id: account.id, account_name: account.name, slug: account.slug, role: 'staff', bundles: [bundle] }];
  const auth = { id: 'operator', email: 'operator@example.test', name: 'Tea Operator', role: 'staff', active_account_id: account.id, memberships };
  const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const token = `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode({ ...auth, sub: auth.id, exp: Math.floor(Date.now() / 1000) + 86400 })}.test`;
  await page.addInitScript(({ token, accountId }) => {
    localStorage.setItem('teajia_token', token);
    localStorage.setItem('teajia_active_account', accountId);
  }, { token, accountId: account.id });

  const writes: string[] = [];
  await page.context().route('**/api/**', async route => {
    const { pathname } = new URL(route.request().url());
    if (pathname === '/api/auth/me') return route.fulfill({ json: auth });
    if (pathname === '/api/wholesale/orders/order-1/transition') {
      const { to } = route.request().postDataJSON();
      writes.push(to);
      if (to === 'received' && bundle === 'stock' && account === buyer) shipment.status = 'received';
      else if (to === 'invoiced' && bundle === 'sell' && account === buyer && shipment.status === 'received') shipment.invoiced = true;
      else return route.fulfill({ status: 403, json: { error: 'Bundle required' } });
      return route.fulfill({ json: { ok: true, ...shipment } });
    }
    const order = {
      id: 'order-1', ...shipment, supplier_account_id: supplier.id, buyer_account_id: buyer.id,
      supplier_name: supplier.name, buyer_name: buyer.name, item_count: 1,
      shipped_at: '2026-12-04', created_at: '2026-12-01', received_at: shipment.status === 'received' ? '2026-12-06' : null,
      currency: 'USD', subtotal_amount: 24, shipping_amount: 6, total_amount: 30,
      carrier: 'DHL', tracking_number: 'TRACK-193',
      invoice_id_supplier: shipment.invoiced ? 'supplier-invoice' : null,
      invoice_id_buyer: shipment.invoiced ? 'buyer-invoice' : null,
    };
    if (pathname === '/api/wholesale/orders') return route.fulfill({ json: { orders: [order] } });
    if (pathname === '/api/wholesale/orders/order-1') {
      return route.fulfill({
        json: { order, buyer, supplier, items: [{ id: 'line-1', profile_name: 'Spring Oolong', grams: 250, unit_price_currency: 'USD', line_total: 24 }] },
      });
    }
    return route.fulfill({ json: [] });
  });
  return writes;
}

test('Stock and Sell operators complete separate actions on the same incoming wholesale order', async ({ browser }, testInfo) => {
  const shipment: Shipment = { status: 'shipped', invoiced: false };
  const stockContext = await browser.newContext(testInfo.project.use);
  await stubBrowserServices(stockContext);
  const stock = await stockContext.newPage();
  const stockWrites = await signIn(stock, 'stock', shipment);
  await stock.goto('/admin/activity?tab=orders');
  await expect(stock.getByText('Access Restricted')).toBeVisible();
  if (testInfo.project.use.isMobile) {
    await stock.goto(listPath);
  } else {
    await stock.goto('/admin/stock');
    await stock.getByRole('navigation', { name: 'Stock screens' }).getByRole('link', { name: 'Wholesale' }).click();
    await expect(stock).toHaveURL(/activity\?tab=wholesale$/);
  }
  await expect(stock.getByRole('heading', { name: 'Wholesale' })).toBeVisible();
  await expect(stock.getByRole('heading', { name: 'Sales' })).toHaveCount(0);
  await expect(stock.getByText('USD 30.00')).toHaveCount(0);
  await stock.getByRole('button', { name: /Cloud Tea Farm/ }).click();
  await expect(stock).toHaveURL(new RegExp(orderPath + '$'));
  await expect(stock.getByText(/spring oolong/i)).toBeVisible();
  await expect(stock.getByText('250 g')).toBeVisible();
  await expect(stock.getByText('USD 24.00')).toHaveCount(0);
  await expect(stock.getByRole('button', { name: 'Confirm invoicing' })).toHaveCount(0);
  await stock.getByRole('button', { name: 'Record stock receipt' }).click();
  expect(stockWrites).toEqual([]);
  await stock.screenshot({ animations: 'disabled', path: testInfo.outputPath('stock-receipt.png') });
  await stock.getByRole('button', { name: 'Confirm stock receipt' }).click();
  await expect(stock.getByText('Waiting for someone with Sell access to confirm invoicing.')).toBeVisible();
  expect(stockWrites).toEqual(['received']);

  const sellContext = await browser.newContext(testInfo.project.use);
  await stubBrowserServices(sellContext);
  const sell = await sellContext.newPage();
  const sellWrites = await signIn(sell, 'sell', shipment);
  await sell.goto(listPath);
  await expect(sell.getByText('Awaiting invoicing')).toBeVisible();
  await sell.getByRole('button', { name: /Cloud Tea Farm/ }).click();
  await expect(sell.getByRole('button', { name: 'Record stock receipt' })).toHaveCount(0);
  await sell.getByRole('button', { name: 'Confirm invoicing' }).click();
  expect(sellWrites).toEqual([]);
  await sell.screenshot({ animations: 'disabled', path: testInfo.outputPath('sell-invoicing.png') });
  await sell.getByRole('button', { name: 'Create invoices' }).click();
  await expect(sell.getByText('buyer-invoice')).toBeVisible();
  expect(sellWrites).toEqual(['invoiced']);
  await stock.reload();
  await expect(stock.getByRole('heading', { name: /received/i })).toBeVisible();
  await expect(stock.getByText('buyer-invoice')).toHaveCount(0);
  await expect(stock.getByRole('button', { name: 'Confirm invoicing' })).toHaveCount(0);
  await stockContext.close();
  await sellContext.close();
});

test('Sell waits for the buyer’s Stock operator to record receipt', async ({ page }) => {
  const shipment: Shipment = { status: 'shipped', invoiced: false };
  await signIn(page, 'sell', shipment);
  await page.goto(orderPath);
  await expect(page.getByText('Waiting for someone with Stock access to record receipt.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Record stock receipt' })).toHaveCount(0);

});

test('The supplier sees no receiving or invoicing action', async ({ page }) => {
  await signIn(page, 'sell', { status: 'received', invoiced: false }, supplier);
  await page.goto(orderPath);
  await expect(page.getByText('Waiting for the buyer to confirm invoicing.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Confirm invoicing' })).toHaveCount(0);
});
