import { expect, test } from './fixtures';
import type { ArticleBlock } from '../src/types';

test.use({ launchOptions: { args: ['--mute-audio'] }, serviceWorkers: 'block', reducedMotion: 'reduce' });

function defer() {
  let release = () => {};
  const pending = new Promise<void>(resolve => { release = resolve; });
  return { release, pending };
}

test('returning to a passage stays put with late or already decoded photos', async ({ page, baseURL, browserName }, info) => {
  if (info.project.use.hasTouch) await page.setViewportSize({ width: 350, height: 740 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const origin = new URL(baseURL!).origin;
  const slug = 'late-photo-fixture';
  const story = '/article/' + slug;
  const byline = '/people/fixture-researcher';
  const product = '/shop/product/paper-boat?store=fixture-tea';
  const photos = ['/fixture-photo-tall.svg', '/fixture-photo-square.svg'];
  const held = photos.map(() => defer());
  const heights = [950, 360];
  const blocks: ArticleBlock[] = [
    { type: 'cover', title: 'The Paper Boat' },
    { type: 'intro', text: 'A fictional short note about paper.' },
    ...photos.map((url, index): ArticleBlock => ({
      type: 'image', variant: 'caption_bottom', url, description: `Figure ${index + 1}`, caption: `Fictional photo ${index + 1}`,
    })),
    { type: 'product_link', title: 'Paper Boat White', href: product },
    { type: 'paragraph', text: 'The paper dried on the windowsill. '.repeat(8) },
  ];
  let returning = false;
  const arrivalOrder: number[] = [];
  const requestedOnReturn = new Set<number>();
  await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
  await page.route('**/fixture-photo-*.svg', async route => {
    const index = photos.indexOf(new URL(route.request().url()).pathname);
    expect(index).toBeGreaterThanOrEqual(0);
    if (returning) {
      requestedOnReturn.add(index);
      await held[index].pending;
      arrivalOrder.push(index);
    }
    return route.fulfill({
      contentType: 'image/svg+xml',
      headers: { 'cache-control': 'no-store' },
      body: `<svg xmlns="http://www.w3.org/2000/svg" width="360" height="${heights[index]}"><rect width="100%" height="100%" fill="#766853"/></svg>`,
    });
  });
  await page.route('**/api/**', route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    if (url.pathname === '/api/articles/' + slug) return route.fulfill({ json: {
      id: slug, slug, title: 'The Paper Boat', layout_template: 'immersive_scroll', status: 'published', tags: [],
      author_id: 'fixture-researcher', author_name: 'Rin Example', blocks,
    } });
    if (url.pathname === '/api/s/fixture-tea/products/paper-boat') return route.fulfill({ json: {
      id: 'boat', slug: 'paper-boat', product_name: 'Paper Boat White', account_slug: 'fixture-tea',
      public_path: product, status: 'Active', type: 'White', stock_grams: 64, retail_price_per_gram_usd: 0.34,
    } });
    return route.fulfill({ json: [] });
  });
  try {
    await page.goto(story);
    await expect(page.getByRole('link', { name: 'By Rin Example' })).toHaveAttribute('href', byline);
    for (const url of photos) await page.locator(`img[src="${url}"]`).evaluate(el => (el as HTMLImageElement).decode());
    const passage = page.getByRole('link', { name: /Paper Boat White/ });
    await passage.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
    await expect(passage).toBeInViewport({ ratio: 0.9 });
    const before = await passage.evaluate(el => el.getBoundingClientRect().top);
    const photoHeights = () => Promise.all(photos.map(url =>
      page.locator(`img[src="${url}"]`).evaluate(image => image.getBoundingClientRect().height)));
    const loadedHeights = await photoHeights();
    expect(await page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches)).toBe(true);
    await expect.poll(() => passage.evaluate(link => getComputedStyle(link.closest('.immersive-reveal')!).transform)).toBe('none');
    await passage.click();
    await expect(page).toHaveURL(product);
    await expect(passage).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Paper Boat White' }).first()).toBeVisible();

    returning = true;
    await page.goBack();
    await expect(page).toHaveURL(story);
    if (browserName === 'webkit') {
      // WebKit can reuse an already decoded image in this same document.
      // A missing request counts only when the displayed image really exists.
      await expect.poll(async () => {
        const ready = await Promise.all(photos.map((url, index) => requestedOnReturn.has(index) ||
          page.locator(`img[src="${url}"]`).evaluate(el => (el as HTMLImageElement).naturalWidth > 0)));
        return ready.every(Boolean);
      }).toBe(true);
    } else {
      await expect.poll(() => requestedOnReturn.size).toBe(2);
    }
    expect(await photoHeights()).toEqual(loadedHeights);
    const restoredOffset = async () => Math.abs((await passage.evaluate(el => el.getBoundingClientRect().top)) - before);
    await expect.poll(restoredOffset).toBeLessThanOrEqual(4);
    held[1].release();
    await page.locator(`img[src="${photos[1]}"]`).evaluate(el => (el as HTMLImageElement).decode());
    await expect(passage).toBeInViewport({ ratio: 0.9 });
    await expect.poll(restoredOffset).toBeLessThanOrEqual(4);
    held[0].release();
    await page.locator(`img[src="${photos[0]}"]`).evaluate(el => (el as HTMLImageElement).decode());
    expect(arrivalOrder).toEqual([1, 0].filter(index => requestedOnReturn.has(index)));
    await info.attach('photo-return-delivery', {
      contentType: 'application/json',
      body: JSON.stringify({ browserName, arrivalOrder, loadedHeights, restoredOffset: await restoredOffset() }),
    });
    await expect(passage).toBeInViewport({ ratio: 0.9 });
    await expect.poll(restoredOffset).toBeLessThanOrEqual(4);
    await page.screenshot({ path: info.outputPath('passage-after-out-of-order-photos.png') });
  } finally {
    held.forEach(photo => photo.release());
  }
});

