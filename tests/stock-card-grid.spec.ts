import { expect, test } from './fixtures';
import { injectAuth, mockInventoryApi, MOCK_PRODUCTS } from './helpers/inventoryMocks';

test('Stock opens as a Sheet and remembers a deliberately selected layout', async ({ page }) => {
  await page.route('**/api/**', route => route.fulfill({ json: [] }));
  await injectAuth(page);
  await mockInventoryApi(page);
  await page.route('**/api/products', route => route.fulfill({ json: MOCK_PRODUCTS.slice(0, 8) }));
  await page.route('**/api/wisdom-entry-requests', route => route.fulfill({ json: { to_write: [], ready_to_list: [] } }));
  await page.goto('/admin/stock?fold=-');

  const tableButton = page.getByRole('button', { name: 'Sheet', exact: true });
  const cardsButton = page.getByRole('button', { name: 'Cards', exact: true });
  const desktop = page.viewportSize()!.width >= 768;
  // On a phone the Sheet is the supplier list and the choice lives in View options; on a laptop it stands above the list.
  const table = desktop ? page.getByTestId('inventory-column-row').first() : page.getByRole('group', { name: 'Sort stock' }).first();
  const options = page.getByRole('button', { name: 'View options', exact: true });
  const cards = page.getByTestId('stock-card-grid');
  await expect(table).toBeVisible();
  await expect(page.locator('main#main-content')).toHaveCount(1);
  if (!desktop) {
    const sort = table.getByRole('button', { name: /^Sort by Tea/ }).first();
    await sort.press('Enter');
    await expect(sort).toHaveAccessibleName(/, (ascending|descending)$/);
    const order = await sort.getAttribute('aria-label');
    await sort.press('Space');
    await expect(sort).not.toHaveAccessibleName(order!);
    await options.click();
  } else {
    await expect(page.locator('[role="toolbar"][aria-hidden="true"]:not([inert])')).toHaveCount(0);
  }
  await expect(tableButton).toHaveAttribute('aria-pressed', 'true');
  await expect(cards).toHaveCount(0);

  await cardsButton.click();
  await expect(cards.first()).toBeVisible();
  await page.reload();
  await expect(cards.first()).toBeVisible();
  // The phone opens on one supplier; All shows every tea.
  if (!desktop) await page.getByTestId('stock-phone-strip').getByRole('button', { name: /^All/ }).click();
  await expect(cards.locator('[data-testid^="stock-card-test"]')).toHaveCount(8);
  await expect(table).toHaveCount(0);
  if (!desktop) await options.click();
  await expect(cardsButton).toHaveAttribute('aria-pressed', 'true');

  if (!desktop) await page.keyboard.press('Escape');
  const first = page.getByTestId('stock-card-test-product-2');
  await first.getByRole('button', { name: 'Review listing', exact: true }).click();
  const review = page.getByRole('dialog', { name: 'Review listing' });
  await expect(review).toBeVisible();
  const initialSize = page.viewportSize()!;
  if (!desktop) await page.setViewportSize({ width: 320, height: 568 });
  const reviewSupplier = review.getByText('Mountain Source', { exact: true });
  await expect(reviewSupplier).toBeVisible();
  await expect.poll(() => reviewSupplier.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  await expect(review.getByRole('region', { name: 'Listing controls' }).getByRole('status')).toHaveText('Visible to customers');
  await review.getByRole('button', { name: 'Close' }).click();
  if (!desktop) await page.setViewportSize(initialSize);
  await page.getByRole('button', { name: 'Close product panel' }).click();
  await page.getByTestId('stock-card-test-product-4').getByRole('button', { name: 'Develop tea' }).click();
  await expect(page).toHaveURL(/\/admin\/stock\?.*panel=test-product-4/);
  await page.goto('/admin/stock?fold=-');
  if (!desktop) await options.click();
  await tableButton.click();
  await expect(table).toBeVisible();
  await page.reload();
  await expect(table).toBeVisible();
  if (!desktop) await options.click();
  await expect(tableButton).toHaveAttribute('aria-pressed', 'true');
});

test('Stock below 768px is the 8 October supplier list, then becomes a spreadsheet', async ({ page }) => {
  await page.route('**/api/**', route => route.fulfill({ json: [] }));
  await injectAuth(page);
  await mockInventoryApi(page);
  await page.route('**/api/products', route => route.fulfill({ json: MOCK_PRODUCTS.slice(0, 3).map(product => ({ ...product, vendor: 'Maple Bay' })) }));
  await page.addInitScript(() => {
    for (const key of ['stock-preview-auth', 'stock-preview-columns-v1', 'stock-preview-source-group-v3']) sessionStorage.setItem(key, '1');
    localStorage.setItem('teajia-stock-layout', 'table');
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/admin/stock?fold=-');
  const supplier = page.getByRole('region', { name: 'Maple Bay', exact: true });
  await expect(supplier).toBeVisible();
  await expect(supplier).toContainText('3 teas');
  for (const width of [320, 390, 600, 767]) {
    await page.setViewportSize({ width, height: 844 });
    await expect(supplier).toBeVisible();
    await expect(page.locator('.stock-record')).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
  }
  await page.screenshot({ path: test.info().outputPath('stock-phone-list.png') });
  await page.setViewportSize({ width: 768, height: 844 });
  await expect(page.locator('.stock-record')).toHaveCount(0);
  await expect(page.getByTestId('inventory-column-row')).toBeVisible();
});

test('Stock opens when the teas arrive after the screen', async ({ page }) => {
  await page.route('**/api/**', route => route.fulfill({ json: [] }));
  await injectAuth(page);
  await mockInventoryApi(page);
  let release = () => {};
  const held = new Promise<void>(resolve => { release = resolve; });
  await page.route('**/api/products', async route => { await held; await route.fulfill({ json: MOCK_PRODUCTS.slice(0, 2) }); });
  const screen = page.waitForResponse(/InventoryView/);
  await page.goto('/admin/stock?fold=-');
  // Stock draws its outline while it waits; let it, so the teas are truly late.
  await screen;
  await page.waitForTimeout(1500);
  release();
  const list = page.viewportSize()!.width >= 768 ? page.getByTestId('inventory-column-row') : page.getByRole('group', { name: 'Sort stock' });
  await expect(list.first()).toBeVisible();
  await expect(page.getByText('Something went wrong')).toHaveCount(0);
});

test('Stock group filters can be activated by keyboard without toggling the supplier', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Supplier rail belongs to desktop.');
  await page.route('**/api/**', route => route.fulfill({ json: [] }));
  await injectAuth(page);
  await mockInventoryApi(page);
  await page.goto('/admin/stock?fold=-');
  const rail = page.getByTestId('stock-rooms-rail');
  const filter = rail.locator('[data-room-flag]').first();
  await expect(filter).toBeVisible();
  const row = filter.locator('xpath=ancestor::*[@data-room-entry][1]');
  const supplier = row.locator(':scope > button');
  await expect(supplier.getByRole('button')).toHaveCount(0);
  await filter.press('Enter');
  await expect(filter).toHaveAttribute('aria-pressed', 'true');
  await expect(supplier).toHaveAttribute('aria-pressed', 'true');
  await filter.press('Space');
  await expect(filter).toHaveAttribute('aria-pressed', 'false');
  await expect(supplier).toHaveAttribute('aria-pressed', 'true');
  await supplier.click();
  await expect(supplier).toHaveAttribute('aria-pressed', 'false');
});

test('sorting and selecting stock have separate tap targets beside the supplier list', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'Phone stock list only.');
  await page.route('**/api/**', route => route.fulfill({ json: [] }));
  await injectAuth(page);
  await mockInventoryApi(page);
  await page.route('**/api/products', route => route.fulfill({ json: MOCK_PRODUCTS.slice(0, 8) }));
  await page.goto('/admin/stock?fold=-');
  await expect(page.getByTestId('stock-phone-strip')).toBeVisible();
  const bar = page.getByRole('group', { name: 'Sort stock' });
  const select = bar.getByRole('button', { name: 'Select', exact: true });
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 640 });
    for (const column of ['Tea', 'Stock']) {
      const sort = bar.getByRole('button', { name: new RegExp('^Sort by ' + column) });
      await sort.tap();
      await expect(sort).toHaveAttribute('aria-pressed', 'true');
      await expect(select).toBeVisible();
    }
    await select.tap();
    await bar.getByRole('button', { name: 'Done', exact: true }).tap();
    await expect(select).toBeVisible();
  }
});
