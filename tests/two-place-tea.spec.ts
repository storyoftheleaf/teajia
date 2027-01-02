import { expect, test, type Page } from './fixtures';

test.use({ serviceWorkers: 'block' });

// A cake kept in two places: unbroken ones in Hong Kong and one open in Bali (src/lib/twoPlaceTea.ts).
const id = '3c4b0a11-12a4-4536-a1e0-9279253e686c';
const name = 'Nannuo Mountain Ripe Cake';
const tea = {
  id, slug: id, type: 'Shou Puer', form: 'Cake', given_name: name, product_name: '2005 Long Yuan Hao Nannuo Mountain Ripe Cake',
  year: '2005', retail_price_per_gram_usd: 0.17, stock_grams: 3 * 357 + 200, piece_weight_g: 357,
  image_url: '/photos/shop-teas/long-yuan-hao-nannuo-2005-wrapper.webp', additional_images: [], is_public: 1, shown_in_shop: 1, status: 'Active', can_reorder: 1,
};

async function mockShop(page: Page) {
  await page.route('**/*', route => {
    const { hostname } = new URL(route.request().url());
    return ['localhost', '127.0.0.1', '[::1]'].includes(hostname) ? route.fallback() : route.abort('blockedbyclient');
  });
  await page.route('**/api/**', async route => {
    const { pathname } = new URL(route.request().url());
    const json = (body: unknown, status = 200) => route.fulfill({ json: body, status });
    if (/\/api\/(products\/public|s\/teajia-bali\/products)$/.test(pathname)) return json([tea]);
    if (pathname.endsWith(`/products/public/${id}`) || pathname.endsWith(`/products/${id}`)) return json(tea);
    if (pathname === '/api/events' || pathname === '/api/tea-reviews' || pathname.endsWith('/events') || pathname.endsWith('/impressions')) return json([]);
    if (pathname === '/api/rates') return json([{ currency: 'USD', rate_to_usd: 1 }, { currency: 'IDR', rate_to_usd: 16000 }]);
    if (pathname === '/api/s/teajia-bali') return json({ id: 'example-shop', slug: 'teajia-bali', name: 'Teajia Bali', public_enabled: 1, can_be_paid: true, whatsapp_number: '6281234567890', contact_email: 'shop@example.com' });
    if (pathname === '/api/network/stores') return json({ stores: [] });
    if (pathname.startsWith('/api/auth/')) return json({ error: 'Signed out' }, 401);
    return json({});
  });
}

async function order(page: Page, part: RegExp, phone: boolean) {
  if (phone) await page.getByRole('button', { name: /^Change amount, currently/ }).click();
  const amounts = page.getByRole('group', { name: 'Amount', exact: true }).filter({ visible: true }).first();
  await expect(amounts.getByRole('button')).toHaveCount(4);
  await expect(amounts).toContainText('in person in Bali');
  await expect(amounts).toContainText('ships from Hong Kong');
  await amounts.getByRole('button', { name: part }).click();
  await page.getByRole('button', { name: /^Add to order/ }).filter({ visible: true }).first().click();
  // A phone's tea page shows the order in a passing note, so the walk opens it from the shop.
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('teajia-storage') ?? '{}').state?.publicCart?.length ?? 0)).toBe(1);
  if (phone) await page.goto('/shop');
  await page.locator('button[aria-label="Open shopping cart"]:visible, button[aria-label="Cart"]:visible, button[aria-label^="Cart,"]:visible').first().click();
  await expect(page.getByRole('button', { name: 'Close cart', exact: true })).toBeVisible();
}

const pickup = (page: Page) => page.getByRole('radio', { name: 'Pickup by arrangement in Bali' });
const shipping = (page: Page) => page.getByRole('radio', { name: 'US shipping quoted before payment' });

for (const viewport of [{ width: 1440, height: 940 }, { width: 390, height: 844 }]) {
  test.describe(`${viewport.width}px`, () => {
    test.beforeEach(async ({ page }) => {
      await page.setViewportSize(viewport);
      await mockShop(page);
      await page.goto(`/shop/product/${id}`);
      await expect(page.locator('article.tea-product-page').getByRole('heading', { name, exact: true })).toBeVisible();
    });

    test('a whole cake ships from Hong Kong, one to an order', async ({ page }, info) => {
      await expect(page.getByText('A whole cake is about 357 grams and ships from Hong Kong, one to an order.', { exact: false })).toBeVisible();
      await order(page, /whole cake/i, viewport.width < 1024);
      await expect(page.getByText('Your cake ships on its own from Hong Kong.')).toBeVisible();
      await expect(shipping(page)).toBeChecked();
      await expect(pickup(page)).toBeDisabled();
      await expect(page.getByRole('button', { name: `One more pack of ${name}` })).toBeDisabled();
      await page.screenshot({ path: info.outputPath('whole.png') });
    });

    test('a part of the open cake stays in Bali', async ({ page }, info) => {
      await order(page, /half cake/i, viewport.width < 1024);
      await expect(page.getByText('Your tea comes from the open cake in Bali, so it stays in Bali.')).toBeVisible();
      await expect(shipping(page)).toBeDisabled();
      await expect(pickup(page)).toBeEnabled();
      // Two halves weigh a whole cake, and the open one does not hold them.
      await page.getByRole('button', { name: `One more pack of ${name}` }).click();
      await expect(page.getByText('About 200 g of the open cake is left in Bali. Choose a smaller part.')).toBeVisible();
      await page.screenshot({ path: info.outputPath('part.png') });
    });
  });
}
