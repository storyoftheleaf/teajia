import { expect, test, type Page } from './fixtures';
import type { ArticleBlock } from '../src/types';

test.use({ launchOptions: { args: ['--mute-audio'] }, serviceWorkers: 'block' });
const slug = 'old-workshop-notes';
const title = 'Old Workshop Notes';
const authorName = 'Rin Example';
const contributorId = '7c978c22-a960-48dc-b8f2-0856bc8213ec';
const profile = '/people/' + contributorId;
const article = '/article/' + slug;
const photo = '/fixture-cover.svg';

async function open(page: Page, baseURL: string, layout: string, blocks: ArticleBlock[] | null | Record<string, unknown>, authorId: string | null = contributorId, bylineName = authorName) {
  const origin = new URL(baseURL).origin;
  await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
  await page.route('**/fixture-cover.svg', route => route.fulfill({
    contentType: 'image/svg+xml',
    body: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 50"><rect width="80" height="50" fill="#615343"/></svg>',
  }));
  await page.route('**/api/**', route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    if (url.pathname === '/api/articles/' + slug) return route.fulfill({ json: {
      id: slug, slug, title, subtitle: 'From a fictional workbench', cover_image_url: photo,
      author_name: bylineName, author_id: authorId, status: 'published', layout_template: layout, tags: [],
      published_at: '2025-12-09', blocks,
    } });
    if (url.pathname === '/api/people/' + contributorId) return route.fulfill({ json: {
      id: contributorId, display_name: bylineName, role: 'Writer', beginnings: 'A synthetic contributor.',
      links: [], articles: [], products: [], pull_quotes: [], featured_in: [],
    } });
    return route.fulfill({ json: [] });
  });
  await page.goto(article);
  await expect(page).toHaveTitle(title + ' · Teajia');
}

test('a coverless immersive edition shows its saved cover metadata and byline even when empty', async ({ page, baseURL }, info) => {
  await open(page, baseURL!, 'immersive_scroll', []);
  await expect(page.getByRole('heading', { name: title, level: 1 })).toBeVisible();
  await expect(page.getByText('From a fictional workbench')).toBeVisible();
  const cover = page.locator(`img[src="${photo}"]`);
  await expect(cover).toBeVisible();
  await cover.evaluate(img => (img as HTMLImageElement).decode());
  const byline = page.getByRole('link', { name: 'By ' + authorName });
  await expect(byline).toHaveAttribute('href', profile);
  await byline.click();
  await expect(page).toHaveURL(profile);
  await expect(page.getByRole('heading', { name: authorName }).first()).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('heading', { name: title, level: 1 })).toBeVisible();
  await expect(byline).toBeInViewport();
  await page.screenshot({ path: info.outputPath('legacy-immersive-cover-and-byline.png') });
});

test('a paginated legacy edition links a published contributor with an older ID', async ({ page, baseURL }) => {
  await open(page, baseURL!, 'default', [{ type: 'intro', text: 'The drawers were open.' }]);
  const byline = page.getByRole('link', { name: authorName }).first();
  await expect(byline).toHaveAttribute('href', profile);
  const track = page.getByRole('region', { name: 'Article pages' });
  await track.evaluate(el => el.scrollTo({ left: el.clientWidth, behavior: 'instant' }));
  await expect(byline).toBeInViewport();
  await byline.click();
  await expect(page).toHaveURL(profile);
  await expect(page.getByRole('heading', { name: authorName }).first()).toBeVisible();
  await page.goBack();
  await expect(byline).toBeInViewport();
});

for (const layout of ['default', 'immersive_scroll']) {
  test(`${layout} keeps a saved byline without a public profile as plain text`, async ({ page, baseURL }) => {
    await open(page, baseURL!, layout, [{ type: 'cover', title }, { type: 'intro', text: 'The drawers were open.' }], null);
    await expect(page.getByText(new RegExp(authorName)).first()).toBeVisible();
    await expect(page.getByRole('link', { name: new RegExp(authorName) })).toHaveCount(0);
  });
}


for (const layout of ['default', 'immersive_scroll']) {
  test(`${layout} opens a metadata-only legacy edition with a non-list body`, async ({ page, baseURL }) => {
    await open(page, baseURL!, layout, layout === 'default' ? null : {});
    await expect(page.getByText(title, { exact: true }).first()).toBeVisible();
    await expect(page.getByText('From a fictional workbench', { exact: true }).first()).toBeVisible();
    await expect.poll(() => page.locator(`[src="${photo}"], [style*="${photo}"]`).count()).toBeGreaterThan(0);
    await expect(page.getByRole('link', { name: new RegExp(authorName) }).first()).toHaveAttribute('href', profile);
  });
}

for (const layout of ['default', 'immersive_scroll']) {
  test(`${layout} keeps the complete long linked byline inside a narrow reader`, async ({ page, baseURL }, info) => {
    await page.setViewportSize({ width: 320, height: 740 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const fullName = 'Rin ' + 'Wuyishan'.repeat(10) + ' Example';
    await open(page, baseURL!, layout, [{ type: 'intro', text: 'The drawers were open.' }], contributorId, fullName);
    const links = page.getByRole('link', { name: layout === 'default' ? fullName : 'By ' + fullName, exact: true });
    await expect(links).toHaveCount(layout === 'default' ? 2 : 1);
    await page.evaluate(() => document.fonts.ready);
    const clipped = await links.evaluateAll(elements => elements.flatMap(element => {
      const page = element.closest('.article-page-sizer') ?? element.closest('p');
      const bounds = page!.getBoundingClientRect();
      const selection = document.createRange();
      selection.selectNodeContents(element);
      return Array.from(selection.getClientRects()).map(line =>
        Math.max(line.right - bounds.right, bounds.left - line.left, line.bottom - bounds.bottom, bounds.top - line.top));
    }));
    expect.soft(Math.max(...clipped)).toBeLessThanOrEqual(2);

    const first = links.first();
    if (layout === 'default') await page.getByRole('button', { name: 'Next page', exact: true }).click();
    else await first.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
    await expect(first).toBeInViewport();
    await expect(first).toHaveAttribute('href', profile);
    const offset = await first.evaluate(el => el.getBoundingClientRect().top);
    await first.click();
    await expect(page).toHaveURL(profile);
    await page.goBack();
    await expect(page).toHaveURL(article);
    await expect(first).toBeInViewport();
    await expect.poll(async () => Math.abs((await first.evaluate(el => el.getBoundingClientRect().top)) - offset)).toBeLessThanOrEqual(4);
    await page.screenshot({ path: info.outputPath('long-byline.png') });
  });
}
