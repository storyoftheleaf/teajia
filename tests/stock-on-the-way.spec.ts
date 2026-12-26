import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { injectAuth, mockInventoryApi, MOCK_PRODUCTS } from './helpers/inventoryMocks';

// Stock's On the way tab (Adrian, 2026-12-23): what is coming, by supplier, and
// one tap that puts what arrived in the Tea chest.
const shelf = MOCK_PRODUCTS.slice(0, 8);
const noted = (id: string, name: string, quantity: number, state: string) => ({
  id: `proposal:${id}`, purchase: null, receipt: null, attention: [], history: [], source_document: null,
  arrival_proposal: { id, compass_entry_id: `entry-${id}`, vendor_name: 'Hazel Wen', tea_name: name, product_type: 'White', quantity, unit: 'g', purpose: 'working', acquisition_state: state },
});
const order = {
  id: 'po', attention: [], history: [], source_document: null,
  purchase: { id: 'po', vendor_name: 'Lao Cheng', vendor_id: null, status: 'ordered', created_at: '2026-12-01T00:00:00Z', items_json: '[]' },
  receipt: { id: 'po_po', state: 'ordered', source_kind: 'purchase_order', lines: [{ id: 'line', product_id: shelf[1].id, product_name: shelf[1].product_name, expected_quantity: 1071, received_quantity: 0, cancelled_quantity: 0, unit: 'g', intended_purpose: 'working', original_cost_amount: 1140, original_cost_currency: 'Yuan' }] },
};

async function openWay(page: Page, wanted: unknown[] = []) {
  let rows: unknown[] = [noted('a', 'Moonlight', 500, 'ordered'), noted('b', 'Peony', 821, 'in_transit'), order];
  const arrived: Array<Record<string, unknown>> = [];
  await page.route('**/api/**', route => route.fulfill({ json: [] }));
  await injectAuth(page);
  await mockInventoryApi(page);
  await page.route('**/api/compass/entries', route => route.fulfill({ json: { entries: wanted } }));
  await page.route('**/api/products', route => route.fulfill({ json: shelf }));
  await page.route('**/api/purchase-orders/tracking', route => route.fulfill({ json: { rows } }));
  await page.route('**/api/on-the-way/arrived', route => route.fulfill({ json: { arrived: [] } }));
  await page.route('**/api/on-the-way/arrive', route => {
    const body = route.request().postDataJSON();
    arrived.push(body);
    rows = rows.filter(row => (row as { id: string }).id !== `proposal:${body.id}`);
    return route.fulfill({ json: { product_id: 'new', quantity: body.quantity, sample_grams_joined: 0 } });
  });
  await page.goto('/admin/stock?view=way&fold=-');
  // The first open of a cold site builds the page, which can take longer than the usual wait.
  await expect(page.getByText('Moonlight', { exact: true }).filter({ visible: true }).first()).toBeVisible({ timeout: 15_000 });
  return arrived;
}

test('the columns run as on Published: type, amount, money, then the rest', async ({ page, isMobile }) => {
  test.skip(isMobile, 'The phone lists have no column heads of their own.');
  await openWay(page);
  const heads = async () => (await page.getByRole('columnheader').filter({ visible: true }).allInnerTexts()).map(text => text.replace(/[^A-Za-z/$ ]/g, '').trim().toUpperCase()).filter(Boolean);
  const way = await heads();
  expect(way.slice(0, 7)).toEqual(['PRODUCT', 'TYPE', 'AMOUNT', 'COST', 'COST/G', 'ORDERED', 'STEP']);
});

