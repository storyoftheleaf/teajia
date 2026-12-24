import { expect, test, tapFloor } from './fixtures';

const route = '/shop/product/winter-frost?store=cloud-garden';
const item = {
  id: 'winter-frost', slug: 'winter-frost', given_name: 'Winter Frost', product_name: 'Winter Qingxin',
  type: 'Oolong', form: 'Loose Leaf', origin_country: 'Taiwan', origin_region: 'Alishan',
  year: 2025, status: 'Sold Out', stock_grams: 10, is_public: 1, shown_in_shop: 1,
  price_per_gram_usd: 0.4, retail_price_per_gram_usd: 0.4, image_url: '', additional_images: [], tasting_notes: [], description: 'A winter-picked mountain oolong with a soft floral finish.',
};
const store = {
  id: 'cloud-acct', slug: 'cloud-garden', name: 'Cloud Garden Tea',
  whatsapp_number: '+12025550143', contact_email: 'store@example.test',
};

test('the product only offers amounts the shop can quote', async ({ page }) => {
  test.slow();
  const tea = { ...item, status: 'Active', stock_grams: 100 };
  const listings = [
    { ...tea, price_per_gram_usd: null, retail_price_per_gram_usd: null },
    { ...tea, stock_grams: 4 },
    { ...tea, form: 'Box', piece_weight_g: 100, sold_in_whole_units: true, stock_grams: 99 },
    tea,
  ];
  let current = listings[0];
  await page.route('**/api/**', request => {
    const path = new URL(request.request().url()).pathname;
    return request.fulfill({ json: path.endsWith('/products/winter-frost') ? current : path === '/api/s/cloud-garden' ? store : [] });
  });
  for (const listing of listings) {
    current = listing;
    await page.setViewportSize({ width: 320, height: 650 });
    await page.goto(route, { waitUntil: 'domcontentloaded' });
    for (const width of [320, 1024]) {
      await page.setViewportSize({ width, height: 768 });
      const order = page.locator(width === 320 ? '.alcove-dock-strip' : '.order-ledger');
      await expect(order).toBeVisible({ timeout: 15_000 });
      if (listing === tea) {
        await expect(order.getByRole('button', { name: 'Add to order' })).toBeEnabled();
        await expect(order).toContainText('$22');
      } else {
        await expect(order.getByText('Unavailable', { exact: true })).toHaveCount(1);
        await expect(order).not.toContainText(/Sold out|\$/i);
        await expect(order.getByRole('button', { name: /change amount|add to order/i })).toHaveCount(0);
        await expect(order.getByRole('button', { name: width === 320 ? 'Collect' : 'Keep' })).toBeEnabled();
      }
    }
  }
});

test('the restock request fits the dock and drafts the selected tea', async ({ page }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  let whatsapp = true;
  await page.route('**/api/**', intercepted => {
    switch (new URL(intercepted.request().url()).pathname) {
      case '/api/s/cloud-garden/products/winter-frost': return intercepted.fulfill({ json: item });
      case '/api/s/cloud-garden': return intercepted.fulfill({ json: { ...store, whatsapp_number: whatsapp ? store.whatsapp_number : null } });
      default: return intercepted.fulfill({ json: [] });
    }
  });
  await page.goto(route, { waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('heading', { name: 'Winter Frost' })).toBeVisible({ timeout: 45_000 });
  const dock = page.locator('.alcove-dock-strip[data-sold-out=true]');
  const status = dock.getByText('Sold out', { exact: true });
  const link = dock.getByRole('link', { name: 'Inquire about purchasing more', exact: true });
  await expect(status).toBeVisible();
  await expect(dock.getByText(/Tea comes in limited batches/)).toBeVisible();
  await expect(dock.getByRole('button', { name: /favorites|share/i })).toHaveCount(0);
  await expect(dock.getByRole('button', { name: 'Add', exact: true })).toHaveCount(0);
  const url = new URL((await link.getAttribute('href'))!);
  const text = 'Hello Cloud Garden Tea, I’m interested in purchasing more Winter Frost. Could you keep me in mind if you find it again or source something similar?\n' + new URL(page.url()).origin + route;
  expect(url.origin).toBe('https://wa.me');
  expect(url.pathname).toBe('/12025550143');
  expect(url.searchParams.get('text')).toBe(text);
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    const [bar, control, label] = await Promise.all([dock.boundingBox(), link.boundingBox(), status.boundingBox()]);
    expect(control!.height).toBeGreaterThanOrEqual(tapFloor());
    expect(control!.x + control!.width).toBeLessThanOrEqual(bar!.x + bar!.width);
    expect(label!.x + label!.width <= control!.x || label!.y + label!.height <= control!.y).toBe(true);
  }
  whatsapp = false;
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(link).toHaveAttribute('href', /^mailto:store@example\.test\?/);
  const email = new URL((await link.getAttribute('href'))!);
  expect(email.searchParams.get('subject')).toBe('Purchase inquiry for Winter Frost');
  expect(email.searchParams.get('body')).toBe(text);
});
