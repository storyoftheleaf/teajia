import { test, expect, type Page } from './fixtures';
import { openYourTable } from './helpers/navigation';

const LIVE_ARTICLE = {
  id: 'live-story',
  slug: 'live-story',
  title: 'Live Story',
  subtitle: 'A published story',
  status: 'published',
  tags: [],
  blocks: [{ type: 'paragraph', text: 'This story is publicly available.' }],
  cover_image_url: '',
  created_at: '2026-07-12T00:00:00.000Z',
  updated_at: '2026-07-12T00:00:00.000Z',
};

async function mockArticleApi(page: Page) {
  await page.route('**/api/articles/live-story', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(LIVE_ARTICLE) }),
  );
  await page.route('**/api/articles/draft-story', (route) => route.fulfill({ status: 404 }));
  await page.route('**/api/articles/missing-story', (route) => route.fulfill({ status: 404 }));
  await page.route('**/api/articles?**', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([LIVE_ARTICLE]) }),
  );
}

test.beforeEach(async ({ page }) => {
  await mockArticleApi(page);
});

test('retired magazine archive is no longer a public route', async ({ page }) => {
  await page.goto('/magazine-archive');
  await expect(page.getByRole('heading', { name: 'Page not found', exact: true })).toBeVisible();
  await expect(page.getByText('404', { exact: true })).toBeVisible();
});

test('published D1 articles remain available after archive retirement', async ({ page }) => {
  await page.goto('/article/live-story');
  await expect(page).toHaveURL('/article/live-story');
  await expect(page.getByRole('heading', { name: 'Live Story' }).first()).toBeVisible();
});

test('legacy openArticle events route Article stories by slug', async ({ page }) => {
  await page.goto('/read');
  await page.evaluate(() => window.dispatchEvent(new CustomEvent('openArticle', {
    detail: {
      story: {
        id: 'legacy-id',
        slug: 'live-story',
        title: 'Live Story',
        type: 'Article',
      },
    },
  })));

  await expect(page).toHaveURL('/article/live-story');
  await expect(page.getByRole('heading', { name: 'Live Story' }).first()).toBeVisible();
});

test('retired article destinations stay absent from public entry points', async ({ page }) => {
  await page.goto('/read');

  await expect(page.locator('a[href="/article/draft-story"]')).toHaveCount(0);
  await expect(page.locator('a[href="/article/missing-story"]')).toHaveCount(0);

  for (const slug of ['draft-story', 'missing-story']) {
    const apiResponse = page.waitForResponse((response) =>
      response.url().endsWith(`/api/articles/${slug}`),
    );
    await page.goto(`/article/${slug}`);
    expect((await apiResponse).status()).toBe(404);
    await expect(page.getByText('Article not found', { exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Live Story' })).toHaveCount(0);
  }
  await page.goto('/read');
  // Your Table is reached from the navigation, not from a button inside the
  // Read page: that entry point is gone. What still has to hold is that the
  // retired reading destinations are absent once the panel is open.
  await openYourTable(page);
  await expect(page.getByRole('link', { name: 'Saved stories' })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Reading history' })).toHaveCount(0);
});
