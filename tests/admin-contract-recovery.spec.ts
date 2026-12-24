import { test, expect, type Page } from './fixtures';

const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
const token = `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode({
  sub: 'admin-1', email: 'admin@teajia.com', role: 'owner', platform_role: 'platform_owner',
  active_account_id: 'acct-bali', exp: Math.floor(Date.now() / 1000) + 86400 * 30,
  memberships: [{ account_id: 'acct-bali', account_name: 'Teajia Bali', role: 'owner', slug: 'teajia-bali' }],
})}.fake`;

/** `bareTeas` answers the vendor's teas with a bare list instead of the server's { entries } shape. */
async function prepare(page: Page, { bareTeas = false } = {}) {
  const reads: string[] = [];
  await page.addInitScript(value => localStorage.setItem('teajia_token', value), token);
  await page.route('**/api/**', route => {
    const pathname = new URL(route.request().url()).pathname;
    reads.push(pathname);
    let body: unknown = [];
    if (pathname === '/api/auth/me') body = { id: 'admin-1', email: 'admin@teajia.com', role: 'owner' };
    if (pathname === '/api/auth/refresh') body = { token };
    if (pathname === '/api/accounts/acct-bali') body = { id: 'acct-bali', name: 'Teajia Bali', slug: 'teajia-bali' };
    if (pathname === '/api/rates') body = [{ currency: 'Yuan', rate_to_usd: 8, last_updated: new Date().toISOString() }];
    if (pathname === '/api/products' || pathname === '/api/products/tea-1') {
      const product = {
      id: 'tea-1', product_name: 'Raw Worker Tea', given_name: 'Story Tea', type: 'Puer',
      stock_grams: 500, retail_price_per_gram_usd: 0.25, cost_amount: 88, cost_currency: 'CNY', status: 'Active',
      cost_currency_source: 'stated', quantity_purchased: 100, quantity_units: null, cost_per_gram_usd: 0.13,
      };
      body = pathname === '/api/products' ? [product] : product;
    }
    if (pathname === '/api/products/tea-1/events') body = [
      { id: 'upcoming', title: 'Coming soon', event_date: '2099-05-11', status: 'active' },
      { id: 'unknown', title: 'Missing date', event_date: null },
      // The same tea occupied two menu slots at one table. The next table
      // began 90 minutes later, even though its local clock reads earlier.
      { id: 'first', title: 'Autumn tea', event_date: '2024-09-30T16:30:00Z', timezone: 'Asia/Makassar', brew_order: 1 },
      { id: 'first', title: 'Autumn tea', event_date: '2024-09-30T16:30:00Z', timezone: 'Asia/Makassar', brew_order: 2 },
      { id: 'second', title: 'Another gathering', event_date: '2024-09-30T11:00', timezone: 'America/Los_Angeles', status: 'active', lifecycle_status: 'draft' },
      { id: 'draft', title: 'Draft sit', event_date: '2024-06-01', status: 'draft' },
      { id: 'called-off', title: 'Called off', event_date: '2024-05-01', status: 'active', lifecycle_status: 'cancelled' },
      { id: 'cancelled', title: 'Cancelled sit', event_date: '2024-04-01', status: 'cancelled' },
      { id: 'bad-date', title: 'Impossible day', event_date: '2024-02-31' },
    ];
    if (pathname === '/api/customers/vendor-1') body = { id: 'vendor-1', name: 'Target Vendor', tags: [], contacts: [] };
    if (pathname === '/api/customers/vendor-1/products') body = [{
      id: 'tea-1', product_name: 'Raw Worker Tea', given_name: 'Vendor Tea', type: 'Puer',
      image_url: null, origin_country: 'China', origin_region: 'Yunnan', stock_grams: 500,
      status: 'Active', cost_amount: 88, cost_currency: 'CNY', cost_per_gram_usd: 0.13,
      cost_currency_source: 'stated', quantity_purchased: 100, quantity_units: null, shipping_rate_per_kg: null,
    }];
    if (pathname === '/api/purchase-orders') body = [
      { id: 'po-1', vendor_id: 'vendor-1', vendor_name: 'Target Vendor', total_usd: 0, status: 'pending', created_at: '2026-09-01' },
      { id: 'po-2', vendor_id: 'vendor-2', vendor_name: 'Target Vendor', total_usd: 90, status: 'pending', created_at: '2026-09-01' },
    ];
    if (pathname === '/api/inventory/receipts') body = [
      { id: 'r-1', vendor_name: 'Target Vendor', state: 'ordered', source_kind: 'purchase', lines: [] },
    ];
    // The real server answers GET /api/compass/entries with { entries: [...] }.
    // The catch-all's bare [] used to stand in for it, and the vendor page's
    // quotes panel read `[].entries`, the array's own entries() function, and
    // crashed the page (failing on main since the panel landed, 2026-10-09).
    if (pathname === '/api/compass/entries') body = bareTeas ? [] : { entries: [] };
    if (pathname === '/api/invoices') body = [{ id: 'sale-1', customer_name: 'Target Vendor', invoice_number: 'SALE-1' }];
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
  });
  return reads;
}

