import { expect, tapFloor, test, type Page } from './fixtures';
import { injectAuth } from './helpers/inventoryMocks';

const tea = { id: 'white', type: 'White', product_name: 'Moonlight White', status: 'Active', stock_grams: 200, retail_price_per_gram_usd: 0.15 };
const ware = { id: 'cup', type: 'Teaware', product_name: 'Gaiwan', material: 'Porcelain', status: 'Active', quantity_units: 3, fixed_retail_price_usd: 28 };
const box = { ...tea, id: 'box', product_name: 'Boxed tea', form: 'Box', piece_weight_g: 100, sold_in_whole_units: true };
const products = [
  tea, ware, box,
  { ...tea, id: 'last', product_name: 'Last leaves', stock_grams: 20 },
  { ...tea, id: 'unknown', product_name: 'Unpriced tea', retail_price_per_gram_usd: null },
  { ...tea, id: 'past', product_name: 'Past lot', stock_grams: 0 },
  { ...tea, id: 'paused', product_name: 'Stock check', orders_paused: true },
  { ...box, id: 'exact', product_name: 'Fixed pack', exact_pack_price_usd: 9.45 },
  { ...ware, id: 'no-price', product_name: 'Unpriced pot', fixed_retail_price_usd: null },
  { ...ware, id: 'gift', product_name: 'Gift cup', fixed_retail_price_usd: 0 },
];
const url = (ids: string[]) => '/collection?c=' + encodeURIComponent(btoa(ids.join(',')));

async function sharedShop(page: Page, isMobile: boolean) {
  if (isMobile) await page.setViewportSize({ width: 320, height: 640 });
  await page.route('**/api/**', route => {
    const path = new URL(route.request().url()).pathname;
    if (path.startsWith('/api/media/')) return route.fallback();
    if (path === '/api/products/public') return route.fulfill({ json: products });
    const item = products.find(product => path === `/api/products/public/${product.id}`);
    if (item) return route.fulfill({ json: item });
    if (path.startsWith('/api/auth/')) return route.fulfill({ status: 401, json: {} });
    return route.fulfill({ json: [] });
  });
}

