import { expect, test, type Page, tapFloor } from './fixtures';

function token() {
  const enc = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
  return `${enc({ alg: 'HS256', typ: 'JWT' })}.${enc({ sub: 'admin', email: 'operator@test', role: 'owner', exp: Math.floor(Date.now() / 1000) + 86400 * 30, active_account_id: 'acct', memberships: [{ account_id: 'acct', role: 'owner' }] })}.sig`;
}

const product = {
  id: 'tea-1', type: 'Oolong', form: 'Loose', given_name: 'Cloud', product_name: 'Cloud Oolong',
  origin_country: 'Taiwan', origin_region: 'Alishan', retail_price_per_gram_usd: .4,
  cost_per_gram_usd: .1, cost_amount: 20, stock_grams: 100, low_stock_threshold: 20,
  stock_known_at: '2026-07-12', description: 'Floral tea', tasting_notes: [], image_url: '', status: 'Active',
  cost_currency: 'USD', quantity_purchased: 100, is_public: 0, shown_in_shop: 0, can_reorder: 0,
  is_sample: 0, is_personal: 0, inventory_purpose: 'working', tasting_source: 'common',
  source_compass_entry_id: 'compass-cloud',
  vendor: 'Cloud Mountain', vendor_id: 'vendor-1',
};
const destinationProduct = { ...product, id: 'tea-2', given_name: 'Reserve', product_name: 'Reserve Oolong', stock_grams: 25 };
const unrelatedProduct = { ...product, id: 'tea-3', given_name: 'Other lot', product_name: 'Other lot', source_compass_entry_id: 'compass-other', stock_grams: 8, is_public: 1, shown_in_shop: 1, slug: 'other-lot' };
let writingList: string[] = [];
const teawareProduct = { ...product, id: 'ware-1', type: 'Teaware', given_name: 'Field Gaiwan', product_name: 'Field Gaiwan', stock_grams: 0, quantity_units: 3, teaware_category: 'pot', material: 'Porcelain' };

let fullListReads = 0;
const detailReads: string[] = [];
let balance = 100;
let failNext = false;
let teawareBalance = 3;
let destinationBalance = 25;
const movements: any[] = [];
const movementBodies: any[] = [];
const absoluteStockWrites: any[] = [];
const invoiceBodies: any[] = [];

