import { expect, test } from './fixtures';

test.use({ launchOptions: { args: ['--mute-audio'] }, serviceWorkers: 'block', reducedMotion: 'reduce' });
const slug = 'colophon-fixture';
const title = 'A fictional edition with a long colophon';
const credits = Array.from({ length: 32 }, (_, index) =>
  `Synthetic credit ${index + 1}. Archive team, photographs, interviews and transcription for the fictional workshop entry.`);
const catalogueId = 'fixture-archive-mark-' + 'aB七0'.repeat(45);
const lastCredit = 'Final synthetic photograph credit, approved as written.';
const following = 'The archive ends under the fictional workshop window.';

for (const layout of ['default', 'immersive_scroll']) {
  test(`${layout} preserves all long colophon credits in reading order`, async ({ page, baseURL }, info) => {
    if (info.project.use.hasTouch) await page.setViewportSize({ width: 320, height: 720 });
    const origin = new URL(baseURL!).origin;
    await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
    await page.route('**/api/**', route => route.fulfill({ json: new URL(route.request().url()).pathname === '/api/articles/' + slug ? {
      id: slug, slug, title, layout_template: layout, status: 'published', tags: [],
      blocks: [
        { type: 'cover', title },
        { type: 'back_matter', variant: 'copyright', lines: [...credits, catalogueId, lastCredit] },
        { type: 'paragraph', text: following },
      ],
    } : [] }));
    await page.goto('/article/' + slug);
    await expect(page).toHaveTitle(title + ' · Teajia', { timeout: 15000 });
    const credit = page.getByText(lastCredit, { exact: true });
    await expect(credit).toHaveCount(1);
    const visibleWords = await page.getByText(/Synthetic credit \d+\.|Final synthetic photograph/).evaluateAll(nodes => {
      return nodes.every(node => {
        const area = node.closest('.article-page-sizer')?.getBoundingClientRect();
        if (!area) return true;
        const words = document.createRange();
        words.selectNodeContents(node);
        return Array.from(words.getClientRects()).every(line => line.top >= area.top - 1 && line.bottom <= area.bottom + 1
          && line.left >= area.left - 1 && line.right <= area.right + 1);
      });
    });
    expect.soft(visibleWords).toBe(true);
    const id = page.getByText(catalogueId, { exact: true });
    if (await id.count()) {
      expect.soft(await id.evaluate(node => {
        const range = document.createRange();
        range.selectNodeContents(node);
        const visible = node.closest('.article-page-sizer')?.getBoundingClientRect();
        return Array.from(range.getClientRects()).every(rectangle => rectangle.right <= (visible?.right ?? innerWidth) + 1);
      })).toBe(true);
    }
    if (layout === 'default') {
      await credit.evaluate(node => node.closest('section')!.scrollIntoView({ block: 'nearest', inline: 'start', behavior: 'instant' }));
    } else {
      await credit.evaluate(node => node.scrollIntoView({ block: 'center', behavior: 'instant' }));
    }
    await expect(credit).toBeInViewport({ ratio: 0.85 });
    expect(await page.getByText(/^Synthetic credit \d+\./).allTextContents()).toEqual(credits);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      await page.evaluate(() => document.documentElement.clientWidth),
    );
    await page.screenshot({ path: info.outputPath('ending-credits.png') });
    if (layout === 'default') {
      const number = await credit.evaluate(element => element.closest('section')!.getAttribute('aria-label')!.match(/^Page (\d+)/)![1]);
      await expect(page.getByRole('slider', { name: 'Reading progress' })).toHaveAttribute('aria-valuenow', number);
      await page.reload();
      await expect(credit).toBeInViewport({ ratio: 0.85 });
      await page.evaluate(slug => {
        const historyEntry = { ...window.history.state };
        delete historyEntry.magazinePage;
        window.history.replaceState(historyEntry, '');
        // Old long-text coordinates had no continuation cards for credits.
        localStorage.setItem('teajia_article_' + slug, 'text:2');
      }, slug);
      await page.reload();
      await expect(page.getByText(following, { exact: true })).toBeInViewport({ ratio: 0.85 });
    }
  });
}
