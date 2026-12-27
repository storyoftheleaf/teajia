import { expect, test, type Page } from './fixtures';

test.use({ serviceWorkers: 'block' });

// The 1990s ripe brick, which weighs about 240 g now: sold by its parts.
const id = '262a3bcf-51b7-4e50-bac0-2f003e2d93c8';
const name = 'Aged Ripe Pu’er Brick';
const tea = {
  id, slug: id, type: 'Shou Puer', form: 'Brick', given_name: name, product_name: '1990s Pu’er Tea Brick',
  chinese_name: '九十年代普洱茶砖', year: '1990s', retail_price_per_gram_usd: 0.39, stock_grams: 575, piece_weight_g: 240,
  image_url: '/photos/pour-leaves/shou.jpg', additional_images: [], is_public: 1, shown_in_shop: 1, status: 'Active', can_reorder: 1,
};

async function mockPublicShop(page: Page) {
  await page.route('**/*', route => {
    const hostname = new URL(route.request().url()).hostname;
    return ['localhost', '127.0.0.1', '[::1]'].includes(hostname) ? route.fallback() : route.abort('blockedbyclient');
  });
  await page.route('**/api/**', async route => {
    const { pathname } = new URL(route.request().url());
    const json = (body: unknown, status = 200) => route.fulfill({ json: body, status });
    if (/\/api\/(products\/public|s\/teajia-bali\/products)$/.test(pathname)) return json([tea]);
    if (pathname.endsWith(`/products/public/${id}`) || pathname.endsWith(`/products/${id}`)) return json(tea);
    if (pathname === '/api/events' || pathname === `/api/products/${id}/events` || pathname === '/api/tea-reviews' || pathname === `/api/products/${id}/impressions`) return json([]);
    if (pathname === '/api/rates') return json([{ currency: 'USD', rate_to_usd: 1 }]);
    if (pathname === '/api/s/teajia-bali') return json({ id: 'example-shop', slug: 'teajia-bali', name: 'Teajia Bali', public_enabled: 1 });
    if (pathname.startsWith('/api/auth/')) return json({ error: 'Signed out' }, 401);
    return json({});
  });
}

for (const viewport of [{ width: 1440, height: 940 }, { width: 390, height: 844 }]) {
  test(`an old brick sells by the half, quarter and eighth at ${viewport.width}px`, async ({ page }, info) => {
    await page.setViewportSize(viewport);
    await mockPublicShop(page);
    await page.goto(`/shop/product/${id}`);
    const article = page.locator('article.tea-product-page');
    await expect(article.getByRole('heading', { name, exact: true })).toBeVisible();

    await expect(article.getByText('A whole brick is about 240 grams, and a half is about 120.')).toBeVisible();
    await article.getByRole('button', { name: /How we sell old bricks and cakes/ }).click();
    await expect(article.getByText(/your half is half of the brick as it is now/)).toBeVisible();

    if (viewport.width < 1024) await page.getByRole('button', { name: /^Change amount, currently Quarter brick/ }).click();
    const amounts = page.getByRole('group', { name: 'Amount', exact: true }).filter({ visible: true }).first();
    await expect(amounts.getByRole('button')).toContainText(['Eighth brick', 'Quarter brick', 'Half brick', 'whole brick', 'Other amount'], { ignoreCase: true });
    await expect(amounts).not.toContainText('/g');
    await amounts.screenshot({ path: info.outputPath('amounts.png') });
    await amounts.getByRole('button', { name: /Half brick/ }).click();
    await page.getByRole('button', { name: /^Add to order/ }).filter({ visible: true }).first().click();

    const cart = () => page.evaluate(() => JSON.parse(localStorage.getItem('teajia-storage')!).state.publicCart);
    await expect.poll(async () => (await cart()).map((line: { packGrams: number; totalPrice: number }) => [line.packGrams, line.totalPrice])).toEqual([[120, 49]]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
  });
}
