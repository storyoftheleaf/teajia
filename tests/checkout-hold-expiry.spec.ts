import { expect, stubBrowserServices, test } from './fixtures';

const tracking = 'fixture-order-expiring-hold';
const start = new Date('2026-12-08T04:30:00Z');
const deadline = new Date(start.getTime() + 90_000);

for (const width of [320, 390]) {
  test('a pay link expires on the open order page at ' + width + ' px', async ({ page, context, baseURL }) => {
    test.skip(!baseURL || new URL(baseURL).hostname !== 'localhost', 'requires the loopback frontend');
    await page.setViewportSize({ width, height: width === 320 ? 640 : 844 });
    await context.route('**/*', async route => {
      const url = new URL(route.request().url());
      if (url.origin !== new URL(baseURL!).origin) return route.abort();
      if (url.pathname === '/api/inquiries/' + tracking) return route.fulfill({
        json: {
          ref_number: 'FIXTURE-HOLD-1', order: { invoice_id: 'held', invoice_number: 'HELD-1', status: 'Pending' },
          items_json: '[]', total_estimate_usd: 20, created_at: start.toISOString(),
          invoice_items: [{ id: 'fixture-tea', name: 'Fixture held tea', quantity: 50, quantity_unit: 'g', line_total_usd: 20 }],
          payment: {
            total_usd: 20, paid_usd: 0, outstanding_usd: 20, has_methods: true, claims_pending: 0,
            pay_url: '/people/fixture-seller/pay?ref=HELD-1', payment_deadline: deadline.toISOString(),
          },
          journey: { stage: 'awaiting_payment', label: 'Awaiting payment', detail: null, at: null },
        },
      });
      if (url.pathname.startsWith('/api/')) return route.fulfill({ status: 404, json: { error: 'Fixture only' } });
      return route.continue();
    });
    await stubBrowserServices(context);
    await page.clock.install({ time: start });
    await page.goto('/order/' + tracking);
    const pay = page.getByTestId('order-pay-link');
    const report = page.getByTestId('order-payment-claim-open');
    await expect(pay).toBeVisible();
    await expect(report).toBeVisible();
    await page.clock.pauseAt(new Date(start.getTime() + 30_000));
    await page.clock.runFor(59_999);
    await expect(pay).toBeVisible();
    await page.clock.runFor(1);
    await expect(pay).toHaveCount(0);
    // A buyer who already transferred can still submit a claim for review.
    await expect(report).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Order FIXTURE-HOLD-1' })).toBeVisible();
  });
}