test('shared cards show the opening pack or piece with the actual price and availability', async ({ page, isMobile }) => {
  await sharedShop(page, isMobile);
  await page.goto(url(['gone', ...products.map(item => item.id)]));
  const card = (name: string) => page.getByRole('button').filter({ has: page.getByRole('heading', { name, exact: true }) });
  await expect(page.getByText('10 selections chosen for you')).toBeVisible();
  for (const [name, quote] of [
    ['Moonlight White', '50g $10'], ['Gaiwan', '$28 each'], ['Boxed tea', '100g $15'],
    ['Last leaves', '20g $5'], ['Unpriced tea', 'Unavailable'], ['Past lot', 'Sold out'],
    ['Stock check', 'Ordering paused'], ['Fixed pack', '100g USD 9.45'],
    ['Unpriced pot', 'Unavailable'], ['Gift cup', '$0 each'],
  ]) {
    await expect(card(name)).toContainText(quote);
    expect(await card(name).evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  }
  await card('Moonlight White').click();
  const detail = page.locator('[data-alcove-card-wrapper]');
  await expect(detail.getByText('50g', { exact: true })).toBeVisible();
  await expect(detail.getByText('$10', { exact: true }).first()).toBeVisible();
  await detail.getByRole('button', { name: 'Close', exact: true }).click();
  await card('Fixed pack').click();
  await expect(detail.getByRole('button', { name: /Add to order/ }).getByText('100 g pack')).toBeVisible();
  await expect(detail.getByRole('button', { name: /Add to order/ })).toContainText('USD 9.45');
  await detail.getByRole('button', { name: 'Close', exact: true }).click();
  await card('Unpriced pot').click();
  await expect(detail.getByRole('button', { name: 'Unavailable' })).toBeDisabled();
  await expect(detail.getByRole('button', { name: 'Keep' })).toBeVisible();
  await page.goto(url(['gone']));
  const heading = page.getByRole('heading', { name: 'Collection not found' });
  await expect(heading).toBeVisible();
  await page.setViewportSize({ width: 568, height: 320 });
  await page.evaluate(async () => {
    await document.fonts.ready;
    window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' });
  });
  await expect(heading).toBeInViewport({ ratio: 1 });
  const browse = page.getByRole('link', { name: 'Browse shop', exact: true });
  await expect(browse).toBeInViewport({ ratio: 1 });
  await expect.poll(() => browse.evaluate(el => {
    const { bottom, left, width } = el.getBoundingClientRect();
    return el.contains(document.elementFromPoint(left + width / 2, bottom - 2));
  })).toBe(true);
});

test('collection edits stay on their tea until the picker closes', async ({ page, isMobile }) => {
  await sharedShop(page, isMobile);
  await injectAuth(page);
  await page.route('**/api/auth/me', route => route.fulfill({ json: { id: 'test-admin-uid', name: 'Mia', role: 'user' } }));
  const writes: string[] = [];
  await page.route('**/api/me/collections**', route => {
    const request = route.request();
    if (request.method() === 'GET') {
      if (writes.length) return route.fulfill({ status: 503, json: { error: 'Connection interrupted' } });
      return route.fulfill({ json: { collections: [
        { id: 'evening', source: 'made', title: 'Evening teas', item_count: 0, thumbnails: [], product_ids: [] },
      ] } });
    }
    writes.push(request.method() + ' ' + request.postDataJSON()?.product_id);
    return route.fulfill({ status: 201, json: { ok: true, added: true, item_count: 1 } });
  });
  await page.goto(url(['white', 'box']));
  await page.getByRole('button', { name: /Moonlight White/ }).first().click();
  const card = page.locator('[data-alcove-card-wrapper]');
  const collect = card.getByRole('button', { name: /^(Keep|Kept)$/ });
  await collect.click();
  const add = page.getByRole('button', { name: 'Add to a collection', exact: true });
  await expect(add).toBeVisible();
  await expect(add).toBeInViewport({ ratio: 0.99 });
  await add.click();
  const picker = page.getByTestId('save-picker');
  const row = picker.getByRole('menuitemcheckbox', { name: /Evening teas/ });
  await expect(row).toBeInViewport({ ratio: 0.99 });
  // The drawer can still receive taps behind an opaque card when the page is inert.
  await expect.poll(() => row.evaluate(element => {
    const panel = element.closest('[role="dialog"], [role="menu"]')!;
    const card = document.querySelector('[data-alcove-card-wrapper]')!.closest('[role="dialog"]')!;
    return Number(getComputedStyle(panel).zIndex) > Number(getComputedStyle(card).zIndex);
  })).toBe(true);
  await row.click();
  await expect(picker.getByRole('status')).toContainText('Added to “Evening teas”');
  await row.press('ArrowRight');
  await expect(card.locator('#alcove-title-white')).toBeAttached();
  await expect(row).toHaveAttribute('aria-checked', 'true');
  await picker.getByRole('menuitem', { name: 'New collection' }).click();
  const title = picker.getByRole('textbox', { name: 'Collection name' });
  await title.fill('Moonlight');
  await title.press('ArrowLeft');
  await title.press('ArrowRight');
  await expect(title).toHaveValue('Moonlight');
  await title.press('Escape');
  await expect(picker).toBeHidden();
  await expect(collect).toBeVisible();
  await page.keyboard.press('ArrowRight');
  await expect(card.locator('#alcove-title-box')).toBeAttached();
  await collect.press('Shift+Enter');
  await expect(row).toHaveAttribute('aria-checked', 'false');
  await row.click();
  await expect.poll(() => writes).toEqual(['POST white', 'POST box']);
});

test('a shared collection adds the tea or piece shown and the cart survives a reload', async ({ page, isMobile }) => {
  await sharedShop(page, isMobile);
  await page.goto(url(['white', 'cup']));
  const order = () => page.evaluate(() => JSON.parse(localStorage.getItem('teajia-storage') ?? '{}').state?.publicCart ?? []);
  const card = page.locator('[data-alcove-card-wrapper]');
  const grid = page.getByRole('button', { name: /Moonlight White/ }).first();
  await grid.click();
  const add = card.getByRole('button', { name: /^Add to order/ });
  await expect(add).toContainText('$10');
  await page.evaluate(() => document.fonts.ready);
  expect(await add.evaluate(button => {
    const amount = button.querySelector('.alcove-order-amt')!;
    const total = button.querySelector('.alcove-order-total')!.getBoundingClientRect();
    const bounds = button.getBoundingClientRect();
    return amount.scrollWidth <= amount.clientWidth + 1 && total.left >= bounds.left && total.right <= bounds.right;
  })).toBe(true);
  await add.click();
  await expect.poll(order).toMatchObject([{ id: 'white', category: 'tea', quantityGrams: 50, totalPrice: 10 }]);
  await expect(card).toBeHidden();
  await page.getByRole('button', { name: /Gaiwan/ }).first().click();
  const quantity = card.getByRole('button', { name: /^1 piece\s*\$28$/ });
  await quantity.click();
  await expect(quantity).toHaveAttribute('aria-expanded', 'true');
  await quantity.press('Escape');
  await expect(quantity).toHaveAttribute('aria-expanded', 'false');
  await expect(add).toContainText('$28');
  await expect(card).not.toContainText(/50g|\/ g/);
  await add.click();
  await expect.poll(order).toHaveLength(2);
  await page.reload();
  await expect(grid).toBeVisible();
  await expect.poll(order).toMatchObject([
    { id: 'white', category: 'tea', quantityGrams: 50, totalPrice: 10 },
    { id: 'cup', category: 'ware', quantityGrams: 1, totalPrice: 28 },
  ]);
});

test('a failed shared collection load offers a retry and repeated IDs appear once', async ({ page, isMobile }) => {
  await sharedShop(page, isMobile);
  let online = false;
  await page.route('**/api/products/public', route => online
    ? route.fallback()
    : route.fulfill({ status: 503, json: { error: 'Connection interrupted' } }));
  await page.goto(url(['white', 'white']));
  const retry = page.getByRole('button', { name: 'Try again', exact: true });
  await expect(retry).toBeVisible({ timeout: 15000 });
  online = true;
  await retry.click();
  await expect(page.getByText('1 selection chosen for you')).toBeVisible();
  await expect(page.getByRole('button', { name: /Moonlight White/ })).toHaveCount(1);
});

test('a single fixed pack stays in the order without offering a second Add', async ({ page, isMobile }) => {
  await sharedShop(page, isMobile);
  const link = url(['exact', 'box']);
  await page.goto(link);
  const open = page.getByRole('button', { name: /Fixed pack/ }).first();
  await open.click();
  const card = page.locator('[data-alcove-card-wrapper]');
  await card.getByRole('button', { name: /Add to order/ }).click();
  await expect(card).toBeHidden();
  await open.click();
  const inOrder = card.getByRole('button', { name: /In your order/ });
  await expect(inOrder).toBeDisabled();
  await expect(inOrder).toContainText('USD 9.45');
  await expect(inOrder).toContainText('100 g pack');
  await page.reload();
  await open.click();
  await expect(inOrder).toBeDisabled();
  await page.keyboard.press('ArrowRight');
  await expect(card.getByRole('button', { name: /Add to order/ })).toBeEnabled();
  await page.goto('/shop/product/exact');
  const added = page.getByRole('button', { name: 'In your order', exact: true }).filter({ visible: true }).first();
  await expect(added).toBeDisabled();
  await page.goto('/shop');
  const line = page.locator('[data-tea-ledger-row]').filter({ hasText: 'Fixed pack' });
  await expect(line.getByTestId('tea-ledger-in-order')).toContainText('100g');
  await expect(line.getByRole('button', { name: /Add another/ })).toHaveCount(0);
  await expect(line.locator('.tea-weigh-price')).toBeDisabled();
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('teajia-storage')!).state.publicCart);
  expect(stored).toMatchObject([{ id: 'exact', quantityGrams: 100, packs: 1, totalPrice: 9.45 }]);
});

