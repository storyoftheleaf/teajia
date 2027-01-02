// TEMPORARY: pictures for review, removed before merge.
import { expect, test } from './fixtures';
const T = (id: string, name: string, p: number, more = {}) => ({ id, type: 'Dark', given_name: name, product_name: name, year: '1990', origin_country: 'China', origin_region: 'Guangxi', retail_price_per_gram_usd: p, stock_grams: 500, status: 'Active', description: '', ...more });
const TEAS = [T('a', 'Aged Liu Bao', 0.36), T('b', 'San He Liu Bao', 0.36), T('c', 'Large Basket Liu Bao', 0.33), T('d', 'Mi Lan Xiang Dancong', 0.8, { type: 'Oolong' }), T('e', 'Mahei Red', 0.3, { type: 'Red' })];
for (const scheme of ['dark', 'light'] as const) test(`photo ${scheme}`, async ({ page, isMobile }) => {
  test.skip(!isMobile);
  await page.setViewportSize({ width: 390, height: 780 });
  await page.route('**/api/**', route => {
    const url = route.request().url();
    if (url.includes('/api/media/')) return route.fallback();
    if (url.includes('/api/products/public')) return route.fulfill({ json: TEAS });
    if (url.includes('/api/auth/')) return route.fulfill({ status: 401, json: {} });
    return route.fulfill({ json: url.includes('/api/network/stores') ? { stores: [] } : url.includes('/api/rates') ? [{ currency: 'USD', rate_to_usd: 1, last_updated: new Date().toISOString() }] : [] });
  });
  await page.emulateMedia({ colorScheme: scheme });
  const shot = async (name: string) => {
    const b = (await page.screenshot({ type: 'jpeg', quality: 55 })).toString('base64');
    const n = Math.ceil(b.length / 3000);
    for (let i = 0; i < n; i++) console.log(`SHOT|${name}-${scheme}|${i}|${n}|${b.slice(i * 3000, (i + 1) * 3000)}`);
  };
  await page.goto('/liu-bao');
  await page.evaluate(s => { document.documentElement.dataset.theme = s; document.documentElement.classList.toggle('dark', s === 'dark'); }, scheme);
  await expect(page.getByRole('heading', { name: 'Liu Bao', exact: true, level: 2 })).toBeVisible();
  await page.waitForTimeout(800);
  await shot('shelf');
  await page.getByRole('button', { name: 'Filters' }).click();
  await page.waitForTimeout(400);
  await page.getByRole('button', { name: /^Tag:/ }).click();
  await page.waitForTimeout(400);
  await shot('tags');
});