test('what is coming stands by supplier, and a step narrows it', async ({ page }) => {
  await openWay(page);
  const steps = page.getByRole('group', { name: 'On the way steps' }).filter({ visible: true });
  await expect(steps.getByRole('button', { name: /^Ordered/ })).toContainText('2');
  await expect(page.getByText('¥1,140').filter({ visible: true }).first()).toBeVisible();
  await steps.getByRole('button', { name: /^Shipped/ }).click();
  await expect(page).toHaveURL(/step=shipped/);
  await expect(page.getByText('Peony', { exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText('Moonlight', { exact: true }).filter({ visible: true })).toHaveCount(0);
});

test('a supplier\'s head sticks flush under the steps, with no slice of the teas above it', async ({ page }) => {
  test.skip((page.viewportSize()?.width ?? 0) < 768, 'the phone lists teas without a sticking head');
  await page.setViewportSize({ width: 1280, height: 420 });
  await openWay(page);
  const gap = () => page.evaluate(() => {
    const list = document.querySelector<HTMLElement>('[data-testid="inventory-scroll"]')!;
    list.scrollTop = 60;
    return document.querySelector('[data-stock-group]>.stock-group-head')!.getBoundingClientRect().top - list.getBoundingClientRect().top;
  });
  await expect.poll(gap).toBe(0);
});

test('how much to order is typed on the tea itself', async ({ page }) => {
  await openWay(page, [{ id: 'want', name: 'Silver Tips', category: 'tea', status: 'want', decision: 'selected', vendorName: 'Hazel Wen', priceAmount: 1200, pricePerUnitGrams: 1000, priceCurrency: 'Yuan' }]);
  const amount = page.getByLabel('How much Silver Tips to order').filter({ visible: true });
  await amount.fill('500');
  await amount.press('Enter');
  await expect(amount).toHaveValue('500');
  await expect(page.getByText('¥600').filter({ visible: true }).first()).toBeVisible();
  await expect(page).not.toHaveURL(/tea=/);
  await amount.fill('');
  await amount.press('Enter');
  await expect(amount).toHaveValue('');
});

test('a tea sold by the cake turns grams into cakes and stays with the teas', async ({ page }) => {
  await openWay(page, [{ id: 'cake', name: 'Old Cake', category: 'tea', form: 'Cake', status: 'want', decision: 'selected', vendorName: 'Hazel Wen', priceAmount: 380, pricePerUnitGrams: 357, priceCurrency: 'Yuan' }]);
  const amount = page.getByLabel('How much Old Cake to order').filter({ visible: true });
  await amount.fill('714');
  await amount.press('Enter');
  await expect(amount).toHaveValue('2');
  await expect(page.locator('.way-amount').filter({ visible: true, hasText: 'pieces' })).toHaveCount(1);
});

test('it arrived: fix a weight, untick what did not come, one tap', async ({ page }) => {
  const arrived = await openWay(page);
  await page.getByRole('button', { name: 'All arrived', exact: true }).filter({ visible: true }).first().click();
  await expect(page).toHaveURL(/way=came/);
  const panel = page.getByTestId('way-arrival');
  await expect(panel.getByRole('checkbox')).toHaveCount(2);
  await expect(panel.getByTestId('way-put-in-stock')).toHaveText('Put 2 teas in the Tea chest');

  const weight = panel.getByLabel('How much Moonlight came');
  await weight.fill('');
  await expect(panel.getByTestId('way-put-in-stock')).toBeDisabled();
  await weight.fill('480');
  await panel.getByRole('button', { name: 'Rest still coming' }).click();
  await panel.getByRole('checkbox', { name: /Peony/ }).uncheck();
  await panel.getByTestId('way-put-in-stock').click();

  await expect(panel).toHaveCount(0);
  expect(arrived).toMatchObject([{ kind: 'proposal', id: 'a', quantity: 480, rest: 'coming' }]);
  await expect(page.getByText('Peony', { exact: true }).filter({ visible: true }).first()).toBeVisible();
});

test('teas still to order leave All arrived in reach, and cards elsewhere leave this tab a sheet', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('teajia-stock-layout', 'cards'));
  await openWay(page, [{ id: 'want', name: 'Silver Tips', category: 'tea', status: 'want', decision: 'selected', vendorName: 'Hazel Wen' }]);
  await expect(page.locator('.tea-wide-grid')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Place the order', exact: true }).filter({ visible: true })).toHaveCount(1);
  await expect(page.getByRole('button', { name: 'All arrived', exact: true }).filter({ visible: true })).toHaveCount(2);
  // On a phone the choice of layout sits in the View options sheet.
  if (page.viewportSize()!.width < 768) await page.getByRole('button', { name: /view options/i }).filter({ visible: true }).click();
  await expect(page.getByRole('button', { name: 'Cards', exact: true }).filter({ visible: true })).toHaveCount(0);
});

test('one tea arrives from its own row, and Back closes it', async ({ page }) => {
  await openWay(page);
  await page.getByRole('button', { name: /change where Peony is/ }).filter({ visible: true }).click();
  await page.getByRole('menuitem', { name: 'Arrived' }).click();
  await expect(page.getByTestId('way-arrival').getByRole('checkbox')).toHaveCount(1);
  await page.goBack();
  await expect(page.getByTestId('way-arrival')).toHaveCount(0);
  await expect(page).toHaveURL(/view=way/);
});

test('a tea let go on the Tea chest tab has arrived', async ({ page }) => {
  test.skip(page.viewportSize()!.width < 768, 'Dragging is for the computer');
  await openWay(page);
  await page.locator('tr[data-product-id]').filter({ hasText: 'Peony' }).dragTo(page.getByTestId('stock-path-words').getByRole('button', { name: /^(Private|Tea chest)/ }));
  await expect(page.getByTestId('way-arrival').getByRole('checkbox', { name: /Peony/ })).toBeChecked();
});

test('one tap on a tea says it arrived', async ({ page }) => {
  await openWay(page);
  await page.getByRole('button', { name: 'Peony arrived' }).filter({ visible: true }).click();
  await expect(page.getByTestId('way-arrival').getByRole('checkbox', { name: /Peony/ })).toBeChecked();
});

test('a tea comes off: what was ordered asks first, what was not does not', async ({ page }) => {
  const turnedDown: string[] = [];
  await openWay(page, [{ id: 'want', name: 'Silver Tips', category: 'tea', status: 'want', decision: 'selected', vendorName: 'Hazel Wen' }]);
  await page.route('**/api/curate/receipt-proposals/*/reject', route => { turnedDown.push(route.request().url()); return route.fulfill({ json: {} }); });
  await page.getByRole('button', { name: 'Take Silver Tips off' }).filter({ visible: true }).click();
  await expect(page.getByText('Silver Tips', { exact: true }).filter({ visible: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Take Peony off' }).filter({ visible: true }).click();
  await page.getByRole('button', { name: 'Keep', exact: true }).click();
  expect(turnedDown).toHaveLength(0);
  await page.getByRole('button', { name: 'Take Peony off' }).filter({ visible: true }).click();
  await page.getByRole('button', { name: 'Take off', exact: true }).click();
  await expect.poll(() => turnedDown.length).toBe(1);
  expect(turnedDown[0]).toContain('/b/reject');
});

test('a tea on the shelf is put on the way, already shipped', async ({ page }) => {
  await openWay(page);
  const orders: Array<Record<string, any>> = [];
  await page.route('**/api/purchase-orders', route => {
    if (route.request().method() !== 'POST') return route.fallback();
    orders.push(route.request().postDataJSON());
    return route.fulfill({ status: 201, json: { id: 'new', receipt_id: 'po_new' } });
  });
  await page.getByRole('button', { name: 'Put on the way' }).filter({ visible: true }).first().click();
  await expect(page).toHaveURL(/way=add/);
  const panel = page.getByTestId('way-add');
  await panel.locator('li button').first().click();
  await expect(panel.getByRole('button', { name: 'Put on the way' })).toBeDisabled();
  await panel.getByLabel(/is coming$/).fill('300');
  await panel.getByRole('button', { name: 'Shipped' }).click();
  await panel.getByRole('button', { name: 'Put on the way' }).click();
  await expect(panel).toHaveCount(0);
  expect(orders).toHaveLength(1);
  expect(orders[0].status).toBe('shipped');
  expect(JSON.parse(orders[0].items_json)[0]).toMatchObject({ quantity: 300, quantity_grams: 300, unit: 'g' });
});

test('Spending opens beside On the way, and takes an amount nobody had said', async ({ page, isMobile }) => {
  await openWay(page);
  let cost: number | null = null;
  const sent: unknown[] = [];
  const unpriced = () => ({ ...order, id: 'po2', purchase: { ...order.purchase, id: 'po2', vendor_name: 'Hazel Wen' },
    receipt: { ...order.receipt, id: 'r2', lines: [{ ...order.receipt.lines[0], id: 'line2', product_name: 'Quiet Cake', original_cost_amount: cost, original_cost_currency: cost === null ? null : 'Yuan' }] } });
  await page.route('**/api/purchase-orders/tracking', route => route.fulfill({ json: { rows: [order, unpriced()] } }));
  await page.route('**/api/on-the-way/lines/*/cost', route => { const body = route.request().postDataJSON(); sent.push(body); cost = body.amount; return route.fulfill({ json: { id: 'line2' } }); });
  await page.reload();
  if (isMobile) await page.getByRole('button', { name: /view options/i }).filter({ visible: true }).click();
  await page.getByRole('link', { name: 'Spending', exact: true }).filter({ visible: true }).click();
  await expect(page).toHaveURL(/view=way.*way=spending|way=spending.*view=way/);
  const panel = page.getByTestId('way-spending').filter({ visible: true });
  await expect(panel).toContainText('2 orders');
  await expect(panel.getByTestId('way-spent')).toHaveText('¥1,140');

  await panel.getByRole('button', { name: /Add what Hazel Wen/ }).click();
  const amount = panel.getByLabel('What Quiet Cake cost');
  await amount.fill('360');
  await amount.press('Enter');
  await expect(panel.getByTestId('way-spent')).toHaveText('¥1,500');
  await panel.getByRole('button', { name: 'USD', exact: true }).click();
  await expect.poll(() => sent.length).toBe(2);
  await panel.getByRole('button', { name: 'Yuan', exact: true }).click();
  await expect.poll(() => sent).toEqual([{ amount: 360, currency: 'Yuan' }, { amount: 360, currency: 'USD' }, { amount: 360, currency: 'Yuan' }]);
  await panel.getByRole('button', { name: /Close what Hazel Wen/ }).click();
  await expect(panel.getByText('No amount yet')).toHaveCount(0);

  await page.goBack();
  await expect(page.getByTestId('way-spending').filter({ visible: true })).toHaveCount(0);
});
