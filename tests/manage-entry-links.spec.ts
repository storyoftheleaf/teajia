import { expect as playwrightExpect, tapFloor, test, type Page, type Route } from './fixtures';
import { FAKE_TOKEN, mockInventoryApi, MOCK_PRODUCTS } from './helpers/inventoryMocks';

const expect = playwrightExpect.configure({ timeout: 15_000 });
const title = 'Oolong & friends';
const product = { ...MOCK_PRODUCTS[1], status: 'Sold Out', stock_grams: 0 };
const sessionPath = '/admin/events?search=' + encodeURIComponent(title);
const stockPath = '/admin/stock?panel=' + product.id;

test.setTimeout(45_000);

test.beforeEach(async ({ page }, testInfo) => {
  if (testInfo.project.name === 'Mobile Chrome') await page.setViewportSize({ width: 390, height: 844 });
});

async function seedRecords(page: Page, role: 'owner' | 'staff' = 'owner', accountId = 'acct-bali') {
  const [header, payload, signature] = FAKE_TOKEN.split('.');
  const claims = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
  const membership = { ...claims.memberships[0], account_id: accountId, role, bundles: role === 'owner'
    ? ['catalog', 'gather', 'stock', 'sell']
    : ['sell'] };
  const token = [header, Buffer.from(JSON.stringify({
    ...claims, role, active_account_id: accountId, platform_role: null, memberships: [membership],
  })).toString('base64url'), signature].join('.');

  await page.route('**/api/**', route => route.fulfill({ json: {} }));
  await page.addInitScript(token => localStorage.setItem('teajia_token', token), token);
  await mockInventoryApi(page);
  await page.route('**/api/auth/refresh', route => route.fulfill({ json: { token } }));
  await page.route('**/api/auth/me', route => route.fulfill({ json: {
    id: claims.sub, name: claims.name, email: claims.email, role,
  } }));
  await page.route('**/api/invoices?**', route => route.fulfill({ json: [{
    id: 'prior-sale', invoice_number: 'SALE-101', customer_name: 'Tea guest',
    status: 'Filled', created_at: '2024-10-15T12:00:00Z',
    source_event_title: title, source_event_id: null,
  }] }));
  const inOwningShop = (route: Route) => route.request().headers()['x-teajia-account'] === 'acct-bali';
  await page.route('**/api/admin/events', route => route.fulfill({ json: inOwningShop(route) ? [
    { id: 'past', slug: 'past', title, event_date: '2024-10-15T12:00:00Z', status: 'completed' },
    { id: 'upcoming', slug: 'upcoming', title: 'Unrelated tea', event_date: '2099-10-15T12:00:00Z', status: 'active' },
  ] : [{ id: 'other', slug: 'other', title: 'Another shop’s session', event_date: '2099-11-15T12:00:00Z', status: 'active' }] }));
  await page.route('**/api/products', route => route.fulfill({ json: inOwningShop(route) ? [product] : [] }));
  await page.route('**/api/stock-ledger?**', route => route.fulfill({ json: { total: 2, entries: [
    { id: 'movement', product_id: product.id, product_name: 'Previous tea name', delta: -40, reason: 'FULFILLMENT', balance_after: 0 },
    { id: 'old', product_id: 'outside-current-stock', product_name: 'Unavailable tea', delta: -30, balance_after: 0 },
  ] } }));
  await page.route('**/api/sales/grants?**', route => route.fulfill({ json: [] }));
  await page.route('**/api/admin/inquiries**', route => route.fulfill({ json: { inquiries: [] } }));
  await page.route('**/api/admin/events/pending-attendees', route => route.fulfill({ json: [] }));
}

