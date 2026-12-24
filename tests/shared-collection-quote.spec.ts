import { expect, test, type Page } from './fixtures';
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
  await expect(page.getByRole('heading', { name: 'Collection not found' })).toBeVisible();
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
