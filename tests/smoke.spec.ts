import { test, expect } from './fixtures';

const ROUTES = [
  { path: '/', label: 'Home' },
  { path: '/shop', label: 'Shop' },
  { path: '/read', label: 'Read' },
  { path: '/read/lessons', label: 'Lessons' },
  { path: '/about', label: 'About' },
];

for (const { path, label } of ROUTES) {
  test(`${label} page loads without console errors`, async ({ page }) => {
    const errors: string[] = [];
    page.on('console', msg => {
      if (msg.type() === 'error') errors.push(msg.text());
    });

    await page.goto(path);
    await page.waitForLoadState('domcontentloaded');

    const bodyText = await page.locator('body').innerText();
    expect(bodyText.length).toBeGreaterThan(50);

    const filtered = errors.filter(e =>
      !e.includes('net::ERR') &&
      !e.includes('Failed to load resource') &&
      !e.includes('favicon')
    );
    expect(filtered, `Console errors on ${label}`).toHaveLength(0);
  });
}

test('no horizontal overflow on mobile', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await page.waitForLoadState('domcontentloaded');

  const overflows = await page.evaluate(() =>
    document.documentElement.scrollWidth > window.innerWidth + 2
  );
  expect(overflows).toBe(false);
});

test('shop bar keeps price and filters in its drawer, with Only kept after the choices', async ({ page }) => {
  await page.setViewportSize({ width: 657, height: 734 });
  // The toolbar only renders once there is a catalogue to filter, and this
  // suite runs against a server whose API points at itself, so the real
  // request answers with the application shell and the shop stays empty. Two
  // teas are enough to bring the controls out, and mocking them also stops
  // this depending on whatever the live shop happens to be selling today.
  await page.route('**/api/products/public', route => route.fulfill({ json: [
    { id: 'smoke-1', product_name: 'Smoke Oolong', type: 'Oolong', category: 'tea', form: 'Loose',
      retail_price_per_gram_usd: 0.2, stock_grams: 120, is_public: 1, shown_in_shop: 1,
      origin_country: 'China', origin_region: 'Fujian', year: 2025 },
    { id: 'smoke-2', product_name: 'Smoke Sheng', type: 'Sheng', category: 'tea', form: 'Cake',
      retail_price_per_gram_usd: 0.3, stock_grams: 357, is_public: 1, shown_in_shop: 1,
      origin_country: 'China', origin_region: 'Yunnan', year: 2024 },
  ] }));
  await page.goto('/shop');
  await page.waitForLoadState('domcontentloaded');

  // Found by name, not by its classes: an earlier version of this test looked
  // for `top-0`, found nothing once the bar moved, and failed for weeks.
  const bar = page.getByTestId('shop-bar');
  await expect(bar).toBeVisible();
  await expect(page.getByTestId('shop-toolbar')).toHaveCount(0);
  await expect(page.getByRole('heading', { level: 1, name: 'Shop' })).toHaveCount(1);

  // Resting, the bar is one row; the price weights wait in the drawer.
  await expect(bar.getByRole('group', { name: 'Price weight' })).toBeHidden();
  await bar.getByRole('button', { name: /^Prices in / }).click();
  const weights = bar.getByRole('group', { name: 'Price weight' });
  await expect(weights.getByRole('button', { name: '25g' })).toHaveCount(0);
  await expect(weights.getByRole('button', { name: '50g' })).toBeVisible();
  await expect(weights.getByRole('button', { name: '100g' })).toBeVisible();

  await bar.getByRole('button', { name: /^Filters/ }).click();
  const barBox = await bar.boundingBox();
  const savedBox = await bar.getByRole('button', { name: 'Only kept', exact: true }).boundingBox();
  const sortBox = await bar.getByRole('button', { name: 'Sort: Featured', exact: true }).boundingBox();

  expect(barBox).not.toBeNull();
  expect(savedBox).not.toBeNull();
  expect(sortBox).not.toBeNull();
  // The bar runs evenly across the page: the same inset on both sides.
  const leftInset = barBox!.x;
  const rightInset = 657 - (barBox!.x + barBox!.width);
  expect(leftInset).toBeLessThanOrEqual(24);
  expect(Math.abs(leftInset - rightInset)).toBeLessThanOrEqual(1);
  // Only kept follows the choices (sort, then the List or Squares view, 2026-12-19):
  // after the sort in reading order, inside the bar.
  const afterSort = savedBox!.y > sortBox!.y + sortBox!.height / 2 || savedBox!.x >= sortBox!.x + sortBox!.width - 1;
  expect(afterSort).toBe(true);
  expect(savedBox!.x + savedBox!.width).toBeLessThanOrEqual(barBox!.x + barBox!.width + 1);
});

// The three home tests that stood here (the brand-story bridge, the section
// buttons, the scroll hijack) described the old home page, retired on
// 2026-09-22. The new page's own checks live in tests/home.spec.ts.
