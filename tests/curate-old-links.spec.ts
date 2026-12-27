import { test, expect } from './fixtures';
import { installCompassHarness } from './helpers/compassHarness';

// Curate's own page closed on 2026-12-27: Stock does its work. Every address it
// ever had opens Stock on the place that does that job now.
const OLD_LINKS: Array<[string, RegExp]> = [
  ['/admin/compass', /\/admin\/stock\?view=samples$/],
  ['/admin/compass?tab=library&show=waiting', /\/admin\/stock\?view=needs$/],
  ['/admin/compass?tab=buying', /\/admin\/stock\?view=way$/],
  ['/admin/compass-current', /\/admin\/stock\?view=samples$/],
  ['/admin/compass/v2', /\/admin\/stock\?view=needs$/],
  ['/admin/curate/v2?tab=orders', /\/admin\/stock\?view=way$/],
];

for (const [from, to] of OLD_LINKS) {
  test(`an old Curate link opens Stock: ${from}`, async ({ page }) => {
    await installCompassHarness(page);
    await page.goto(from, { waitUntil: 'domcontentloaded' });
    await expect(page).toHaveURL(to, { timeout: 15_000 });
    await expect(page.getByRole('tab', { name: 'Library', exact: true })).toHaveCount(0);
  });
}

test('an old link to add a tea opens Bring in over Stock', async ({ page }) => {
  await installCompassHarness(page);
  await page.goto('/admin/compass?tab=sourcing', { waitUntil: 'domcontentloaded' });
  await expect(page).toHaveURL(/\/admin\/stock\?bring=1$/, { timeout: 15_000 });
  await expect(page.getByRole('dialog', { name: 'Bring in' })).toBeVisible({ timeout: 15_000 });
});

test("an old link to a tea's record opens it in Stock", async ({ page }) => {
  await installCompassHarness(page);
  await page.goto('/admin/compass/v2?tab=teas&entry=e1', { waitUntil: 'domcontentloaded' });
  await expect(page).toHaveURL(/\/admin\/stock\?view=samples&panel=curate%3Ae1$/, { timeout: 15_000 });
});
