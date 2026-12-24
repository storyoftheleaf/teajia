import { expect, tapFloor, test, type Page } from './fixtures';

const tea = { id: 'white', type: 'White', origin_country: 'China', origin_region: 'Fuding', product_name: 'Moonlight White', status: 'Active', stock_grams: 200, retail_price_per_gram_usd: 0.15, image_url: '/start/new-to-tea-row-1.webp' };
const ware = { id: 'cup', type: 'Teaware', product_name: 'Gaiwan', status: 'Active', quantity_units: 3, fixed_retail_price_usd: 28, image_url: '/read/porcelain-and-tea/class-cup-and-dish.jpg' };
const pack = { ...tea, id: 'exact', product_name: 'Ancient Tree Moonlight White from a Mountain Garden', form: 'Box', piece_weight_g: 100, sold_in_whole_units: true, exact_pack_price_usd: 9.45 };
const products = [tea, ware, pack, { ...tea, id: 'missing', image_url: '', product_name: 'Unpriced tea', retail_price_per_gram_usd: null }];

async function prepare(page: Page, ids = products.map(item => item.id)) {
  await page.addInitScript(ids => {
    localStorage.setItem('teajia-storage', JSON.stringify({ version: 6, state: { favoriteTeas: ids, currency: 'IDR', hasCurrencyPreference: true } }));
  }, ids);
  await page.route(url => !['localhost', '127.0.0.1'].includes(url.hostname), route => route.abort());
  await page.route('**/api/**', route => {
    const path = new URL(route.request().url()).pathname;
    if (path.startsWith('/api/media/')) return route.fallback();
    if (path === '/api/rates') return route.fulfill({ json: ['USD', 'IDR'].map(currency => ({
      currency, rate_to_usd: currency === 'IDR' ? 16000 : 1, last_updated: new Date().toISOString(),
    })) });
    if (path === '/api/products/public') return route.fulfill({ json: products });
    if (path.startsWith('/api/auth/')) return route.fulfill({ status: 401, json: {} });
    return route.fulfill({ json: [] });
  });
}

test('kept rows fit a photo, opening quote and both actions on a narrow phone', async ({ page, isMobile }, testInfo) => {
  if (isMobile) await page.setViewportSize({ width: 320, height: 640 });
  await prepare(page);
  await page.goto('/account/collection');
  const row = (name: string) => page.getByRole('listitem').filter({ has: page.getByText(name, { exact: true }) });
  await expect(row(tea.product_name)).toContainText('50g Rp160k');
  await expect(row(ware.product_name)).toContainText('Rp448k each');
  await expect(row(pack.product_name)).toContainText('100g USD 9.45');
  await expect(row('Unpriced tea')).toContainText('Unavailable');
  await page.evaluate(() => document.fonts.ready);
  for (const product of products) {
    const entry = row(product.product_name);
    const title = entry.getByText(product.product_name, { exact: true });
    await expect(title).toBeVisible();
    expect(await entry.evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true);
    const actions = await entry.getByRole('button').evaluateAll(buttons => buttons.map(button => button.getBoundingClientRect().toJSON()));
    expect(actions).toHaveLength(3);
    expect(actions[0].right).toBeLessThanOrEqual(actions[1].left);
    expect(actions[1].right).toBeLessThanOrEqual(actions[2].left);
    if (product === pack) expect(await title.evaluate(node => node.clientWidth)).toBeGreaterThan(actions[1].width + actions[2].width);
    else expect(await title.evaluate(node => node.scrollHeight <= node.clientHeight)).toBe(true);
    expect(actions.every(action => action.width >= tapFloor() && action.height >= tapFloor())).toBe(true);
  }
  await page.screenshot({ path: testInfo.outputPath('kept.png') });
  await row(ware.product_name).getByRole('button', { name: 'Remove Gaiwan from collection' }).click();
  await expect(row(ware.product_name)).toHaveCount(0);
  await row(tea.product_name).getByRole('button', { name: 'Add to your note for Moonlight White' }).click();
  await expect(page.getByRole('button', { name: 'Open your impression' })).toHaveAttribute('aria-description', tea.product_name);
});

test('kept IDs survive an unavailable catalogue and retry', async ({ page }) => {
  await prepare(page, [tea.id]);
  let release!: () => void;
  const loading = new Promise<void>(resolve => { release = resolve; });
  let failed = true;
  await page.route('**/api/products/public*', async route => {
    await loading;
    return failed ? route.fulfill({ status: 503, json: {} }) : route.fallback();
  });
  await page.goto('/account/collection');
  await expect(page.getByRole('status', { name: 'Loading kept teas' })).toBeVisible();
  release();
  await expect(page.getByText('Could not load your kept teas.')).toBeVisible({ timeout: 15000 });
  await expect(page.getByText(/Tap Keep on any tea/)).toHaveCount(0);
  failed = false;
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByText(tea.product_name, { exact: true })).toBeVisible();
});
