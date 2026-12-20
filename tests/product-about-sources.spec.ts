import { expect, test } from './fixtures';

test('the Fine Leaf listing keeps its signed quote and all four sourced About sections', async ({ page }) => {
  const id = 'fd0a7d2f-7218-48a2-82c9-08cfd185f58d';
  const tea = {
    id, slug: 'fine-leaf-shou', product_name: 'Shēnxiāng Xìyè Pǔ’ěr Shúchá', given_name: 'Ginseng Fine Leaf Shou Pu’er',
    chinese_name: '參香細葉普洱熟茶', type: 'Shou Puer', form: 'Loose Leaf', year: null, status: 'Active',
    stock_grams: 500, retail_price_per_gram_usd: 1.09,
  };
  const tasting = 'This is one of those treasures I drink regularly.';
  const sources = [
    ['From the tea houses to the cellars', 'Hong Kong tea houses and cellars', 'https://yeeonteaco.com/pages/about-us'],
    ['The early years of shou', 'Menghai’s factory timeline', 'https://lzhbwg.mofcom.gov.cn/edi_ecms_web_front/thb/detail/e95f006b56c0415abda6be7945679c23'],
    ['What Fine Leaf means here', 'How two fine grades were compared', 'https://files.sciengine.com/pdfs/1002-6630/EE43945D7E3C46CDABEB8704AF8F233E.pdf#page=3'],
    ['What tasters mean by 參香', 'A taster’s 1992 shou example', 'https://archive.globalteahut.org/article/988'],
  ] as const;
  await page.route('**/api/**', async route => {
    const path = new URL(route.request().url()).pathname;
    let json: unknown = [];
    if (path.endsWith('/products/public')) json = [tea];
    else if (path.endsWith('/fine-leaf-shou')) json = tea;
    else if (path.endsWith('/selected-by')) json = { selected_by: [] };
    else if (path.endsWith('/impressions')) json = [{
      id: 'adrian-fine-leaf-quote', productId: id, text: tasting,
      attributionName: 'Adrian Rasmussen', attributionSlug: 'adrian-rasmussen', publishedAt: '2026-12-20T08:08:00Z',
    }];
    await route.fulfill({ json });
  });

  await page.goto('/shop/product/fine-leaf-shou');
  const signedNote = page.getByText(tasting);
  const byline = page.getByRole('link', { name: 'Adrian Rasmussen' });
  await expect(signedNote).toBeVisible();
  await expect(byline).toHaveAttribute('href', '/people/adrian-rasmussen');
  const about = page.getByRole('region', { name: 'About this tea' });
  await expect(about.getByRole('heading')).toHaveText(sources.map(([heading]) => heading));
  await expect(about).toContainText('the supplier’s ’70s dating');
  await expect(about).not.toContainText(/Made in the 1970s|Its grade is Gong Ting/);
  await expect(about.getByRole('link')).toHaveCount(0);
  for (const [, chip, href] of sources) {
    const button = about.getByRole('button', { name: new RegExp(chip) });
    await button.click();
    await expect(button).toHaveAttribute('aria-expanded', 'true');
    await expect(about.locator(`a[href="${href}"]`)).toBeVisible();
  }
  await expect(signedNote).toHaveText(`“${tasting}”`);
});
