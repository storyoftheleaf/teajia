import { expect, test } from './fixtures';

for (const width of [320, 390]) {
  test(`bottom nav icons have independent touch areas at ${width}px`, async ({ page }, testInfo) => {
    test.skip(!testInfo.project.use.hasTouch, 'Requires a touch browser');
    await page.setViewportSize({ width, height: 760 });
    await page.goto('/', { waitUntil: 'domcontentloaded' });

    const nav = page.getByTestId('bottom-tab-bar');
    const menu = nav.getByRole('button', { name: 'Menu', exact: true });
    const table = nav.getByRole('button', { name: /^Your Table(?:,|$)/ });
    await expect(menu).toBeInViewport();
    await expect(nav).toHaveCSS('transform', 'matrix(1, 0, 0, 1, 0, 0)');

    for (const button of [menu, table]) {
      const hit = await button.evaluate((element) => {
        const { x, y, width, height } = element.getBoundingClientRect();
        const left = Math.ceil(x);
        const top = Math.ceil(y + (height - 44) / 2);
        const missed = [];
        for (let dx = 0; dx < 44; dx += 1) {
          for (let dy = 0; dy < 44; dy += 1) {
            if (document.elementFromPoint(left + dx, top + dy)?.closest('button') !== element) {
              missed.push([dx, dy]);
            }
          }
        }
        return { width, height, missed: missed.length };
      });
      expect(hit.width).toBeGreaterThanOrEqual(44);
      expect(hit.height).toBeGreaterThanOrEqual(44);
      expect(hit.missed).toBe(0);
    }

    // The inner edges used to fall outside the real icon buttons.
    const menuBox = (await menu.boundingBox())!;
    await page.touchscreen.tap(menuBox.x + menuBox.width - 2, menuBox.y + menuBox.height / 2);
    await expect(page.getByTestId('site-menu')).toBeVisible();

    await page.goto('/', { waitUntil: 'domcontentloaded' });
    const tableBox = (await table.boundingBox())!;
    await page.touchscreen.tap(tableBox.x + 2, tableBox.y + tableBox.height / 2);
    await expect(page).toHaveURL(/\/account\/?$/);

    for (const [name, path] of [['Read', /\/read\/?$/], ['Shop', /\/shop\/?$/]] as const) {
      await page.goto('/', { waitUntil: 'domcontentloaded' });
      const label = nav.getByRole('button', { name, exact: true }).locator('span');
      await label.tap();
      await expect(page).toHaveURL(path);
    }
  });
}