for (const viewport of ['Desktop Chrome', 'Mobile Chrome']) {
  test.describe(`admin contract recovery — ${viewport}`, () => {
    test.use({ viewport: viewport === 'Mobile Chrome' ? { width: 393, height: 852 } : { width: 1280, height: 800 } });

    test('product story renders a raw Worker row', async ({ page }) => {
      const reads = await prepare(page);
      await page.goto('/admin/products/tea-1/story');
      await expect(page.getByText('Story Tea', { exact: true })).toBeVisible();
      await expect(page.getByText('0.250', { exact: false })).toBeVisible();
      await expect(page.getByText('Tea not found')).toHaveCount(0);
      await expect(page.getByText(/first served at Autumn tea on October 1, 2024/)).toBeVisible();
      await expect(page.getByText('October 1, 2024', { exact: true })).toBeVisible();
      await expect(page.getByText('Also served at 1 other gathering.')).toBeVisible();
      await expect(page.getByText(/Invalid Date/)).toHaveCount(0);
      expect(reads.filter(path => path === '/api/products/tea-1')).toHaveLength(1);
      expect(reads).not.toContain('/api/products');
    });

    test('vendor profile still renders when the vendor\'s teas come back as a bare list', async ({ page }) => {
      await prepare(page, { bareTeas: true });
      await page.goto('/admin/vendors/vendor-1');
      await expect(page.getByText('Vendor Tea')).toBeVisible();
      await expect(page.getByText('Something went wrong')).toHaveCount(0);
    });

    test('vendor profile shows recorded CNY cost and purchases, not sales invoices', async ({ page }) => {
      const reads = await prepare(page);
      await page.goto('/admin/vendors/vendor-1');
      await expect(page.getByText('Vendor Tea')).toBeVisible();
      await expect(page.getByText('88 CNY')).toBeVisible();
      for (const [label, value] of [['Total cost', '$11'], ['Avg cost/g', '$0.130'], ['Stock value', '$65']]) {
        await expect(page.getByText(label, { exact: true }).locator('..').getByText(value, { exact: true })).toBeVisible();
      }
      await expect(page.getByText('$0.00 USD', { exact: true })).toBeVisible();
      // The row sits on the vendor's own page, so it no longer repeats the vendor's name.
      await expect(page.getByText('Purchase order', { exact: true })).toBeVisible();
      await expect(page.getByText('Inventory receipt')).toBeVisible();
      await expect(page.getByText('SALE-1')).toHaveCount(0);
      await expect(page.getByText('$90.00 USD')).toHaveCount(0);
      expect(reads).not.toContain('/api/products');
    });
  });
}
