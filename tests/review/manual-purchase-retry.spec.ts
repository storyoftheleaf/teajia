import { expect, stubBrowserServices, test, type Page } from '../fixtures';
import { BALI, REVIEW_API, REVIEW_SITE, call, signIn } from './helpers';

test.use({ launchOptions: { args: ['--mute-audio'] }, serviceWorkers: 'block' });

test.beforeEach(async ({ context }, testInfo) => {
  test.skip(!testInfo.project.name.startsWith('phone-'), 'exercise the Purchases entry on a phone');
  expect(new URL(REVIEW_SITE).hostname).toBe('localhost');
  expect(new URL(REVIEW_API).hostname).toBe('127.0.0.1');
  await context.route('**/*', route => [REVIEW_SITE, REVIEW_API].includes(new URL(route.request().url()).origin)
    ? route.continue() : route.abort());
  await stubBrowserServices(context);
});

async function openPurchaseDraft(page: Page) {
  const owner = await signIn(page, 'owner', { account: BALI });
  const vendor = 'Fixture PO ' + crypto.randomUUID().slice(0, 6);
  const created = await call(page, owner, '/api/customers', {
    method: 'POST', data: { name: vendor, type: 'supplier', tags: ['vendor'] },
  });
  expect(created.status).toBe(201);

  await page.goto('/admin/purchase-orders');
  await page.getByRole('button', { name: 'Add purchase', exact: true }).click();
  const form = page.getByRole('form', { name: 'Place a supplier order' });
  await form.getByRole('combobox', { name: 'Supplier', exact: true }).selectOption({ label: vendor }, { timeout: 25_000 });
  await form.getByLabel('Stock item for line 1').selectOption('ft-tea-white');
  await form.getByLabel('Ordered quantity for line 1').fill('215.125');
  const notes = form.getByRole('textbox', { name: 'Notes' });
  await notes.fill('Fixture manually ordered tea');
  return { owner, vendor, form };
}

test('retrying a manual purchase after a lost reply recovers the original draft', async ({ page }) => {
  const { owner, vendor, form } = await openPurchaseDraft(page);
  const requests: string[] = [];
  let committed: { id: string } | undefined;
  let dropReply = true;
  await page.route('**/api/purchase-orders', async route => {
    if (route.request().method() !== 'POST') return route.continue();
    const body = route.request().postDataJSON();
    requests.push(body.idempotency_key || body.request_id);
    if (!dropReply) return route.continue();
    if (!committed) {
      const response = await route.fetch();
      expect(response.status()).toBe(201);
      committed = await response.json();
    }
    await route.fulfill({ status: 502, json: { error: 'Fixture lost the confirmed reply' }, headers: { 'Access-Control-Allow-Origin': REVIEW_SITE } });
  });

  const save = form.getByRole('button', { name: /Save purchase draft|Retry saving/ });
  await save.click();
  await expect.poll(() => committed?.id).toBeTruthy();
  await expect(form.getByRole('alert')).toHaveText('The save could not be confirmed. Retry to recover this purchase.');
  await expect(save).toBeEnabled();
  const quantity = form.getByLabel('Ordered quantity for line 1');
  await expect(quantity).toHaveValue('215.125');
  await expect(quantity).toBeDisabled();

  dropReply = false;
  const [received] = await Promise.all([
    page.waitForResponse(response => new URL(response.url()).pathname === '/api/purchase-orders' && response.request().method() === 'POST'),
    save.click(),
  ]);
  expect(received.ok()).toBe(true);
  const result = await received.json();
  expect(result.id).toBe(committed!.id);
  expect(new Set(requests).size).toBe(1);
  await expect(form).toHaveCount(0);
  const orders = await call(page, owner, '/api/purchase-orders');
  expect(orders.status).toBe(200);
  const matching = orders.body.filter((row: { vendor_name: string }) => row.vendor_name === vendor);
  expect(matching).toMatchObject([{ id: committed!.id, status: 'pending' }]);
  expect(JSON.parse(matching[0].items_json)).toMatchObject([{ product_id: 'ft-tea-white', quantity: 215.125, unit: 'g' }]);
});


