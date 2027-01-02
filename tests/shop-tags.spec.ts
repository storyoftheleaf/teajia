import { expect, test, type Page } from './fixtures';

// A tag has its own address, and sharing its shelf sends that address (Adrian,
// 2027-01-02: "We should have tags, and I can share any").
const tea = (id: string, type: string, name: string, region: string, more = {}) => ({
  id, type, given_name: name, product_name: name, year: '1990', origin_country: 'China', origin_region: region,
  retail_price_per_gram_usd: 0.36, stock_grams: 500, status: 'Active', description: '', ...more,
});
const TEAS = [
  tea('lb-1', 'Dark', 'Inward', 'Cangwu, Guangxi', { product_name: 'Liu Bao', chinese_name: '六堡茶' }),
  tea('lb-2', 'Dark', 'Aged Liu Bao', 'Guangxi'),
  tea('fu-1', 'Dark', 'Old Brick', 'Hunan'),
  tea('dc-1', 'Oolong', 'Mi Lan Xiang Dancong', 'Phoenix Mountain, Chaozhou'),
  tea('red-1', 'Red', 'Mahei Red', 'Yunnan'),
];

async function mockShop(page: Page) {
  await page.route('**/api/**', async route => {
    const url = route.request().url();
    if (url.includes('/api/media/')) return route.fallback();
    if (url.includes('/api/products/public')) return route.fulfill({ json: TEAS });
    if (url.includes('/api/auth/')) return route.fulfill({ status: 401, json: { error: 'Unauthorized' } });
    return route.fulfill({ json: url.includes('/api/network/stores') ? { stores: [] }
      : url.includes('/api/rates') ? [{ currency: 'USD', rate_to_usd: 1, last_updated: new Date().toISOString() }] : [] });
  });
  await page.addInitScript(() => {
    (window as any).shared = [];
    Object.defineProperty(navigator, 'share', { configurable: true, value: async (data: unknown) => { (window as any).shared.push(data); } });
  });
}

const canonical = (page: Page) => page.evaluate(() => new URL(document.querySelector<HTMLLinkElement>('link[rel="canonical"]')!.href).pathname + new URL(document.querySelector<HTMLLinkElement>('link[rel="canonical"]')!.href).search);
const names = (page: Page) => page.getByRole('button', { name: /^View / }).allTextContents();

test('a tag opens on its own teas from its address alone, and shares that address', async ({ page, isMobile }) => {
  await mockShop(page);
  await page.goto('/liu-bao');
  await expect(page.getByRole('heading', { name: 'Liu Bao', exact: true, level: 2 })).toBeVisible();
  await expect.poll(() => names(page)).toEqual(['Inward', 'Aged Liu Bao']);
  await expect(page).toHaveTitle('Liu Bao · Teajia');
  await expect.poll(() => canonical(page)).toBe('/liu-bao');
  if (isMobile) {
    await page.getByRole('button', { name: 'Share Liu Bao' }).click();
    const [sent] = await page.evaluate(() => (window as any).shared);
    expect(new URL(sent.url).pathname).toBe('/liu-bao');
  }
});

test('any tag is picked in the shop, and the whole shop is one tap back', async ({ page }) => {
  await mockShop(page);
  await page.goto('/shop');
  await page.getByRole('button', { name: 'Filters' }).click();
  await page.getByRole('button', { name: 'Tag: All' }).click();
  await expect(page.getByRole('option')).toHaveText(['All', 'Dancong', 'Dark tea', 'Liu Bao', 'Oolong', 'Red tea']);
  await page.getByRole('option', { name: 'Dancong' }).click();
  await expect(page).toHaveURL(/\/dancong$/);
  await expect.poll(() => names(page)).toEqual(['Mi Lan Xiang Dancong']);
  await expect.poll(() => canonical(page)).toBe('/dancong');
  await page.getByRole('link', { name: /show every tea/ }).click();
  await expect(page).toHaveURL(/\/shop$/);
  await expect.poll(async () => (await names(page)).length).toBe(TEAS.length);
  await expect.poll(() => canonical(page)).toBe('/shop');
});

test('a shelf narrowed by type is shared as that shelf, not as the shop', async ({ page }) => {
  await mockShop(page);
  await page.goto('/shop?type=Dark');
  await expect.poll(async () => (await names(page)).length).toBe(3);
  await expect.poll(() => canonical(page)).toBe('/dark');
});

test('an address no tag has is still not found', async ({ page }) => {
  await mockShop(page);
  await page.goto('/liu-bow');
  await expect(page.getByRole('heading', { name: 'Liu Bao' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Filters' })).toHaveCount(0);
});
