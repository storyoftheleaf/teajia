import { expect, stubBrowserServices, test } from './fixtures';

const token = 'fixture-paypal-expiring-hold';
const start = new Date('2026-12-08T04:30:00Z');
const deadline = new Date(start.getTime() + 90_000);
const providerOrder = 'LOCALFIXTUREORDER';

for (const sandbox of [false, true]) {
  for (const width of [320, 390]) {
    test('an expired hold closes ' + (sandbox ? 'the PayPal test' : 'the PayPal') + ' checkout at ' + width + ' px', async ({ page, context, baseURL }) => {
      test.skip(!baseURL || new URL(baseURL).hostname !== 'localhost', 'requires the loopback frontend');
      await stubBrowserServices(context);
      await page.setViewportSize({ width, height: width === 320 ? 640 : 844 });
      let captures = 0;
      let checkouts = 0;
      const selected = (sandbox ? 'paypal-sandbox' : 'paypal');
      const orderPath = '/api/orders/' + token + '/' + selected;
      await context.route('**/*', route => {
        const url = new URL(route.request().url());
        if (url.origin !== new URL(baseURL!).origin) return route.abort();
        if (url.pathname === '/api/inquiries/' + token) return route.fulfill({
          json: {
            ref_number: 'FIXTURE-PROVIDER-HOLD', order: { invoice_id: 'held', invoice_number: 'HELD-1', status: 'Pending' },
            items_json: '[]', total_estimate_usd: 20, created_at: start.toISOString(),
            payment: {
              total_usd: 20, paid_usd: 0, outstanding_usd: 20, has_methods: false, pay_url: null,
              payment_deadline: deadline.toISOString(),
            },
            journey: { stage: 'awaiting_payment', label: 'Awaiting payment', detail: null, at: null },
          },
        });
        if (url.pathname === orderPath && route.request().method() === 'GET') {
          return route.fulfill({ json: { enabled: true, outstanding_usd: 20 } });
        }
        if (url.pathname === orderPath + '/capture') {
          expect(route.request().postDataJSON()).toEqual({ invoice_id: 'held', order_id: providerOrder });
          captures++;
          return route.fulfill({ json: { state: 'pending' } });
        }
        if (url.pathname === orderPath && route.request().method() === 'POST') checkouts++;
        if (url.pathname.startsWith('/api/')) return route.fulfill({ status: 404, json: { error: 'Fixture only' } });
        return route.continue();
      });
      await page.clock.install({ time: start });
      await page.goto('/order/' + token);
      const pay = page.getByRole('button', { name: sandbox ? 'Pay with PayPal · test' : 'Pay with PayPal', exact: true });
      await expect(pay).toBeVisible();
      await page.clock.pauseAt(new Date(start.getTime() + 30_000));
      const remaining = deadline.getTime() - await page.evaluate(() => Date.now());
      await page.clock.runFor(remaining - 1);
      await expect(pay).toBeVisible();
      await page.clock.runFor(1);
      await expect.soft(pay).toHaveCount(0);
      expect(checkouts).toBe(0);

      await page.clock.resume();
      const returnKey = sandbox ? 'paypal_sandbox_return' : 'paypal_live_return';
      await page.goto('/order/' + token + '?' + returnKey + '=1&token=' + providerOrder);
      const verify = page.getByRole('button', { name: sandbox ? 'Check test payment' : 'Check payment', exact: true });
      await expect(verify).toBeVisible();
      await expect(page.getByText(/PayPal is still processing/)).toBeVisible();
      await expect(page.getByText('Awaiting payment', { exact: true })).toBeVisible();
      await expect(pay).toHaveCount(0);
      expect(captures).toBe(1);
      expect(checkouts).toBe(0);
    });
  }
}
