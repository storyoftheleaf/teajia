import { expect, stubBrowserServices, test } from '../fixtures';
import { REVIEW_API, REVIEW_SITE, call } from './helpers';
import { dispatchFixtureStudioShipment } from './studioReceiptFixture';

for (const route of ['shipment link', 'Shipments to studio filter']) {
  test('reloading from the ' + route + ' preserves an interrupted studio confirmation', async ({ context, page }, testInfo) => {
    test.skip(!testInfo.project.name.startsWith('phone-'), 'exercise the studio arrival dialog on a phone');
    expect(new URL(REVIEW_SITE).hostname).toBe('localhost');
    expect(new URL(REVIEW_API).hostname).toBe('127.0.0.1');
    await context.route('**/*', route => [REVIEW_SITE, REVIEW_API].includes(new URL(route.request().url()).origin)
      ? route.continue() : route.abort());
    await stubBrowserServices(context);
    const { owner, tea, line, shipmentId } = await dispatchFixtureStudioShipment(page);

    const path = '/api/logistics/shipments/' + shipmentId + '/receive';
    const requests: unknown[] = [];
    await page.route('**' + path, async route => {
      if (route.request().method() !== 'POST') return route.continue();
      requests.push(route.request().postDataJSON());
      if (requests.length > 1) return route.continue();
      const original = await route.fetch();
      expect(original.status()).toBe(200);
      expect(await original.json()).toMatchObject({ committed: true, shipment: { state: 'received' } });
      await route.fulfill({
        status: 502, json: { error: 'Fixture studio arrival acknowledgement was lost' },
        headers: { 'Access-Control-Allow-Origin': REVIEW_SITE },
      });
    });
    const shipmentLink = route === 'shipment link';
    await page.goto('/admin/purchase-orders?' + (shipmentLink ? 'shipmentId=' + shipmentId : 'view=to_studio'));
    const card = page.locator('#shipment-card-' + shipmentId);
    await card.getByRole('button', { name: 'Record studio arrival' }).click();
    const dialog = page.getByRole('dialog', { name: 'Receive at studio' });
    await dialog.getByRole('spinbutton', { name: 'Received ' + tea.product_name }).fill(String(tea.quantity));
    const [interrupted] = await Promise.all([
      page.waitForResponse(response => new URL(response.url()).pathname === path && response.request().method() === 'POST'),
      dialog.getByRole('button', { name: /Confirm received/ }).click(),
    ]);
    expect(interrupted.status()).toBe(502);
    await expect(dialog.getByLabel('Counts awaiting confirmation')).toBeVisible();
    await expect(dialog.getByRole('button', { name: /Retry save/ })).toBeEnabled();
    await page.reload();
    await expect(card.getByText('In stock', { exact: true })).toBeVisible();
    await expect(dialog.getByLabel('Counts awaiting confirmation')).toBeVisible();
    const [reply] = await Promise.all([
      page.waitForResponse(response => new URL(response.url()).pathname === path && response.request().method() === 'POST'),
      dialog.getByRole('button', { name: /Retry save/ }).click(),
    ]);
    expect(reply.status()).toBe(200);
    expect(await reply.json()).toMatchObject({ committed: true, shipment: { state: 'received' } });
    expect(requests).toHaveLength(2);
    expect(requests[1]).toEqual(requests[0]);
    await expect(dialog).toBeHidden();
    await expect(card.getByRole('button', { name: /(?:Record|Retry) studio arrival/ })).toHaveCount(0);
    if (!shipmentLink) await expect(card).toHaveCount(0);
    const stock = await call(page, owner, '/api/stock-ledger?product_id=' + tea.product_id);
    expect(stock.status).toBe(200);
    expect(stock.body.entries.filter((entry: { inventory_receipt_line_id: string }) => entry.inventory_receipt_line_id === line))
      .toMatchObject([{ delta: tea.quantity }]);
  });
}