test('Squares shows the exact pack price and adds that one pack without a chooser', async ({ page, isMobile }) => {
  await sharedShop(page, isMobile);
  await page.goto('/shop');
  await page.getByRole('button', { name: /^(Show as )?squares$/i }).click();
  const grid = page.locator('[data-tea-square]');
  const exact = grid.filter({ hasText: 'Fixed pack' });
  const price = exact.locator('.tea-square-price');
  const add = exact.getByRole('button', { name: /^Add / });
  await expect(price).toHaveText('USD 9.45');
  await expect(exact.locator('.tea-square-amount')).toContainText('100g');
  await expect(add).not.toHaveAttribute('aria-haspopup', 'dialog');
  await page.evaluate(() => document.fonts.ready);
  expect(await exact.evaluate((tile, floor) => {
    const bounds = tile.getBoundingClientRect();
    const controls = tile.querySelectorAll<HTMLElement>('.tea-square-price, .tea-square-amount, .tea-square-add, .tea-square-keep button');
    return controls.length === 4 && [...controls].every(control => {
      const rect = control.getBoundingClientRect();
      const tap = control.tagName !== 'BUTTON' || (rect.height >= floor && rect.width >= floor);
      return tap && rect.left >= bounds.left && rect.right <= bounds.right && control.scrollWidth <= control.clientWidth + 1;
    });
  }, tapFloor())).toBe(true);
  await add.click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(exact.getByTestId('tea-ledger-in-order')).toContainText('100g');
  await expect(price).toHaveText('USD 9.45');
  await expect(add).toHaveCount(0);
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('teajia-storage')!).state.publicCart);
  expect(stored).toMatchObject([{ id: 'exact', quantityGrams: 100, packs: 1, totalPrice: 9.45 }]);
  await grid.filter({ hasText: 'Boxed tea' }).getByRole('button', { name: /^Add / }).click();
  await expect(page.getByRole('dialog', { name: 'Boxed tea' })).toBeVisible();
});

