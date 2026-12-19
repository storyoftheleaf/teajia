import { expect, test } from './fixtures';

const tea = {
  id: 'tea-1', slug: 'mountain-tea', product_name: 'Mountain Tea', type: 'Green',
  status: 'Active', stock_grams: 100, retail_price_per_gram_usd: 1,
};

test('a tea opens before the catalogue used for Wisdom links responds', async ({ page }) => {
  let release!: () => void;
  const catalogue = new Promise<void>(resolve => { release = resolve; });
  const reads: string[] = [];
  await page.route('**/api/**', async route => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/products/public') {
      reads.push(path);
      await catalogue;
    }
    if (path === '/api/products/public/mountain-tea') {
      reads.push(path);
      return route.fulfill({ json: tea });
    }
    return route.fulfill({ json: [] });
  });
  try {
    await page.goto('/shop/product/mountain-tea', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: 'Mountain Tea' })).toBeVisible({ timeout: 12_000 });
    expect(reads[0]).toBe('/api/products/public/mountain-tea');
    expect(reads.filter(path => path.endsWith('/mountain-tea'))).toHaveLength(1);
  } finally {
    release();
  }
});

test('a cold teaware link reads only its own row', async ({ page }) => {
  const pot = { ...tea, id: 'pot-1', slug: 'red-pot', product_name: 'Red Pot', type: 'Teaware', quantity_units: 1 };
  const reads: string[] = [];
  await page.route('**/api/**', route => {
    const path = new URL(route.request().url()).pathname;
    if (path.startsWith('/api/products/public') && !path.endsWith('/selected-by')) reads.push(path);
    return route.fulfill({ json: path === '/api/products/public/red-pot' ? pot : [] });
  });
  await page.goto('/shop/product/red-pot');
  await expect(page.getByRole('heading', { name: 'Red Pot' })).toBeVisible();
  expect(reads).toEqual(['/api/products/public/red-pot']);
});

test('opening a fresh grid result reuses the row without another product request', async ({ page }) => {
  const reads: string[] = [];
  await page.route('**/api/**', route => {
    const path = new URL(route.request().url()).pathname;
    if (path.startsWith('/api/products/public') && !path.endsWith('/selected-by')) reads.push(path);
    return route.fulfill({ json: path === '/api/products/public' ? [tea] : [] });
  });
  await page.goto('/shop');
  await page.getByRole('button', { name: 'View Mountain Tea', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Mountain Tea' })).toBeVisible();
  expect(reads).toEqual(['/api/products/public']);
});

test('a seller’s withdrawn listing stays closed even when the catalogue still shows it', async ({ page }) => {
  await page.route('**/api/**', route => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/s/test-seller/products') return route.fulfill({ json: [tea] });
    if (path === '/api/s/test-seller/products/mountain-tea') {
      return route.fulfill({ status: 404, json: { error: 'Product not found' } });
    }
    return route.fulfill({ json: [] });
  });
  await page.goto('/shop?store=test-seller');
  await page.getByRole('button', { name: 'View Mountain Tea', exact: true }).click();
  await expect(page).toHaveURL(/shop\/product\/mountain-tea\?store=test-seller/);
  // A fresh seller grid is not proof that an individual listing is still open.
  await expect(page.getByRole('heading', { name: 'Not Found' })).toBeVisible({ timeout: 12_000 });
  await expect(page.getByRole('heading', { name: 'Mountain Tea' })).toHaveCount(0);
});
