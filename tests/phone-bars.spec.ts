import { expect, test, type Page } from './fixtures';
import { primaryNav } from './helpers/navigation';
import { IPHONE, openPhoneShop } from './helpers/phoneShop';

// The bars and the clock on a shop owner's iPhone (Adrian, 2026-12-30): the
// bar over the navigation is a square brown plate just above it, a full-screen
// sheet starts under the clock, and no letter loses its tail to an ellipsis box.

const material = (page: Page, testId: string) => page.getByTestId(testId).evaluate(el => {
  const { left, right, top, bottom, height } = el.getBoundingClientRect();
  const { backgroundColor, borderTopLeftRadius } = getComputedStyle(el);
  return { left, right, top, bottom, height, look: { backgroundColor, borderTopLeftRadius } };
});
/** The square plate: warm brown in the dark, warm cream in the light, one small gap above the navigation. */
const PLATE = {
  dark: { backgroundColor: 'rgb(50, 46, 41)', borderTopLeftRadius: '12px' },
  light: { backgroundColor: 'rgb(228, 221, 211)', borderTopLeftRadius: '12px' },
};
const standsOnNav = async (page: Page, testId: string, theme: 'dark' | 'light') => {
  const [bar, nav] = [await material(page, testId), await material(page, 'bottom-tab-bar')];
  expect(bar.look).toEqual(PLATE[theme]);
  expect([bar.left, page.viewportSize()!.width - bar.right, bar.height]).toEqual([8, 8, 56]);
  expect(nav.top - bar.bottom).toBeCloseTo(8, 0);
};

for (const theme of ['dark', 'light'] as const) {
  test(`the quick starts are a square plate just above the navigation in ${theme}`, async ({ page }) => {
    await openPhoneShop(page, { theme });
    await page.goto('/account');
    await expect(page.locator('html')).toHaveClass(new RegExp(`\\b${theme}\\b`));
    await expect(page.getByTestId('ledger-starts')).toBeVisible();
    // The navigation slides up as the page opens: measure it once it rests.
    await expect(async () => {
      await standsOnNav(page, 'ledger-starts', theme);
    }).toPass({ timeout: 10_000 });
  });
}

test('every quick start keeps its word whole and a full tap on narrow phones', async ({ page }) => {
  await openPhoneShop(page);
  await page.goto('/account');
  const bar = page.getByTestId('ledger-starts');
  await expect(bar).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  for (const width of [320, 360, 375, 393, 430]) {
    await page.setViewportSize({ width, height: 844 });
    await expect.poll(() => bar.evaluate(el => {
      const cells = [...el.querySelectorAll('a, button')].map(cell => {
        const words = document.createRange();
        words.selectNodeContents(cell);
        return { cell: cell.getBoundingClientRect(), words: words.getBoundingClientRect(), label: cell.getAttribute('aria-label') };
      });
      const faults = cells.filter(({ cell, words }) => cell.width < 44 || cell.height < 44 || words.width > cell.width).map(({ label }) => label);
      return { count: cells.length, faults, wide: document.documentElement.scrollWidth > innerWidth };
    }), { message: `quick starts at ${width}px` }).toEqual({ count: 6, faults: [], wide: false });
  }
});

test('no cut line on Your Table clips its letters, and an ask says itself in two lines', async ({ page }) => {
  await openPhoneShop(page);
  await page.goto('/account');
  const ledger = page.getByTestId('your-table-ledger');
  await expect(ledger.getByText('Yugi Gray')).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  const clipped = await ledger.evaluate(el => [...el.querySelectorAll<HTMLElement>('.truncate')]
    .filter(line => line.scrollHeight > line.clientHeight + 1).map(line => line.textContent));
  expect(clipped).toEqual([]);
  const long = ledger.getByText(/Offers an article/);
  expect(await long.evaluate(line => Math.round(line.getBoundingClientRect().height / parseFloat(getComputedStyle(line).lineHeight)))).toBe(2);
});

test('the invoice opens under the clock and its bar stands just above the navigation', async ({ page }) => {
  await openPhoneShop(page);
  await page.goto('/admin/activity?tab=orders&qi=1');
  await expect(page.getByTestId('tea-pick-row').first()).toBeVisible();
  await expect(primaryNav(page)).toBeVisible();
  await expect(async () => {
    for (const control of [page.getByRole('button', { name: 'Close', exact: true }), page.getByTestId('invoice-number'), page.getByRole('textbox', { name: 'Customer name' })]) {
      expect((await control.boundingBox())!.y).toBeGreaterThanOrEqual(IPHONE.top);
    }
    await standsOnNav(page, 'invoice-plate', 'dark');
  }).toPass({ timeout: 10_000 });
  // Teas on it: the tiles overlap by an edge, never across the mark in the middle, and Review stays whole.
  for (const row of [0, 1, 2]) await page.getByTestId('tea-pick-row').nth(row).getByRole('button', { name: /add/i }).first().click();
  for (const width of [320, IPHONE.width]) {
    await page.setViewportSize({ width, height: IPHONE.height });
    await expect.poll(() => page.getByTestId('invoice-plate').evaluate(plate => {
      const [first, second] = [...plate.querySelectorAll('.tea-pick-photo')].map(tile => tile.getBoundingClientRect());
      const review = plate.querySelector('[data-testid="invoice-review"]')!.getBoundingClientRect();
      return { overlap: Math.round(first.right - second.left), fits: first.height < plate.clientHeight, whole: review.right <= plate.getBoundingClientRect().right - 8 };
    }), { message: `the Review bar at ${width}px` }).toEqual({ overlap: 8, fits: true, whole: true });
  }
});
