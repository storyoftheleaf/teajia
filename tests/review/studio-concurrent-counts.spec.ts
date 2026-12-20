import { expect, stubBrowserServices, test } from '../fixtures';
import { REVIEW_API, REVIEW_SITE, call } from './helpers';
import { dispatchFixtureStudioShipment } from './studioReceiptFixture';

test('a competing studio count lets the earlier counter verify the remaining amount', async ({ page, context }, testInfo) => {
  test.skip(!testInfo.project.name.startsWith('phone-'), 'exercise the studio count on a phone');
  expect(new URL(REVIEW_SITE).hostname).toBe('localhost');
  expect(new URL(REVIEW_API).hostname).toBe('127.0.0.1');
  await context.route('**/*', route => [REVIEW_SITE, REVIEW_API].includes(new URL(route.request().url()).origin)
    ? route.continue() : route.abort());
  await stubBrowserServices(context);
  const { owner, tea, line, shipmentId } = await dispatchFixtureStudioShipment(page);
  const peer = await context.newPage();
  const path = '/api/logistics/shipments/' + shipmentId + '/receive';
  const href = '/admin/purchase-orders?shipmentId=' + shipmentId;
  const receives = (response: { url(): string; request(): { method(): string } }) =>
    new URL(response.url()).pathname === path && response.request().method() === 'POST';
  await Promise.all([page.goto(href), peer.goto(href)]);
  const dialogs = await Promise.all([page, peer].map(async browser => {
    await browser.locator('#shipment-card-' + shipmentId).getByRole('button', { name: 'Record studio arrival' }).click();
    return browser.getByRole('dialog', { name: 'Receive at studio' });
  }));
  const inputs = dialogs.map(dialog => dialog.getByRole('spinbutton', { name: 'Received ' + tea.product_name }));
  const confirms = dialogs.map(dialog => dialog.getByRole('button', { name: /Confirm received/ }));
  await inputs[0].fill(String(tea.quantity));
  await inputs[1].fill('40.125');
  let release!: () => void;
  const waiting = new Promise<void>(resolve => { release = resolve; });
  let firstKey: string | undefined;
  await page.route('**' + path, async route => {
    if (route.request().method() === 'POST' && !firstKey) {
      firstKey = route.request().postDataJSON().idempotency_key;
      await waiting;
    }
    await route.continue();
  });
  const stale = page.waitForResponse(receives);
  try {
    await confirms[0].click();
    await expect.poll(() => firstKey).toBeTruthy();
    const [confirmed] = await Promise.all([peer.waitForResponse(receives), confirms[1].click()]);
    expect(confirmed.status()).toBe(200);
    expect(await confirmed.json()).toMatchObject({ committed: true, shipment: { state: 'partially_received' } });
  } finally {
    release();
  }
  expect((await stale).status()).toBe(409);
  await expect(inputs[0]).toHaveAttribute('max', '35');
  await expect(inputs[0]).toHaveValue('');
  await expect(dialogs[0].getByRole('button', { name: /Retry save/ })).toHaveCount(0);
  await expect(confirms[0]).toBeDisabled();
  await expect(dialogs[0].getByRole('alert')).toContainText('outstanding shipment quantities');

  await inputs[0].fill('35');
  const [corrected] = await Promise.all([page.waitForResponse(receives), confirms[0].click()]);
  expect(corrected.status()).toBe(200);
  expect(corrected.request().postDataJSON().idempotency_key).not.toBe(firstKey);
  expect(await corrected.json()).toMatchObject({ committed: true, shipment: { state: 'received' } });
  await expect(dialogs[0]).toBeHidden();
  const stock = await call(page, owner, '/api/stock-ledger?product_id=' + tea.product_id);
  expect(stock.status).toBe(200);
  const movements = stock.body.entries.filter((entry: { inventory_receipt_line_id: string }) => entry.inventory_receipt_line_id === line);
  expect(movements.map((entry: { delta: number }) => entry.delta).sort((a: number, b: number) => a - b)).toEqual([35, 40.125]);
});
