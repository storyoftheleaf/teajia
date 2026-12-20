import { expect, tapFloor, test } from './fixtures';

test.use({ viewport: { width: 320, height: 690 }, launchOptions: { args: ['--mute-audio'] }, serviceWorkers: 'block' });

const slug = 'lantern-workshop-fixture';
const contributor = { id: 'maeve-fixture', display_name: 'Maeve Alexandrine Example', role: 'Writer' };
const articlePath = '/article/' + slug;
const personPath = '/people/' + contributor.id;
const productPath = '/shop/product/lantern-white?store=fixture-estate';
const product = {
  id: 'fixture-tea', slug: 'lantern-white', product_name: 'Lantern White', type: 'White',
  origin_region: 'Fixture valley', year: '2025', account_slug: 'fixture-estate', public_path: productPath,
  stock_grams: 100, status: 'Active', retail_price_per_gram_usd: 0.3,
};

for (const layout of ['default', 'immersive_scroll']) {
  test(`${layout} tea and byline links return to the same edition and reading position`, async ({ page, baseURL }, info) => {
    const origin = new URL(baseURL!).origin;
    let withdrawn = false;
    await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
    await page.route('**/api/**', async route => {
      const url = new URL(route.request().url());
      if (url.origin !== origin) return route.abort();
      switch (url.pathname) {
        case '/api/articles/' + slug:
          if (withdrawn) return route.fulfill({ status: 404, json: { error: 'Article not found' } });
          return route.fulfill({ json: {
            id: slug, slug, title: 'Lantern Workshop Edition A', layout_template: layout,
            author_id: contributor.id, author_name: contributor.display_name, status: 'published', tags: [],
            created_at: '2026-12-07', published_at: '2026-12-07',
            blocks: [
              { type: 'cover', title: 'Lantern Workshop Edition A' },
              { type: 'intro', text: 'The workshop cooled as the lantern faded.' },
              ...Array.from({ length: 6 }, (_, i) => ({ type: 'paragraph', text: (`Section ${i + 1}. ` + 'The kettle sat on the edge of the bench and the light crossed the stone. ').repeat(4) })),
            ],
          } });
        case '/api/public/xref/articles/' + slug + '/products':
          return route.fulfill({ json: [product] });
        case '/api/s/fixture-estate/products/lantern-white':
          return route.fulfill({ json: product });
        case '/api/people/' + contributor.id:
          return route.fulfill({ json: { ...contributor, beginnings: 'A synthetic writer profile.', links: [], articles: [], products: [], pull_quotes: [], featured_in: [] } });
        default:
          return route.fulfill({ json: [] });
      }
    });

    await page.goto(articlePath);
    await expect(page).toHaveTitle('Lantern Workshop Edition A · Teajia');
    const track = page.getByRole('region', { name: 'Article pages' });
    const position = layout === 'default'
      ? () => track.evaluate(el => el.scrollLeft)
      : () => page.evaluate(() => window.scrollY);
    for (const [name, link, href] of [
      ['byline', page.getByRole('link', { name: new RegExp(contributor.display_name) }).first(), personPath],
      ['tea', page.getByRole('link', { name: /Lantern White/ }), productPath],
    ] as const) {
      await expect(link).toHaveAttribute('href', href);
      await link.evaluate(el => {
        const panel = el.closest('section[aria-label^="Page "]');
        if (panel) panel.scrollIntoView({ block: 'nearest', inline: 'start', behavior: 'instant' });
        else el.scrollIntoView({ block: 'center', behavior: 'instant' });
      });
      await expect(link).toBeInViewport({ ratio: 0.95 });
      await expect.poll(position).toBeGreaterThan(100);
      const before = await position();
      if (name === 'byline') {
        const renderedFontSize = await link.evaluate(el =>
          parseFloat(getComputedStyle(el).fontSize) *
          Number(el.closest('.article-page-sizer')?.getAttribute('style')?.match(/--page-scale:\s*([.\d]+)/)?.[1] || 1));
        expect.soft(renderedFontSize, 'rendered byline size').toBeGreaterThanOrEqual(12);
      }
      await link.click();
      await expect(page).toHaveURL(href);
      await expect(page.getByRole('heading', { name: name === 'byline' ? contributor.display_name : product.product_name }).first()).toBeVisible();
      await page.goBack();
      await expect(page).toHaveURL(articlePath);
      await expect(page).toHaveTitle('Lantern Workshop Edition A · Teajia');
      await expect.poll(async () => Math.abs(await position() - before), { message: `${name} Back returns to position ${before}` }).toBeLessThanOrEqual(4);
      await expect(link).toBeInViewport({ ratio: 0.95 });
      await page.screenshot({ path: info.outputPath(`${layout}-${name}-returned.png`) });
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
    if (layout === 'default') {
      const pageNumber = await track.evaluate(el => Math.round(el.scrollLeft / el.clientWidth));
      const storageKey = 'teajia_article_' + slug;
      await expect.poll(() => page.evaluate(key => localStorage.getItem(key), storageKey)).toBe(String(pageNumber));
      await page.reload();
      await expect(page).toHaveTitle('Lantern Workshop Edition A · Teajia');
      await expect.poll(() => track.evaluate(el => Math.round(el.scrollLeft / el.clientWidth))).toBe(pageNumber);
    }

    await page.getByRole('link', { name: /Lantern White/ }).click();
    await expect(page).toHaveURL(productPath);
    await expect(page.getByRole('heading', { name: 'Lantern White' }).first()).toBeVisible();
    withdrawn = true;
    const recheck = page.waitForResponse(response => new URL(response.url()).pathname === '/api/articles/' + slug);
    await page.goBack();
    await expect(page).toHaveURL(articlePath);
    expect((await recheck).status()).toBe(404);
    await expect(page.getByText('Article not found', { exact: true })).toBeVisible();
    await expect(page.getByText('Lantern Workshop Edition A', { exact: true })).toHaveCount(0);
    const journal = page.getByRole('button', { name: '← Journal' });
    await expect(journal).toBeVisible();
    expect((await journal.boundingBox())?.height).toBeGreaterThanOrEqual(tapFloor());
    await page.screenshot({ path: info.outputPath(`${layout}-withdrawn.png`) });
    await journal.click();
    await expect(page).toHaveURL('/read');
  });
}
