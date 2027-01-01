import { expect, test, type Page } from './fixtures';
import { primaryNav } from './helpers/navigation';
import { IPHONE, openPhoneShop } from './helpers/phoneShop';

// The bars and the clock on a shop owner's iPhone (Adrian, 2026-12-30): the
// row over the navigation stands on the tea page's brown ledge, a full-screen
// sheet starts under the clock, and no letter loses its tail to an ellipsis box.

/** The tea page's ledge: one brown panel from edge to edge and down to the foot of the screen, square, a hairline on
    top, its row on the page's margins, and the navigation whole inside it. */
const GROUND = { dark: 'rgb(46, 39, 32)', light: 'rgb(233, 224, 209)' };
const standsOnLedge = async (page: Page, testId: string, theme: 'dark' | 'light') => {
  const read = await page.getByTestId(testId).evaluate(el => {
    const ledge = el.closest<HTMLElement>('.nav-ledge')!;
    const nav = document.querySelector('[data-testid="bottom-tab-bar"]')!.getBoundingClientRect();
    const box = ledge.getBoundingClientRect();
    const row = (ledge.firstElementChild as HTMLElement).getBoundingClientRect();
    const style = getComputedStyle(ledge);
    const over = document.elementFromPoint(nav.left + nav.width / 2, nav.top + nav.height / 2);
    return {
      ground: style.backgroundColor, corner: style.borderTopLeftRadius, hairline: style.borderTopWidth, sides: style.borderLeftWidth,
      left: box.left, right: innerWidth - box.right, foot: Math.round(innerHeight - box.bottom),
      margins: [row.left, innerWidth - row.right], over: Math.round(row.top - box.top), under: Math.round(nav.top - row.bottom),
      navOnTop: Boolean(over?.closest('[data-testid="bottom-tab-bar"]')),
    };
  });
  expect(read).toEqual({ ground: GROUND[theme], corner: '0px', hairline: '1px', sides: '0px', left: 0, right: 0, foot: 0, margins: [16, 16], over: 5, under: 4, navOnTop: true });
};

for (const theme of ['dark', 'light'] as const) {
  test(`the quick starts stand on the tea page's ledge in ${theme}`, async ({ page }) => {
    await openPhoneShop(page, { theme });
    await page.goto('/account');
    await expect(page.locator('html')).toHaveClass(new RegExp(`\\b${theme}\\b`));
    await expect(page.getByTestId('ledger-starts')).toBeVisible();
    // The navigation slides up as the page opens: measure it once it rests.
    await expect(async () => {
      await standsOnLedge(page, 'ledger-starts', theme);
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

test('the invoice opens under the clock and its row stands on the tea page's ledge', async ({ page }) => {
  await openPhoneShop(page);
  await page.goto('/admin/activity?tab=orders&qi=1');
  await expect(page.getByTestId('tea-pick-row').first()).toBeVisible();
  await expect(primaryNav(page)).toBeVisible();
  await expect(async () => {
    for (const control of [page.getByRole('button', { name: 'Close', exact: true }), page.getByTestId('invoice-number'), page.getByRole('textbox', { name: 'Customer name' })]) {
      expect((await control.boundingBox())!.y).toBeGreaterThanOrEqual(IPHONE.top);
    }
    await standsOnLedge(page, 'invoice-plate', 'dark');
  }).toPass({ timeout: 10_000 });
  // Teas on it: the count and Review with the total are both whole, Review on the page's margin.
  for (const row of [0, 1, 2]) await page.getByTestId('tea-pick-row').nth(row).getByRole('button', { name: /add/i }).first().click();
  for (const width of [320, 360, IPHONE.width]) {
    await page.setViewportSize({ width, height: IPHONE.height });
    await expect.poll(() => page.getByTestId('invoice-plate').evaluate(plate => {
      const sum = plate.querySelector('[data-testid="invoice-sum"] > span')!;
      const review = plate.querySelector('[data-testid="invoice-review"]')!;
      return { sumWhole: sum.scrollWidth <= sum.clientWidth, reviewWhole: review.scrollWidth <= review.clientWidth, margin: innerWidth - review.getBoundingClientRect().right, total: /Review · \$\d+/.test(review.textContent!) };
    }), { message: `the Review row at ${width}px` }).toEqual({ sumWhole: true, reviewWhole: true, margin: 16, total: true });
  }
  await page.getByTestId('invoice-sum').click();
  await expect(page.getByTestId('invoice-plate')).toBeHidden();
});