test('the largest custom pack is the amount the order can hold', async ({ page, isMobile }) => {
  await sharedShop(page, isMobile);
  await page.route('**/api/products/public*', route => route.fulfill({
    json: [tea, box].map(product => ({ ...product, stock_grams: 12000 })),
  }));
  await page.goto('/shop');
  await page.getByRole('button', { name: 'Choose amount for Boxed tea', exact: true }).click();
  await page.getByRole('button', { name: 'A larger number of units' }).click();
  const custom = page.getByRole('dialog', { name: 'Custom amount', exact: true });
  const input = custom.getByRole('spinbutton');
  const add = custom.getByRole('button', { name: 'Add to cart', exact: true });
  await input.fill('9999');
  await expect(add).toBeDisabled();
  await expect(custom.getByRole('status')).toContainText('9900');
  await input.fill('9899');
  await expect(custom.getByRole('status')).toContainText('9900 g');
  await add.click();
  await expect(custom).toBeHidden();
  await page.getByRole('button', { name: 'Choose amount for Moonlight White', exact: true }).click();
  await page.getByRole('button', { name: /Custom amount/ }).click();
  await input.fill('10000');
  await expect(add).toBeDisabled();
  await input.fill('9999');
  await add.click();
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('teajia-storage')!).state.publicCart);
  expect(stored).toMatchObject([
    { id: 'box', quantityGrams: 9900, packs: 1, totalPrice: 1485 },
    { id: 'white', quantityGrams: 9999, packs: 1, totalPrice: 1502 },
  ]);
});

test('canceling a custom weight keeps the previous selection and total', async ({ page, isMobile }) => {
  await sharedShop(page, isMobile);
  await page.goto(url(['white', 'box']));
  await page.getByRole('button', { name: /Moonlight White/ }).first().click();
  const card = page.locator('[data-alcove-card-wrapper]');
  const toggle = card.locator('button[aria-controls^="alcove-amounts-"]');
  const open = async () => {
    await toggle.click();
    await card.getByRole('button', { name: /Custom amount/ }).click();
  };
  const editor = page.getByRole('dialog', { name: 'Custom amount', exact: true });
  const grams = editor.getByRole('spinbutton', { name: 'Amount in grams' });
  const confirm = editor.getByRole('button', { name: 'Confirm', exact: true });
  await open();
  await grams.fill('75');
  await editor.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(toggle).toContainText('50g');
  await expect(toggle).toContainText('$10');
  await open();
  await expect(grams).toHaveValue('');
  await grams.fill('12.5');
  await expect(confirm).toBeDisabled();
  await grams.fill('75');
  await confirm.click();
  await expect(toggle).toContainText('75g');
  await expect(toggle).toContainText('$14');
  await open();
  await grams.fill('150');
  await page.keyboard.press('Escape');
  await expect(editor).toBeHidden();
  await expect(toggle).toContainText('75g');
  await expect(toggle).toContainText('$14');
});

for (const [width, height] of [[568, 320], [844, 390]]) {
  test(`collection amount choices stay reachable at ${width} by ${height}`, async ({ page, browserName }) => {
    await sharedShop(page, false);
    await page.setViewportSize({ width, height });
    await page.goto(url(['white', 'box']));
    await page.getByRole('button', { name: /Moonlight White/ }).first().click();
    const card = page.locator('[data-alcove-card-wrapper]');
    const toggle = card.locator('button[aria-controls^="alcove-amounts-"]');
    const close = card.getByRole('button', { name: 'Close', exact: true });
    const add = card.getByRole('button', { name: /^Add to order/ });
    await toggle.click();
    const list = card.getByRole('group', { name: 'Amount', exact: true });
    const custom = list.getByRole('button', { name: /Custom amount/ });
    await expect(list).toHaveCSS('overflow-y', 'auto');
    await toggle.focus();
    for (let index = 0; index < 8 && !await custom.evaluate(el => el === document.activeElement); index++) {
      await page.keyboard.press(browserName === 'webkit' ? 'Alt+Tab' : 'Tab');
    }
    await expect(custom).toBeFocused();
    for (const control of [custom, close, add, toggle]) {
      await expect(control).toBeInViewport({ ratio: 0.99 });
      expect(await control.evaluate(el => {
        const b = el.getBoundingClientRect();
        return [b.top + 2, b.bottom - 2].every(y => el.contains(document.elementFromPoint(b.left + b.width / 2, y)));
      })).toBe(true);
    }
    await page.keyboard.press('Enter');
    const editor = page.getByRole('dialog', { name: 'Custom amount' });
    await editor.getByRole('button', { name: 'Cancel' }).click();
    await close.click();
    await expect(card).toBeHidden();
  });
}
