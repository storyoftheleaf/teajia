import { expect, test, type Locator, type Page } from './fixtures';

test.use({ viewport: { width: 340, height: 730 }, launchOptions: { args: ['--mute-audio'] }, serviceWorkers: 'block' });

const subject = 'fictional-ceramicist';
const slug = 'paper-kiln-almanac';
const title = 'Paper Kiln Almanac';
const quote = 'Old clay can hold the sound of rain.';
const profile = '/people/' + subject;
const anchor = 'quote-' + subject;
const quotedArticle = '/article/' + slug + '#' + anchor;
const teaPath = '/shop/product/old-kiln-white?store=fixture-tea';
const tea = {
  id: 'fixture-kiln', slug: 'old-kiln-white', product_name: 'Old Kiln White', account_slug: 'fixture-tea',
  public_path: teaPath, type: 'White', status: 'Active', stock_grams: 60, retail_price_per_gram_usd: 0.34,
};

async function setup(page: Page, url: string, layout: string, includeBlock: boolean, waitForReferences?: () => Promise<void> | undefined) {
  const origin = new URL(url).origin;
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
  await page.route('**/api/**', async route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    if (url.pathname === '/api/articles/' + slug) return route.fulfill({ json: {
      id: slug, slug, title, layout_template: layout, status: 'published', tags: [],
      author_name: 'Ari Example', author_id: subject, pull_quote: quote, pull_quote_subject: subject,
      blocks: [
        { type: 'cover', title },
        { type: 'intro', text: 'A synthetic kiln story.' },
        ...Array.from({ length: 5 }, () => ({ type: 'paragraph', text: 'The shutter was wedged open. '.repeat(15) })),
        ...(includeBlock ? [{ type: 'quote', text: quote }] : []),
        { type: 'epilogue', text: 'I wrote down the colour of the clay. '.repeat(9) },
      ],
    } });
    if (url.pathname === '/api/people/' + subject) return route.fulfill({ json: {
      id: subject, display_name: 'Ari Example', role: 'Ceramicist', beginnings: 'A synthetic workshop profile.',
      links: [], articles: [], products: [], featured_in: [],
      pull_quotes: [{ article_slug: slug, article_title: title, article_subtitle: 'About the workbench.', pull_quote: quote, quote_anchor: anchor }],
    } });
    if (url.pathname === '/api/public/xref/articles/' + slug + '/products') {
      await waitForReferences?.();
      return route.fulfill({ json: [tea] });
    }
    if (url.pathname === '/api/s/fixture-tea/products/old-kiln-white') return route.fulfill({ json: tea });
    return route.fulfill({ json: [] });
  });
}

for (const layout of ['default', 'immersive_scroll']) {
  test(`${layout} opens a contributor quotation from the profile and a cold link`, async ({ page, baseURL }, info) => {
    await setup(page, baseURL!, layout, true);
    await page.goto(profile);
    const words = page.getByRole('link', { name: new RegExp(title) });
    await expect(words).toHaveAttribute('href', quotedArticle);
    await words.click();
    await expect(page).toHaveURL(quotedArticle);
    const passage = page.locator('#' + anchor).getByText(quote, { exact: true });
    await expect(passage).toBeInViewport({ ratio: 0.9 });
    await expect(page.locator('#' + anchor)).toBeFocused();
    await page.screenshot({ path: info.outputPath('profile-to-quote.png') });

    // A saved cover must not override an explicit passage link.
    await page.evaluate(key => localStorage.setItem(key, '0'), 'teajia_article_' + slug);
    await page.reload();
    await expect(passage).toBeInViewport({ ratio: 0.9 });
  });
}

for (const layout of ['default', 'immersive_scroll']) {
  test(`${layout} focuses a fresh quotation when the browser first refuses focus`, async ({ page, baseURL }) => {
    await setup(page, baseURL!, layout, true);
    await page.addInitScript((id) => {
      const attempted = new WeakSet<HTMLElement>();
      const focus = HTMLElement.prototype.focus;
      HTMLElement.prototype.focus = function (options) {
        // Emulate a browser that has committed the passage before it can focus it.
        if (this.id === id && !attempted.has(this)) {
          attempted.add(this);
          this.dataset.focusFirstRefused = 'true';
          return;
        }
        focus.call(this, options);
      };
    }, anchor);
    await page.goto(profile);
    const articleLink = page.getByRole('link', { name: new RegExp(title) });
    await articleLink.focus();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(quotedArticle);
    const passage = page.locator('#' + anchor);
    await expect(passage).toHaveAttribute('data-focus-first-refused', 'true');
    await expect(passage).toBeFocused();
    await expect(passage).toBeInViewport({ ratio: 0.9 });
  });
}

