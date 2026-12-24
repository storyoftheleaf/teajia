import { test, expect } from './fixtures';
import { injectAuth, mockInventoryApi, MOCK_PRODUCTS } from './helpers/inventoryMocks';

test.beforeEach(async ({ page }) => {
  await page.route(url => !['127.0.0.1', 'localhost'].includes(url.hostname), route => route.abort());
  await page.route('**/api/**', route => route.fulfill({ json: [] }));
  await injectAuth(page);
  await mockInventoryApi(page);
  await page.addInitScript(() => Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined }));
});

test('Stock offers a selectable shop link only for a public tea', async ({ page, isMobile }, testInfo) => {
  const visible = MOCK_PRODUCTS[1];
  const hidden = MOCK_PRODUCTS[3];
  await page.route('**/api/products', route => route.fulfill({ json: [visible, hidden] }));
  await page.route('**/api/collections', route => route.fulfill({ json: { collections: [] } }));
  const shareTea = async (id: string) => {
    await page.goto('/admin/stock?panel=' + id);
    if (isMobile) {
      await page.getByRole('button', { name: 'Share this tea', exact: true }).click();
    } else {
      await page.getByRole('button', { name: 'Close product panel' }).click();
      await page.getByTestId('stock-tea-rail').getByRole('button', { name: 'Share', exact: true }).click();
    }
  };
  await shareTea(visible.id);
  const row = page.getByTestId('share-tea-link');
  const copy = row.getByRole('button', { name: 'Copy link' });
  await copy.click();
  const field = row.getByRole('textbox', { name: 'Link to copy' });
  await expect(field).toHaveValue(new URL('/shop/product/' + visible.id, page.url()).href);
  await field.click();
  await expect(field).toBeFocused();
  expect(await field.evaluate((input: HTMLInputElement) => input.value.slice(input.selectionStart!, input.selectionEnd!))).toBe(await field.inputValue());
  // Manage highlights selections with a translucent wash. Keep the normal ink on that wash.
  expect(await field.evaluate(input => getComputedStyle(input, '::selection').color === getComputedStyle(input).color)).toBe(true);
  expect(await row.evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true);
  await page.screenshot({ path: testInfo.outputPath('stock-link.png') });
  await shareTea(hidden.id);
  await expect(row).toContainText('Not in the shop yet');
  await expect(copy).toHaveCount(0);
  await expect(field).toHaveCount(0);
});

test('Send this sit offers its own link after denial and clears feedback when switching sits', async ({ page, baseURL, isMobile }, testInfo) => {
  const day = '2026-11-15';
  const sits = ['Morning', 'Afternoon'].map(title => ({
    title, id: title.toLowerCase(), date: day, teas: [], link: new URL('/sit/' + title.toLowerCase(), baseURL).href,
    casual: title === 'Morning',
  }));
  await page.route('**/api/admin/pour/teas', route => route.fulfill({ json: { teas: [] } }));
  await page.route('**/api/admin/pour/sits?*', route => route.fulfill({ json: { sits } }));
  await page.route('**/api/admin/pour/places', route => route.fulfill({ json: { places: [] } }));
  if (isMobile) {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'share', { value: async ({ url }: ShareData) => {
        document.body.dataset.shared = url;
        throw new DOMException('Cancelled', 'AbortError');
      } });
    });
  }
  await page.goto('/admin/pour?day=' + day);
  await expect(page.getByRole('heading', { name: 'Morning' })).toBeVisible();
  const open = page.getByRole('button', { name: 'Send this sit' });
  const dialog = page.getByRole('dialog', { name: 'Send this sit' });
  const status = dialog.getByRole('status');
  await open.click();
  await expect(dialog.getByText(sits[0].link, { exact: true })).toBeVisible();
  await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', { configurable: true, value: {
    writeText: async () => { throw new DOMException('Denied', 'NotAllowedError'); },
  } }));
  await dialog.getByRole('button', { name: 'Copy link' }).click();
  await expect(status).toHaveText('Select the link above and copy it manually.');
  const address = dialog.getByText(sits[0].link, { exact: true });
  await expect(address).toHaveCount(1);
  await address.dblclick();
  expect(await page.evaluate(() => window.getSelection()?.toString().trim())).toBe(sits[0].link);
  await page.screenshot({ path: testInfo.outputPath('sit-link.png') });
  await dialog.getByRole('button', { name: 'Close' }).click();
  await page.getByRole('button', { name: 'Afternoon' }).click();
  await open.click();
  await expect(dialog.getByText(sits[1].link, { exact: true })).toBeVisible();
  await expect(dialog.getByText(sits[0].link, { exact: true })).toHaveCount(0);
  await expect(status).toHaveCount(0);
  if (isMobile) {
    await dialog.getByRole('button', { name: 'Share', exact: true }).click();
    await expect(page.locator('body')).toHaveAttribute('data-shared', sits[1].link);
    await expect(status).toHaveCount(0);
  }
  await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', { value: {
    writeText: async (url: string) => { document.body.dataset.copied = url; },
  } }));
  await dialog.getByRole('button', { name: 'Copy link' }).click();
  await expect(dialog.getByRole('button', { name: 'Copied' })).toBeVisible();
  await expect(page.locator('body')).toHaveAttribute('data-copied', sits[1].link);
});
