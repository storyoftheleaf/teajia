import { expect, stubBrowserServices, test } from '../fixtures';
import { openYourTable } from '../helpers/navigation';
import { BALI, REVIEW_API, REVIEW_SITE, call, login } from './helpers';

const AUSTRALIA = 'acc_teajia_australia';
const ORDERS = '/admin/activity?tab=orders';
const NEW_INVOICE = 'New invoice';

test('a committed draft reply stays with its original shop when the owner switches tables', async ({ page, context }, testInfo) => {
  test.skip(!testInfo.project.name.startsWith('phone-'), 'exercise the invoice editor on a phone');
  expect(new URL(REVIEW_SITE).hostname).toBe('localhost');
  expect(new URL(REVIEW_API).hostname).toBe('127.0.0.1');
  await context.route('**/*', route => [REVIEW_SITE, REVIEW_API].includes(new URL(route.request().url()).origin)
    ? route.continue() : route.abort());
  await stubBrowserServices(context);

  const owner = await login(page, 'owner');
  const scoped = await call(page, owner, '/api/accounts/switch', { method: 'POST', data: { account_id: BALI } });
  expect(scoped.status).toBe(200);
  const initial = { token: scoped.body.token as string, account: BALI };
  await context.addInitScript(token => {
    if (!localStorage.getItem('teajia_token')) localStorage.setItem('teajia_token', token);
  }, initial.token);

  const oldBuyer = 'Fixture Bali Draft ' + Date.now().toString(36);
  await page.goto(ORDERS);
  const openInvoice = page.getByRole('button', { name: 'Invoice', exact: true });
  await expect(openInvoice).toBeVisible({ timeout: 15_000 });
  await page.evaluate(() => document.fonts.ready);
  const search = page.getByRole('button', { name: 'Search orders', exact: true });
  for (const control of [page.getByRole('button', { name: 'Settlements', exact: true }), search, openInvoice]) {
    await expect(control).toBeInViewport({ ratio: 1 });
    const bounds = await control.boundingBox();
    expect(bounds!.width).toBeGreaterThanOrEqual(44);
    expect(bounds!.height).toBeGreaterThanOrEqual(44);
  }
  await search.tap();
  await expect(page.getByRole('searchbox', { name: 'Search orders' })).toBeVisible();
  await search.tap();
  await openInvoice.tap();
  const invoice = page.getByRole('dialog', { name: NEW_INVOICE });
  const name = invoice.getByRole('textbox', { name: 'Customer name' });
  await name.fill(oldBuyer);
  await invoice.getByTestId('tea-pick-type').filter({ hasText: 'White' }).click();
  await invoice.getByRole('button', { name: /^Add .* of Old tree white/ }).click();
  await invoice.getByTestId('invoice-review').click();

  const switchTab = await context.newPage();
  await switchTab.goto('/shop');
  await openYourTable(switchTab);
  async function switchTo(shop: string, accountId: string) {
    await switchTab.getByRole('button', { name: /Switch table\. Current table:/ }).click();
    const [switched] = await Promise.all([
      switchTab.waitForResponse(response => new URL(response.url()).pathname === '/api/accounts/switch'),
      switchTab.getByRole('option', { name: shop, exact: true }).click(),
    ]);
    expect(switched.ok()).toBe(true);
    expect((await switched.json()).active_account_id).toBe(accountId);
    await expect.poll(() => page.evaluate(() => {
      const token = localStorage.getItem('teajia_token');
      if (!token) return '';
      const payload = token.split('.')[1].replaceAll('-', '+').replaceAll('_', '/');
      return JSON.parse(atob(payload)).active_account_id;
    })).toBe(accountId);
  }

  let release!: () => void;
  const held = new Promise<void>(resolve => { release = resolve; });
  let committed: { id: string; invoice_number: string } | undefined;
  await page.route('**/api/invoices', async route => {
    if (route.request().method() !== 'POST') return route.continue();
    const response = await route.fetch();
    expect([200, 201]).toContain(response.status());
    const saved = await response.json();
    if (committed) expect(saved.id).toBe(committed.id);
    else committed = saved;
    await held;
    await route.fulfill({ response }).catch(() => {});
  });
  try {
    await invoice.getByRole('button', { name: 'Save draft', exact: true }).click();
    await expect.poll(() => committed?.id).toBeTruthy();

    await invoice.getByRole('button', { name: 'Close', exact: true }).click();
    await expect(invoice).toHaveCount(0);
    await switchTo('Sandbox Australia', AUSTRALIA);
    await openInvoice.click();
    await expect(name).toHaveValue('');
    await name.fill('Fixture Australia Draft');
    const replay = page.waitForResponse(response => new URL(response.url()).pathname === '/api/invoices' && response.request().method() === 'POST');
    release();
    expect([200, 201]).toContain((await replay).status());
    await expect(name).toHaveValue('Fixture Australia Draft');

    await invoice.getByRole('button', { name: 'Close', exact: true }).click();
    await switchTo('Sandbox Bali', BALI);
    await openInvoice.click();
    await expect(page.getByRole('dialog', { name: 'Invoice saved' }))
      .toContainText('Invoice ' + committed!.invoice_number + ' was saved');

    const saved = await call(page, initial, '/api/invoices?limit=20');
    expect(saved.status).toBe(200);
    expect(saved.body.filter((row: { customer_name: string }) => row.customer_name === oldBuyer))
      .toMatchObject([{ id: committed!.id, invoice_number: committed!.invoice_number }]);
  } finally {
    release();
    await switchTab.close();
  }
});
