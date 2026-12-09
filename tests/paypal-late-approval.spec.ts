import { expect, stubBrowserServices, test } from './fixtures';

const tracking = 'fixture-paypal-invoice-switch';
const invoices = [
  { invoice_id: 'first', invoice_number: 'FIXTURE-001', status: 'Pending' },
  { invoice_id: 'second', invoice_number: 'FIXTURE-002', status: 'Pending' },
];

for (const { width, sandbox } of [{ width: 320, sandbox: false }, { width: 390, sandbox: true }]) {
  test('a delayed PayPal approval cannot leave the selected invoice at ' + width + ' px', async ({ page, context, baseURL }) => {
    test.skip(!baseURL || new URL(baseURL).hostname !== 'localhost', 'requires the loopback frontend');
    await stubBrowserServices(context);
    await page.setViewportSize({ width, height: width === 320 ? 640 : 844 });
    const checkout = '/api/orders/' + tracking + '/' + (sandbox ? 'paypal-sandbox' : 'paypal');
    const host = sandbox ? 'www.sandbox.paypal.com' : 'www.paypal.com';
    const attemptedNavigations: string[] = [];
    let resolveApproval!: () => void;
    const delayed = new Promise<void>(resolve => { resolveApproval = resolve; });
    const starts: string[] = [];
    await context.route('**/*', async route => {
      const url = new URL(route.request().url());
      if (url.origin !== new URL(baseURL!).origin) {
        if (url.hostname === host) attemptedNavigations.push(url.pathname);
        return route.abort();
      }
      if (url.pathname === '/api/inquiries/' + tracking) {
        const order = invoices[url.searchParams.get('invoice') === 'second' ? 1 : 0];
        return route.fulfill({ json: {
          ref_number: 'FIXTURE-PAYPAL-SWITCH', invoice_id: order.invoice_id, invoice_number: order.invoice_number,
          invoices, order, items_json: '[]', total_estimate_usd: 20, created_at: '2026-12-08T04:30:00Z',
          invoice_items: [{ id: order.invoice_id, name: order.invoice_id === 'first' ? 'First fixture tea' : 'Second fixture tea',
            quantity: 25, quantity_unit: 'g', line_total_usd: 20 }],
          payment: { total_usd: 20, paid_usd: 0, outstanding_usd: 20, has_methods: false, pay_url: null },
          journey: { stage: 'awaiting_payment', label: 'Awaiting payment', detail: null, at: null },
        } });
      }
      if (url.pathname === checkout) {
        if (route.request().method() === 'GET') return route.fulfill({ json: { enabled: true, outstanding_usd: 20 } });
        starts.push(route.request().postDataJSON().invoice_id);
        await delayed;
        return route.fulfill({ json: { order_id: 'LOCALTEST00001', approval_url: 'https://' + host + '/checkoutnow?token=LOCALTEST00001' } });
      }
      if (url.pathname.startsWith('/api/')) return route.fulfill({ status: 404, json: { error: 'Fixture only' } });
      return route.continue();
    });

    await page.goto('/order/' + tracking + '?invoice=first');
    const pay = page.getByRole('button', { name: sandbox ? 'Pay with PayPal · test' : 'Pay with PayPal', exact: true });
    const approval = page.waitForResponse(response => new URL(response.url()).pathname === checkout && response.request().method() === 'POST');
    try {
      await pay.click();
      await expect.poll(() => starts).toEqual(['first']);
      await page.getByRole('link', { name: /FIXTURE-002/ }).click();
      await expect(page).toHaveURL(/invoice=second$/);
      await expect(page.getByText('Second fixture tea', { exact: true })).toBeVisible();
    } finally {
      resolveApproval();
    }
    expect((await approval).ok()).toBe(true);
    await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
    expect(attemptedNavigations).toEqual([]);
    await expect(page).toHaveURL(/invoice=second$/);
    await expect(pay).toBeVisible();
  });
}
