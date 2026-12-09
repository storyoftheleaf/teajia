import { expect, stubBrowserServices, test } from '../fixtures';
import { BALI, REVIEW_API, REVIEW_SITE, call, login } from './helpers';

test('editing a draft keeps the chosen place on the exact tea line', async ({ page, context }, testInfo) => {
  test.skip(!testInfo.project.name.startsWith('phone-'), 'exercise the seller invoice on a phone');
  expect(new URL(REVIEW_SITE).hostname).toBe('localhost');
  expect(new URL(REVIEW_API).hostname).toBe('127.0.0.1');
  await context.route('**/*', route => [REVIEW_SITE, REVIEW_API].includes(new URL(route.request().url()).origin)
    ? route.continue() : route.abort());
  await stubBrowserServices(context);

  const owner = await login(page, 'owner');
  const switched = await call(page, owner, '/api/accounts/switch', { method: 'POST', data: { account_id: BALI } });
  expect(switched.status).toBe(200);
  const session = { token: switched.body.token as string, account: BALI };
  await context.addInitScript(token => localStorage.setItem('teajia_token', token), session.token);
  const label = crypto.randomUUID().slice(0, 8);
  const name = 'Fixture stock-place tea ' + label;
  const product = await call(page, session, '/api/products', {
    method: 'POST', data: {
      product_name: name, type: 'White', status: 'Active', stock_grams: 100,
      cost_amount: 15, cost_currency: 'Yuan', fixed_retail_price_usd: 0.5,
      is_public: false, shown_in_shop: false,
    },
  });
  expect(product.status, JSON.stringify(product.body)).toBe(201);
  const placeIds: string[] = [];
  for (const site of ['Shelf', 'Studio']) {
    const place = await call(page, session, '/api/stock-places', {
      method: 'POST', data: { name: site + ' ' + label },
    });
    expect(place.status, JSON.stringify(place.body)).toBe(201);
    placeIds.push(place.body.place.id);
  }
  const [shelf, studio] = placeIds;
  const productPath = '/api/products/' + product.body.id + '/stock-places';
  const split = await call(page, session, productPath, {
    method: 'PUT', data: {
      amounts: [{ place_id: shelf, amount: 62 }, { place_id: studio, amount: 38 }],
      expected_total: 100,
    },
  });
  expect(split.status, JSON.stringify(split.body)).toBe(200);
  const made = await call(page, session, '/api/invoices', {
    method: 'POST', data: {
      invoice: { customer_name: 'Fixture stock-place buyer', display_currency: 'USD', status: 'Draft' },
      lineItems: [12.125, 20].map(quantity => ({ product_id: product.body.id, quantity, price_at_sale: 0.5 })),
    },
  });
  expect(made.status, JSON.stringify(made.body)).toBe(201);
  const path = '/api/invoices/' + made.body.id;
  await page.goto('/admin/activity?tab=orders&invoice=' + made.body.id);
  const placements = page.getByRole('combobox', { name: 'Where ' + name + ' comes from' });
  await expect(placements).toHaveCount(2);
  await expect(placements.nth(0)).toHaveValue(shelf);
  const [chosen] = await Promise.all([
    page.waitForResponse(response => new URL(response.url()).pathname.endsWith('/stock-place') && response.request().method() === 'PUT'),
    placements.nth(0).selectOption(studio),
  ]);
  expect(chosen.status()).toBe(200);
  await expect(placements.nth(0)).toHaveValue(studio);
  await expect(placements.nth(1)).toHaveValue(shelf);

  await page.getByRole('button', { name: 'Edit draft invoice', exact: true }).click();
  const editor = page.getByRole('dialog', { name: /Edit invoice/ });
  await editor.getByLabel('Grams', { exact: true }).nth(0).fill('17.5');
  const save = editor.getByRole('button', { name: 'Save changes', exact: true });
  await save.scrollIntoViewIfNeeded();
  expect(await save.evaluate(button => {
    const bounds = button.getBoundingClientRect();
    const hit = document.elementFromPoint(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
    return button.contains(hit);
  })).toBe(true);
  await page.screenshot({ path: testInfo.outputPath('invoice-editor-save.png') });
  const [edited] = await Promise.all([
    page.waitForResponse(response => new URL(response.url()).pathname === path + '/items' && response.request().method() === 'PUT'),
    save.tap(),
  ]);
  expect(edited.status()).toBe(200);
  await expect(editor).toBeHidden();
  const after = await call(page, session, path + '/stock-places');
  expect(after.body.lines).toEqual(expect.arrayContaining([
    expect.objectContaining({ product_id: product.body.id, quantity: 17.5, place_id: studio, chosen: true }),
    expect.objectContaining({ product_id: product.body.id, quantity: 20, place_id: shelf, chosen: false }),
  ]));
  await expect(placements.nth(0)).toHaveValue(studio);
  await expect(placements.nth(1)).toHaveValue(shelf);
  await expect(page.getByText('17.5g', { exact: true })).toHaveCount(2);
  const unchanged = await call(page, session, productPath);
  expect(unchanged.body.stock_places).toEqual(split.body.stock_places);
});
