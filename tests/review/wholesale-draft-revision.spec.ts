import { expect, stubBrowserServices, test } from '../fixtures';
import { REVIEW_API, REVIEW_SITE, call, signIn } from './helpers';

test('a stale wholesale draft tab cannot overwrite the latest note and count', async ({ page, context }, testInfo) => {
  test.skip(!testInfo.project.name.startsWith('phone-'), 'exercise a buyer draft on a phone');
  expect(new URL(REVIEW_SITE).hostname).toBe('localhost');
  expect(new URL(REVIEW_API).hostname).toBe('127.0.0.1');
  await context.route('**/*', route => [REVIEW_SITE, REVIEW_API].includes(new URL(route.request().url()).origin)
    ? route.continue() : route.abort());
  await stubBrowserServices(context);
  const width = testInfo.project.name.replace('phone-', '');
  const id = 'rv-wholesale-draft-revision-' + width;
  const path = '/api/wholesale/orders/' + id;
  const buyer = await signIn(page, 'buyerops', { account: 'acc_teajia_australia' });
  const reset = await call(page, buyer, path, {
    method: 'PUT', data: {
      currency: 'USD', buyer_notes: null,
      items: [{ supplier_listing_id: 'rv-wholesale-listing', grams: 80, unit_price_amount: 0.25, unit_price_currency: 'USD' }],
    },
  });
  expect(reset.status).toBe(200);
  const other = await context.newPage();
  const pages = [page, other];
  const quantity = pages.map(tab => tab.getByRole('spinbutton', { name: 'Quantity in grams for Fixture wholesale tea' }));
  const note = pages.map(tab => tab.getByRole('textbox', { name: 'Note to supplier' }));
  const save = pages.map(tab => tab.getByRole('button', { name: 'Save draft', exact: true }));
  await Promise.all(pages.map(tab => tab.goto('/admin/network/wholesale/' + id)));
  await Promise.all(quantity.map(field => expect(field).toHaveValue('80')));
  await quantity[0].fill('92.125');
  await note[0].fill('Unsaved other count');
  await quantity[1].fill('100.5');
  await note[1].fill('Latest verified quantity');
  const matches = (response: { url(): string; request(): { method(): string } }) =>
    new URL(response.url()).pathname === path && response.request().method() === 'PUT';
  const [latest] = await Promise.all([other.waitForResponse(matches), save[1].tap()]);
  expect(latest.status()).toBe(200);
  const [stale] = await Promise.all([page.waitForResponse(matches), save[0].tap()]);
  expect.soft(stale.status()).toBe(409);
  const saved = await call(page, buyer, path);
  expect.soft(saved.body.order).toMatchObject({ status: 'draft', buyer_notes: 'Latest verified quantity', subtotal_amount: 25.125 });
  expect.soft(saved.body.items).toMatchObject([{ grams: 100.5 }]);
  await expect(page.getByText(/reopen the draft/i)).toBeVisible();
  await expect(page.getByText(/couldn.t reach the server/i)).toHaveCount(0);
  await expect(quantity[0]).toHaveValue('92.125');
  await expect(note[0]).toHaveValue('Unsaved other count');

  await page.reload();
  await expect(quantity[0]).toHaveValue('100.5');
  await expect(note[0]).toHaveValue('Latest verified quantity');
  await quantity[0].fill('105.75');
  const [corrected] = await Promise.all([page.waitForResponse(matches), save[0].tap()]);
  expect(corrected.status()).toBe(200);
  await quantity[0].fill('110.5');
  const [again] = await Promise.all([page.waitForResponse(matches), save[0].tap()]);
  expect(again.status()).toBe(200);
  const current = await call(page, buyer, path);
  expect(current.body.items).toMatchObject([{ grams: 110.5 }]);
});
