import { expect, test } from './fixtures';

test.use({ viewport: { width: 340, height: 730 }, launchOptions: { args: ['--mute-audio'] }, serviceWorkers: 'block' });

const slug = 'synthetic-revision-reference';
const article = '/article/' + slug;
const publicArticle = '/api/articles/' + slug;
const publicTeaReferences = '/api/public/xref/articles/' + slug + '/products';
const original = 'Synthetic first public edition';
const replacement = 'Synthetic replacement edition';
const oldTea = { id: 'old-paper-tea', name: 'Old Paper Tea', public_path: '/shop/product/old-paper-tea?store=fixture' };
const newTea = { id: 'new-paper-tea', name: 'New Paper Tea', public_path: '/shop/product/new-paper-tea?store=fixture' };

function defer() {
  let resolve!: () => void;
  const pending = new Promise<void>(done => { resolve = done; });
  return { pending, resolve };
}

for (const layout of ['default', 'immersive_scroll']) {
  test(`${layout} never shows old attached teas after publication resumes`, async ({ page, baseURL }) => {
    const origin = new URL(baseURL!).origin;
    if (!['127.0.0.1', 'localhost', '[::1]'].includes(new URL(origin).hostname)) throw new Error('Use a local fixture.');
    await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
    let title = original;
    let revision = '2026-12-08T00:00:00Z';
    let teas = [oldTea];
    let failed = false;
    const requestKeys: (string | null)[] = [];
    let delay: ReturnType<typeof defer> | undefined;
    await page.route('**/api/**', async route => {
      const url = new URL(route.request().url());
      if (url.pathname === publicArticle) return route.fulfill({ json: {
        id: slug, slug, title, status: 'published', updated_at: revision, layout_template: layout, tags: [],
        blocks: [{ type: 'cover', title }, { type: 'intro', text: 'A synthetic introduction to paper.' }],
      } });
      if (url.pathname === publicTeaReferences) {
        requestKeys.push(url.searchParams.get('_editorial_check'));
        await delay?.pending;
        if (failed) return route.fulfill({ status: 503, json: { error: 'Synthetic reference interruption' } });
        return route.fulfill({ json: teas });
      }
      return route.fulfill({ json: [] });
    });

    await page.goto(article);
    await expect(page.getByRole('link', { name: new RegExp(oldTea.name) })).toHaveAttribute('href', oldTea.public_path);
    title = replacement;
    revision = '2026-12-08T00:01:00Z';
    teas = [newTea];
    delay = defer();
    const restore = () => page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })));
    try {
      await restore();
      await expect(page.getByText(replacement, { exact: true }).first()).toBeVisible();
      await expect(page.getByRole('link', { name: new RegExp(oldTea.name) })).toHaveCount(0);
      await expect(page.getByRole('link', { name: new RegExp(newTea.name) })).toHaveCount(0);
    } finally {
      delay.resolve();
    }
    await expect(page.getByRole('link', { name: new RegExp(newTea.name) })).toHaveAttribute('href', newTea.public_path);

    // A relation can be removed without changing the edition's article row.
    failed = true;
    const unavailable = page.waitForResponse(response => new URL(response.url()).pathname === publicTeaReferences && response.status() === 503);
    await restore();
    await expect(page.getByRole('link', { name: new RegExp(newTea.name) })).toHaveCount(0);
    await unavailable;
    await expect(page.getByText(replacement, { exact: true }).first()).toBeVisible();
    failed = false;
    teas = [];
    const refreshed = page.waitForResponse(response => new URL(response.url()).pathname === publicTeaReferences && response.ok());
    await page.evaluate(() => window.dispatchEvent(new Event('online')));
    await refreshed;
    await expect(page.getByRole('link', { name: new RegExp(newTea.name) })).toHaveCount(0);
    expect(requestKeys.length).toBeGreaterThanOrEqual(4);
    expect(requestKeys.every(Boolean)).toBe(true);
    expect(new Set(requestKeys).size).toBe(requestKeys.length);
  });
}

for (const layout of ['default', 'immersive_scroll']) {
  test(`${layout} keeps a reader at the same attached tea through a delayed successful check`, async ({ page, baseURL }, info) => {
    const origin = new URL(baseURL!).origin;
    if (!['127.0.0.1', 'localhost', '[::1]'].includes(new URL(origin).hostname)) throw new Error('Use a local fixture.');
    await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
    const teas = Array.from({ length: 13 }, (_, index) => ({
      id: 'paper-' + index, name: 'Synthetic Paper Lot ' + index, public_path: '/shop/product/paper-' + index + '?store=fixture',
    }));
    let delay: ReturnType<typeof defer> | undefined;
    await page.route('**/api/**', async route => {
      const url = new URL(route.request().url());
      if (url.pathname === publicArticle) return route.fulfill({ json: {
        id: slug, slug, title: original, status: 'published', layout_template: layout, tags: [],
        blocks: [{ type: 'cover', title: original }, { type: 'intro', text: 'A synthetic introduction to paper.' }],
      } });
      if (url.pathname === publicTeaReferences) {
        await delay?.pending;
        return route.fulfill({ json: teas });
      }
      return route.fulfill({ json: [] });
    });
    await page.goto(article);
    const reference = page.getByRole('link', { name: 'Synthetic Paper Lot 12', exact: true });
    await reference.evaluate(el => el.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' }));
    await expect(reference).toBeInViewport({ ratio: 0.8 });
    const track = page.getByRole('region', { name: 'Article pages' });
    const position = layout === 'default'
      ? () => track.evaluate(el => el.scrollLeft)
      : () => page.evaluate(() => window.scrollY);
    const before = await position();
    delay = defer();
    try {
      await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })));
      await expect(reference).toHaveCount(0);
      if (layout === 'default') await page.screenshot({ path: info.outputPath('pending-linked-teas.png') });
    } finally {
      delay.resolve();
    }
    await expect(reference).toBeInViewport({ ratio: 0.8 });
    await expect.poll(async () => Math.abs((await position()) - before)).toBeLessThanOrEqual(4);
  });
}

