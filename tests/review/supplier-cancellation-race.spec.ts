import type { Response } from '@playwright/test';
import { expect, stubBrowserServices, test } from '../fixtures';
import { BALI, REVIEW_API, REVIEW_SITE, call, signIn } from './helpers';

for (const { title, received, finalState, reason } of [
  { title: 'was fully cancelled', received: 0, finalState: 'cancelled', reason: /purchase was cancelled/i },
  { title: 'closed after a partial count', received: 40.125, finalState: 'received', reason: /purchase was already received/i },
]) {
  test('a delayed Place order cannot reopen a purchase whose receipt ' + title, async ({ page, context }, testInfo) => {
    test.skip(!testInfo.project.name.startsWith('phone-'), 'exercise purchase and receipt controls on a phone');
    expect(new URL(REVIEW_SITE).hostname).toBe('localhost');
    expect(new URL(REVIEW_API).hostname).toBe('127.0.0.1');
    await context.route('**/*', route => [REVIEW_SITE, REVIEW_API].includes(new URL(route.request().url()).origin)
      ? route.continue() : route.abort());
    await stubBrowserServices(context);

    const owner = await signIn(page, 'owner', { account: BALI });
    const vendor = 'Fixture cancelled delivery ' + crypto.randomUUID().slice(0, 6);
    const created = await call(page, owner, '/api/purchase-orders', {
      method: 'POST',
      data: {
        vendor_name: vendor, status: 'pending',
        items_json: JSON.stringify([{ product_id: 'ft-tea-white', product_name: 'Old tree white, test', quantity: 105.75, unit: 'g' }]),
      },
    });
    expect(created.status).toBe(201);
    const purchaseId = created.body.id as string;
    const path = '/api/purchase-orders/' + purchaseId;
    const view = '/admin/purchase-orders?purchaseId=' + purchaseId;
    const readPurchase = async () => {
      const orders = await call(page, owner, '/api/purchase-orders');
      expect(orders.status).toBe(200);
      return orders.body.find((row: { id: string }) => row.id === purchaseId);
    };

    const other = await context.newPage();
    await Promise.all([page.goto(view), other.goto(view)]);
    let release!: () => void;
    const held = new Promise<void>(resolve => { release = resolve; });
    let waiting = false;
    await page.route('**' + path, async route => {
      if (route.request().method() !== 'PUT') return route.continue();
      waiting = true;
      await held;
      await route.continue();
    });
    const updatesPurchase = (response: Response) =>
      new URL(response.url()).pathname === path && response.request().method() === 'PUT';
    const late = page.waitForResponse(updatesPurchase, { timeout: 25000 });
    try {
      await page.getByRole('button', { name: 'Place order', exact: true }).click();
      await expect.poll(() => waiting).toBe(true);
      const [placed] = await Promise.all([
        other.waitForResponse(updatesPurchase),
        other.getByRole('button', { name: 'Place order', exact: true }).click(),
      ]);
      expect(placed.ok()).toBe(true);
      const receiptId = (await readPurchase()).receipt_id as string;
      expect(receiptId).toBeTruthy();
      await other.goto('/admin/stock?incoming=1&receipt=' + receiptId);
      await expect(other.getByRole('heading', { name: 'Receipt details' })).toBeVisible();
      if (received) {
        await other.getByLabel('Quantity received for Old tree white, test').fill(String(received));
        const [counted] = await Promise.all([
          other.waitForResponse(response => new URL(response.url()).pathname.endsWith('/receive')),
          other.getByRole('button', { name: 'Receive', exact: true }).click(),
        ]);
        expect(counted.ok()).toBe(true);
      }
      await other.getByText('Stock and corrections', { exact: true }).click();
      const [cancelled] = await Promise.all([
        other.waitForResponse(response => new URL(response.url()).pathname.endsWith('/cancel-remaining')),
        other.getByRole('button', { name: 'Cancel remaining', exact: true }).click(),
      ]);
      expect(cancelled.ok()).toBe(true);
      expect(await readPurchase()).toMatchObject({ status: finalState, receipt_id: receiptId });
    } finally {
      release();
    }

    expect((await late).status()).toBe(409);
    await expect.poll(async () => (await readPurchase()).status).toBe(finalState);
    await expect(page.getByRole('alert').filter({ hasText: reason })).toBeVisible();
    const saved = await readPurchase();
    const ledger = await call(page, owner, '/api/stock-ledger?product_id=ft-tea-white');
    expect(ledger.status).toBe(200);
    const item = JSON.parse(saved.items_json)[0];
    const movements = ledger.body.entries.filter((row: { inventory_receipt_line_id: string }) => row.inventory_receipt_line_id === item.receipt_line_id);
    expect(movements).toMatchObject(received ? [{ delta: received }] : []);
  });
}
