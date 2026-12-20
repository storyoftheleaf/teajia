import { expect, test } from './fixtures';

test('a guest repeats the same transfer report after a lost reply and reload', async ({ page }) => {
  const tracking = 'fixture-transfer-tracking';
  const invoice = { invoice_id: 'fixture-invoice', invoice_number: 'TJ-123', status: 'Confirmed' };
  let pending = 0;
  const requests: Array<{ request_id?: string }> = [];

  await page.route('**/api/**', route => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/inquiries/' + tracking) return route.fulfill({ json: {
      ...invoice, ref_number: invoice.invoice_number, invoices: [invoice], order: invoice, created_at: '2026-11-19T00:00:00Z',
      currency: 'USD', items_json: '[]', total_estimate_usd: 10,
      invoice_items: [{ id: 'line', name: 'Test tea', quantity: 50, quantity_unit: 'g', unit_price_usd: 0.2, line_total_usd: 10 }],
      payment: { total_usd: 10, paid_usd: 0, outstanding_usd: 10, has_methods: true, pay_url: '/pay/tea?amount=10', claims_pending: pending },
      journey: { stage: 'awaiting_payment', label: 'Awaiting payment', detail: null, at: null },
    } });
    if (path === '/api/orders/' + tracking + '/payment-claim') {
      requests.push(route.request().postDataJSON());
      pending = 1;
      if (requests.length === 1) return route.fulfill({ status: 502, json: { error: 'Fixture lost the first reply' } });
      return route.fulfill({ json: { claim_id: 'fixture-claim', claims_pending: pending } });
    }
    return route.fulfill({ json: [] });
  });

  const form = page.getByTestId('order-payment-claim-form');
  const report = async () => {
    await page.getByTestId('order-payment-claim-open').click();
    await form.getByTestId('order-payment-claim-amount').fill('4.00');
    await form.getByTestId('order-payment-claim-reference').fill('Synthetic transfer');
    await form.getByTestId('order-payment-claim-send').click();
  };

  await page.goto('/order/' + tracking, { waitUntil: 'domcontentloaded' });
  await report();
  await expect(form.getByRole('alert')).toHaveText('Fixture lost the first reply');
  await page.reload({ waitUntil: 'domcontentloaded' });
  await report();
  await expect(form).toHaveCount(0);
  expect(requests).toHaveLength(2);
  expect(requests[0].request_id).toMatch(/^[a-f\d-]{36}$/);
  expect(requests[1]).toEqual(requests[0]);
});
