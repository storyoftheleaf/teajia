import { expect, tapFloor, test } from './fixtures';
import { installCompassHarness } from './helpers/compassHarness';

// Keep the long parcel descriptions in the browser fixture, independent of current rates.
const routeNote = `---
id: bali-us
from: Bali
to: United States
a: bali-shop
b: us
duty: Ask the Bali carrier about clearance fees.
way: post | Pos Indonesia EMS | ~Rp 330k for 500 g, ~Rp 510k for 1 kg | 7-14 working days | | | https://example.com | Fixture
way: forwarder | Parcel consolidator (repack services) | from ~Rp 213k/kg | | | | |
way: courier | DHL or FedEx | ~Rp 1,050,000 for 1 kg (DHL Express) | 2-5 days | | | |
---`;

test.beforeEach(async ({ page }) => {
  await installCompassHarness(page);
  await page.route('**/api/logistics-map/fills', route => route.fulfill({ json: { fills: {} } }));
  await page.route('**/api/freight-bills', route => route.fulfill({ json: [] }));
  await page.route('**/data/logistics/lanes/bali-us.md*', route => route.fulfill({
    contentType: 'text/javascript', body: `export default ${JSON.stringify(routeNote)}`,
  }));
});

test('the grid keeps different duty instructions with the route they belong to', async ({ page }) => {
  const otherRoute = `---
id: australia-us
from: Australia
to: United States
a: australia
b: us
duty: Prepay with the Australian carrier.
---`;
  await page.route('**/data/logistics/lanes/australia-us.md*', route => route.fulfill({
    contentType: 'text/javascript', body: `export default ${JSON.stringify(otherRoute)}`,
  }));
  await page.goto('/admin/purchase-orders/map?routes=grid&lane=bali-us');
  const us = page.locator('.lm-gr-r').filter({ has: page.locator('[data-pick="bali-us"]') });
  const duty = page.locator('[data-lm="pass"] .lm-bd dd').first();
  await expect(duty).toHaveText('Ask the Bali carrier about clearance fees.');
  await expect(us.locator('.lm-gr-to')).toContainText('United States');
  await expect(us.locator('.lm-gr-to small')).toHaveCount(0);
  await us.locator('[data-pick="australia-us"]').click();
  await expect(duty).toHaveText('Prepay with the Australian carrier.');
});

test('shipping methods keep carrier names, costs and actions inside the lane card', async ({ page, isMobile }) => {
  await page.goto('/admin/purchase-orders/map?lane=bali-us');
  const card = page.locator('[data-lm="pass"]');
  const rows = card.locator('.lm-tt-r');
  await expect(rows).toHaveCount(3);
  await expect(rows.first()).toContainText('~Rp 330k for 500 g');
  await expect(rows.nth(1)).toContainText('Parcel consolidator (repack services)');
  await page.evaluate(() => document.fonts.ready);

  for (const width of isMobile ? [320, 340, 390] : [1320]) {
    await page.setViewportSize({ width, height: 844 });
    const overflow = await card.evaluate(el => [
      document.documentElement, el.closest('.logistics-map-page')!, el,
      ...el.querySelectorAll('.lm-tt-h span, .lm-tt-r, .lm-tt-r > span, .lm-tt-r > p'),
    ].filter(cell => cell.scrollWidth > cell.clientWidth + 1).map(cell => cell.textContent?.slice(0, 40)));
    expect(overflow, `Overflow at ${width}px`).toEqual([]);
    const clear = await rows.locator('[data-l="Cost"]').evaluateAll(costs =>
      costs.every(cost => cost.getBoundingClientRect().top >= cost.previousElementSibling!.getBoundingClientRect().bottom));
    expect(clear, `Carrier names sit above their prices at ${width}px`).toBe(true);
    const lines = await rows.last().locator('[data-l="Cost"]').evaluate(cell => {
      const amount = '1,050,000';
      const range = document.createRange();
      const start = cell.textContent!.indexOf(amount);
      range.setStart(cell.firstChild!, start);
      range.setEnd(cell.firstChild!, start + amount.length);
      return range.getClientRects().length;
    });
    expect(lines, `Keep the amount together at ${width}px`).toBe(1);
    for (const action of await rows.locator('button, a').all()) {
      const box = await action.boundingBox();
      expect(box?.height).toBeGreaterThanOrEqual(tapFloor());
      expect(box?.width).toBeGreaterThanOrEqual(tapFloor());
    }
  }
});
