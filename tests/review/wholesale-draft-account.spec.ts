import { expect, stubBrowserServices, test } from '../fixtures';
import { openYourTable } from '../helpers/navigation';
import { BALI, REVIEW_API, REVIEW_SITE, call, login } from './helpers';

const AUSTRALIA = 'acc_teajia_australia';
const createPath = '/api/wholesale/orders';
const draftPath = '/admin/network/wholesale/new';
test.use({ launchOptions: { args: ['--mute-audio'] } });

test('a draft committed before a shop switch stays in its own shop after the late reply', async ({ page, context }, testInfo) => {
  test.skip(!testInfo.project.name.startsWith('phone-'), 'exercise draft creation on a phone');
  expect(new URL(REVIEW_SITE).hostname).toBe('localhost');
  expect(new URL(REVIEW_API).hostname).toBe('127.0.0.1');
  await context.route('**/*', route => [REVIEW_SITE, REVIEW_API].includes(new URL(route.request().url()).origin)
    ? route.continue() : route.abort());
  await stubBrowserServices(context);
  const owner = await login(page, 'owner');
  const switched = await call(page, owner, '/api/accounts/switch', { method: 'POST', data: { account_id: AUSTRALIA } });
  expect(switched.status).toBe(200);
  const australia = { token: switched.body.token as string, account: AUSTRALIA };
  await context.addInitScript(token => {
    if (!localStorage.getItem('teajia_token')) localStorage.setItem('teajia_token', token);
  }, australia.token);
  const newAddress = 'Fixture Australian purchase ' + crypto.randomUUID().slice(0, 8);
  const width = testInfo.project.name.replace('phone-', '');
  const tea = 'Fixture Yuan tea ' + width + ' pending';
  await page.goto(draftPath, { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: /Add a tea/ }).click();
  const teas = page.getByRole('dialog', { name: 'Add teas' });
  await teas.getByRole('searchbox', { name: 'Search teas' }).fill(tea);
  await teas.getByRole('button', { name: new RegExp('^Add .* of ' + tea) }).click();
  await teas.getByRole('button', { name: 'Done' }).click();
  const field = page.getByRole('textbox', { name: 'Shipping address' });
  await field.fill(newAddress);

  let release!: () => void;
  const wait = new Promise<void>(resolve => { release = resolve; });
  let committedId: string | undefined;
  await page.route('**' + createPath, async route => {
    if (route.request().method() !== 'POST') return route.continue();
    const response = await route.fetch();
    expect(response.status()).toBe(201);
    committedId = (await response.json()).order_id;
    await wait;
    await route.fulfill({ response }).catch(() => undefined);
  });
  const other = await context.newPage();
  try {
    await page.getByRole('button', { name: 'Save draft', exact: true }).click();
    await expect.poll(() => committedId).toBeTruthy();
    await other.goto('/shop', { waitUntil: 'domcontentloaded' });
    await openYourTable(other);
    await other.getByRole('button', { name: /Switch table\. Current table:/ }).click();
    const [result] = await Promise.all([
      other.waitForResponse(res => new URL(res.url()).pathname === '/api/accounts/switch'),
      other.getByRole('option', { name: 'Sandbox Bali', exact: true }).click(),
    ]);
    const newShop = await result.json();
    expect(result.status()).toBe(200);
    expect(newShop.active_account_id).toBe(BALI);
    await expect.poll(() => page.evaluate(() => {
      const token = localStorage.getItem('teajia_token');
      if (!token) return '';
      return JSON.parse(atob(token.split('.')[1].replaceAll('-', '+').replaceAll('_', '/'))).active_account_id;
    })).toBe(BALI);
    const reply = page.waitForResponse(res => res.request().method() === 'POST' && new URL(res.url()).pathname === createPath);
    release();
    expect((await reply).status()).toBe(201);

    await expect.soft(field).toHaveValue('');
    await expect.soft(page).toHaveURL(new RegExp(draftPath + '$'));
    const old = await call(page, australia, createPath + '/' + committedId);
    expect(old.status).toBe(200);
    expect(old.body.order).toMatchObject({ status: 'draft', buyer_account_id: AUSTRALIA, shipping_address: newAddress });
    const listed = await call(page, australia, createPath + '?role=buyer');
    expect(listed.body.orders.filter((order: { shipping_address: string }) => order.shipping_address === newAddress)).toHaveLength(1);
  } finally {
    release();
    await other.close();
  }
});