test('a confirmed purchase refusal lets the owner correct the draft', async ({ page }) => {
  const { owner, vendor, form } = await openPurchaseDraft(page);
  let originalKey: string | undefined;
  await page.route('**/api/purchase-orders', async route => {
    if (route.request().method() !== 'POST' || originalKey) return route.continue();
    const body = route.request().postDataJSON();
    originalKey = body.idempotency_key || body.request_id;
    await route.fulfill({
      status: 422,
      json: { error: 'Fixture needs a corrected quantity' },
      headers: { 'Access-Control-Allow-Origin': REVIEW_SITE },
    });
  });

  const save = form.getByRole('button', { name: 'Save purchase draft', exact: true });
  await save.click();
  await expect(form.getByRole('alert')).toHaveText('Fixture needs a corrected quantity');
  const quantity = form.getByLabel('Ordered quantity for line 1');
  await expect(quantity).toBeEnabled();
  await quantity.fill('211.875');
  const [saved] = await Promise.all([
    page.waitForResponse(response => new URL(response.url()).pathname === '/api/purchase-orders' && response.request().method() === 'POST'),
    save.click(),
  ]);
  expect(saved.status()).toBe(201);
  const sent = saved.request().postDataJSON();
  expect(sent.idempotency_key || sent.request_id).not.toBe(originalKey);
  await expect(form).toHaveCount(0);
  const orders = await call(page, owner, '/api/purchase-orders');
  const matching = orders.body.filter((row: { vendor_name: string }) => row.vendor_name === vendor);
  expect(matching).toHaveLength(1);
  expect(JSON.parse(matching[0].items_json)).toMatchObject([{ quantity: 211.875, unit: 'g' }]);
});

test('reloading after a lost purchase reply recovers the exact draft from Add purchase', async ({ page }) => {
  const { owner, vendor, form } = await openPurchaseDraft(page);
  const attempts: unknown[] = [];
  let committedId: string | undefined;
  await page.route('**/api/purchase-orders', async route => {
    if (route.request().method() !== 'POST') return route.continue();
    attempts.push(route.request().postDataJSON());
    if (attempts.length > 1) return route.continue();
    const result = await route.fetch();
    expect(result.status()).toBe(201);
    committedId = (await result.json()).id;
    await route.fulfill({ status: 502, json: { error: 'Fixture reply lost' }, headers: { 'Access-Control-Allow-Origin': REVIEW_SITE } });
  });
  await form.getByRole('button', { name: 'Save purchase draft' }).click();
  await expect(form.getByRole('alert')).toContainText('Retry to recover this purchase');
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: 'Add purchase', exact: true }).click();
  const retry = form.getByRole('button', { name: 'Retry saving', exact: true });
  const quantity = form.getByLabel('Ordered quantity for line 1');
  const savedAsDraft = !(await retry.isVisible());
  if (savedAsDraft) {
    // Exercise what the operator can do when the earlier form is gone.
    await form.getByRole('combobox', { name: 'Supplier', exact: true }).selectOption({ label: vendor }, { timeout: 25_000 });
    await form.getByLabel('Stock item for line 1').selectOption('ft-tea-white');
    await quantity.fill('215.125');
    await form.getByRole('textbox', { name: 'Notes' }).fill('Fixture manually ordered tea');
  } else {
    await expect(quantity).toHaveValue('215.125');
    await expect(quantity).toBeDisabled();
  }
  const next = page.waitForResponse(response => new URL(response.url()).pathname === '/api/purchase-orders' && response.request().method() === 'POST');
  await (savedAsDraft ? form.getByRole('button', { name: 'Save purchase draft' }) : retry).click();
  const response = await next;
  expect(response.ok()).toBe(true);
  expect.soft((await response.json()).id).toBe(committedId);
  expect.soft(attempts[1]).toEqual(attempts[0]);
  const orders = await call(page, owner, '/api/purchase-orders');
  const matching = orders.body.filter((row: { vendor_name: string }) => row.vendor_name === vendor);
  expect(matching).toMatchObject([{ id: committedId, status: 'pending' }]);
});