for (const layout of ['default', 'immersive_scroll']) {
  test(`${layout} keeps every long attached tea readable and returns from the exact lot`, async ({ page, baseURL }, info) => {
    await page.setViewportSize(info.project.use.hasTouch ? { width: 320, height: 700 } : { width: 1280, height: 900 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const origin = new URL(baseURL!).origin;
    const part = 'Synthetic attached lot ';
    const teas = Array.from({ length: 7 }, (_, index) => ({
      id: 'long-lot-' + index,
      name: part + (index + 1) + ' ' + 'WuyishanWorkshop'.repeat(8),
      origin_region: 'A fictional valley with a long provenance label and its corresponding hillside described in the saved reference.',
      public_path: '/shop/product/long-lot-' + index + '?store=second-fixture',
    }));
    await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
    let delayed: ReturnType<typeof defer> | undefined;
    await page.route('**/api/**', async route => {
      const url = new URL(route.request().url());
      if (url.pathname === publicArticle) return route.fulfill({ json: {
        id: slug, slug, title: original, status: 'published', layout_template: layout, tags: [],
        blocks: [{ type: 'cover', title: original }, { type: 'paragraph', text: 'The fictional kettle cooled.' }],
      } });
      if (url.pathname === publicTeaReferences) {
        await delayed?.pending;
        return route.fulfill({ json: teas });
      }
      const lot = teas.find(tea => url.pathname === '/api/s/second-fixture/products/' + tea.id);
      if (lot) return route.fulfill({ json: {
        id: lot.id, slug: lot.id, product_name: lot.name, account_slug: 'second-fixture',
        public_path: lot.public_path, status: 'Active', type: 'White', stock_grams: 40, retail_price_per_gram_usd: 1,
      } });
      return route.fulfill({ json: [] });
    });
    await page.goto(article);
    const links = page.getByRole('link', { name: new RegExp('^' + part) });
    await expect(links).toHaveCount(teas.length);
    await page.evaluate(() => document.fonts.ready);
    const clipped = await links.evaluateAll(elements => elements.flatMap(element => {
      const box = element.closest('.article-page-sizer') ?? element.closest('section');
      const bounds = box!.getBoundingClientRect();
      const enclosingRow = element.closest('li')!;
      const range = document.createRange();
      range.selectNodeContents(enclosingRow);
      return Array.from(range.getClientRects(), line =>
        Math.max(bounds.left - line.left, line.right - bounds.right, bounds.top - line.top, line.bottom - bounds.bottom));
    }));
    expect.soft(Math.max(...clipped)).toBeLessThanOrEqual(2);

    const expected = teas[5];
    const selected = links.nth(5);
    if (layout === 'default') {
      await selected.evaluate(el => el.closest('section')!.scrollIntoView({ block: 'nearest', inline: 'start', behavior: 'instant' }));
    } else {
      await selected.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
    }
    await expect(selected).toBeInViewport({ ratio: 0.8 });
    const before = await selected.evaluate(el => el.getBoundingClientRect().top);
    await expect(selected).toHaveAttribute('href', expected.public_path);
    await selected.click();
    await expect(page).toHaveURL(expected.public_path);
    await page.goBack();
    await expect(page).toHaveURL(article);
    await expect(selected).toBeInViewport({ ratio: 0.8 });
    await expect.poll(async () => Math.abs((await selected.evaluate(el => el.getBoundingClientRect().top)) - before)).toBeLessThanOrEqual(4);
    const slider = page.getByRole('slider', { name: 'Reading progress' });
    const total = layout === 'default' ? await slider.getAttribute('aria-valuemax') : null;
    const active = layout === 'default' ? await slider.getAttribute('aria-valuenow') : null;
    delayed = defer();
    try {
      await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })));
      await expect(links).toHaveCount(0);
      if (layout === 'default') {
        await expect(slider).toHaveAttribute('aria-valuemax', total!);
        await expect(slider).toHaveAttribute('aria-valuenow', active!);
      }
    } finally {
      delayed.resolve();
    }
    await expect(selected).toBeInViewport({ ratio: 0.8 });
    await expect.poll(async () => Math.abs((await selected.evaluate(el => el.getBoundingClientRect().top)) - before)).toBeLessThanOrEqual(4);
    await page.screenshot({ path: info.outputPath('long-attached-tea.png') });
  });
}
