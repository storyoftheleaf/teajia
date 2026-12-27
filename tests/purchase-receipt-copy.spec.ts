import { expect, test, type Page } from './fixtures';
import { injectAuth, mockInventoryApi, MOCK_PRODUCTS } from './helpers/inventoryMocks';

async function pressAction(page: Page, name: string) {
  const button = page.getByRole('button', { name, exact: true });
  if (!test.info().project.use.hasTouch) return button.click();
  await button.evaluate(element => element.scrollIntoView({ block: 'center' }));
  const bottom = await button.evaluate(element => element.getBoundingClientRect().bottom);
  const navTop = await page.getByTestId('bottom-tab-bar').evaluate(element => element.getBoundingClientRect().top);
  expect(bottom).toBeLessThan(navTop);
  await button.tap();
}

async function openPurchaseReceipt(page: Page) {
  await page.route('**/api/**', route => route.fulfill({ json: [] }));
  await page.route(/^https?:\/\/(?!localhost:|127\.0\.0\.1:)/, route => route.abort());
  await injectAuth(page);
  await mockInventoryApi(page);
  await page.route('**/api/purchase-orders', route => route.fulfill({
    json: route.request().method() === 'POST' ? { id: 'test-po' } : [],
  }));

  // The supplier order builder opens the existing cart. Restore a saved line for this owner.
  const tea = MOCK_PRODUCTS[0];
  await page.addInitScript(product => {
    localStorage.setItem('teajia-storage', JSON.stringify({ version: 6, state: {
      activeUserId: 'test-admin-uid', activeAccountId: 'acct-bali',
      cart: [{
        productId: product.id, quantity: 25, priceAtSale: 0.25,
        product: { givenName: product.given_name, productName: product.product_name, type: product.type },
      }],
    } }));
  }, tea);
  await page.goto('/admin/curate-parts?tab=buying');
  // Desktop also has the same action beside the spending summary.
  await page.getByRole('button', { name: 'Purchase Order Builder', exact: true }).first().click();
  await page.getByPlaceholder('Vendor Name *').fill('Test supplier');
  const [draft] = await Promise.all([
    page.waitForRequest(request => request.method() === 'POST' && request.url().endsWith('/api/purchase-orders')),
    pressAction(page, 'Send purchase order'),
  ]);
  const message = draft.postDataJSON().message_text as string;
  expect(message).toContain('Vendor: Test supplier');
  expect(message).toContain(tea.product_name);
  await page.getByRole('button', { name: 'Dismiss notice' }).click();
  return message;
}

test('the purchase receipt stays usable without a clipboard', async ({ page, isMobile }) => {
  if (isMobile) await page.setViewportSize({ width: 320, height: 568 });
  await page.addInitScript(() => Object.defineProperty(navigator, 'clipboard', { value: undefined }));
  const message = await openPurchaseReceipt(page);
  const field = page.getByRole('textbox', { name: 'Purchase order text' });
  await expect(field).toHaveValue(message);
  await expect(field).toHaveJSProperty('readOnly', true);
  await pressAction(page, 'Copy Order Text');
  await expect(field).toBeFocused();
  expect(await field.evaluate((el: HTMLTextAreaElement) => el.value.slice(el.selectionStart, el.selectionEnd))).toBe(message);
  expect(await page.getByText('Copied.', { exact: true }).count()).toBe(0);
  await pressAction(page, 'Done');
  await expect(field).toHaveCount(0);
});

test('copying a purchase receipt reports success only after a confirmed write', async ({ page, isMobile }) => {
  if (isMobile) await page.setViewportSize({ width: 390, height: 844 });
  const writes: string[] = [];
  let finish!: (ok: boolean) => void;
  await page.exposeFunction('writePurchaseText', (text: string) => {
    writes.push(text);
    return new Promise<boolean>(resolve => { finish = resolve; });
  });
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', { value: { async writeText(text: string) {
      if (!await Reflect.get(window, 'writePurchaseText')(text)) throw new DOMException('Denied', 'NotAllowedError');
    } } });
  });
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  const message = await openPurchaseReceipt(page);
  const copied = page.getByText('Copied.', { exact: true });
  const field = page.getByRole('textbox', { name: 'Purchase order text' });
  await expect.poll(() => writes).toEqual([message]);
  finish(false);
  await expect(field).toHaveValue(message);
  await pressAction(page, 'Copy Order Text');
  await expect.poll(() => writes).toEqual([message, message]);
  expect(await copied.count()).toBe(0);
  finish(false);
  await expect(field).toHaveValue(message);
  await expect(field).toBeFocused();
  expect(await copied.count()).toBe(0);
  await pressAction(page, 'Copy Order Text');
  await expect.poll(() => writes).toEqual([message, message, message]);
  finish(true);
  await expect(copied).toBeVisible();
  await expect(field).toHaveCount(0);

  // Finishing a copy after Done must not carry success into a new purchase.
  await page.getByRole('button', { name: 'Dismiss notice' }).click();
  await pressAction(page, 'Copy Order Text');
  await expect.poll(() => writes).toHaveLength(4);
  await pressAction(page, 'Done');
  await expect(page.getByPlaceholder('Client Name *')).toBeVisible();
  finish(true);
  await pressAction(page, 'Purchase');
  await expect(page.getByPlaceholder('Vendor Name *')).toHaveValue('');
  expect(await copied.count()).toBe(0);
  expect(errors).toEqual([]);
});
