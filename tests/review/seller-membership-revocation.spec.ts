import { expect, stubBrowserServices, test, type BrowserContext } from '../fixtures';
import { BALI, REVIEW_API, REVIEW_SITE, call, login, type Session } from './helpers';

const AUSTRALIA = 'acc_teajia_australia';
const ORDERS = '/admin/activity?tab=orders';

async function openSession(context: BrowserContext, session: Session) {
  await context.route('**/*', route => [REVIEW_SITE, REVIEW_API].includes(new URL(route.request().url()).origin)
    ? route.continue()
    : route.abort());
  await stubBrowserServices(context);
  await context.addInitScript(token => {
    if (sessionStorage.getItem('seller-session-initialized')) return;
    localStorage.setItem('teajia_token', token);
    sessionStorage.setItem('seller-session-initialized', 'yes');
  }, session.token);
}

test('a staff browser drops Orders after the owner removes its table access', async ({ page, context, browser }, testInfo) => {
  test.skip(!testInfo.project.name.startsWith('phone-'), 'this fixture has one staff per phone width');
  expect(new URL(REVIEW_SITE).hostname).toBe('localhost');
  expect(new URL(REVIEW_API).hostname).toBe('127.0.0.1');

  const width = testInfo.project.name.slice('phone-'.length);
  const staff = await login(page, 'storestaff' + width);
  expect(staff.account).toBe(BALI);
  await openSession(context, staff);
  const initialInvoices = page.waitForResponse(response =>
    new URL(response.url()).pathname === '/api/invoices' && response.status() === 200);
  await page.goto(ORDERS);
  expect((await initialInvoices).ok()).toBe(true);

  const owner = await login(page, 'owner');
  const switchResult = await call(page, owner, '/api/accounts/switch', {
    method: 'POST', data: { account_id: BALI },
  });
  expect(switchResult.status).toBe(200);
  const ownerContext = await browser.newContext({
    baseURL: REVIEW_SITE, viewport: page.viewportSize(), isMobile: true, hasTouch: true,
  });
  try {
    await openSession(ownerContext, { token: switchResult.body.token, account: BALI });
    const ownerPage = await ownerContext.newPage();
    await ownerPage.goto('/admin/access');
    const member = 'Fixture shop staff ' + width;
    await ownerPage.getByRole('button', { name: new RegExp(member) }).click();
    const editing = ownerPage.getByRole('dialog', { name: 'Edit access for ' + member });
    await editing.getByRole('button', { name: 'Remove from this account', exact: true }).click();
    await editing.getByRole('button', { name: 'Keep', exact: true }).click();
    await expect(ownerPage.getByRole('button', { name: new RegExp(member) })).toBeVisible();
    expect((await call(page, staff, '/api/invoices')).status).toBe(200);

    await editing.getByRole('button', { name: 'Remove from this account', exact: true }).click();
    const removed = ownerPage.waitForResponse(response => response.request().method() === 'DELETE' &&
      new URL(response.url()).pathname === '/api/accounts/' + BALI + '/members/rv-store-staff-' + width);
    await editing.getByRole('button', { name: 'Remove', exact: true }).click();
    expect((await removed).ok()).toBe(true);
    await expect(ownerPage.getByRole('button', { name: new RegExp(member) })).toHaveCount(0);
  } finally {
    await ownerContext.close();
  }

  let release!: () => void;
  const held = new Promise<void>(resolve => { release = resolve; });
  await page.route('**/api/auth/refresh', async route => {
    const renewed = await route.fetch();
    await held;
    await route.fulfill({ response: renewed });
  });
  const denied = page.waitForResponse(async response => {
    if (!new URL(response.url()).pathname.startsWith('/api/') || response.status() !== 403) return false;
    return (await response.json()).code === 'account_access_denied';
  });
  try {
    await page.reload();
    expect((await (await denied).json()).code).toBe('account_access_denied');
    await expect(page.getByText('Access restricted', { exact: true })).toBeVisible({ timeout: 6000 });
    expect(await page.evaluate(() => localStorage.getItem('teajia_token'))).toBe(staff.token);
  } finally {
    release();
  }
  await expect.poll(() => page.evaluate(() => localStorage.getItem('teajia_token'))).not.toBe(staff.token);
  const currentToken = await page.evaluate(() => localStorage.getItem('teajia_token'));
  expect(currentToken).toBeTruthy();
  const claims = JSON.parse(Buffer.from(currentToken!.split('.')[1], 'base64url').toString('utf8'));
  expect(claims).toMatchObject({
    active_account_id: AUSTRALIA,
    memberships: [{ account_id: AUSTRALIA, bundles: ['stock'] }],
  });
  expect((await call(page, { token: currentToken!, account: '' }, '/api/accounts/' + AUSTRALIA)).status).toBe(200);
});

