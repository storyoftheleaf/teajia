import { expect, test, type Page } from './fixtures';
import { injectAuth } from './helpers/inventoryMocks';

const published = {
  id: 'published-tea', type: 'White', product_name: 'Public white tea', is_public: 1, shown_in_shop: 1,
  status: 'Active', stock_grams: 120, retail_price_per_gram_usd: 0.5,
};
const draft = {
  id: 'pot-draft', type: 'Teaware', product_name: 'Private pear-shaped pot', status: 'Draft',
  is_public: 0, shown_in_shop: 0, stock_known_at: null,
  description: 'Private pot description.', image_url: '/api/media/fixture-pot.jpg', fixed_retail_price_usd: 50,
};
const hidden = {
  id: 'hidden-tea', type: 'Red', product_name: 'Hidden red tea', status: 'Active', is_public: 1, shown_in_shop: 0,
};
const stores = [
  { id: 'acct-bali', slug: 'teajia-bali', name: 'Bali', public_enabled: true },
  { id: 'acct-other', slug: 'other-shop', name: 'Another shop', public_enabled: true },
];

async function mockShop(page: Page) {
  let privateReads = 0;
  await page.route('**/api/**', route => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path.startsWith('/api/media/')) return route.fallback();
    if (/\/api\/s\/[^/]+\/products$/.test(path) || path === '/api/products/public') {
      return route.fulfill({ json: [published] });
    }
    if (path === '/api/products') {
      privateReads += 1;
      if (request.headers()['x-teajia-account'] !== 'acct-bali' || !request.headers().authorization) {
        return route.fulfill({ status: 401, json: { error: 'Unauthorized' } });
      }
      return route.fulfill({ json: [draft, hidden, published, { ...draft, id: 'archived-pot', product_name: 'Archived pot', status: 'Archived' }] });
    }
    if (path === '/api/auth/me') return route.fulfill({ json: { id: 'test-admin-uid', email: 'admin@teajia.com', name: 'Test Admin', role: 'owner' } });
    if (path === '/api/network/stores') return route.fulfill({ json: { stores } });
    return route.fulfill({ json: [] });
  });
  return () => privateReads;
}

test('the owner can switch to unpublished items and open a private pot preview', async ({ page }) => {
  await mockShop(page);
  await injectAuth(page);
  await page.goto('/shop');

  const visibility = page.getByRole('group', { name: 'Shop visibility' });
  const publishedButton = visibility.getByRole('button', { name: 'Published', exact: true });
  const unpublishedButton = visibility.getByRole('button', { name: 'Unpublished', exact: true });
  await expect(publishedButton).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByText('Private pear-shaped pot')).toHaveCount(0);
  await unpublishedButton.click();

  await expect(unpublishedButton).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('heading', { name: 'Unpublished items' })).toBeVisible();
  await expect(page.getByText('Hidden red tea')).toBeVisible();
  await expect(page.getByText('Archived pot')).toHaveCount(0);
  await expect(page.getByText('Public white tea')).toHaveCount(0);
  await page.getByRole('searchbox', { name: 'Search unpublished items' }).fill('Teaware');
  await expect(page.getByText('Hidden red tea')).toHaveCount(0);

  await page.getByRole('button', { name: 'Preview Private pear-shaped pot' }).click();
  await expect(page.getByRole('heading', { name: 'Private pear-shaped pot' })).toBeVisible();
  await expect(page.getByText('Private pot description.')).toBeVisible();
  await expect(page.getByText('Needs count', { exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Open in Stock' })).toHaveAttribute('href', '/admin/stock?panel=pot-draft');
  await expect(page.getByRole('button', { name: /add to (cart|basket|order)/i })).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);

  await page.reload();
  await expect(page.getByRole('heading', { name: 'Private pear-shaped pot' })).toBeVisible();
  await page.getByRole('button', { name: 'Back to unpublished' }).click();
  await expect(page.getByRole('heading', { name: 'Unpublished items' })).toBeVisible();
  await publishedButton.click();
  await expect(publishedButton).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByText('Private pear-shaped pot')).toHaveCount(0);
});

test('a signed-out visitor cannot open the private shop view or request Stock', async ({ page }) => {
  const privateReads = await mockShop(page);
  await page.goto('/shop?visibility=unpublished&draft=pot-draft');
  await expect(page.getByText('Public white tea', { exact: true }).first()).toBeVisible();
  await expect(page.getByRole('group', { name: 'Shop visibility' })).toHaveCount(0);
  await expect(page.getByText('Private pear-shaped pot')).toHaveCount(0);
  expect(privateReads()).toBe(0);
});

test('the owner cannot review Bali drafts while browsing another shop', async ({ page }) => {
  await mockShop(page);
  await injectAuth(page);
  await page.goto('/shop?store=other-shop&visibility=unpublished&draft=pot-draft');
  await expect(page.getByText('Public white tea', { exact: true }).first()).toBeVisible();
  await expect(page.getByRole('group', { name: 'Shop visibility' })).toHaveCount(0);
  await expect(page.getByText('Private pear-shaped pot')).toHaveCount(0);
});