test('the sessions toolbar keeps New alongside the other actions on a narrow phone', async ({ page }) => {
  await seedRecords(page);
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/admin/events');
  await expect(page.getByText('Unrelated tea', { exact: true })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  const actions = ['Places', 'Pour', 'New'].map(name => page.getByRole('button', { name, exact: true }));
  for (const action of actions) await expect(action).toBeInViewport({ ratio: 1 });
  const boxes = await Promise.all(actions.map(action => action.boundingBox()));
  expect(Math.max(...boxes.map(box => box!.y)) - Math.min(...boxes.map(box => box!.y))).toBeLessThan(10);
  await actions[2].click({ trial: true });
});

test('narrow sales rows keep the order status and wholesale quantities legible', async ({ page }) => {
  await seedRecords(page);
  await page.setViewportSize({ width: 320, height: 640 });
  await page.route('**/api/admin/inquiries**', route => route.fulfill({ json: { inquiries: [{
    id: 'one', account_id: 'acct-bali', status: 'replied', name: 'Mei Guest', source: 'cart',
    converted_invoice_id: 'prior-sale', created_at: '2024-12-24', items: [],
  }] } }));
  await page.route('**/api/wholesale/orders**', route => route.fulfill({ json: { orders: [{
    id: 'shipment', buyer_name: 'Sandbox Australia', buyer_account_id: 'another-shop',
    item_count: 1, status: 'confirmed', total_amount: 20, currency: 'USD', created_at: '2024-12-24',
  }] } }));
  await page.goto('/admin/activity?tab=waiting');
  const inquiry = page.getByRole('button', { name: /Mei Guest/ }).getByText('Turned into an order');
  await expect(inquiry).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  expect(await inquiry.evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true);
  // The five Sales tabs take two lines at this width since Collections joined them; the statuses still take one.
  for (const [name, lines] of [['Sales', 2], ['Inquiries by status', 1]] as const) {
    const choices = page.getByRole('group', { name, exact: true }).getByRole('button');
    for (const choice of await choices.all()) await expect(choice).toBeInViewport({ ratio: 1 });
    const positions = await choices.evaluateAll(buttons => buttons.map(button => Math.round(button.getBoundingClientRect().top)));
    expect(new Set(positions).size, name).toBe(lines);
  }
  await page.getByRole('button', { name: 'Open order', exact: true }).first().click({ trial: true });
  await page.getByRole('group', { name: 'Sales' }).getByRole('button', { name: 'Wholesale' }).click();
  const order = page.getByRole('button', { name: /Sandbox Australia/ });
  await expect(order).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  for (const label of ['Sandbox Australia', '1 tea', 'USD 20.00 total']) {
    expect(await order.getByText(label, { exact: true }).evaluate(node => {
      const range = document.createRange();
      range.selectNodeContents(node);
      return range.getClientRects().length;
    }), label).toBe(1);
  }
});

test('the Sales retry stays beside the tabs on a narrow phone and restores the count', async ({ page }) => {
  await seedRecords(page);
  await page.setViewportSize({ width: 320, height: 640 });
  let unavailable = true;
  await page.route('**/api/admin/inquiries?status=new', route => unavailable
    ? route.fulfill({ status: 503, json: { error: 'Temporarily unavailable' } })
    : route.fulfill({ json: { inquiries: [{ id: 'new', account_id: 'acct-bali', status: 'new' }] } }));
  await page.goto('/admin/activity?tab=orders');
  const retry = page.getByRole('button', { name: 'Retry inquiry count' });
  const sales = page.getByRole('group', { name: 'Sales', exact: true });
  await expect(retry).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  const heading = (await page.getByRole('heading', { name: 'Sales', exact: true }).boundingBox())!;
  const invoice = (await page.getByRole('button', { name: 'Invoice', exact: true }).boundingBox())!;
  expect(Math.abs(heading.y + heading.height / 2 - invoice.y - invoice.height / 2)).toBeLessThan(2);
  // A system fallback can be wider than the site's webfont.
  for (const family of ['', 'sans-serif']) {
    await sales.evaluate((group, font) => { group.style.fontFamily = font; }, family);
    await expect(retry).toBeInViewport({ ratio: 1 });
    const tops = await sales.getByRole('button').evaluateAll(buttons => buttons.map(b => Math.round(b.getBoundingClientRect().top)));
    expect(new Set(tops).size).toBe(2);
    const groupBox = (await sales.boundingBox())!;
    const retryBox = (await retry.boundingBox())!;
    expect(groupBox.x + groupBox.width).toBeLessThanOrEqual(retryBox.x + 1);
    expect(Math.abs(groupBox.y + groupBox.height / 2 - retryBox.y - retryBox.height / 2)).toBeLessThan(2);
    expect(Math.min(retryBox.width, retryBox.height)).toBeGreaterThanOrEqual(tapFloor());
  }
  unavailable = false;
  await retry.click();
  await expect(sales.getByLabel('Waiting count 1')).toBeVisible();
  await expect(retry).toHaveCount(0);
});

test('Sales keeps every typed character when searching orders and clears a missing match', async ({ page }) => {
  await seedRecords(page);
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/admin/activity?tab=orders');
  const sale = page.getByTestId('sales-row').filter({ hasText: 'SALE-101' });
  await expect(sale).toBeVisible();
  await page.getByRole('button', { name: 'Search orders', exact: true }).click();
  const search = page.getByRole('searchbox', { name: 'Search orders' });
  const history = await page.evaluate(() => window.history.length);
  await search.pressSequentially('Tea guest');
  await expect(search).toHaveValue('Tea guest');
  await expect(page).toHaveURL(url => url.searchParams.get('search') === 'Tea guest' && url.searchParams.get('tab') === 'orders');
  await expect(sale).toBeVisible();

  await search.pressSequentially(' missing');
  await expect(search).toHaveValue('Tea guest missing');
  await expect(sale).toHaveCount(0);
  await page.getByRole('button', { name: 'Show every order' }).click();
  await expect(search).toHaveValue('');
  await expect(page).toHaveURL(url => !url.searchParams.has('search') && url.searchParams.get('tab') === 'orders');
  await expect(sale).toBeVisible();
  expect(await page.evaluate(() => window.history.length)).toBe(history);
});

test('a saved sale finds a past session by title on click and fresh entry', async ({ page }) => {
  await seedRecords(page);
  await page.goto('/admin/activity?tab=orders');
  await page.getByTitle('Attributed to: ' + title).filter({ visible: true }).first().click();
  await expect(page.getByRole('textbox', { name: 'Search sessions' })).toHaveValue(title);
  await expect(page.getByText(title, { exact: true })).toBeVisible();
  await expect(page.getByText('Unrelated tea', { exact: true })).toHaveCount(0);

  await page.goto(sessionPath);
  await expect(page.getByText(title, { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Clear search', exact: true }).click();
  await expect(page.getByText('Unrelated tea', { exact: true })).toBeVisible();
});

test('the sales ledger opens the exact Stock record across renamed products and reload', async ({ page, isMobile }) => {
  await seedRecords(page);
  await page.goto('/admin/activity?tab=ledger');
  await expect(page.getByText('Unavailable tea', { exact: true }).filter({ visible: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Unavailable tea', exact: true })).toHaveCount(0);
  await page.getByRole('link', { name: 'Previous tea name', exact: true }).click();

  const record = page.getByRole('dialog', { name: product.product_name, exact: true });
  await expect(record).toBeVisible();
  await expect(page).toHaveURL(url => url.pathname + url.search === stockPath);
  await page.reload();
  await expect(record).toBeVisible();
  await record.getByRole('button', { name: 'Close product panel' }).click();
  // Closing the whole page returns to the tea in the left rail; its own close leaves the tea.
  await expect(record).toHaveCount(0);
  if (!isMobile) await page.getByTestId('stock-tea-rail').getByRole('button', { name: 'Close', exact: true }).click();
  await expect(page).toHaveURL(url => !url.searchParams.has('panel'));

  await page.goto('/admin/stock?panel=outside-current-stock');
  // Stock is up: View options on a phone, the ⋯ menu over the side bar on a laptop.
  await expect(page.getByRole('button', { name: 'View options', exact: true }).or(page.getByRole('button', { name: 'Open inventory actions', exact: true })).first()).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('the Sold Items archive opens the same Stock record', async ({ page }) => {
  await seedRecords(page);
  await page.goto('/admin/activity?tab=ledger');
  await page.getByRole('button', { name: 'Archive', exact: true }).click();
  await page.getByRole('link', { name: product.product_name, exact: true }).click();
  await expect(page.getByRole('dialog', { name: product.product_name, exact: true })).toBeVisible();
});

test('a sales-only member cannot open linked Stock or Sessions records', async ({ page }) => {
  await seedRecords(page, 'staff');
  await page.goto('/admin/activity?tab=ledger');
  await expect(page.getByText('Previous tea name', { exact: true }).filter({ visible: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Previous tea name', exact: true })).toHaveCount(0);
  for (const path of [stockPath, sessionPath]) {
    await page.goto(path);
    await expect(page.getByText('Access restricted', { exact: true })).toBeVisible();
    await expect(page.getByRole('dialog', { name: product.product_name, exact: true })).toHaveCount(0);
    await expect(page.getByText(title, { exact: true })).toHaveCount(0);
  }
});

test('a second shop opening the addresses only sees its own records', async ({ page }) => {
  await seedRecords(page, 'owner', 'acct-other');
  await page.goto(sessionPath);
  await expect(page.getByRole('textbox', { name: 'Search sessions' })).toHaveValue(title);
  await expect(page.getByText('Nothing matched. Try different words.')).toBeVisible();
  await expect(page.getByText(title, { exact: true })).toHaveCount(0);

  const products = page.waitForResponse(response => new URL(response.url()).pathname === '/api/products');
  await page.goto(stockPath);
  expect((await products).request().headers()['x-teajia-account']).toBe('acct-other');
  // Stock is up: View options on a phone, the ⋯ menu over the side bar on a laptop.
  await expect(page.getByRole('button', { name: 'View options', exact: true }).or(page.getByRole('button', { name: 'Open inventory actions', exact: true })).first()).toBeVisible();
  await expect(page.getByRole('dialog', { name: product.product_name, exact: true })).toHaveCount(0);
});
// TEMPORARY: run here once, removed with the photo spec
