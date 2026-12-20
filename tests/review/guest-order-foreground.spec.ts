import { expect, test } from '../fixtures';
import { createHumanOrderRef, createTrackingToken } from '../../src/lib/publicCartDomain';
import { BALI, REVIEW_API, REVIEW_SITE, call, login } from './helpers';

test.use({ launchOptions: { args: ['--mute-audio'] }, serviceWorkers: 'block' });

test('a tracking link refreshes the quoted balance and cancellation when the guest returns', async ({ page, context }, info) => {
  test.skip(!info.project.name.startsWith('phone-'), 'exercise the guest order on both phones');
  expect(new URL(REVIEW_SITE).hostname).toBe('localhost');
  expect(new URL(REVIEW_API).hostname).toBe('127.0.0.1');
  await context.route('**/*', route => [REVIEW_SITE, REVIEW_API].includes(new URL(route.request().url()).origin)
    ? route.continue() : route.abort());
  const owner = await login(page, 'owner');
  const switched = await call(page, owner, '/api/accounts/switch', { method: 'POST', data: { account_id: BALI } });
  expect(switched.status).toBe(200);
  const operator = { token: switched.body.token as string, account: BALI };
  const trackingToken = createTrackingToken();
  const reference = createHumanOrderRef();
  const request = await call(page, null, '/api/inquiries', { method: 'POST', data: {
    source: 'website', store_slug: 'bali', ref_number: reference, tracking_token: trackingToken,
    customer_name: 'Fixture unpaid buyer', customer_contact: 'fixture-unpaid@example.test', customer_location: 'Ubud, Indonesia',
    currency: 'USD', total_estimate_usd: 10,
    items: [{ id: 'ft-tea-white', name: 'Old tree white, test', category: 'tea', storeSlug: 'bali',
      quantityGrams: 50, packs: 1, packGrams: 50, pricePerGram: 0.2, totalPrice: 10 }],
  } });
  expect(request.status, JSON.stringify(request.body)).toBe(201);
  const id = request.body.invoice_id as string;
  const apiPath = '/api/inquiries/' + trackingToken;
  const tracked = async () => (await call(page, null, apiPath)).body;
  const update = (data: object) => call(page, operator, '/api/invoices/' + id, { method: 'PUT', data });
  const first = await update({ status: 'Pending', shipping_cost_usd: 7.25 });
  expect(first.status, JSON.stringify(first.body)).toBe(200);
  const original = await tracked();
  const dollars = (amount: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(amount);
  await page.goto('/order/' + trackingToken, { waitUntil: 'domcontentloaded' });
  const heading = page.getByRole('heading', { name: 'Order ' + reference });
  await expect(heading).toBeVisible({ timeout: 25_000 });
  const balance = page.getByText('Balance', { exact: true }).locator('..');
  await expect(balance).toContainText(dollars(original.payment.outstanding_usd));
  const quoted = await update({ shipping_cost_usd: 12.5 });
  expect(quoted.status, JSON.stringify(quoted.body)).toBe(200);
  const next = await tracked();
  expect(next.payment.outstanding_usd).toBeCloseTo(Number(original.payment.outstanding_usd) + 5.25);
  const returnToOrder = () => page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await returnToOrder();
  await expect(balance).toContainText(dollars(next.payment.outstanding_usd));

  const cancelled = await call(page, operator, '/api/rpc/cancel-invoice', { method: 'POST', data: { invoice_id: id } });
  expect(cancelled.status, JSON.stringify(cancelled.body)).toBe(200);
  expect((await tracked()).order).toMatchObject({ invoice_id: id, status: 'Void' });
  await returnToOrder();
  const cancellation = page.getByText(/^(Order )?Cancelled$/i).first();
  await expect(cancellation).toBeVisible();
  await expect(heading).toBeVisible();
  await cancellation.scrollIntoViewIfNeeded();
  await page.screenshot({ path: info.outputPath('buyer-cancelled-order.png') });
});

test('foreground refresh preserves a transfer draft and discards a delayed old balance', async ({ page, context }, info) => {
  test.skip(!info.project.name.startsWith('phone-'), 'exercise the guest order on both phones');
  expect(new URL(REVIEW_SITE).hostname).toBe('localhost');
  expect(new URL(REVIEW_API).hostname).toBe('127.0.0.1');
  await context.route('**/*', route => [REVIEW_SITE, REVIEW_API].includes(new URL(route.request().url()).origin)
    ? route.continue() : route.abort());
  const trackingToken = 'fixture-delayed-private-order';
  const selected = 'fixture-selected-invoice';
  const apiPath = '/api/inquiries/' + trackingToken;
  const responseFor = (amount: number, cancelled = false) => ({
    ref_number: 'FIXTURE-FOREGROUND', currency: 'USD', items_json: '[]',
    invoice_id: selected, invoice_number: 'FIXTURE-002',
    order: { invoice_id: selected, status: cancelled ? 'Void' : 'Pending' },
    payment: {
      total_usd: amount, paid_usd: 0, outstanding_usd: amount, has_methods: !cancelled,
      pay_url: cancelled ? null : '/pay/fixture?amount=' + amount,
    },
    journey: { stage: cancelled ? 'closed' : 'awaiting_payment', label: cancelled ? 'Cancelled' : 'Awaiting payment' },
  });
  let phase: 'original' | 'requoted' | 'held' | 'cancelled' | 'unavailable' | 'missing' = 'original';
  let oldRequestStarted = false;
  let releaseOld!: () => void;
  const oldResponseHeld = new Promise<void>(resolve => { releaseOld = resolve; });
  await page.route('**' + apiPath + '*', async route => {
    expect(new URL(route.request().url()).searchParams.get('invoice')).toBe(selected);
    switch (phase) {
      case 'original': return route.fulfill({ json: responseFor(34.25) });
      case 'requoted': return route.fulfill({ json: responseFor(39.5) });
      case 'held':
        oldRequestStarted = true;
        await oldResponseHeld;
        return route.fulfill({ json: responseFor(34.25) });
      case 'cancelled': return route.fulfill({ json: responseFor(39.5, true) });
      case 'unavailable': return route.fulfill({ status: 503, json: { error: 'Fixture temporary failure' } });
      case 'missing': return route.fulfill({ status: 404, json: { error: 'Fixture missing order' } });
    }
  });
  await page.route('**/api/orders/' + trackingToken + '/paypal?*', route => route.fulfill({
    json: { enabled: true, outstanding_usd: 34.25 },
  }));
  await page.goto('/order/' + trackingToken + '?invoice=' + selected, { waitUntil: 'domcontentloaded' });
  const pay = page.getByTestId('order-pay-link');
  const paypal = page.getByRole('button', { name: 'Pay with PayPal' });
  const report = page.getByTestId('order-payment-claim-form');
  await expect(paypal).toBeVisible();
  await expect(pay).toHaveAttribute('href', '/pay/fixture?amount=34.25');
  await page.getByTestId('order-payment-claim-open').tap();
  await report.getByTestId('order-payment-claim-reference').fill('Unsent fixture transfer reference');
  const foreground = () => page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  phase = 'requoted';
  await foreground();
  await expect(pay).toHaveAttribute('href', '/pay/fixture?amount=39.5');
  await expect(report.getByTestId('order-payment-claim-reference')).toHaveValue('Unsent fixture transfer reference');

  try {
    phase = 'held';
    await foreground();
    await expect.poll(() => oldRequestStarted).toBe(true);
    phase = 'cancelled';
    await foreground();
    await expect(pay).toHaveCount(0);
    await expect(paypal).toHaveCount(0);
    await expect(report).toHaveCount(0);
    const delayed = page.waitForResponse(async response => new URL(response.url()).pathname === apiPath
      && response.ok() && (await response.json()).order.status === 'Pending');
    releaseOld();
    await delayed;
    await expect(page.getByText('Cancelled', { exact: true }).first()).toBeVisible();
    await expect(pay).toHaveCount(0);
  } finally {
    releaseOld();
  }

  phase = 'unavailable';
  await foreground();
  await expect(page.getByRole('heading', { name: 'Order status is temporarily unavailable' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Order FIXTURE-FOREGROUND' })).toHaveCount(0);
  phase = 'missing';
  await page.getByRole('button', { name: 'Try again' }).tap();
  await expect(page.getByRole('heading', { name: 'Order not found' })).toBeVisible();
  await expect(pay).toHaveCount(0);
});
