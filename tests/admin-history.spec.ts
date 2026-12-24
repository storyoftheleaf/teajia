/**
 * Back and forward in the admin (Adrian, 2026-11-25: "my web browser is not
 * recorded backs and forwards ... once I click on here, I get stuck").
 *
 * Tabs and the Stock record panel are history entries now, so the browser's
 * back and forward step through them, and section pages carry a Back row of
 * their own once there is somewhere in the site to go back to.
 */
import { test, expect } from './fixtures';
import { injectAuth, mockInventoryApi, MOCK_PRODUCTS } from './helpers/inventoryMocks';

test.beforeEach(async ({ page }) => {
  await injectAuth(page);
  await mockInventoryApi(page);
});

test('People tabs step back and forward with the browser and the Back row', async ({ page }) => {
  await page.goto('/admin/people?tab=customers');
  const tabs = page.getByRole('group', { name: 'People' });
  // First page of the visit: nothing to go back to, so no Back row.
  await expect(page.getByRole('button', { name: 'Back', exact: true })).toHaveCount(0);

  await tabs.getByRole('button', { name: /Suppliers/i }).click();
  await expect(page).toHaveURL(/tab=sources/);
  await tabs.getByRole('button', { name: /Tags/i }).click();
  await expect(page).toHaveURL(/tab=tags/);

  await page.goBack();
  await expect(page).toHaveURL(/tab=sources/);

  // The in-page row does the same, and offers Forward after a Back.
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await expect(page).toHaveURL(/tab=customers/);
  await page.getByRole('button', { name: 'Forward', exact: true }).click();
  await expect(page).toHaveURL(/tab=sources/);
  await page.goForward();
  await expect(page).toHaveURL(/tab=tags/);
});

test('a Stock record opened from the list closes with browser back and reopens with forward', async ({ page, isMobile }) => {
  // On the phone a tap on the name edits it in place rather than opening the record.
  test.skip(isMobile, 'desktop list opens the record from the name');
  await page.goto('/admin/stock');
  await page.getByRole('button', { name: 'Expand Chen Family', exact: true }).click();
  await page.getByText(/Test Tea 01/).first().click();
  await expect(page).toHaveURL(/panel=test-product-1/);

  await page.goBack();
  await expect(page).not.toHaveURL(/panel=/);
  await page.goForward();
  await expect(page).toHaveURL(/panel=test-product-1/);
});

test('Collections: All, in the one row of filters, leads back out of Inbound', async ({ page }) => {
  await page.goto('/admin/collections');
  const inbound = page.getByRole('button', { name: /^inbound/i });
  const all = page.getByRole('button', { name: /^all/i });
  await inbound.click();
  await expect(inbound).toHaveAttribute('aria-pressed', 'true');
  await all.click();
  await expect(all).toHaveAttribute('aria-pressed', 'true');
  await expect(inbound).toHaveAttribute('aria-pressed', 'false');
});

test.describe('Manage search history', () => {
  test.use({ serviceWorkers: 'block' });
  test.beforeEach(async ({ page, baseURL }) => {
    const origin = new URL(baseURL!).origin;
    await page.route(url => url.origin !== origin, route => route.abort());
    await page.context().route('**/api/**', route => route.fulfill({ json: [] }));
    const teas = ['Moonlight White', 'Silver Needle'].map((name, i) => ({
      ...MOCK_PRODUCTS[i], name, product_name: name, given_name: name, type: 'White',
      is_personal: 0, recheck_stock: 0, stock_grams: 100, stock_verified_at: '2026-12-01',
    }));
    await page.route('**/api/products', route => route.fulfill({ json: teas }));
    await page.route('**/api/admin/pour/teas', route => route.fulfill({ json: { teas } }));
    await page.route('**/api/admin/pour/sits?*', route => route.fulfill({ json: { sits: [] } }));
    await page.route('**/api/admin/pour/places', route => route.fulfill({ json: { places: [] } }));
    const notes = teas.map(({ id, name }, i) => ({
      id, name, productId: id,
      pieces: [{ id: 'note-' + id, how: 'typed', practical: false, marks: [],
        text: i === 0 ? 'Orange blossom and honey' : 'A trace of pine' }],
    }));
    await page.route('**/api/your-words', route => route.fulfill({ json: { teas: notes } }));
  });

  for (const [path, label, query] of [
    ['/admin/pour?kind=White', 'Find a tea', 'Moonlight White'],
    ['/admin/stock/walk?part=photos', 'Find the tea in your hand', 'Moonlight White'],
    ['/admin/stock/words?show=unused', 'Search your words', 'orange blossom'],
  ]) {
    test(label + ' keeps every keystroke and clears only the search', async ({ page }) => {
      await page.goto(path);
      const search = page.getByRole('searchbox', { name: label, exact: true });
      const match = page.getByRole('button', { name: /^Moonlight White/ });
      const other = page.getByRole('button', { name: /^Silver Needle/ });
      await expect(other).toBeVisible();
      const history = await page.evaluate(() => window.history.length);
      await search.pressSequentially(query);
      await expect(search).toHaveValue(query);
      await expect(page).toHaveURL(url => url.searchParams.get('q') === query);
      await expect(match).toBeVisible();
      await expect(other).toHaveCount(0);
      await page.reload();
      await expect(search).toHaveValue(query);
      await search.clear();
      await expect(search).toHaveValue('');
      await expect(page).toHaveURL(path);
      await expect(other).toBeVisible();
      expect(await page.evaluate(() => window.history.length)).toBe(history);
    });
  }
});
