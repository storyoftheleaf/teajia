import { expect, test, type Page } from './fixtures';

test.use({ serviceWorkers: 'block' });

const id = 'fd0a7d2f-7218-48a2-82c9-08cfd185f58d';
const path = `/shop/product/${id}`;
const name = 'Ginseng Fine Leaf Shou Pu’er';
const pinyin = 'Shēnxiāng Xìyè Pǔ’ěr Shúchá';
const note = 'This sample has small tips.\n\nThis is the second paragraph.';
const images = ['shou', 'sheng', 'oolong', 'red', 'white', 'green'].map(kind => `/photos/pour-leaves/${kind}.jpg`);
const tea = {
  id, type: 'Shou Puer', form: 'Loose Leaf', given_name: name, product_name: pinyin,
  chinese_name: '參香細葉普洱熟茶', year: null, slug: id,
  retail_price_per_gram_usd: 1.09, stock_grams: 500, description: 'Loose shou Pu’er.',
  image_url: images[0], additional_images: images.slice(1), is_public: 1, shown_in_shop: 1,
  status: 'Active', can_reorder: 1, tasting_source: 'owner', tasting: { aroma: ['ginseng'] },
};

async function mockPublicShop(page: Page) {
  await page.route('**/*', route => {
    const hostname = new URL(route.request().url()).hostname;
    return ['localhost', '127.0.0.1', '[::1]'].includes(hostname)
      ? route.fallback() : route.abort('blockedbyclient');
  });
  await page.route('**/api/**', async route => {
    const { pathname } = new URL(route.request().url());
    const json = (body: unknown, status = 200) => route.fulfill({ json: body, status });
    if (/\/api\/(products\/public|s\/teajia-bali\/products)$/.test(pathname)) return json([tea]);
    if (pathname.endsWith(`/products/public/${id}`) || pathname.endsWith(`/products/${id}`)) return json(tea);
    if (pathname === `/api/products/${id}/impressions`) return json([{
      id: 'example-impression', productId: id, text: note,
      attributionName: 'Adrian Rasmussen', attributionSlug: 'adrian-rasmussen',
      attributionDetail: null, publishedAt: '2026-12-20T08:00:00.000Z',
    }]);
    if (pathname === '/api/events' || pathname === `/api/products/${id}/events` || pathname === '/api/tea-reviews') return json([]);
    if (pathname === '/api/rates') return json([{ currency: 'USD', rate_to_usd: 1 }]);
    if (pathname === '/api/s/teajia-bali') return json({ id: 'example-shop', slug: 'teajia-bali', name: 'Teajia Bali', public_enabled: 1 });
    if (pathname.startsWith('/api/auth/')) return json({ error: 'Signed out' }, 401);
    return json({});
  });
}

for (const viewport of [{ width: 1707, height: 940 }, { width: 390, height: 844 }]) {
  test(`Fine Leaf folio restores the photo and actions arrangement and keeps the signed quote at ${viewport.width}px`, async ({ page }, info) => {
    await page.setViewportSize(viewport);
    await mockPublicShop(page);
    await page.goto(path);
    const article = page.locator('article.tea-product-page');
    const title = article.getByRole('heading', { name, exact: true });
    await expect(title).toBeVisible();
    await expect(title.locator('xpath=following-sibling::*[1]')).toHaveText(pinyin);
    await expect(article.getByText('參香細葉普洱熟茶', { exact: true })).toBeVisible();
    const facts = article.getByTestId('tea-facts');
    const aroma = facts.getByRole('link', { name: 'Ginseng', exact: true });
    await expect(aroma).toHaveAttribute('href', '/wisdom/grade/shen-xiang');
    const grade = facts.getByText('Fine Leaf', { exact: true });
    await expect(grade).toBeVisible();
    await expect(facts.getByText('1970s', { exact: true })).toHaveCount(0);

    const desktop = viewport.width >= 1024;
    const strip = article.locator('.tea-product-strip');
    const gallery = desktop ? strip : article;
    const thumbnail = gallery.getByRole('button', { name: /Show photo 2 of 6/ });
    await expect(thumbnail).toBeVisible();
    await thumbnail.click();
    await expect(thumbnail).toHaveAttribute('aria-pressed', 'true');
    await expect(article.getByRole('button', { name: `View ${name} larger` }).locator('img')).toHaveAttribute('src', images[1]);
    const actionGroup = (desktop ? strip : article.locator('.tea-product-cup')).getByRole('group', { name: 'With this tea' });
    await expect(article.getByRole('group', { name: 'With this tea' })).toHaveCount(1);
    await expect(facts.getByRole('group', { name: 'With this tea' })).toHaveCount(0);
    await expect(actionGroup.getByRole('button')).toHaveText(['Taste', 'Keep', 'Share']);

    const [thumbBox, groupBox, factsBox] = await Promise.all(
      [thumbnail, actionGroup, facts].map(locator => locator.boundingBox()),
    );
    if (desktop) {
      const stripBox = await strip.boundingBox();
      expect(Math.abs(thumbBox!.width - thumbBox!.height)).toBeLessThan(2);
      expect(thumbBox!.x + thumbBox!.width).toBeLessThan(groupBox!.x);
      expect(groupBox!.x).toBeGreaterThan(stripBox!.x + stripBox!.width * 0.49);
      expect(groupBox!.y).toBeLessThan(factsBox!.y);
      expect(await actionGroup.evaluate(el => getComputedStyle(el, '::before').content)).toBe('"With this tea"');
      expect(parseFloat(await actionGroup.evaluate(el => getComputedStyle(el, '::before').borderBlockEndWidth))).toBeGreaterThan(0);
      await expect(article.getByRole('complementary', { name: 'Order' })).toBeVisible();
    } else {
      await expect(strip).toHaveCount(0);
      expect(groupBox!.y).toBeGreaterThan(factsBox!.y + factsBox!.height);
      await expect(article.locator('[data-page-order]')).toBeVisible();
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);

    const quote = article.locator('blockquote').filter({ hasText: 'This is the second paragraph.' });
    const byline = quote.locator('..').locator('figcaption[data-framed-byline]');
    await expect(byline.getByRole('link', { name: 'Adrian Rasmussen' })).toHaveAttribute('href', '/people/adrian-rasmussen');
    expect(await quote.textContent()).toContain(note);
    const [quoteBox, bylineBox] = await Promise.all([quote.boundingBox(), byline.boundingBox()]);
    expect(Math.abs(quoteBox!.x + quoteBox!.width - bylineBox!.x - bylineBox!.width)).toBeLessThan(2);
    await actionGroup.scrollIntoViewIfNeeded();
    await info.attach(`fine-leaf-${viewport.width}`, { body: await page.screenshot({ fullPage: true }), contentType: 'image/png' });
  });

  // Its own test: three fresh page loads on top of the checks above ran past the time limit.
  test(`Fine Leaf folio's Share, Keep and Taste each open their step at ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await mockPublicShop(page);
    await page.goto(path);
    const actionGroup = page.locator('article.tea-product-page').getByRole('group', { name: 'With this tea' });
    await actionGroup.getByRole('button', { name: 'Share' }).click();
    await expect(page.getByRole('button', { name: 'Copy link' })).toBeVisible();
    await page.goto(path);
    await actionGroup.getByRole('button', { name: 'Keep' }).click();
    await expect(page).toHaveURL(/\/signin\?/);
    await page.goto(path);
    await actionGroup.getByRole('button', { name: 'Taste' }).click();
    await expect(page).toHaveURL(/\/signup\?returnTo=/);
  });
}