test('a staff browser drops Sell and keeps Stock after an owner changes the same shop membership', async ({ page, context, browser }, testInfo) => {
  test.skip(!testInfo.project.name.startsWith('phone-'), 'this fixture has one staff per phone width');
  expect(new URL(REVIEW_SITE).hostname).toBe('localhost');
  expect(new URL(REVIEW_API).hostname).toBe('127.0.0.1');

  const width = testInfo.project.name.slice('phone-'.length);
  const staff = await login(page, 'stockstaff' + width);
  expect(staff.account).toBe(BALI);
  await openSession(context, staff);
  const initial = page.waitForResponse(response => new URL(response.url()).pathname === '/api/invoices' && response.ok());
  await page.goto(ORDERS);
  await initial;
  const secondTab = await context.newPage();
  const otherInitial = secondTab.waitForResponse(response => new URL(response.url()).pathname === '/api/invoices' && response.ok());
  await secondTab.goto(ORDERS);
  await otherInitial;
  // This tab can hear the browser's shared session update while requests are offline.
  await secondTab.route('**/api/**', route => route.abort());

  const owner = await login(page, 'owner');
  const switched = await call(page, owner, '/api/accounts/switch', { method: 'POST', data: { account_id: BALI } });
  expect(switched.status).toBe(200);
  const ownerContext = await browser.newContext({
    baseURL: REVIEW_SITE, viewport: page.viewportSize(), isMobile: true, hasTouch: true,
  });
  try {
    await openSession(ownerContext, { token: switched.body.token, account: BALI });
    const ownerPage = await ownerContext.newPage();
    await ownerPage.goto('/admin/access');
    const member = 'Fixture stock staff ' + width;
    await ownerPage.getByRole('button', { name: new RegExp(member) }).click();
    const editing = ownerPage.getByRole('dialog', { name: 'Edit access for ' + member });
    const sell = editing.getByRole('button', { name: /^Sell Manage customers/ });
    await expect(sell).toHaveAttribute('aria-pressed', 'true');
    await sell.click();
    await expect(sell).toHaveAttribute('aria-pressed', 'false');
    const saved = ownerPage.waitForResponse(response => response.request().method() === 'PUT' &&
      new URL(response.url()).pathname.endsWith('/members/rv-stock-staff-' + width + '/bundles'));
    await editing.getByRole('button', { name: 'Save', exact: true }).click();
    const response = await saved;
    expect(response.ok()).toBe(true);
    expect(response.request().postDataJSON()).toEqual({ bundles: ['stock'] });
  } finally {
    await ownerContext.close();
  }

  const denied = page.waitForResponse(async response => {
    if (!new URL(response.url()).pathname.startsWith('/api/') || response.status() !== 403) return false;
    return (await response.json()).code === 'insufficient_bundle';
  });
  await page.reload();
  expect((await (await denied).json()).details).toMatchObject({ required_bundle: 'sell' });
  await expect(page.getByText('Access restricted', { exact: true })).toBeVisible({ timeout: 6000 });
  await expect.poll(() => page.evaluate(() => localStorage.getItem('teajia_token'))).not.toBe(staff.token);
  const currentToken = await page.evaluate(() => localStorage.getItem('teajia_token'));
  const claims = JSON.parse(Buffer.from(currentToken!.split('.')[1], 'base64url').toString('utf8'));
  expect(claims).toMatchObject({ active_account_id: BALI, memberships: [{ account_id: BALI, bundles: ['stock'] }] });
  await expect(secondTab.getByText('Access restricted', { exact: true })).toBeVisible({ timeout: 4000 });
  await secondTab.close();

  const productRead = page.waitForResponse(response => new URL(response.url()).pathname === '/api/products' && response.ok());
  await page.goto('/admin/stock');
  await productRead;
  await expect(page.getByRole('combobox', { name: 'Show teas' })).toBeVisible();
});
