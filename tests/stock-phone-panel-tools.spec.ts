import { expect, test, type Locator } from './fixtures';
import { injectAuth, mockInventoryApi, MOCK_PRODUCTS } from './helpers/inventoryMocks';

// The 8 October phone list is back; the one-tap tools of the 26 October cards
// now live in the tea panel. Each must open what the card opened.
test('phone tea panel keeps Photo, Taste, Form and More', async ({ page }) => {
  await page.route('**/api/**', route => route.fulfill({ json: [] }));
  await injectAuth(page);
  await mockInventoryApi(page);
  const shelf = MOCK_PRODUCTS.slice(0, 3).map(product => ({ ...product, vendor: 'Maple Bay' }));
  await page.route('**/api/products', route => route.fulfill({ json: shelf }));
  await page.addInitScript(() => localStorage.setItem('teajia-stock-layout', 'table'));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/admin/stock');
  const supplier = page.getByRole('region', { name: 'Maple Bay', exact: true });
  await expect(supplier).toBeVisible();
  await expect(page.locator('.stock-record')).toHaveCount(0);
  await supplier.getByRole('button', { name: /^Maple Bay/ }).click();
  await page.getByText(shelf[0].product_name, { exact: true }).first().click();
  const tools = page.getByRole('group', { name: `Tools for ${shelf[0].product_name}` });
  await expect(tools).toBeVisible();
  for (const [label, dialog] of [['Photos for', /photo/i], ['Edit form and pricing for', /form|pric/i], ['More for', /tea details/i]] as const) {
    await tools.getByRole('button', { name: new RegExp(label) }).click();
    await expect(page.getByRole('dialog', { name: dialog })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog', { name: dialog })).toHaveCount(0);
  }
  await expect(tools.getByRole('button', { name: /tasting for/ })).toBeVisible();
  // Supplier menu on the phone line: details, and rename.
  await page.getByRole('button', { name: 'Supplier actions for Maple Bay', exact: true }).click();
  await expect(page.getByRole('menuitem', { name: 'Edit supplier name', exact: true })).toBeVisible();
  await expect(page.getByRole('menuitem', { name: 'Supplier details', exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
});

// A centre click can succeed in portrait even while the bottom bar covers the button's lower edge.
async function clickOfferAction(dialog: Locator, name: string) {
  const button = dialog.getByRole('button', { name, exact: true });
  await button.scrollIntoViewIfNeeded();
  await expect.poll(() => button.evaluate(el => {
    const { x, y, width, height } = el.getBoundingClientRect();
    return [y + height / 2, y + height - 2].every(py => el.contains(document.elementFromPoint(x + width / 2, py)));
  }), { message: `${name} should be tappable down to its lower edge` }).toBe(true);
  await button.click();
}

for (const [width, height] of [[568, 320], [320, 568]]) {
  test(`seller offer actions clear the phone navigation at ${width}×${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.route('**/api/**', route => route.fulfill({ json: [] }));
    await injectAuth(page);
    await mockInventoryApi(page);
    const holding = MOCK_PRODUCTS[0];
    await page.route('**/api/me/tea-chest/account', route => route.fulfill({
      json: { account: { id: 'acct-bali', slug: 'teajia-bali', public_enabled: 1, seller_approved: 1 } },
    }));
    let offer: Record<string, unknown> | null = null;
    await page.route(`**/api/products/${holding.id}/personal-offer`, route => {
      if (route.request().method() === 'POST') {
        const draft = route.request().postDataJSON();
        if (draft.preview) return route.fulfill({ json: { price_usd: 12 } });
        offer = { ...draft, product_id: MOCK_PRODUCTS[1].id, price_usd: 12, available_grams: draft.grams };
      }
      return route.fulfill({ json: { offer } });
    });

    await page.goto(`/admin/stock?panel=${holding.id}`);
    const seller = page.getByRole('region', { name: 'Seller offer' });
    const open = seller.getByRole('button', { name: 'Offer for sale' });
    const form = page.getByRole('dialog', { name: 'Offer for sale' });
    await open.click();
    await clickOfferAction(form, 'Cancel');
    await expect(form).toBeHidden();
    await expect(open).toBeFocused();
    await open.click();
    await form.getByLabel('Public tea name').fill('Spring Green');
    await form.getByLabel(/Pack weight/).fill('20');
    await form.getByLabel('Pack price').fill('12');
    await form.getByLabel('Currency').selectOption('USD');
    await clickOfferAction(form, 'Preview offer');
    const review = page.getByRole('dialog', { name: 'Review your offer' });
    const back = review.getByRole('button', { name: 'Back to details' });
    const publish = review.getByRole('button', { name: 'Publish offer' });
    await expect(back).toBeVisible();
    await expect(review).toBeFocused();
    for (const target of [review.getByRole('button', { name: 'Close' }), back, publish]) {
      await page.keyboard.press('Tab');
      await expect(target).toBeFocused();
    }
    await page.keyboard.press('Tab');
    await expect(review.getByRole('button', { name: 'Close' })).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    await expect(publish).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    await expect(back).toBeFocused();
    await expect.poll(async () => {
      const [left, right] = await Promise.all([back.boundingBox(), publish.boundingBox()]);
      return left && right && left.x + left.width <= right.x && Math.abs(left.y - right.y) < 1;
    }, { message: 'Back and Publish fit side by side on a narrow phone' }).toBe(true);
    await clickOfferAction(review, 'Back to details');
    await clickOfferAction(form, 'Preview offer');
    await clickOfferAction(review, 'Publish offer');
    await expect(seller.getByRole('link', { name: 'View offer' })).toBeFocused();
  });
}