test('an older immersive article without a matching block still opens its approved pull quote', async ({ page, baseURL }) => {
  await setup(page, baseURL!, 'immersive_scroll', false);
  await page.goto(quotedArticle);
  const passage = page.locator('#' + anchor).getByText(quote, { exact: true });
  await expect(passage).toBeInViewport({ ratio: 0.9 });
  await expect(page.locator('#' + anchor)).toHaveCount(1);
});

for (const layout of ['default', 'immersive_scroll']) {
  test(`${layout} Back preserves the position after reading beyond a quotation link`, async ({ page, baseURL }) => {
    let delayedReferences: Promise<void> | undefined;
    await setup(page, baseURL!, layout, true, () => delayedReferences);
    await page.goto(quotedArticle);
    const link = page.getByRole('link', { name: /Old Kiln White/ });
    await expect(link).toHaveAttribute('href', teaPath);
    await link.evaluate(el => {
      const panel = el.closest('section[aria-label^="Page "]');
      if (panel) panel.scrollIntoView({ inline: 'start', block: 'nearest', behavior: 'instant' });
      else el.scrollIntoView({ block: 'center', behavior: 'instant' });
    });
    await expect(link).toBeInViewport({ ratio: 0.9 });
    const track = page.getByRole('region', { name: 'Article pages' });
    const position = layout === 'default' ? () => track.evaluate(el => el.scrollLeft) : () => page.evaluate(() => window.scrollY);
    const before = await position();
    await link.click();
    await expect(page).toHaveURL(teaPath);
    await expect(page.getByRole('heading', { name: tea.product_name }).first()).toBeVisible();
    let deliverReferences!: () => void;
    delayedReferences = new Promise<void>(resolve => { deliverReferences = resolve; });
    try {
      await page.goBack();
      await expect(page).toHaveURL(quotedArticle);
      await expect(link).toHaveCount(0);
    } finally {
      deliverReferences();
    }
    await expect.poll(async () => Math.abs(await position() - before)).toBeLessThanOrEqual(4);
    await expect(link).toBeInViewport({ ratio: 0.9 });
  });
}

for (const layout of ['default', 'immersive_scroll']) {
  test(`${layout} returns to each distinct reading position when the same edition appears twice in history`, async ({ page, baseURL }, info) => {
    await setup(page, baseURL!, layout, true);
    await page.goto(quotedArticle);
    await expect(page.locator('#' + anchor)).toBeFocused();
    const track = page.getByRole('region', { name: 'Article pages' });
    const position = layout === 'default'
      ? () => track.evaluate(el => el.scrollLeft)
      : () => page.evaluate(() => window.scrollY);
    const positionAt = async (location: Locator) => {
      await location.evaluate(el => {
        const panel = el.closest('section[aria-label^="Page "]');
        if (panel) panel.scrollIntoView({ inline: 'start', block: 'nearest', behavior: 'instant' });
        else el.scrollIntoView({ block: 'center', behavior: 'instant' });
      });
      await expect(location).toBeInViewport({ ratio: 0.85 });
      return position();
    };

    const byline = page.getByRole('link', { name: /Ari Example/ }).first();
    const firstPlace = await positionAt(byline);
    await byline.evaluate(el => el.focus({ preventScroll: true }));
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(profile);
    await page.getByRole('link', { name: new RegExp(title) }).click();
    await expect(page).toHaveURL(quotedArticle);
    await expect(page.locator('#' + anchor)).toBeFocused();
    const linkedTea = page.getByRole('link', { name: /Old Kiln White/ });
    const secondPlace = await positionAt(linkedTea);
    expect(Math.abs(secondPlace - firstPlace)).toBeGreaterThan(100);
    await linkedTea.evaluate(el => el.focus({ preventScroll: true }));
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(teaPath);
    await page.goBack();
    await expect(page).toHaveURL(quotedArticle);
    await expect(linkedTea).toBeFocused();
    await expect(linkedTea).toBeInViewport({ ratio: 0.85 });
    await page.screenshot({ path: info.outputPath('keyboard-return-to-tea.png') });

    await page.goBack();
    await expect(page).toHaveURL(profile);
    await page.goBack();
    await expect(page).toHaveURL(quotedArticle);
    await expect.poll(async () => Math.abs(await position() - firstPlace)).toBeLessThanOrEqual(4);
    await expect(byline).toBeInViewport({ ratio: 0.85 });
    await expect(byline).toBeFocused();

    await page.goForward();
    await expect(page).toHaveURL(profile);
    await page.goForward();
    await expect(page).toHaveURL(quotedArticle);
    await expect.poll(async () => Math.abs(await position() - secondPlace)).toBeLessThanOrEqual(4);
    await expect(linkedTea).toBeInViewport({ ratio: 0.85 });
  });
}