test('the immersive reader stops dimming and animating words when reduced motion is selected', async ({ page, baseURL }, info) => {
  await page.setViewportSize(info.project.use.hasTouch ? { width: 320, height: 720 } : { width: 1280, height: 900 });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const origin = new URL(baseURL!).origin;
  const slug = 'reading-motion-fixture';
  const title = 'A quiet fictional afternoon';
  const words = 'The reader looked through the open workshop window as the paper dried. '.repeat(30).trim();
  await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
  await page.route('**/api/**', route => route.fulfill({ json: new URL(route.request().url()).pathname === '/api/articles/' + slug ? {
    id: slug, slug, title, layout_template: 'immersive_scroll', status: 'published', tags: [],
    blocks: [{ type: 'cover', title }, { type: 'paragraph', text: words, textEffect: 'scroll-highlight' }],
  } : [] }));
  await page.goto('/article/' + slug);
  await expect(page).toHaveTitle(title + ' · Teajia', { timeout: 15000 });
  const passage = page.locator('p').filter({ has: page.locator('[data-w]') });
  await expect(passage).toHaveText(words);
  const first = passage.locator('[data-w]').first();
  const last = passage.locator('[data-w]').last();
  const style = (locator: typeof first) => locator.evaluate(element => {
    const style = getComputedStyle(element);
    return { color: style.color, transition: style.transitionProperty };
  });
  const normal = await style(last);
  expect(normal.transition).toBe('color');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect.poll(() => style(last)).toEqual({ color: await passage.evaluate(el => getComputedStyle(el).color), transition: 'none' });
  await expect.poll(() => style(first)).toEqual(await style(last));
  const highlightsDuringScroll = await passage.evaluate(async element => {
    const before = [...element.querySelectorAll('[data-w].shl-on')];
    window.scrollBy({ top: element.getBoundingClientRect().top + 300, behavior: 'instant' });
    await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
    const after = [...element.querySelectorAll('[data-w].shl-on')];
    return after.length !== before.length || after.some((word, index) => word !== before[index]);
  });
  expect(highlightsDuringScroll).toBe(false);
  await first.evaluate(element => element.scrollIntoView({ block: 'center', behavior: 'instant' }));
  await expect(first).toBeInViewport();
  await page.screenshot({ path: info.outputPath('full-contrast-passage.png') });

  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await expect.poll(async () => (await style(last)).transition).toBe(normal.transition);
  await expect(passage).toHaveText(words);
});
