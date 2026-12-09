import { expect, test } from '../fixtures';
import { createHumanOrderRef, createTrackingToken } from '../../src/lib/publicCartDomain';
import { BALI, REVIEW_API, REVIEW_SITE, call, login } from './helpers';

test.use({ launchOptions: { args: ['--mute-audio'] }, serviceWorkers: 'block' });
test('a guest retries the same transfer report after the shop recorded it', async ({ page, context }, info) => {
  test.skip(!info.project.name.startsWith('phone-'), 'exercise both phone widths');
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
    customer_name: 'Fixture transfer reporter', customer_contact: 'fixture-transfer@example.test',
    customer_location: 'Ubud, Indonesia', currency: 'USD', total_estimate_usd: 10,
    items: [{ id: 'ft-tea-white', name: 'Old tree white, test', category: 'tea', storeSlug: 'bali',
      quantityGrams: 50, packs: 1, packGrams: 50, pricePerGram: 0.2, totalPrice: 10 }],
  } });
  expect(request.status).toBe(201);
  const invoice = request.body.invoice_id as string;
  const opened = await call(page, operator, '/api/invoices/' + invoice, { method: 'PUT', data: { status: 'Pending', shipping_cost_usd: 7.25 } });
  expect(opened.status).toBe(200);

  const trackingPath = '/api/inquiries/' + trackingToken;
  await page.route('**' + trackingPath, async route => {
    const data = await route.fetch();
    const body = await data.json();
    // Only the existence of a published synthetic transfer method is simulated.
    // The order, write, invoice and payment ledger all use the isolated Worker.
    await route.fulfill({ response: data, json: { ...body, payment: { ...body.payment, has_methods: true } } });
  });
  const claimPath = '/api/orders/' + trackingToken + '/payment-claim';
  const replies: { id: string; status: number }[] = [];
  const bodies: unknown[] = [];
  await page.route('**' + claimPath, async route => {
    bodies.push(route.request().postDataJSON());
    const result = await route.fetch();
    const body = await result.json();
    replies.push({ id: body.claim_id, status: result.status() });
    if (replies.length === 1 && result.ok()) {
      await route.fulfill({ response: result, status: 502, json: { error: 'Fixture lost report reply' } });
    } else {
      await route.fulfill({ response: result, json: body });
    }
  });

  await page.goto('/order/' + trackingToken, { waitUntil: 'domcontentloaded' });
  await page.getByTestId('order-payment-claim-open').tap();
  const form = page.getByTestId('order-payment-claim-form');
  await form.getByTestId('order-payment-claim-amount').fill('12.50');
  await form.getByTestId('order-payment-claim-reference').fill('Synthetic transfer only');
  const send = form.getByTestId('order-payment-claim-send');
  await send.tap();
  await expect(form.getByRole('alert')).toHaveText('Fixture lost report reply');
  expect(replies).toHaveLength(1);
  const transferReference = form.getByTestId('order-payment-claim-reference');
  await transferReference.fill('Changed while the first result was unknown');
  await send.tap();
  await expect(form.getByRole('alert')).toHaveText('Use the original transfer details to retry this report.');
  expect(bodies).toHaveLength(1);
  const stored = await page.evaluate(() => Object.entries(sessionStorage).filter(([key]) => key.startsWith('teajia-transfer-report:')));
  expect(stored).toHaveLength(1);
  expect(stored[0][0]).toMatch(/^teajia-transfer-report:[a-f0-9]{64}$/);
  expect(stored[0][1]).toMatch(/^[a-f0-9-]{36}$/);
  await form.getByRole('button', { name: 'Cancel', exact: true }).tap();
  await page.getByTestId('order-payment-claim-open').tap();
  await expect(form).toBeVisible();
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.getByTestId('order-payment-claim-open').tap();
  await form.getByTestId('order-payment-claim-amount').fill('12.50');
  await transferReference.fill('Synthetic transfer only');
  await send.tap();
  await expect(form).toHaveCount(0);
  const notice = page.getByTestId('order-payment-claim-notice');
  await expect(notice).toBeVisible();
  expect(replies).toHaveLength(2);
  expect(replies[1]).toEqual({ id: replies[0].id, status: 200 });
  expect(bodies[1]).toEqual(bodies[0]);
  const tracked = await call(page, null, trackingPath);
  expect(tracked.body.payment).toMatchObject({ claims_pending: 1, paid_usd: 0, outstanding_usd: 34.25 });
  const ledger = await call(page, operator, '/api/invoices/' + invoice + '/payments');
  expect(ledger.status).toBe(200);
  expect(ledger.body).toEqual([expect.objectContaining({ id: replies[0].id, status: 'claimed', amount_usd: 12.50 })]);
  expect(await page.evaluate(key => sessionStorage.getItem(key), stored[0][0])).toBeNull();
  await notice.scrollIntoViewIfNeeded();
  await page.screenshot({ path: info.outputPath('guest-payment-report-recovered.png') });
});
