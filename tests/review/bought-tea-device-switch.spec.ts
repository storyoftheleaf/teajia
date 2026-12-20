import { expect, stubBrowserServices, test } from '../fixtures';
import { openYourTable } from '../helpers/navigation';
import { BALI, REVIEW_API, REVIEW_SITE, call, login, signIn } from './helpers';

test.use({ launchOptions: { args: ['--mute-audio'] } });

test('a held purchase-to-chest reply belongs only to the buyer who sent it', async ({ page, context }, testInfo) => {
  test.skip(!testInfo.project.name.startsWith('phone-'), 'exercise an invoice on a shared phone');
  expect(new URL(REVIEW_SITE).hostname).toBe('localhost');
  expect(new URL(REVIEW_API).hostname).toBe('127.0.0.1');
  await context.route('**/*', route => [REVIEW_SITE, REVIEW_API].includes(new URL(route.request().url()).origin)
    ? route.continue() : route.abort());
  await stubBrowserServices(context);

  const width = testInfo.project.name.replace('phone-', '');
  const id = 'rv-paid-chest-' + width;
  const order = 'RV-CHEST-' + width;
  const share = width.repeat(10) + 'cc';
  const detail = '/api/me/orders/' + id;
  const keep = '/api/public/people/rv-invoice-seller/pay-access/keep';
  const first = await signIn(page, 'guestbuyer');
  const second = await login(page, 'sol');
  const owner = { ...await login(page, 'owner'), account: BALI };
  const firstClaim = await call(page, first, keep, { method: 'POST', data: { token: share } });
  expect(firstClaim.status, JSON.stringify(firstClaim.body)).toBe(200);
  const ownerMcp = await call(page, owner, '/api/admin/mcp-tokens', {
    method: 'POST', data: { label: 'Fixture paid receipt custody', scopes: ['sales:write'] },
  });
  expect(ownerMcp.status).toBe(201);
  const releaseInvoice = async (confirm?: string) => {
    const reply = await page.request.post(REVIEW_API + '/mcp', {
      headers: { Authorization: 'Bearer ' + ownerMcp.body.token, Accept: 'application/json, text/event-stream' },
      data: { jsonrpc: '2.0', id: confirm ? 2 : 1, method: 'tools/call',
        params: { name: 'release_invoice_keep', arguments: { invoice_id: id, ...(confirm ? { confirm } : {}) } } },
    });
    expect(reply.status()).toBe(200);
    const raw = (await reply.text()).trim();
    const envelope = JSON.parse(raw.startsWith('data:') ? raw.split('\n').find(line => line.startsWith('data:'))!.slice(5) : raw);
    return JSON.parse(envelope.result.content[0].text);
  };

  await page.goto('/account/orders/' + id, { waitUntil: 'domcontentloaded' });
  const heading = page.getByRole('heading', { name: 'Order ' + order });
  const action = page.getByRole('button', { name: 'Add to my Tea Chest', exact: true });
  await expect(heading).toBeVisible({ timeout: 25_000 });
  await expect(action).toBeVisible();
  let releaseKeep!: () => void;
  const holdKeep = new Promise<void>(resolve => { releaseKeep = resolve; });
  let openRead!: () => void;
  const holdRead = new Promise<void>(resolve => { openRead = resolve; });
  let oldId: string | undefined;
  let firstRequest = true;
  await page.route('**' + detail + '/keep-in-chest', async route => {
    if (!firstRequest) return route.continue();
    firstRequest = false;
    const response = await route.fetch();
    expect(response.status(), await response.text()).toBe(200);
    const { item } = await response.json();
    expect(item).toMatchObject({ grams: 50.125, source: { kind: 'bought', invoiceId: id } });
    oldId = item.id;
    await holdKeep;
    await route.fulfill({ response }).catch(() => undefined);
  });
  const settings = await context.newPage();
  try {
    await action.tap();
    await expect.poll(() => oldId).toBeTruthy();
    const preview = await releaseInvoice();
    expect(preview.preview.invoice.id).toBe(id);
    expect(await releaseInvoice(preview.confirmation_token)).toMatchObject({ committed: true });
    expect((await call(page, first, detail)).status).toBe(404);
    const secondClaim = await call(page, second, keep, { method: 'POST', data: { token: share } });
    expect(secondClaim.status, JSON.stringify(secondClaim.body)).toBe(200);
    expect((await call(page, second, detail)).body.items[0]).toMatchObject({ chest_item_id: null, can_keep: true });

    await settings.goto('/shop', { waitUntil: 'domcontentloaded' });
    await openYourTable(settings);
    await settings.getByRole('button', { name: 'Sign out', exact: true }).tap();
    const email = page.getByLabel('Email or Username');
    await expect(email).toBeVisible();
    await email.fill('sol');
    await page.getByLabel('Password', { exact: true }).fill('sol');
    await page.getByRole('button', { name: 'Sign in', exact: true }).tap();
    await expect(heading).toBeVisible();
    await expect(action).toBeEnabled();

    // A late optimistic write cannot be hidden by the next GET in this test.
    await page.route('**' + detail, async route => {
      await holdRead;
      await route.continue().catch(() => undefined);
    });
    const late = page.waitForResponse(response => new URL(response.url()).pathname === detail + '/keep-in-chest');
    releaseKeep();
    expect((await late).status()).toBe(200);
    await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
    await expect.soft(page.getByRole('link', { name: 'In your Tea Chest', exact: true })).toHaveCount(0);
    await expect(action).toBeEnabled();
    openRead();

    const [saved] = await Promise.all([
      page.waitForResponse(response => new URL(response.url()).pathname === detail + '/keep-in-chest'),
      action.tap(),
    ]);
    expect(saved.status()).toBe(200);
    const { item } = await saved.json();
    expect(item.id).not.toBe(oldId);
    expect(item.grams).toBe(50.125);
    await expect(page.getByRole('link', { name: 'In your Tea Chest', exact: true })).toBeVisible();
    expect((await call(page, second, detail)).body.items[0].chest_item_id).toBe(item.id);
  } finally {
    releaseKeep();
    openRead();
    await settings.close();
  }
});
