import { expect, test } from './fixtures';
import { injectAuth, mockInventoryApi } from './helpers/inventoryMocks';

const lists = [
  { path: 'magazine', endpoint: 'admin/articles*', label: 'Spring reading',
    data: { articles: [{ id: 'spring', title: 'Spring reading', status: 'draft' }] } },
  { path: 'people', endpoint: 'customers', label: 'Lin Guest',
    data: [{ id: 'lin', name: 'Lin Guest', tags: [], type: 'customer', total_spent: 0, order_count: 0 }] },
  { path: 'collections', endpoint: 'collections', label: 'Spring selection',
    data: { collections: [{ id: 'spring', title: 'Spring selection', status: 'active', item_count: 1, thumbnails: [] }] } },
];

for (const { path, endpoint, label, data } of lists) {
  test(`the ${path} list has room for a whole row on a short phone`, async ({ page }) => {
    await page.route('**/api/**', route => route.fulfill({ json: [] }));
    await injectAuth(page);
    await mockInventoryApi(page);
    await page.route('**/api/' + endpoint, route => route.fulfill({ json: data }));
    await page.setViewportSize({ width: 568, height: 320 });
    await page.goto('/admin/' + path);
    const row = page.getByRole('button', { name: new RegExp(label) });
    await expect(row).toBeAttached();
    await page.evaluate(() => document.fonts.ready);
    const bar = page.getByTestId('bottom-tab-bar');
    await expect(bar).toBeVisible();
    for (const [width, height] of [[568, 320], [320, 360], [320, 400], [390, 844]]) {
      await page.setViewportSize({ width, height });
      // scrollIntoView can move an overflow-hidden parent that a finger cannot scroll.
      await row.evaluate(el => {
        for (let pane = el.parentElement; pane; pane = pane.parentElement) {
          if (!['auto', 'scroll'].includes(getComputedStyle(pane).overflowY)) continue;
          const rowBox = el.getBoundingClientRect();
          const view = pane.getBoundingClientRect();
          pane.scrollTop += rowBox.top - view.top - (view.height - rowBox.height) / 2;
        }
      });
      await expect(row).toBeInViewport({ ratio: 0.99 });
      const box = (await row.boundingBox())!;
      expect(box.y + box.height).toBeLessThanOrEqual((await bar.boundingBox())!.y);
      await row.click({ trial: true });
    }
  });
}
// TEMPORARY: run here once, removed with the photo spec