async function install(page: Page) {
  const jwt = token();
  balance = 100;
  fullListReads = 0;
  detailReads.length = 0;
  movements.length = 0;
  movementBodies.length = 0;
  absoluteStockWrites.length = 0;
  invoiceBodies.length = 0;
  failNext = false;
  teawareBalance = 3;
  destinationBalance = 25;
  await page.route('**/api/**', route => route.fulfill({ status: 501, json: { error: `Unhandled ${route.request().method()} ${new URL(route.request().url()).pathname}` } }));
  await page.addInitScript(value => {
    localStorage.clear();
    localStorage.setItem('teajia_token', value);
    localStorage.setItem('teajia-stock-layout', 'table');
    localStorage.setItem('teajia-storage', JSON.stringify({ version: 2, state: { activeAccountId: 'acct', activeUserId: 'admin', memberships: [{ account_id: 'acct', account_name: 'Test', role: 'owner' }] } }));
  }, jwt);
  await page.route('**/api/auth/me', r => r.fulfill({ json: { id: 'admin', email: 'operator@test', role: 'owner' } }));
  await page.route('**/api/auth/refresh', r => r.fulfill({ json: { token: jwt } }));
  const products = () => [{ ...product, stock_grams: balance }, { ...destinationProduct, stock_grams: destinationBalance }, unrelatedProduct, { ...teawareProduct, quantity_units: teawareBalance }];
  await page.route('**/api/products', r => { fullListReads++; return r.fulfill({ json: products() }); });
  await page.route('**/api/products/*', r => {
    if (r.request().method() !== 'GET') return r.fallback();
    const id = decodeURIComponent(new URL(r.request().url()).pathname.split('/').at(-1)!);
    if (id === 'public') return r.fallback();
    detailReads.push(id);
    const row = products().find(product => product.id === id);
    return r.fulfill({ status: row ? 200 : 404, json: row ?? { error: 'Product not found' } });
  });
  writingList = [];
  await page.route('**/api/wisdom-entry-requests', r => r.fulfill({ json: { to_write: writingList.map(product_id => ({ product_id })), ready_to_list: [] } }));
  await page.route('**/api/products/*/wisdom-entry-request', r => {
    const id = new URL(r.request().url()).pathname.split('/').at(-2)!;
    writingList = writingList.filter(other => other !== id);
    if (r.request().method() === 'POST') writingList.push(id);
    return r.fulfill({ json: { request: null } });
  });
  await page.route('**/api/products/*/events', r => r.fulfill({ json: [] }));
  await page.route('**/api/products/tea-1/movements', async r => {
    const body = r.request().postDataJSON();
    movementBodies.push(body);
    if (failNext) {
      failNext = false;
      balance = 95;
      await r.fulfill({ status: 409, json: { error: 'Stock balance changed', current_balance: 95 } });
      return;
    }
    const before = balance;
    const outward = ['sample_use', 'gift', 'waste', 'sale', 'transfer'].includes(body.movement_type);
    const next = body.movement_type === 'recount' ? Number(body.balance) : before + (outward ? -Number(body.quantity) : Number(body.quantity));
    if (next < 0) {
      await r.fulfill({ status: 409, json: { error: 'Insufficient stock' } });
      return;
    }
    balance = next;
    if (body.movement_type === 'transfer') destinationBalance += Number(body.quantity);
    movements.unshift({ id: `movement-${movements.length + 1}`, movement_type: body.movement_type, reason: body.movement_type.toUpperCase(), delta: next - before, balance_before: before, balance_after: next, user_email: 'operator@test', note: body.note, source_invoice_number: body.source_invoice_number, created_at: new Date().toISOString() });
    await r.fulfill({ status: 201, json: { id: movements[0].id, before_balance: before, after_balance: next, ...(body.movement_type === 'transfer' ? { destination_product_id: body.destination_product_id, destination_after_balance: destinationBalance } : {}) } });
  });
  await page.route('**/api/products/ware-1/movements', async r => {
    const body = r.request().postDataJSON();
    movementBodies.push(body);
    const before = teawareBalance;
    const outward = ['sample_use', 'gift', 'waste'].includes(body.movement_type);
    teawareBalance = body.movement_type === 'recount' ? Number(body.balance) : before + (outward ? -Number(body.quantity) : Number(body.quantity));
    movements.unshift({ id: `ware-${movements.length}`, movement_type: body.movement_type, reason: body.movement_type.toUpperCase(), delta: teawareBalance - before, balance_after: teawareBalance, movement_unit: 'unit', created_at: new Date().toISOString() });
    await r.fulfill({ status: 201, json: { before_balance: before, after_balance: teawareBalance, unit: 'unit' } });
  });
  await page.route('**/api/products/*/stock', async r => { absoluteStockWrites.push(r.request().postDataJSON()); await r.fulfill({ json: { success: true } }); });
  await page.route('**/api/invoices', async r => {
    if (r.request().method() === 'POST') {
      invoiceBodies.push(r.request().postDataJSON());
      await r.fulfill({ status: 201, json: { id: 'invoice-1', invoice_number: 'INV-1' } });
    } else {
      await r.fulfill({ json: [] });
    }
  });
  // Linked invoice lines are checked against the sales-eligibility list before
  // a draft will save. That gate arrived after this fixture was written, so the
  // request fell through to the catch-all 501, the modal reported that sales
  // inventory could not be verified, and the draft never saved: the test read
  // as "the panel will not close" when the real answer was "the panel refused,
  // correctly, because nothing said this tea could be sold".
  await page.route('**/api/sales/eligible-products', r => r.fulfill({ json: [{
    product_id: 'tea-1', product_name: 'Cloud Oolong', owner_id: null, owner_name: null,
    physical_quantity: 1000, held_quantity: 0, available_quantity: 1000,
    price_floor: null, grant_id: null, permission_reason: 'account_owner',
  }] }));
  await page.route('**/api/stock-ledger**', r => {
    const url = new URL(r.request().url());
    const offset = Number(url.searchParams.get('offset') || 0);
    const limit = Number(url.searchParams.get('limit') || 20);
    return r.fulfill({ json: { entries: movements.slice(offset, offset + limit), total: movements.length } });
  });
  await page.route('**/api/rates', r => r.fulfill({ json: [] }));
  await page.route('**/api/accounts/acct', r => r.fulfill({ json: { id: 'acct', name: 'Test' } }));
  await page.route('**/api/batches**', r => r.fulfill({ json: [] }));
  await page.route('**/api/inventory/receipts**', r => r.fulfill({ json: [] }));
  await page.route('**/api/customers', r => r.fulfill({ json: [{
    id: 'vendor-1', name: 'Cloud Mountain', company: 'Cloud Mountain Tea', country: 'Taiwan',
    email: 'tea@cloud.test', tags: ['vendor'], contacts: [], type: 'supplier',
    preferred_currency: 'USD', notes: 'High mountain oolong source.', created_at: '2026-01-01', updated_at: '2026-07-01',
  }] }));
  await page.route('**/api/customers/vendor-1', r => r.fulfill({ json: {
    id: 'vendor-1', name: 'Cloud Mountain', company: 'Cloud Mountain Tea', country: 'Taiwan',
    email: 'tea@cloud.test', tags: ['vendor'], contacts: [], type: 'supplier',
    preferred_currency: 'USD', notes: 'High mountain oolong source.', created_at: '2026-01-01', updated_at: '2026-07-01',
  } }));
  for (const endpoint of ['admin/events', 'compass/incoming', 'user/favorites', 'tea-discovery', 'tasting-journal', 'notes']) {
    await page.route(`**/api/${endpoint}**`, r => r.fulfill({ json: [] }));
  }
  await page.route('**/api/compass/entries**', r => r.fulfill({ json: { entries: [] } }));
}

