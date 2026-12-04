import { resolve } from 'node:path';
import { expect, test, type Page } from './fixtures';
import { injectAuth } from './helpers/inventoryMocks';

const published = {
  id: 'published-tea', type: 'White', product_name: 'Public white tea', is_public: 1, shown_in_shop: 1,
  status: 'Active', stock_grams: 120, retail_price_per_gram_usd: 0.5,
};
const draft = {
  id: 'pot-draft', type: 'Teaware', product_name: 'Private pear-shaped pot', status: 'Draft',
  is_public: 0, shown_in_shop: 0, stock_known_at: null,
  description: 'Private pot description.', image_url: null, teaware_category: 'pot', fixed_retail_price_usd: 50,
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
  let galleryReads = 0;
  let pot = { ...draft, teaware_details: { mark: 'Incised test mark' } };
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
      return route.fulfill({ json: [pot, hidden, published, { ...draft, id: 'archived-pot', product_name: 'Archived pot', status: 'Archived' }] });
    }
    if (path === '/api/admin/stock-gallery/previews' || path.startsWith('/api/admin/stock-gallery/pot-draft/')) {
      galleryReads += 1;
      if (request.headers()['x-teajia-account'] !== 'acct-bali' || !request.headers().authorization) {
        return route.fulfill({ status: 401, json: { error: 'Unauthorized' } });
      }
      if (path.endsWith('/previews')) return route.fulfill({ json: { 'pot-draft': { proposalId: 'gallery-id', photoCount: 2 } } });
      const file = path.endsWith('/1') ? 'teapot-on-gold-dish.jpg' : 'lining-in-hand.jpg';
      return route.fulfill({ path: resolve('public', 'read', 'porcelain-and-tea', file), contentType: 'image/jpeg' });
    }
    if (path === '/api/products/pot-draft/catalog' && request.method() === 'PUT') {
      const patch = request.postDataJSON();
      pot = { ...pot, teaware_details: { ...pot.teaware_details, ...patch.teaware_details } };
      return route.fulfill({ json: pot });
    }
    if (path === '/api/products/pot-draft') return route.fulfill({ json: pot });
    if (path === '/api/auth/me') return route.fulfill({ json: { id: 'test-admin-uid', email: 'admin@teajia.com', name: 'Test Admin', role: 'owner' } });
    if (path === '/api/network/stores') return route.fulfill({ json: { stores } });
    return route.fulfill({ json: [] });
  });
  return { privateReads: () => privateReads, galleryReads: () => galleryReads };
}

test('the owner can switch to unpublished items and open a private pot preview', async ({ page }) => {
  await mockShop(page);
  await injectAuth(page);
  await page.goto('/shop');

  // The owner's view is a cell in the bar's filter drawer. The bar belongs to
  // the shelf that is showing, so the drawer is opened again on a new shelf.
  const unpublished = page.getByRole('button', { name: 'Show unpublished', exact: true });
  const openFilters = () => page.getByRole('button', { name: /^Filters/ }).click();
  await openFilters();
  await expect(unpublished).toHaveAttribute('aria-pressed', 'false');
  await expect(page.getByText('Private pear-shaped pot')).toHaveCount(0);
  await unpublished.click();

  await expect(page).toHaveURL(/visibility=unpublished/);
  const browse = page.getByLabel('Unpublished shop preview');
  await expect(browse.locator('[data-tea-ledger-row]').filter({ hasText: 'Hidden red tea' })).toBeVisible();
  await expect(page.getByText('Archived pot')).toHaveCount(0);
  await expect(page.getByText('Public white tea')).toHaveCount(0);

  await page.getByRole('tab', { name: 'Teaware', exact: true }).click();
  const potRow = page.getByRole('button', { name: 'View Private pear-shaped pot' });
  await expect(potRow).toBeVisible();
  await openFilters();
  await expect(unpublished).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Category: All', exact: true }).click();
  await expect(page.getByRole('option', { name: 'Pots & Kettles', exact: true })).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'View: List', exact: true }).click();
  await page.getByRole('option', { name: 'Grid', exact: true }).click();
  const cover = browse.getByRole('img', { name: 'Private pear-shaped pot' }).first();
  await expect(cover).toHaveAttribute('src', /^blob:/);
  await expect.poll(() => cover.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  await page.getByRole('button', { name: 'View: Grid', exact: true }).click();
  await page.getByRole('option', { name: 'List', exact: true }).click();
  await potRow.click();
  await expect(page.getByRole('heading', { name: 'Private pear-shaped pot' })).toBeVisible();
  await expect(page.getByTestId('tea-facts').getByText('Private pot description.')).toBeVisible();
  const gallery = page.locator('img[src^="blob:"]').first();
  await expect(gallery).toBeVisible();
  await expect.poll(() => gallery.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  await expect(page.getByLabel('Draft listing controls')).toContainText('Needs count');
  await expect(page.getByRole('link', { name: 'Open in Stock' })).toHaveAttribute('href', '/admin/stock?panel=pot-draft');
  await expect(page.getByRole('button', { name: /add to (cart|basket|order)/i })).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);

  const clay = page.getByRole('combobox', { name: 'Clay type' });
  await expect(clay).toHaveValue('');
  await clay.selectOption({ label: 'Possibly Duanni' });
  await page.getByRole('button', { name: 'Save clay' }).click();
  await expect(page.getByText('Clay saved.')).toBeVisible();
  await expect(page.getByTestId('tea-facts').getByText('Possibly Duanni', { exact: true })).toBeVisible();
  await expect(page.getByText('Incised test mark', { exact: true })).toBeVisible();

  await page.reload();
  await expect(page.getByRole('heading', { name: 'Private pear-shaped pot' })).toBeVisible();
  await expect(clay).toHaveValue('Possibly Duanni');
  await clay.selectOption({ label: 'Unconfirmed' });
  await page.getByRole('button', { name: 'Save clay' }).click();
  await expect(page.getByText('Clay cleared.')).toBeVisible();
  await expect(page.getByText('Incised test mark', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Back to unpublished' }).click();
  await expect(potRow).toBeVisible();
  await openFilters();
  await unpublished.click();
  await expect(page).not.toHaveURL(/visibility=unpublished/);
  await expect(page.getByText('Private pear-shaped pot')).toHaveCount(0);
});

test('a signed-out visitor cannot open the private shop view or request Stock', async ({ page }) => {
  const { privateReads, galleryReads } = await mockShop(page);
  await page.goto('/shop?visibility=unpublished&draft=pot-draft');
  await expect(page.getByText('Public white tea', { exact: true }).first()).toBeVisible();
  await page.getByRole('button', { name: /^Filters/ }).click();
  await expect(page.getByRole('button', { name: 'Only saved', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Show unpublished', exact: true })).toHaveCount(0);
  await expect(page.getByText('Private pear-shaped pot')).toHaveCount(0);
  expect(privateReads()).toBe(0);
  expect(galleryReads()).toBe(0);
});

test('the owner cannot review Bali drafts while browsing another shop', async ({ page }) => {
  await mockShop(page);
  await injectAuth(page);
  await page.goto('/shop?store=other-shop&visibility=unpublished&draft=pot-draft');
  await expect(page.getByText('Public white tea', { exact: true }).first()).toBeVisible();
  await page.getByRole('button', { name: /^Filters/ }).click();
  await expect(page.getByRole('button', { name: 'Only saved', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Show unpublished', exact: true })).toHaveCount(0);
  await expect(page.getByText('Private pear-shaped pot')).toHaveCount(0);
});
