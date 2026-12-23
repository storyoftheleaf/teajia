import { expect, stubBrowserServices, test } from '../fixtures';
import { openYourTable } from '../helpers/navigation';
import { call, login, REVIEW_API, REVIEW_SITE } from './helpers';

const share = 'b'.repeat(32);
const invoice = '/people/rv-invoice-seller/pay?account=bali&t=' + share;
const invoiceId = 'rv-guest-invoice';
const tea = 'Mountain red, test';

test('a guest keeps the invoice tea through sign-in and a table switch without granting another guest access', async ({ page, context }, info) => {
  expect(new URL(REVIEW_SITE).hostname).toBe('localhost');
  expect(new URL(REVIEW_API).hostname).toBe('127.0.0.1');
  await context.route('**/*', route => [REVIEW_SITE, REVIEW_API].includes(new URL(route.request().url()).origin)
    ? route.continue() : route.abort());
  await stubBrowserServices(context);
  // Other widths share this buyer. Remove only this tea from the two fixture tables.
  const buyer = await login(page, 'guestbuyer');
  for (const account of ['acc_teajia_australia', 'rv-guest-table']) {
    expect((await call(page, buyer, '/api/user/favorites/ft-tea-red', {
      method: 'PUT', account, data: { saved: false },
    })).status).toBe(200);
  }
  await page.goto(invoice);
  await expect(page.getByTestId('pay-sheet-invoice')).toContainText('RV-GUEST-001');
  await page.getByRole('button', { name: `Keep ${tea}`, exact: true }).click();
  await expect(page.getByRole('button', { name: 'Use password instead' })).toBeVisible();
  expect.soft(page.url()).not.toContain(share);
  expect.soft(await page.getByRole('link', { name: 'Continue with Google' }).getAttribute('href')).not.toContain(share);

  await page.reload();
  await page.getByRole('button', { name: 'Use password instead' }).click();
  await page.getByLabel('Email or Username').fill('guestbuyer');
  await page.getByLabel('Password', { exact: true }).fill('guestbuyer');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByTestId('pay-your-teas')).toBeVisible();
  await expect(page.getByTestId('pay-sheet-invoice')).toContainText('RV-GUEST-001');
  await expect(page.getByRole('button', { name: `Stop keeping ${tea}`, exact: true })).toBeVisible();
  await page.screenshot({ path: info.outputPath('invoice-saved.png') });

  await expect.poll(async () => (await call(page, buyer, '/api/user/favorites')).body.favorites).toContain('ft-tea-red');
  const [read] = await Promise.all([
    page.waitForResponse(response => new URL(response.url()).pathname === '/api/user/favorites'),
    page.reload(),
  ]);
  expect((await read.json()).favorites).toContain('ft-tea-red');
  await expect(page.getByRole('button', { name: `Stop keeping ${tea}`, exact: true })).toBeVisible();
  const alternate = buyer.account === 'acc_teajia_australia' ? 'Fixture guest table' : 'Sandbox Australia';
  await openYourTable(page);
  await page.getByRole('button', { name: /Switch table\. Current table:/ }).click();
  const switched = page.waitForResponse(response => new URL(response.url()).pathname === '/api/accounts/switch');
  await page.getByRole('option', { name: new RegExp(alternate) }).click();
  const response = await switched;
  expect(response.ok()).toBe(true);
  const active = await response.json() as { token: string; active_account_id: string };
  expect(active.active_account_id).not.toBe(buyer.account);

  await page.goto(invoice);
  await expect(page.getByTestId('pay-your-teas')).toBeVisible();
  // The invoice belongs to the person, while Favorites are scoped to the selected table.
  const switchedBuyer = { token: active.token, account: active.active_account_id };
  expect((await call(page, switchedBuyer, '/api/user/favorites')).body.favorites).not.toContain('ft-tea-red');
  const orders = await call(page, switchedBuyer, '/api/me/orders');
  expect(orders.body.orders.map((order: { id: string }) => order.id)).toContain(invoiceId);

  const other = await login(page, 'sol');
  expect((await call(page, other, '/api/me/orders/' + invoiceId)).status).toBe(404);
  const otherOrders = await call(page, other, '/api/me/orders');
  expect(otherOrders.body.orders.map((order: { id: string }) => order.id)).not.toContain(invoiceId);
  const otherWithoutLink = await call(page, other, '/api/public/people/rv-invoice-seller/pay-access');
  expect(otherWithoutLink.body).toMatchObject({ access: 'gate', invoice: null });
});
