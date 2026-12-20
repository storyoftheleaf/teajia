import { expect, stubBrowserServices, test, type Page } from '../fixtures';
import { BALI, REVIEW_API, REVIEW_SITE, call, login } from './helpers';

const PRODUCT = 'ft-tea-white';
const SELLER = 'Fixture shop staff 320';

async function openPermissionPanel(page: Page) {
  await page.goto('/admin/stock?panel=' + PRODUCT);
  await page.getByRole('button', { name: /^Sales permissions/ }).click({ timeout: 15000 });
  await expect(page.getByRole('button', { name: 'Edit permission for ' + SELLER })).toBeVisible();
}

test('a delayed sale terms save cannot rewrite the history of a revoked grant', async ({ page, context }, testInfo) => {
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
  const created = await call(page, session, '/api/sales/grants', {
    method: 'POST', data: { product_id: PRODUCT, seller_user_id: 'rv-store-staff-320', owner_share_value: 80, price_floor: 0.4 },
  });
  expect(created.status).toBe(201);
  const grantId = created.body.id as string;
  await context.addInitScript(token => localStorage.setItem('teajia_token', token), session.token);

  const other = await context.newPage();
  await Promise.all([openPermissionPanel(page), openPermissionPanel(other)]);
  await page.getByRole('button', { name: 'Edit permission for ' + SELLER }).click();
  await page.getByRole('spinbutton', { name: 'Price floor USD' }).fill('0.45');

  let release!: () => void;
  const held = new Promise<void>(resolve => { release = resolve; });
  let waiting = false;
  const grantPath = '/api/sales/grants/' + grantId;
  await page.route('**' + grantPath, async route => {
    if (route.request().method() !== 'PUT') return route.continue();
    waiting = true;
    await held;
    await route.continue();
  });
  const lateSave = page.waitForResponse(response => new URL(response.url()).pathname === grantPath && response.request().method() === 'PUT');
  try {
    await page.getByRole('button', { name: 'Save terms', exact: true }).click();
    await expect.poll(() => waiting).toBe(true);
    const revoke = other.getByRole('button', { name: 'Revoke permission for ' + SELLER });
    other.once('dialog', dialog => void dialog.dismiss());
    await revoke.click();
    await expect(revoke).toBeVisible();
    other.once('dialog', dialog => void dialog.accept());
    const deleted = other.waitForResponse(response => new URL(response.url()).pathname === grantPath && response.request().method() === 'DELETE');
    await revoke.click();
    expect((await deleted).ok()).toBe(true);
    await expect(revoke).toHaveCount(0);
  } finally {
    release();
  }
  expect((await lateSave).status()).toBe(409);
  await expect(page.getByRole('alert').filter({ hasText: /sales permission was revoked/i })).toBeVisible();
  const history = await call(page, session, '/api/sales/grants?product_id=' + PRODUCT);
  expect(history.status).toBe(200);
  expect(history.body.find((row: { id: string }) => row.id === grantId)).toMatchObject({
    price_floor: 0.4, owner_share_value: 80, revoked_at: expect.any(String),
  });
  await other.close();
});
