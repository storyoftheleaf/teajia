import { test, expect } from './fixtures';
import { injectAuth, mockInventoryApi } from './helpers/inventoryMocks';

const customer = { id: 'visitor', name: 'Test Visitor', contacts: [], tags: [], created_at: '2026-01-01' };

test.beforeEach(async ({ page }) => {
  await injectAuth(page);
  await page.route('**/api/**', route => route.fulfill({ json: [] }));
  await mockInventoryApi(page);
});

test('People loads its own list once without downloading unrelated records', async ({ page }) => {
  const reads: string[] = [];
  page.on('request', request => {
    if (request.method() === 'GET') reads.push(new URL(request.url()).pathname);
  });
  await page.route('**/api/customers', route => route.fulfill({ json: [customer] }));
  await page.goto('/admin/people');
  await expect(page.getByText(customer.name, { exact: true }).filter({ visible: true }).first()).toBeVisible({ timeout: 15_000 });
  expect(reads.filter(path => path === '/api/customers')).toHaveLength(1);
  for (const path of ['/api/products', '/api/purchase-orders', '/api/admin/events']) {
    expect(reads).not.toContain(path);
  }
});

test('a slow tea history cannot hold the profile or orders behind a spinner', async ({ page }) => {
  const products: string[] = [];
  page.on('request', request => {
    if (new URL(request.url()).pathname === '/api/products') products.push(request.url());
  });
  let release!: () => void;
  const blocked = new Promise<void>(resolve => { release = resolve; });
  await page.route('**/api/customers/visitor', route => route.fulfill({ json: customer }));
  await page.route('**/api/customers/visitor/orders', route => route.fulfill({
    json: [{ id: 'order', invoice_number: 'PROFILE-42', created_at: '2026-01-01' }],
  }));
  await page.route('**/api/customers/visitor/teas', async route => {
    await blocked;
    await route.fulfill({ json: [{ id: 'tea', product_name: 'Slow history tea' }] });
  });
  try {
    await Promise.all([
      page.waitForRequest('**/api/customers/visitor/teas'),
      page.goto('/admin/people/visitor'),
    ]);
    await expect(page.getByRole('heading', { name: customer.name })).toBeVisible();
    expect(products).toEqual([]);
    await expect(page.getByText('No session history yet.')).toHaveCount(0);
    await expect(page.getByText('#PROFILE-42', { exact: true })).toBeVisible();
  } finally {
    release();
  }
  await expect(page.getByText('Slow history tea')).toBeVisible();
});
