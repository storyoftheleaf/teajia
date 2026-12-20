import { expect, tapFloor, test } from './fixtures';

test.use({ viewport: { width: 320, height: 700 }, launchOptions: { args: ['--mute-audio'] }, serviceWorkers: 'block' });

for (const layout of ['default', 'immersive_scroll']) {
  test(`${layout} inline tea opens its exact lot and Back returns to the card`, async ({ page, baseURL }, info) => {
    const origin = new URL(baseURL!).origin;
    const story = '/article/lantern-lot-notes';
    const teaPath = '/shop/product/lantern-white?store=fictional-estate';
    const title = 'Notes from the Lantern Shelf';
    const image = '/__inline-lot-photo.svg';
    const finalParagraph = 'The last basket was almost empty.';
    let includeDuplicate = layout === 'immersive_scroll';
    const tea = {
      id: 'tea-lot-02', slug: 'lantern-white', product_name: 'Lantern White Second Lot',
      account_slug: 'fictional-estate', public_path: teaPath, type: 'White', status: 'Active',
      stock_grams: 60, retail_price_per_gram_usd: 0.36,
    };
    const distinctLot = {
      ...tea, id: 'tea-lot-01', account_slug: 'fictional-garden', product_name: 'Lantern White First Lot',
      public_path: '/shop/product/lantern-white?store=fictional-garden',
    };
    await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
    await page.route('**' + image, route => route.fulfill({
      contentType: 'image/svg+xml',
      body: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 90"><rect width="120" height="90" fill="tan"/><circle cx="60" cy="45" r="30" fill="olive"/></svg>',
    }));
    await page.route('**/api/**', route => {
      const url = new URL(route.request().url());
      if (url.origin !== origin) return route.abort();
      switch (url.pathname) {
        case '/api/articles/lantern-lot-notes':
          return route.fulfill({ json: {
            id: 'article-fixture-4', slug: 'lantern-lot-notes', title, layout_template: layout, status: 'published', tags: [],
            blocks: [
              { type: 'cover', title },
              ...Array.from({ length: 5 }, (_, i) => ({ type: 'paragraph', text: `Note ${i + 1}. ` + 'The white tea dried on a reed mat by the open door. '.repeat(i === 0 ? 14 : 9) })),
              { type: 'product_link', title: tea.product_name, blurb: 'The second lot dried in a shaded room.', href: teaPath, image },
              { type: 'paragraph', text: (finalParagraph + ' ').repeat(12) },
            ],
          } });
        case '/api/public/xref/articles/article-fixture-4/products':
          return route.fulfill({ json: includeDuplicate ? [tea, distinctLot] : [distinctLot] });
        case '/api/s/fictional-estate/products/lantern-white':
          return route.fulfill({ json: tea });
        case '/api/s/fictional-garden/products/lantern-white':
          return route.fulfill({ json: distinctLot });
        default:
          return route.fulfill({ json: [] });
      }
    });
    await page.goto(story);
    const inline = page.getByRole('link', { name: /Lantern White Second Lot/ });
    await expect(inline).toHaveCount(1);
    await expect(inline).toHaveAttribute('href', teaPath);
    await expect(page.getByRole('link', { name: /Lantern White First Lot/ })).toHaveAttribute('href', distinctLot.public_path);
    await inline.evaluate(el => (el.closest('[data-article-page]') ?? el).scrollIntoView({
      block: 'center', inline: 'start', behavior: 'instant',
    }));
    await expect(inline).toBeInViewport({ ratio: 0.9 });
    const linkBounds = await inline.boundingBox();
    expect(linkBounds?.width).toBeGreaterThanOrEqual(tapFloor());
    expect(linkBounds?.height).toBeGreaterThanOrEqual(tapFloor());
    const photo = page.locator(`img[src="${image}"]`);
    await expect(photo).toBeInViewport({ ratio: 0.9 });
    await expect.poll(() => photo.evaluate((element: HTMLImageElement) => element.naturalWidth)).toBeGreaterThan(0);
    const position = layout === 'default'
      ? () => page.getByRole('region', { name: 'Article pages' }).evaluate(el => el.scrollLeft)
      : () => page.evaluate(() => window.scrollY);
    const before = await position();
    expect(before).toBeGreaterThan(1500);
    await inline.click();
    await expect(page).toHaveURL(teaPath);
    await expect(page.getByRole('heading', { name: tea.product_name }).first()).toBeVisible();
    await page.goBack();
    await expect(page).toHaveURL(story);
    await expect.poll(async () => Math.abs(await position() - before)).toBeLessThanOrEqual(4);
    await expect(inline).toBeInViewport({ ratio: 0.9 });
    await page.screenshot({ path: info.outputPath('exact-lot-card-returned.png') });

    if (layout === 'default') {
      includeDuplicate = true;
      for (const oldIndex of ['6', 'continued:7']) {
        await page.evaluate(index => {
          localStorage.setItem('teajia_article_article-fixture-4', index);
          const historyWithoutPage = { ...window.history.state };
          delete historyWithoutPage.magazinePage;
          delete historyWithoutPage.magazineReturnLink;
          window.history.replaceState(historyWithoutPage, '');
        }, oldIndex);
        await page.reload();
        const ending = page.getByText(new RegExp(finalParagraph));
        await expect(ending).toBeInViewport({ ratio: 0.85 });
        await expect(inline).toHaveCount(1);
        await expect.poll(() => page.evaluate(() => localStorage.getItem('teajia_article_article-fixture-4'))).toMatch(/^inline:\d+$/);
      }
    }
  });
}