// Change stock asks Count, Took out, Came in or Moved first, then why (Adrian with Fable, 2026-12-17).
const ACT: Record<string, [string, string?]> = {
  Receive: ['Came in', 'Received'], Return: ['Came in', 'Return'],
  'Sample use': ['Took out', 'Sample use'], Gift: ['Took out', 'Gift'], Waste: ['Took out', 'Waste'], Transfer: ['Took out', 'To another holding'],
  Recount: ['Count'],
};
async function chooseMovement(page: Page, label: string) {
  const [act, why] = ACT[label];
  await page.getByRole('group', { name: 'Movement type' }).getByRole('button', { name: act, exact: true }).click();
  if (why) await page.getByRole('group', { name: 'Why' }).getByRole('button', { name: why, exact: true }).click();
}
// A tea opens in the left rail (PR 1143), not a dialog on the right.
const teaRail = (page: Page) => page.getByRole('complementary', { name: 'Cloud Oolong: quick details' });
const closeRail = (page: Page) => teaRail(page).getByRole('button', { name: 'Close', exact: true }).click();
const record = (page: Page) => page.getByRole('dialog', { name: /^Change stock/ }).locator('button[type="submit"]');

test.skip(({ isMobile }) => isMobile, 'Drives the laptop ledger; the phone Stock cards are covered in stock-reference.spec.ts');

test.beforeEach(async ({ page }) => {
  await install(page);
  await page.goto('/admin/stock?fold=-');
  await expect(page.getByText('Cloud Oolong')).toBeVisible({ timeout: 15_000 });
});

test('only the rendered product-name words open the editor', async ({ page }) => {
  const row = page.locator('tr[data-product-id="tea-1"]');
  const nameLink = page.getByRole('button', { name: 'Open Cloud Oolong editor' });
  const nameCell = row.locator('td').first();
  const [linkBox, cellBox] = await Promise.all([nameLink.boundingBox(), nameCell.boundingBox()]);

  expect(linkBox).not.toBeNull();
  expect(cellBox).not.toBeNull();
  expect(linkBox!.width).toBeLessThan(cellBox!.width - 12);

  await nameCell.click({ position: { x: cellBox!.width - 4, y: 8 } });
  // A plain click on the row opens the tea in the left rail (PR 1143),
  // never the link's own target; selecting is Cmd/Ctrl-click.
  await expect(teaRail(page)).toBeVisible();
  await closeRail(page);
  await expect(teaRail(page)).toHaveCount(0);

  await nameLink.click();
  await expect(teaRail(page)).toBeVisible();
});

test('opening the product editor keeps the stock row typography and density unchanged', async ({ page }) => {
  const row = page.locator('tr[data-product-id="tea-1"]');
  const nameLink = row.getByRole('button', { name: 'Open Cloud Oolong editor' });
  const readMetrics = () => row.evaluate((element) => {
    const name = element.querySelector<HTMLButtonElement>('button[aria-label="Open Cloud Oolong editor"]');
    const firstCell = element.querySelector<HTMLTableCellElement>('td');
    if (!name || !firstCell) throw new Error('Inventory row controls were not rendered');
    return {
      rowHeight: element.getBoundingClientRect().height,
      fontSize: getComputedStyle(name).fontSize,
      lineHeight: getComputedStyle(name).lineHeight,
      paddingLeft: getComputedStyle(firstCell).paddingLeft,
      paddingRight: getComputedStyle(firstCell).paddingRight,
    };
  });

  const before = await readMetrics();
  await nameLink.click();
  await expect(teaRail(page)).toBeVisible();
  await expect.poll(readMetrics).toEqual(before);
});

