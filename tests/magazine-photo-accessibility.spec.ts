import { expect, test } from './fixtures';
import type { ArticleBlock } from '../src/types';

test.use({ launchOptions: { args: ['--mute-audio'] }, serviceWorkers: 'block', reducedMotion: 'reduce' });
const images = ['/fixture-ceramic-first.svg', '/fixture-ceramic-second.svg'];
const variants = ['full_bleed', 'caption_bottom', 'split_vertical', 'film_strip', 'circle_mask', 'arch_mask', 'polaroid_scatter', 'book_plate', 'pinned_hero', 'film_strip'] as const;

function captionAt(index: number) {
  return index === 3
    ? 'Synthetic photograph credit 4. A light changed over the workbench as the two fictional images were recorded.'
    : `Synthetic photograph credit ${index + 1}`;
}

for (const layout of ['default', 'immersive_scroll']) {
  test(`${layout} presents each saved photograph description separately from its caption`, async ({ page, baseURL }, info) => {
    if (info.project.use.hasTouch) await page.setViewportSize({ width: 320, height: 700 });
    const origin = new URL(baseURL!).origin;
    const slug = 'ceramics-with-captions-fixture';
    const title = 'Photographs from a fictional workshop';
    const blocks: ArticleBlock[] = [
      { type: 'cover', title },
      ...variants.map((variant, index): ArticleBlock => ({
        type: 'image', variant, url: images[0], images: index === variants.length - 1 ? [] : images, description: `Synthetic visual description ${index + 1}`,
        caption: captionAt(index),
      })),
    ];
    await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
    await page.route('**/fixture-ceramic-*.svg', route => route.fulfill({
      contentType: 'image/svg+xml',
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="320" height="400"><rect width="320" height="400" fill="#7d6651"/></svg>',
    }));
    await page.route('**/api/**', route => route.fulfill({ json: new URL(route.request().url()).pathname === '/api/articles/' + slug ? {
      id: slug, slug, title, layout_template: layout, status: 'published', tags: [], blocks,
    } : [] }));
    await page.goto('/article/' + slug);
    await expect(page).toHaveTitle(title + ' · Teajia', { timeout: 15000 });
    for (const [index, variant] of variants.entries()) {
      const image = page.getByRole('img', { name: `Synthetic visual description ${index + 1}`, exact: true });
      const credit = page.getByText(captionAt(index), { exact: true });
      expect.soft(await image.count(), `description for ${variant}`).toBe(1);
      expect.soft(await credit.count(), `caption for ${variant}`).toBe(1);
      if (await credit.count() !== 1) continue;
      await credit.scrollIntoViewIfNeeded();
      await expect(credit).toBeInViewport({ ratio: 0.95 });
      if (index !== 3) continue;
      if (layout === 'default') {
        expect(await credit.evaluate(element => {
          const card = element.closest('.article-page-frame')!;
          const imprint = [...card.querySelectorAll('span')].find(span => span.textContent === 'Teajia')!;
          const words = document.createRange();
          words.selectNodeContents(element);
          const lines = Array.from(words.getClientRects());
          const mark = imprint.getBoundingClientRect();
          return lines.length > 0 && lines.every(line => line.height >= 11 && line.bottom < mark.top);
        })).toBe(true);
      }
      await page.screenshot({ path: info.outputPath('gallery-caption.png') });
    }
  });
}
