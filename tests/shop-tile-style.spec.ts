import { expect, tapFloor, test } from './fixtures';

test('the shop Keep tile shows whole tea styles and leaves dates alone', async ({ page, isMobile }, testInfo) => {
  if (isMobile) await page.setViewportSize({ width: 320, height: 640 });
  const examples = [
    { product_name: 'Moonlight White', type: 'White', label: 'Moonlight White' },
    { product_name: 'Fujian white', type: 'White', label: 'Fujian white' },
    { product_name: 'Taiwan oolong', type: 'Oolong', label: 'Taiwan oolong' },
    { product_name: 'Tieguanyin', type: 'Oolong', label: 'Tieguanyin' },
    { product_name: 'Rougui', type: 'Oolong', label: 'Yancha' },
    { product_name: 'White Peony', type: 'White', year: '1990s', label: '1990s' },
    { product_name: 'Plain white tea', type: 'White', label: null },
  ];
  await page.route(url => !['localhost', '127.0.0.1'].includes(url.hostname), route => route.abort());
  await page.route('**/api/**', route => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/products/public') return route.fulfill({ json: examples.map(({ label, ...tea }, index) => ({
      id: String(index), status: 'Active', stock_grams: 150, retail_price_per_gram_usd: 0.15, ...tea,
    })) });
    if (path.startsWith('/api/auth/')) return route.fulfill({ status: 401, json: {} });
    return route.fulfill({ json: [] });
  });
  await page.goto('/shop');
  const keep = (name: string) => page.getByRole('button', { name: 'Keep ' + name, exact: true });
  await expect(keep('Moonlight White')).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  for (const { product_name, label } of examples) {
    const tile = keep(product_name);
    const mark = tile.locator('.tea-save-tile-year');
    await expect(tile).toBeVisible();
    const box = await tile.boundingBox();
    expect(Math.min(box!.width, box!.height)).toBeGreaterThanOrEqual(tapFloor());
    if (!label) {
      await expect(mark).toHaveCount(0);
      continue;
    }
    await expect(mark).toHaveText(label);
    expect(await mark.evaluate(element => {
      const range = document.createRange();
      range.selectNodeContents(element);
      const text = range.getBoundingClientRect();
      const bounds = element.getBoundingClientRect();
      return text.left >= bounds.left && text.right <= bounds.right && text.top >= bounds.top && text.bottom <= bounds.bottom;
    }), label).toBe(true);
  }
  await page.screenshot({ path: testInfo.outputPath('shop-tiles.png') });
  await keep('Moonlight White').click();
  const kept = page.getByRole('button', { name: 'Stop keeping Moonlight White', exact: true });
  await expect(kept).toHaveAttribute('aria-pressed', 'true');
  await expect(kept.locator('.tea-save-tile-year')).toHaveText('Moonlight White');
});
