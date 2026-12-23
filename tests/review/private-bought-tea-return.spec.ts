import { expect, test } from '../fixtures';
import { BALI, REVIEW_API, REVIEW_SITE, call, login, signIn } from './helpers';

test.use({ launchOptions: { args: ['--mute-audio'] }, serviceWorkers: 'block' });
test('a private purchased tea opens from its receipt and responds to withdrawn access', async ({ page, context }, info) => {
  test.skip(!info.project.name.startsWith('phone-'), 'exercise both phone widths');
  expect(new URL(REVIEW_SITE).hostname).toBe('localhost');
  expect(new URL(REVIEW_API).hostname).toBe('127.0.0.1');
  await context.route('**/*', route => [REVIEW_SITE, REVIEW_API].includes(new URL(route.request().url()).origin)
    ? route.continue() : route.abort());

  const width = info.project.name.replace('phone-', '');
  const id = 'rv-paid-chest-' + width;
  const number = 'RV-CHEST-' + width;
  const tea = 'Fixture paid chest tea ' + width;
  const product = 'rv-private-tea-' + width;
  const productPath = '/api/s/bali/products/' + product;
  const receipt = '/account/orders/' + id;
  const owner = { ...await login(page, 'owner'), account: BALI };
  const buyer = await signIn(page, 'sol');
  const kept = await call(page, buyer, '/api/public/people/rv-invoice-seller/pay-access/keep', {
    method: 'POST', data: { token: width.repeat(10) + 'cc' },
  });
  expect(kept.status).toBe(200);
  expect((await call(page, null, productPath)).status).toBe(404);
  const boughtPath = '/api/me/bought-teas';
  const watched = (data: { teas: Array<{ product_id: string }> }) => data.teas.find(item => item.product_id === product);
  expect(watched((await call(page, buyer, boughtPath)).body)).toMatchObject({
    invoice_numbers: [number], quantity: 50.125,
  });

  await page.goto(receipt, { waitUntil: 'domcontentloaded' });
  const viewTea = page.getByRole('button', { name: 'View ' + tea, exact: true });
  await expect(viewTea).toBeVisible({ timeout: 25_000 });
  await expect(page.getByRole('link', { name: 'Buy again', exact: true })).toHaveCount(0);
  await viewTea.tap();
  await expect(page).toHaveURL(new RegExp('/shop/product/' + product + '\\?store=bali$'));
  const privateTea = page.getByRole('heading', { name: tea, exact: true });
  await expect(privateTea).toBeVisible();
  await expect(page.getByRole('button', { name: 'Add to order' })).toHaveCount(0);
  await expect(page.locator('.commerce-dock[data-page-order]')).toHaveCount(0);
  await page.reload({ waitUntil: 'domcontentloaded' });
  const returnControl = page.getByRole('button', { name: 'Back to receipt', exact: true });
  await expect(returnControl).toBeVisible();
  await returnControl.tap();
  await expect(page).toHaveURL(REVIEW_SITE + receipt);
  await expect(page.getByRole('heading', { name: 'Order ' + number })).toBeVisible();
  await viewTea.tap();

  // Older code reached the fallback on a failed public request but skipped it
  // on a genuine 404. This probe also verifies that transient catalogue errors
  // don't preserve a revoked private receipt.
  await page.route('**' + productPath, route => route.fulfill({
    status: 503, json: { error: 'Fixture public catalog unavailable' },
    headers: { 'Access-Control-Allow-Origin': REVIEW_SITE },
  }));
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(privateTea).toBeVisible();
  await expect(page.getByText(new RegExp('You bought 50\\.125g.*' + number))).toBeVisible();

  const minted = await call(page, owner, '/api/admin/mcp-tokens', {
    method: 'POST', data: { label: 'Fixture private bought tea release', scopes: ['sales:write'] },
  });
  expect(minted.status).toBe(201);
  const release = async (idempotency?: string) => {
    const result = await page.request.post(REVIEW_API + '/mcp', {
      headers: { Authorization: 'Bearer ' + minted.body.token, Accept: 'application/json, text/event-stream' },
      data: { jsonrpc: '2.0', id: idempotency ? 2 : 1, method: 'tools/call', params: {
        name: 'release_invoice_keep', arguments: { invoice_id: id, ...(idempotency ? { confirm: idempotency } : {}) },
      } },
    });
    expect(result.status()).toBe(200);
    const raw = (await result.text()).trim();
    const envelope = JSON.parse(raw.startsWith('data:') ? raw.split('\n').find(line => line.startsWith('data:'))!.slice(5) : raw);
    return JSON.parse(envelope.result.content[0].text);
  };
  const preview = await release();
  expect(preview.preview.invoice.id).toBe(id);
  expect(await release(preview.confirmation_token)).toMatchObject({ committed: true });
  expect((await call(page, buyer, '/api/me/orders/' + id)).status).toBe(404);
  expect(watched((await call(page, buyer, boughtPath)).body)).toBeUndefined();
  const [refreshed] = await Promise.all([
    page.waitForResponse(response => new URL(response.url()).pathname === boughtPath),
    page.evaluate(() => {
      if (document.visibilityState !== 'visible') throw new Error('A foreground phone is required');
      window.dispatchEvent(new Event('visibilitychange'));
    }),
  ]);
  expect(refreshed.headers()['cache-control']).toContain('no-store');
  await expect(privateTea).toHaveCount(0);
  await expect(page.getByText(new RegExp('You bought .*' + number))).toHaveCount(0);

  const independentlyLinked = await login(page, 'guestbuyer');
  expect(watched((await call(page, independentlyLinked, boughtPath)).body)).toMatchObject({
    invoice_numbers: expect.arrayContaining(['RV-LINKED-' + width]),
  });
});
