import { expect, test } from '../fixtures';
import { createHumanOrderRef, createTrackingToken } from '../../src/lib/publicCartDomain';
import { BALI, REVIEW_API, REVIEW_SITE, call, login } from './helpers';

test.use({ launchOptions: { args: ['--mute-audio'] }, serviceWorkers: 'block' });
test('a guest signs in and returns to the selected portion of a split order', async ({ page, context }, info) => {
  test.skip(!info.project.name.startsWith('phone-'), 'exercise split order sign-in on both phones');
  expect(new URL(REVIEW_SITE).hostname).toBe('localhost');
  expect(new URL(REVIEW_API).hostname).toBe('127.0.0.1');
  await context.route('**/*', route => [REVIEW_SITE, REVIEW_API].includes(new URL(route.request().url()).origin)
    ? route.continue() : route.abort());

  const owner = await login(page, 'owner');
  const switched = await call(page, owner, '/api/accounts/switch', { method: 'POST', data: { account_id: BALI } });
  expect(switched.status).toBe(200);
  const operator = { token: switched.body.token as string, account: BALI };
  const trackingToken = createTrackingToken();
  const ref = createHumanOrderRef();
  const secondTeaName = 'Fixture split tea ' + crypto.randomUUID().slice(0, 8);
  const secondTea = await call(page, operator, '/api/products', { method: 'POST', data: {
    product_name: secondTeaName, type: 'Red', status: 'Active', stock_grams: 100,
    cost_amount: 15, cost_currency: 'Yuan', fixed_retail_price_usd: 0.2,
    is_public: true, shown_in_shop: true,
  } });
  expect(secondTea.status).toBe(201);
  const products = [{ id: 'ft-tea-white', name: 'Fixture white tea', weight: 50 }, { id: secondTea.body.id, name: secondTeaName, weight: 30 }];
  const created = await call(page, null, '/api/inquiries', { method: 'POST', data: {
    source: 'website', store_slug: 'bali', ref_number: ref, tracking_token: trackingToken,
    customer_name: 'Fixture split buyer', customer_contact: 'fixture-split-buyer@example.test', customer_location: 'Ubud, Indonesia',
    currency: 'USD', total_estimate_usd: 16,
    items: products.map(({ id, name, weight }) => ({
      id, name, category: 'tea', storeSlug: 'bali', quantityGrams: weight, packs: 1,
      packGrams: weight, pricePerGram: 0.2, totalPrice: 0.2 * weight,
    })),
  } });
  expect(created.status, JSON.stringify(created.body)).toBe(201);
  const id = created.body.invoice_id as string;
  const updated = await call(page, operator, '/api/invoices/' + id, { method: 'PUT', data: { status: 'Pending' } });
  expect(updated.status, JSON.stringify(updated.body)).toBe(200);
  const tracking = await call(page, null, '/api/inquiries/' + trackingToken);
  expect(tracking.status).toBe(200);
  expect(tracking.body.invoice_items).toHaveLength(2);
  const moved = tracking.body.invoice_items.find((item: { product_id: string }) => item.product_id === secondTea.body.id);
  const split = await call(page, operator, '/api/rpc/split-invoice', { method: 'POST', data: { invoice_id: id, line_item_ids: [moved.id] } });
  expect(split.status, JSON.stringify(split.body)).toBe(201);
  const portion = split.body.new_id as string;
  const portionNumber = split.body.new_invoice_number as string;
  const trackingPath = '/order/' + trackingToken;
  const selected = trackingPath + '?invoice=' + encodeURIComponent(portion);
  await page.goto(trackingPath, { waitUntil: 'domcontentloaded' });
  const invoiceLink = page.getByRole('region', { name: 'Invoices for this order' }).getByRole('link', { name: portionNumber + ' Pending' });
  await invoiceLink.tap();
  await expect(page).toHaveURL(REVIEW_SITE + selected);
  await expect(invoiceLink).toHaveAttribute('aria-current', 'page');

  await page.getByRole('button', { name: 'Sign in to keep this order' }).tap();
  await expect(page).toHaveURL(/\/signin\?returnTo=/);
  const user = info.project.name === 'phone-320' ? 'mei' : 'ana';
  await page.getByLabel('Email or Username').fill(user);
  await page.getByLabel('Password', { exact: true }).fill(user);
  await page.getByRole('button', { name: 'Sign in', exact: true }).tap();
  await expect(page).toHaveURL(REVIEW_SITE + selected);
  await expect(invoiceLink).toHaveAttribute('aria-current', 'page');
  await expect(page.getByText('Invoice ' + portionNumber, { exact: true })).toBeVisible();
  const claim = page.waitForResponse(response => new URL(response.url()).pathname === '/api/inquiries/' + trackingToken + '/claim');
  await page.getByRole('button', { name: 'Add to my order history' }).tap();
  expect((await claim).status()).toBe(200);
  await expect(page).toHaveURL(REVIEW_SITE + '/account/orders');
  const token = await page.evaluate(() => localStorage.getItem('teajia_token'));
  expect(token).toBeTruthy();
  for (const invoiceId of [id, portion]) {
    expect((await call(page, { token: token!, account: '' }, '/api/me/orders/' + invoiceId)).status).toBe(200);
  }
  const peer = await login(page, 'jun');
  expect((await call(page, peer, '/api/me/orders/' + portion)).status).toBe(404);
});
