import { test, expect } from './fixtures';
import { installCompassHarness } from './helpers/compassHarness';

// Curate version 2 is gone (the Curate and Waiting plan, slice 6). Every old
// address lands on the live Curate, on the place that does that job now.
const OLD_LINKS: Array<[string, RegExp]> = [
  ['/admin/compass/v2', /\/admin\/compass\?tab=library&show=waiting$/],
  ['/admin/curate/v2?tab=today', /\/admin\/compass\?tab=library&show=waiting$/],
  ['/admin/compass/v2?tab=table', /\/admin\/compass\?tab=sourcing$/],
  ['/admin/compass/v2?tab=teas&entry=e1', /\/admin\/compass\?tab=library&entry=e1$/],
  ['/admin/compass/v2?tab=vendors', /\/admin\/compass\?tab=library$/],
  ['/admin/compass/v2?tab=orders', /\/admin\/compass\?tab=buying$/],
];

for (const [from, to] of OLD_LINKS) {
  test(`an old Curate link lands in the live Curate: ${from}`, async ({ page }) => {
    await installCompassHarness(page);
    await page.goto(from, { waitUntil: 'domcontentloaded' });
    await expect(page).toHaveURL(to, { timeout: 15_000 });
    await expect(page.getByRole('tab', { name: 'Library', exact: true }).first()).toBeVisible({ timeout: 15_000 });
  });
}
