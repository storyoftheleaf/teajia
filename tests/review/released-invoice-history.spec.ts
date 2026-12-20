import { expect, stubBrowserServices, test } from '../fixtures';
import { BALI, REVIEW_API, REVIEW_SITE, call, login, signIn } from './helpers';

test('the buyer phone removes a released invoice after revalidation and keeps the independently linked order', async ({ page, context }, testInfo) => {
  test.skip(!testInfo.project.name.startsWith('phone-'), 'exercise a returning buyer on a phone');
  expect(new URL(REVIEW_SITE).hostname).toBe('localhost');
  expect(new URL(REVIEW_API).hostname).toBe('127.0.0.1');
  await context.route('**/*', route => [REVIEW_SITE, REVIEW_API].includes(new URL(route.request().url()).origin)
    ? route.continue() : route.abort());
  await stubBrowserServices(context);
  const width = testInfo.project.name.replace('phone-', '');
  const id = 'rv-released-invoice-' + width;
  const number = 'RV-RELEASE-' + width;
  const otherNumber = 'RV-LINKED-' + width;
  const share = width.repeat(10) + 'bb';
  const buyer = await signIn(page, 'guestbuyer');
  const owner = { ...(await login(page, 'owner')), account: BALI };
  const minted = await call(page, owner, '/api/admin/mcp-tokens', {
    method: 'POST', data: { label: 'Synthetic invoice release review', scopes: ['sales:write'] },
  });
  expect(minted.status).toBe(201);
  let rpcId = 0;
  const release = async (confirm?: string) => {
    const reply = await page.request.post(REVIEW_API + '/mcp', {
      headers: { Authorization: 'Bearer ' + minted.body.token, Accept: 'application/json, text/event-stream' },
      data: {
        jsonrpc: '2.0', id: ++rpcId, method: 'tools/call',
        params: { name: 'release_invoice_keep', arguments: { invoice_id: id, ...(confirm ? { confirm } : {}) } },
      },
    });
    expect(reply.status()).toBe(200);
    const body = (await reply.text()).trim();
    const envelope = JSON.parse(body.startsWith('data:') ? body.split('\n').find(line => line.startsWith('data:'))!.slice(5) : body);
    return JSON.parse(envelope.result.content[0].text);
  };

  await page.goto('/people/rv-invoice-seller/pay?account=bali&t=' + share);
  await expect(page.getByTestId('pay-sheet-invoice')).toContainText(number);
  const kept = await call(page, buyer, '/api/public/people/rv-invoice-seller/pay-access/keep', {
    method: 'POST', data: { token: share },
  });
  expect(kept.status).toBe(200);
  await page.goto('/account/orders');
  const row = page.getByRole('button', { name: new RegExp(number) });
  await expect(page.getByRole('button', { name: new RegExp(otherNumber) })).toBeVisible();
  await row.click();
  const orderHeading = page.getByRole('heading', { name: 'Order ' + number });
  await expect(orderHeading).toBeVisible();

  const preview = await release();
  expect(preview.preview.invoice.id).toBe(id);
  expect(preview.confirmation_token).toBeTruthy();
  expect((await call(page, buyer, '/api/me/orders/' + id)).status).toBe(200);
  expect(await release(preview.confirmation_token)).toMatchObject({ committed: true });

  const [refused] = await Promise.all([
    page.waitForResponse(response => new URL(response.url()).pathname === '/api/me/orders/' + id),
    page.evaluate(() => window.dispatchEvent(new Event('visibilitychange'))),
  ]);
  expect(refused.status()).toBe(404);
  expect(refused.headers()['cache-control']).toContain('no-store');
  await expect(page.getByText('Order not found', { exact: true })).toBeVisible();
  await expect.soft(orderHeading).toHaveCount(0);
  await expect.soft(page.getByText('Mountain red, test', { exact: true })).toHaveCount(0);

  const detailPath = '/api/me/orders/' + id;
  await page.route('**' + detailPath, route => route.fulfill({
    status: 503, json: { error: 'Synthetic temporary outage' },
    headers: { 'Access-Control-Allow-Origin': REVIEW_SITE },
  }));
  const [outage] = await Promise.all([
    page.waitForResponse(response => new URL(response.url()).pathname === detailPath),
    page.evaluate(() => window.dispatchEvent(new Event('visibilitychange'))),
  ]);
  expect(outage.status()).toBe(503);
  await expect(page.getByText('Order not found', { exact: true })).toBeVisible();
  await expect(orderHeading).toHaveCount(0);
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await expect(page.getByRole('button', { name: new RegExp(otherNumber) })).toBeVisible();
  await expect(row).toHaveCount(0);
});
