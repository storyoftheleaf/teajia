import { test, expect } from './fixtures';

test('reading needs no catalogue until search opens, then reuses the result', async ({ page }) => {
  const lists: string[] = [];
  await page.route('**/api/**', route => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/products/public' || path.endsWith('/products')) lists.push(path);
    return route.fulfill({ json: [] });
  });
  await page.goto('/privacy');
  await expect(page.getByText('What we keep', { exact: true })).toBeVisible();
  expect(lists).toEqual([]);
  await page.keyboard.press('Control+k');
  await expect.poll(() => lists).toEqual(['/api/products/public']);
  await page.keyboard.press('Escape');
  await page.keyboard.press('Control+k');
  await expect(page.getByRole('textbox').first()).toBeVisible();
  expect(lists).toEqual(['/api/products/public']);
});

test('a store visit loads only its own catalogue', async ({ page }) => {
  const lists: string[] = [];
  await page.route('**/api/**', route => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/products/public' || path.endsWith('/products')) lists.push(path);
    return route.fulfill({ json: [] });
  });
  await page.goto('/shop?store=other-shop');
  await expect.poll(() => lists.length).toBeGreaterThan(0);
  expect(lists).toEqual(['/api/s/other-shop/products']);
});

test('idle browsing skips Shop code until a visitor reaches for it', async ({ page }) => {
  await page.clock.install();
  const shopScripts: string[] = [];
  await page.route('**/api/**', route => route.fulfill({ json: [] }));
  page.on('request', request => {
    const path = new URL(request.url()).pathname;
    if (/^\/(?:src\/components\/Shop\.tsx|assets\/Shop-[\w-]+\.js)$/.test(path)) shopScripts.push(path);
  });
  await page.goto('/privacy');
  const shop = page.getByRole('button', { name: 'Shop', exact: true }).filter({ visible: true }).first();
  await expect(shop).toBeVisible();
  await page.clock.fastForward(4000);
  expect(shopScripts).toEqual([]);
  await shop.focus();
  await expect.poll(() => shopScripts.length).toBe(1);
  await expect(page).toHaveURL(/\/privacy$/);
});