test('the usable stock button opens adjustment while cell padding opens the row editor', async ({ page }) => {
  const row = page.locator('tr[data-product-id="tea-1"]');
  const stockLink = row.getByRole('button', { name: 'Change stock for Cloud Oolong' });
  const stockCell = stockLink.locator('xpath=..');
  const [linkBox, cellBox] = await Promise.all([stockLink.boundingBox(), stockCell.boundingBox()]);
  const geometry = await stockLink.evaluate((button) => {
    const range = document.createRange();
    range.selectNodeContents(button);
    const ink = range.getBoundingClientRect();
    const cellStyle = getComputedStyle(button.parentElement!);
    return { inkLeft: ink.left, inkRight: ink.right, inkWidth: ink.width,
      paddingLeft: parseFloat(cellStyle.paddingLeft), paddingRight: parseFloat(cellStyle.paddingRight) };
  });

  expect(linkBox).not.toBeNull();
  expect(cellBox).not.toBeNull();
  // Visible numbers and usable hit targets have different bounds. Keep the
  // existing 44px target inside the cell content, leaving padding for row selection.
  await expect(stockLink).toHaveText('100');
  expect(linkBox!.width).toBeGreaterThanOrEqual(tapFloor());
  expect(linkBox!.height).toBeGreaterThanOrEqual(tapFloor());
  expect(geometry.inkWidth).toBeGreaterThan(0);
  expect(geometry.inkLeft).toBeGreaterThanOrEqual(linkBox!.x);
  expect(geometry.inkRight).toBeLessThanOrEqual(linkBox!.x + linkBox!.width);
  expect(linkBox!.x).toBeGreaterThanOrEqual(cellBox!.x + geometry.paddingLeft - 1);
  expect(linkBox!.x + linkBox!.width).toBeLessThanOrEqual(cellBox!.x + cellBox!.width - geometry.paddingRight + 1);

  await stockCell.click({ position: { x: 4, y: cellBox!.height / 2 } });
  await expect(page.getByRole('dialog', { name: 'Change stock: Cloud Oolong' })).toHaveCount(0);
  // A plain click on the row opens the tea in the left rail (PR 1143),
  // never the link's own target; selecting is Cmd/Ctrl-click.
  await expect(teaRail(page)).toBeVisible();
  await closeRail(page);
  await expect(teaRail(page)).toHaveCount(0);

  await stockLink.click();
  await expect(page.getByRole('dialog', { name: 'Change stock: Cloud Oolong' })).toBeVisible();
});

test('only the rendered supplier words open the supplier sheet, and its stock link opens a closeable source panel without leaving Stock', async ({ page }) => {
  // Grouped by supplier, the name heads its box and the rows carry no Source column; by Type each row names its supplier.
  await page.evaluate(async () => {
    const { useAppStore } = await import('/src/lib/store.ts');
    useAppStore.getState().setInventoryGroupBy('type');
  });
  const row = page.locator('tr[data-product-id="tea-1"]');
  const sourceLink = row.getByRole('button', { name: 'Open supplier Cloud Mountain' });
  const sourceCell = sourceLink.locator('xpath=..');
  const [linkBox, cellBox] = await Promise.all([sourceLink.boundingBox(), sourceCell.boundingBox()]);

  expect(linkBox).not.toBeNull();
  expect(cellBox).not.toBeNull();
  expect(linkBox!.width).toBeLessThan(cellBox!.width - 8);

  await sourceCell.click({ position: { x: cellBox!.width - 4, y: cellBox!.height / 2 } });
  await expect(page.getByRole('dialog', { name: 'Source: Cloud Mountain' })).toHaveCount(0);
  // A plain click on the row opens the tea in the left rail (PR 1143),
  // never the link's own target; selecting is Cmd/Ctrl-click.
  await expect(teaRail(page)).toBeVisible();
  await closeRail(page);
  await expect(teaRail(page)).toHaveCount(0);

  await sourceLink.click();
  await expect(page.getByTestId('supplier-sheet')).toBeVisible();
  await page.getByTestId('supplier-sheet').getByRole('button', { name: 'Stock from Cloud Mountain' }).click();
  await expect(page).toHaveURL(/\/admin\/stock(?:\?|$)/);
  await expect(page.getByRole('dialog', { name: 'Source: Cloud Mountain' })).toBeVisible();
  await page.getByRole('button', { name: 'Close source panel' }).click();
  await expect(page.getByRole('dialog', { name: 'Source: Cloud Mountain' })).toHaveCount(0);
  await expect(page).toHaveURL(/\/admin\/stock(?:\?|$)/);
});

test('the tea name and selection-rail Edit both open the full product editor', async ({ page }) => {
  await page.getByRole('button', { name: 'Open Cloud Oolong editor' }).click();
  await expect(teaRail(page)).toBeVisible();

  await closeRail(page);
  await page.locator('tr[data-product-id="tea-1"]').dispatchEvent('click', { metaKey: true });
  await page.getByRole('toolbar', { name: 'Selection actions' }).getByRole('button', { name: 'Edit', exact: true }).click();
  await expect(teaRail(page)).toBeVisible();
});

test('normal stock interaction opens explicit movement actions and previews before/after', async ({ page }) => {
  await page.getByRole('button', { name: 'Change stock for Cloud Oolong' }).click();
  await expect(page.getByRole('dialog', { name: 'Change stock: Cloud Oolong' })).toBeVisible();
  const movementButtons = page.getByRole('group', { name: 'Movement type' });
  await expect(page.getByRole('combobox', { name: 'Movement type' })).toHaveCount(0);
  for (const label of ['Count', 'Took out', 'Came in', 'Moved']) {
    await expect(movementButtons.getByRole('button', { name: label, exact: true })).toBeVisible();
  }
  await expect(movementButtons.getByRole('button', { name: 'Count', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await chooseMovement(page, 'Waste');
  await expect(page.getByRole('group', { name: 'Why' }).getByRole('button', { name: 'Waste', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await page.getByLabel('Quantity').fill('15');
  await expect(page.getByText('100g → 85g')).toBeVisible();
  await page.getByLabel('Movement note').fill('Broken storage bag');
  await record(page).click();
  await expect(page.getByText('Cloud · 85g')).toBeVisible();
  // The ledger entry, not the note field it was typed into.
  await expect(page.getByRole('article').getByText('Broken storage bag')).toBeVisible();
  // Who made a change shows in the whole ledger.
  await page.getByRole('dialog').getByRole('button', { name: 'All history' }).click();
  await expect(page.getByText('operator@test')).toBeVisible();
});

test('stock adjustment opens as a compact task with the note line and the latest changes beside it', async ({ page }) => {
  await page.getByRole('button', { name: 'Change stock for Cloud Oolong' }).click();
  const dialog = page.getByRole('dialog', { name: 'Change stock: Cloud Oolong' });
  const box = await dialog.boundingBox();
  const viewport = page.viewportSize();

  expect(box).not.toBeNull();
  expect(viewport).not.toBeNull();
  // The wide two-column panel (PR 1119) is at most 640px tall and always leaves the page around it.
  expect(box!.height).toBeLessThanOrEqual(Math.min(640, viewport!.height - 48));
  expect(box!.width).toBeLessThanOrEqual(viewport!.width - 24);
  await expect(dialog.getByRole('group', { name: 'Movement type' })).toBeVisible();
  // One note line; the reference only for what came in; the latest few changes beside, the whole ledger behind All history.
  await expect(dialog.getByLabel('Movement note')).toBeVisible();
  await expect(dialog.getByLabel('Movement reference')).toHaveCount(0);
  await expect(dialog.getByRole('heading', { name: 'Stock history' })).toHaveCount(0);
  await chooseMovement(page, 'Receive');
  await expect(dialog.getByLabel('Movement reference')).toBeVisible();
});

test('stock ledger pagination controls have accessible names', async ({ page }) => {
  for (let index = 0; index < 21; index += 1) {
    movements.push({ id: `history-${index}`, movement_type: 'receipt', reason: 'RECEIPT', delta: 1, balance_after: index + 1, user_email: 'operator@test', created_at: new Date().toISOString() });
  }
  await page.getByRole('button', { name: 'Change stock for Cloud Oolong' }).click();
  await page.getByRole('button', { name: 'All history' }).click();
  await expect(page.getByRole('button', { name: 'Previous stock history page' })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Next stock history page' })).toBeEnabled();
  await page.getByRole('button', { name: 'Next stock history page' }).click();
  await expect(page.getByText('21–21 of 21')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Previous stock history page' })).toBeEnabled();
  await page.getByRole('button', { name: 'Previous stock history page' }).click();
  await expect(page.getByText('1–20 of 21')).toBeVisible();
});

test('receive, sample use, and return record the correct movement direction', async ({ page }) => {
  await page.getByRole('button', { name: 'Change stock for Cloud Oolong' }).click();
  for (const [label, type, quantity, expected] of [
    ['Receive', 'receipt', '5', '105'],
    ['Sample use', 'sample_use', '2', '103'],
    ['Return', 'return', '4', '107'],
  ] as const) {
    await chooseMovement(page, label);
    await page.getByLabel('Quantity').fill(quantity);
    await record(page).click();
    await expect(page.getByText(`Cloud · ${expected}g`)).toBeVisible();
    expect(movementBodies.at(-1)).toMatchObject({ movement_type: type, quantity: Number(quantity) });
  }
});

test('gift and waste submit exact outward movements and refresh their ledger balances', async ({ page }) => {
  await page.getByRole('button', { name: 'Change stock for Cloud Oolong' }).click();
  for (const [label, type, quantity, expected] of [
    ['Gift', 'gift', '6', '94'],
    ['Waste', 'waste', '4', '90'],
  ] as const) {
    await chooseMovement(page, label);
    await page.getByLabel('Quantity').fill(quantity);
    await page.getByLabel('Movement note').fill(`${label} detail`);
    await record(page).click();
    expect(movementBodies.at(-1)).toMatchObject({ movement_type: type, quantity: Number(quantity), expected_balance: Number(expected) + Number(quantity) });
    await expect(page.getByText(`Cloud · ${expected}g`)).toBeVisible();
    await expect(page.getByRole('article').getByText(`${label} detail`)).toBeVisible();
    await expect(page.getByRole('article').first()).toContainText(`${expected}g`);
  }
});

test('prevents insufficient stock inline and preserves form after an API error', async ({ page }) => {
  await page.getByRole('button', { name: 'Change stock for Cloud Oolong' }).click();
  await chooseMovement(page, 'Gift');
  await page.getByLabel('Quantity').fill('101');
  await expect(page.getByText('Only 100g available')).toBeVisible();
  await expect(record(page)).toBeDisabled();
  await page.getByLabel('Quantity').fill('10');
  await page.getByLabel('Movement note').fill('Vendor gift');
  failNext = true;
  await record(page).click();
  const firstKey = movementBodies.at(-1).idempotency_key;
  await expect(page.getByText('Stock changed to 95g. Review and retry.')).toBeVisible();
  await expect(page.getByLabel('Quantity')).toHaveValue('10');
  await expect(page.getByLabel('Movement note')).toHaveValue('Vendor gift');
  await expect(page.getByText('95g → 85g')).toBeVisible();
  await record(page).click();
  expect(movementBodies.at(-1)).toMatchObject({ expected_balance: 95, quantity: 10, note: 'Vendor gift' });
  expect(movementBodies.at(-1).idempotency_key).not.toBe(firstKey);
  await expect(page.getByText('Cloud · 85g')).toBeVisible();
});

test('transfer selects a related holding, sends its identity, and refreshes both balances', async ({ page }) => {
  await page.getByRole('button', { name: 'Change stock for Cloud Oolong' }).click();
  await chooseMovement(page, 'Transfer');
  await page.getByLabel('Quantity').fill('5');
  await expect(page.getByLabel('Transfer destination')).toHaveValue('tea-2');
  await expect(page.getByRole('option', { name: /Other lot/ })).toHaveCount(0);
  await record(page).click();
  expect(movementBodies.at(-1)).toMatchObject({ movement_type: 'transfer', destination_product_id: 'tea-2', quantity: 5 });
  await expect(page.getByText('Cloud · 95g')).toBeVisible();
  await page.getByRole('button', { name: 'Close stock movement' }).click();
  await expect(page.getByText('Reserve Oolong').first()).toBeVisible();
  await expect(page.getByText('30').first()).toBeVisible();
  await page.getByRole('button', { name: 'Change stock for Cloud Oolong' }).click();
  await chooseMovement(page, 'Recount');
  await page.getByLabel('New balance').fill('72');
  await expect(page.getByText('95g → 72g')).toBeVisible();
  await record(page).click();
  await expect(page.getByText('Cloud · 72g')).toBeVisible();
  await expect.poll(() => detailReads).toEqual(['tea-1', 'tea-2', 'tea-1']);
  expect(fullListReads).toBe(1);
});

test('teaware movements use units, update quantityUnits, and render a unit-aware ledger', async ({ page }) => {
  await page.getByRole('button', { name: 'Wares', exact: true }).click();
  await expect(page.getByText('Field Gaiwan').first()).toBeVisible({ timeout: 15_000 });
  await page.getByRole('button', { name: 'Change stock for Field Gaiwan' }).click();
  await expect(page.getByText('Field Gaiwan · 3 units')).toBeVisible();
  await chooseMovement(page, 'Receive');
  await page.getByLabel('Quantity').fill('2');
  await record(page).click();
  expect(movementBodies.at(-1)).toMatchObject({ movement_type: 'receipt', unit: 'unit', expected_balance: 3, quantity: 2 });
  await expect(page.getByText('Field Gaiwan · 5 units')).toBeVisible();
  await expect(page.getByRole('article').first()).toContainText('5 units');
  await chooseMovement(page, 'Recount');
  await page.getByLabel('New balance').fill('4');
  await record(page).click();
  expect(movementBodies.at(-1)).toMatchObject({ movement_type: 'recount', unit: 'unit', expected_balance: 5, balance: 4 });
  await expect(page.getByText('Field Gaiwan · 4 units')).toBeVisible();
  await expect.poll(() => detailReads).toEqual(['ware-1', 'ware-1']);
  expect(fullListReads).toBe(1);
});

test('quick edit opens Recount and full product edit opens movements without absolute stock writes', async ({ page }) => {
  const row = page.locator('tr[data-product-id="tea-1"]');
  await row.dispatchEvent('pointerdown');
  await page.waitForTimeout(600);
  await row.dispatchEvent('pointerup');
  await page.getByRole('button', { name: 'Recount stock for Cloud Oolong' }).click();
  await expect(page.getByRole('group', { name: 'Movement type' }).getByRole('button', { name: 'Count' })).toHaveAttribute('aria-pressed', 'true');
  await page.getByLabel('New balance').fill('88');
  await record(page).click();
  expect(movementBodies.at(-1)).toMatchObject({ movement_type: 'recount', balance: 88, expected_balance: 100 });
  await expect(page.getByText('Cloud · 88g')).toBeVisible();
  await expect(page.getByRole('article').first()).toContainText('88g');
  expect(absoluteStockWrites).toHaveLength(0);
  await page.getByRole('button', { name: 'Close stock movement' }).click();

  await page.getByRole('button', { name: 'Open Cloud Oolong editor' }).click();
  // The tea opens in the left rail (PR 1143); its stock number opens Change stock.
  await page.getByRole('complementary', { name: 'Cloud Oolong: quick details' }).getByRole('button', { name: /^88 g/ }).click();
  await expect(page.getByRole('dialog', { name: 'Change stock: Cloud Oolong' })).toBeVisible();
  expect(absoluteStockWrites).toHaveLength(0);
});

test('invoice-driven sale remains available and Sale is not an ad-hoc movement action', async ({ page }) => {
  await page.locator('tr[data-product-id="tea-1"]').dispatchEvent('click', { metaKey: true });
  await page.getByRole('toolbar', { name: 'Selection actions' }).getByRole('button', { name: 'Invoice' }).click();
  const invoice = page.getByRole('dialog', { name: 'New invoice' });
  await expect(invoice).toBeVisible();
  await expect(invoice.getByText('Cloud', { exact: false }).first()).toBeVisible();
  await invoice.getByLabel('Customer name').fill('Field Buyer');
  await invoice.getByRole('button', { name: 'Save draft' }).click();
  await expect.poll(() => invoiceBodies.length).toBe(1);
  expect(invoiceBodies).toHaveLength(1);
  expect(invoiceBodies[0]).toMatchObject({
    invoice: { customer_name: 'Field Buyer', status: 'Draft' },
    lineItems: [{ product_id: 'tea-1', quantity: 10 }],
  });
  expect(movementBodies.filter(body => body.movement_type === 'sale')).toHaveLength(0);
});

test('stock panel stays compact, closes without breaking scroll, and returns focus', async ({ page }) => {
  const trigger = page.getByRole('button', { name: 'Change stock for Cloud Oolong' });
  await trigger.focus();
  await trigger.click();
  const dialog = page.getByRole('dialog', { name: 'Change stock: Cloud Oolong' });
  const box = await dialog.boundingBox();
  expect(box?.width).toBeLessThan((page.viewportSize()?.width || 390) - 20);
  expect(box?.height).toBeLessThan((page.viewportSize()?.height || 720) - 40);
  await page.getByRole('button', { name: 'Close stock movement' }).click();
  await expect(trigger).toBeFocused();
  const scroll = page.getByTestId('inventory-scroll');
  await expect.poll(() => scroll.evaluate(el => getComputedStyle(el).overflowY)).toMatch(/auto|scroll/);
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
});

test('stock movement dialog traps keyboard focus and Escape restores its trigger', async ({ page }) => {
  const trigger = page.getByRole('button', { name: 'Change stock for Cloud Oolong' });
  await trigger.focus();
  await trigger.click();
  const dialog = page.getByRole('dialog', { name: 'Change stock: Cloud Oolong' });
  const close = page.getByRole('button', { name: 'Close stock movement' });
  // It opens on the number, ready to type a count.
  await expect(page.getByLabel('New balance')).toBeFocused();
  await close.focus();
  // Shift+Tab from the first control wraps to the last one inside the dialog, and Tab wraps back.
  await close.press('Shift+Tab');
  await expect.poll(() => dialog.evaluate((node) => node.contains(document.activeElement) && document.activeElement !== node)).toBe(true);
  await page.keyboard.press('Tab');
  await expect(close).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(trigger).toBeFocused();
});

test('an unconfirmed movement survives closing and retries its original request unchanged', async ({ page }) => {
  const originalRequests: any[] = [];
  await page.route('**/api/products/tea-1/movements', async route => {
    const body = route.request().postDataJSON();
    originalRequests.push(body);
    if (originalRequests.length === 1) {
      balance = 95;
      await route.fulfill({ status: 500, json: { error: 'Response could not be confirmed' } });
    } else {
      await route.fulfill({ json: { id: 'saved-once', after_balance: 95, before_balance: 100, already_applied: true } });
    }
  });
  await page.getByRole('button', { name: 'Change stock for Cloud Oolong', exact: true }).click();
  await chooseMovement(page, 'Gift');
  await page.getByRole('spinbutton', { name: 'Quantity', exact: true }).fill('5');
  await record(page).click();
  await expect(page.getByRole('button', { name: 'Retry original movement', exact: true })).toBeVisible();
  await expect(page.getByRole('spinbutton', { name: 'Quantity', exact: true })).toBeDisabled();
  await page.screenshot({ path: test.info().outputPath('stock-movement-recovery.png'), fullPage: true });
  await page.getByRole('button', { name: 'Close stock movement', exact: true }).click();
  await page.getByRole('button', { name: 'Change stock for Cloud Oolong', exact: true }).click();
  await expect(page.getByRole('spinbutton', { name: 'Quantity', exact: true })).toHaveValue('5');
  await page.getByRole('button', { name: 'Retry original movement', exact: true }).click();
  await expect.poll(() => originalRequests.length).toBe(2);
  expect(originalRequests[1]).toEqual(originalRequests[0]);
  expect(balance).toBe(95);
});

test('right-click a tea: Copy link gives its shop page, Rewrite puts it on the writing list', async ({ page }) => {
  const menu = async (id: string, item: string) => {
    await page.locator(`tr[data-product-id="${id}"]`).click({ button: 'right', position: { x: 300, y: 12 } });
    await page.getByRole('menuitem', { name: item, exact: true }).click();
  };
  await page.evaluate(() => { Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (text: string) => { (window as any).copied = text; } } }); });
  // A tea that is not in the shop has no page to send.
  await menu('tea-1', 'Copy link');
  await expect(page.getByText('Not in the shop yet, so it has no link to send')).toBeVisible();
  await menu('tea-3', 'Copy link');
  await expect(page.getByText('Link copied')).toBeVisible();
  expect(new URL(await page.evaluate(() => (window as any).copied)).pathname).toBe('/shop/product/other-lot');

  await expect(page.getByRole('button', { name: /^To write/ })).toHaveCount(0);
  await menu('tea-3', 'Rewrite');
  await expect(page.getByText('Other lot is on the writing list')).toBeVisible();
  expect(writingList).toEqual(['tea-3']);
  await page.getByRole('button', { name: 'To write 1' }).click();
  await expect(page.locator('tr[data-product-id="tea-3"]')).toBeVisible();
  await expect(page.locator('tr[data-product-id="tea-1"]')).toHaveCount(0);
  await menu('tea-3', 'Take off the writing list');
  await expect(page.locator('tr[data-product-id="tea-1"]')).toBeVisible();
  await expect(page.getByRole('button', { name: /^To write/ })).toHaveCount(0);
});

test('count mode writes one recount per Enter, skips a blank, and retries against the shop balance', async ({ page }) => {
  await page.locator('tr[data-product-id="tea-1"]').click({ button: 'right', position: { x: 300, y: 12 } });
  await page.getByRole('menuitem', { name: 'Count from here' }).click();
  const bar = page.getByTestId('stock-count-bar');
  const amount = bar.getByRole('textbox');
  await expect(page.getByTestId('stock-count-name')).toHaveText('Cloud Oolong');
  await expect(bar).toContainText('On the books: 100 g');
  await expect(amount).toBeFocused();
  await expect(page.locator('tr[data-counting]')).toHaveAttribute('data-product-id', 'tea-1');

  // A blank Enter writes nothing and moves on; the arrow comes back.
  await amount.press('Enter');
  await expect(page.getByTestId('stock-count-name')).not.toHaveText('Cloud Oolong');
  expect(movementBodies).toHaveLength(0);
  await amount.press('ArrowUp');
  await expect(page.getByTestId('stock-count-name')).toHaveText('Cloud Oolong');

  // Words are refused before anything is sent.
  await amount.fill('lots');
  await amount.press('Enter');
  await expect(bar.getByRole('alert')).toContainText('as a number');
  expect(movementBodies).toHaveLength(0);

  // The shop has moved on: the count is held, the new balance is shown, Enter saves against it.
  failNext = true;
  await amount.fill('70');
  await amount.press('Enter');
  await expect(bar.getByRole('alert')).toContainText('95 g');
  await expect(amount).toHaveValue('70');
  await amount.press('Enter');
  await expect(page.getByTestId('stock-count-name')).not.toHaveText('Cloud Oolong');
  expect(movementBodies).toHaveLength(2);
  expect(movementBodies[0]).toMatchObject({ movement_type: 'recount', unit: 'g', expected_balance: 100, balance: 70 });
  expect(movementBodies[1]).toMatchObject({ movement_type: 'recount', unit: 'g', expected_balance: 95, balance: 70 });
  expect(movementBodies[1].idempotency_key).not.toBe(movementBodies[0].idempotency_key);
  expect(absoluteStockWrites).toHaveLength(0);
  await expect(page.locator('tr[data-product-id="tea-1"]')).toContainText('70');

  await amount.press('Escape');
  await expect(bar).toHaveCount(0);
  await expect(page.locator('tr[data-counting]')).toHaveCount(0);
});
