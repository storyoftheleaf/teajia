import { expect, test, type Page, tapFloor } from './fixtures';
import { openStockViewOptions } from './helpers/inventoryMocks';

function token() {
  const enc = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
  return `${enc({ alg: 'HS256', typ: 'JWT' })}.${enc({ sub: 'admin', email: 'admin@test', role: 'owner', exp: Math.floor(Date.now() / 1000) + 86400, active_account_id: 'acct', memberships: [{ account_id: 'acct', role: 'owner' }] })}.sig`;
}

const base = {
  form: 'Loose', given_name: '', chinese_name: '', year: 2024,
  origin_country: 'China', origin_region: 'Yunnan', cost_per_gram_usd: 0.1,
  cost_amount: 50, low_stock_threshold: 20, tasting_notes: [], image_url: '',
  status: 'Active', vendor: 'Lin', cost_currency: 'USD', quantity_purchased: 100,
  shipping_rate_per_kg: 0, fixed_retail_price_usd: null, can_reorder: 0,
  is_public: 0, shown_in_shop: 0, is_featured: 0, is_sample: 0, is_personal: 0,
  stock_verified_at: null,
};

const products = [
  { ...base, id: 'ready-hidden', type: 'Oolong', product_name: 'Ready Hidden Tea', description: 'A floral high mountain oolong.', retail_price_per_gram_usd: .4, stock_grams: 80, stock_known_at: '2026-07-12', inventory_purpose: 'working', tasting_source: 'owner', source_compass_entry_id: 'entry-ready' },
  { ...base, id: 'needs', type: 'Misc', product_name: 'Needs Four Things', description: '', retail_price_per_gram_usd: 0, stock_grams: 0, stock_known_at: null, inventory_purpose: 'working', tasting_source: 'common', source_compass_entry_id: 'entry-needs' },
  { ...base, id: 'sample', type: 'Green', product_name: 'Field Sample', description: '', retail_price_per_gram_usd: 0, stock_grams: 10, stock_known_at: '2026-07-12', inventory_purpose: 'sample', tasting_source: 'common' },
  { ...base, id: 'personal', type: 'Sheng', product_name: 'Personal Cake', description: '', retail_price_per_gram_usd: 0, stock_grams: 357, stock_known_at: '2026-07-12', inventory_purpose: 'personal', tasting_source: 'owner' },
  { ...base, id: 'legacy-working', type: 'Red', product_name: 'Legacy Selling Tea', description: 'Ready', retail_price_per_gram_usd: .2, stock_grams: 5, stock_known_at: '2026-07-12', inventory_purpose: null, is_public: 1, shown_in_shop: 1, can_reorder: 1, storage_location: 'Shelf A', tasting_source: 'owner' },
  { ...base, id: 'legacy-sample', type: 'White', product_name: 'Legacy Sample', description: '', retail_price_per_gram_usd: 0, stock_grams: 5, inventory_purpose: null, is_sample: 1, tasting_source: 'common' },
  { ...base, id: 'missing-location', type: 'Oolong', product_name: 'Unplaced Working Tea', description: 'Ready', retail_price_per_gram_usd: .3, stock_grams: 50, stock_known_at: '2026-07-12', inventory_purpose: 'working', storage_location: '', tasting_source: 'owner' },
  { ...base, id: 'unlinked-needs', type: 'Misc', product_name: 'Unlinked Development Tea', description: '', retail_price_per_gram_usd: 0, stock_grams: 0, stock_known_at: null, inventory_purpose: 'working', tasting_source: 'common' },
  { ...base, id: 'teaware', type: 'Teaware', product_name: 'Field Gaiwan', description: '', retail_price_per_gram_usd: 22, stock_grams: 0, quantity_units: 2, inventory_purpose: 'working', teaware_category: 'pot', material: 'Porcelain' },
  { ...base, id: 'teaware-sample', type: 'Teaware', product_name: 'Clay Cup Sample', description: '', retail_price_per_gram_usd: 0, stock_grams: 0, quantity_units: 1, inventory_purpose: 'sample', teaware_category: 'cup', material: 'Clay' },
  { ...base, id: 'teaware-personal', type: 'Teaware', product_name: 'Personal Silver Pot', description: '', retail_price_per_gram_usd: 0, stock_grams: 0, quantity_units: 1, inventory_purpose: 'personal', teaware_category: 'pot', material: 'Silver' },
];

const updateRequests: Array<{ url: string; body: Record<string, unknown> }> = [];

async function install(page: Page) {
  const jwt = token();
  await page.route('**/api/**', route => route.fulfill({ status: 501, json: { error: `Unhandled test API route: ${route.request().method()} ${new URL(route.request().url()).pathname}` } }));
  await page.addInitScript(value => {
    if (localStorage.getItem('saved-view-test-seeded')) return;
    localStorage.clear();
    localStorage.setItem('saved-view-test-seeded', '1');
    localStorage.setItem('teajia_token', value);
    localStorage.setItem('teajia-stock-layout', 'table');
    localStorage.setItem('teajia-storage', JSON.stringify({ version: 2, state: {
      savedViews: [
        { id: 'custom-legacy-selling', name: 'My selling list', columns: ['productName', 'stockGrams'], sortConfig: [{ key: 'productName', direction: 'asc' }], filterType: 'ForSale', groupBy: null },
        { id: 'custom-personal-list', name: 'My personal list', columns: ['productName'], sortConfig: [{ key: 'productName', direction: 'asc' }], filterType: 'LegacyPersonalList', groupBy: null },
        { id: 'default-low-stock', name: 'Alerts', icon: 'AlertTriangle', columns: ['productName'], sortConfig: [{ key: 'productName', direction: 'desc' }], filterType: 'Alerts', groupBy: 'vendor' },
      ],
      activeViewId: 'custom-legacy-selling',
      activeAccountId: 'acct', activeUserId: 'admin', memberships: [{ account_id: 'acct', account_name: 'Test', role: 'owner' }],
    } }));
  }, jwt);
  await page.route('**/api/auth/me', r => r.fulfill({ json: { id: 'admin', email: 'admin@test', role: 'owner' } }));
  await page.route('**/api/auth/refresh', r => r.fulfill({ json: { token: jwt } }));
  await page.route('**/api/products', r => r.fulfill({ json: products }));
  await page.route('**/api/products/*/events', r => r.fulfill({ json: [] }));
  await page.route('**/api/products/*/stock', async r => {
    updateRequests.push({ url: r.request().url(), body: r.request().postDataJSON() });
    await r.fulfill({ json: { success: true } });
  });
  await page.route('**/api/products/*/publication', async r => {
    updateRequests.push({ url: r.request().url(), body: r.request().postDataJSON() });
    await r.fulfill({ json: { success: true } });
  });
  await page.route('**/api/rates', r => r.fulfill({ json: [] }));
  await page.route('**/api/accounts/acct', r => r.fulfill({ json: { id: 'acct', name: 'Test', slug: 'test' } }));
  await page.route('**/api/batches**', r => r.fulfill({ json: [] }));
  await page.route('**/api/inventory/receipts**', r => r.fulfill({ json: [] }));
  await page.route('**/api/inventory/summaries', r => r.fulfill({ json: { summaries: [] } }));
  for (const endpoint of ['admin/events', 'compass/incoming', 'user/favorites', 'tea-discovery', 'tasting-journal', 'notes', 'customers']) {
    await page.route(`**/api/${endpoint}**`, r => r.fulfill({ json: [] }));
  }
  await page.route('**/api/compass/entries**', r => r.fulfill({ json: { entries: [{ id: 'entry-needs', category: 'tea', name: 'Needs Four Things Encounter', type: 'Misc', status: 'considering', created_at: '2026-07-12T00:00:00Z', updated_at: '2026-07-12T00:00:00Z' }, { id: 'entry-ready', category: 'tea', name: 'Ready Hidden Encounter', type: 'Oolong', status: 'selected', created_at: '2026-07-12T00:00:00Z', updated_at: '2026-07-12T00:00:00Z' }] } }));
}

/* The search field is behind its own trigger now, at every width rather than
   only on a phone, so a test that reaches straight for the textbox waits for
   something that is not rendered yet. */
async function openInventorySearch(page: Page) {
  const field = page.getByRole('textbox', { name: /^Search (tea or source|teaware)$/ });
  if (await field.isVisible().catch(() => false)) return field;
  await page.getByRole('button', { name: 'Search inventory' }).click();
  await field.waitFor();
  return field;
}

const showTeas = (page: Page) => page.getByRole('combobox', { name: 'Show teas' });
/* On a laptop the views are words under the tabs (Adrian, 2026-12-23: no
   drop-downs); the phone keeps its select. */
const showWords = (page: Page) => page.getByRole('group', { name: 'Show teas' });
const showWord = (page: Page, label: string) => showWords(page).getByRole('button', { name: label, exact: true });
/* The words the laptop dropped point at the one that now covers them. */
const WORD_FOR: Record<string, string> = { 'Low stock': 'Running low', Reorder: 'Running low', 'To taste': 'Not tasted', 'Missing location': 'No place', 'Needs development': 'All' };

/** A view offered to choose: a word on a laptop, an option on the phone. */
const viewOffered = (page: Page, label: string) => showWords(page).getByRole('button', { name: new RegExp(`^${label}$`) }).or(showTeas(page).locator('option', { hasText: new RegExp(`^${label}$`) }));
async function expectAllChosen(page: Page) {
  await expect(showWord(page, 'All').or(showTeas(page))).toBeVisible();
  if (await showWords(page).isVisible()) await expect(showWord(page, 'All')).toHaveAttribute('aria-pressed', 'true');
  else await expect(showTeas(page)).toHaveValue('default-all');
}
/** Saved-view tools: View options on a laptop, the actions sheet on the phone. */
async function openViewTools(page: Page) {
  const options = page.getByRole('button', { name: 'View options' });
  if (await page.getByTestId('stock-path-words').isVisible()) await options.click();
  else await page.getByRole('button', { name: 'Open inventory actions' }).click();
}

async function selectView(page: Page, label: string) {
  const path = page.getByTestId('stock-path-words');
  const place = label === 'Personal' ? 'Tea chest' : label === 'Working' || label === 'Shop stock' ? 'Shop' : label === 'Samples' ? 'Samples' : null;
  if (!await path.isVisible()) {
    await showTeas(page).selectOption({ label: label === 'Working' ? 'Shop stock' : label });
    return;
  }
  // Folder tabs since 2026-12-20: All teas (or All wares) is a tab of its own,
  // and each tab's name carries its count.
  const tab = (name: string) => path.getByRole('button', { name: new RegExp(`^${name}( \\d+)?$`) });
  await tab('All (teas|wares)').click();
  await expect(tab('All (teas|wares)')).toHaveAttribute('aria-pressed', 'true');
  const word = showWord(page, WORD_FOR[label] ?? label);
  if (place) {
    if (await showWord(page, 'All').getAttribute('aria-pressed') !== 'true') await showWord(page, 'All').click();
    await tab(place).click();
    await expect(tab(place)).toHaveAttribute('aria-pressed', 'true');
    return;
  }
  if (await word.getAttribute('aria-pressed') !== 'true') await word.click();
  await expect(word).toHaveAttribute('aria-pressed', 'true');
}

test.beforeEach(async ({ isMobile }, testInfo) => {
  test.skip(isMobile && !testInfo.title.includes('custom-view') && !testInfo.title.startsWith('mobile '), 'Drives the laptop ledger; phone Stock cards have separate coverage');
});

test.beforeEach(async ({ page }) => {
  updateRequests.length = 0;
  await install(page);
  await page.goto('/admin/stock?fold=-');
  // The views are seeded by an effect after mount: wait for the word that
  // only a seeded list carries.
  await expect(viewOffered(page, 'Archived')).toHaveCount(1, { timeout: 15_000 });
});

async function editDetails(page: Page) {
  await page.getByRole('toolbar', { name: 'Selection actions' }).getByRole('button', { name: 'Edit', exact: true }).click();
  await page.getByRole('group', { name: 'Quick, deep or mine' }).getByRole('button', { name: 'Deep' }).click();
  await page.getByRole('button', { name: 'Everything else' }).click();
}

async function expectInputValue(page: Page, value: string) {
  await expect.poll(() => page.locator('input').evaluateAll(inputs => inputs.map(input => input.value))).toContain(value);
}

test('purpose and action views remain separate and preserve legacy mappings', async ({ page }) => {
  // A saved view of the operator's own is still a choice beside the purposes.
  await expect(showWord(page, 'My selling list')).toHaveCount(1);
  await selectView(page, 'Working');
  await expect(page.getByText('Ready Hidden Tea')).toBeVisible();
  await expect(page.getByText('Field Sample')).toHaveCount(0);

  await selectView(page, 'Samples');
  await expect(page.getByText('Field Sample')).toBeVisible();
  await expect(page.getByText('Legacy Sample')).toBeVisible();

  await selectView(page, 'Personal');
  await expect(page.getByText('Personal Cake')).toBeVisible();

  await selectView(page, 'Needs development');
  await expect(page.getByText('Needs Four Things')).toBeVisible();
  const migrated = await page.evaluate(() => JSON.parse(localStorage.getItem('teajia-storage') || '{}').state?.savedViews?.find((view: { id: string }) => view.id === 'default-low-stock'));
  expect(migrated).toMatchObject({ name: 'Needs development', filterType: 'NeedsDevelopment', groupBy: null });
  expect(migrated.columns).toContain('stockGrams');

  await selectView(page, 'Low stock');
  await expect(page.getByText('Legacy Selling Tea')).toBeVisible();
});

test('readiness names omissions and publication remains an independent dual gate', async ({ page }) => {
  await selectView(page, 'Needs development');
  await page.locator('tr[data-product-id="needs"]').dispatchEvent('click', { metaKey: true });
  await editDetails(page);
  const missing = page.getByRole('group', { name: "What's missing" });
  for (const need of ['Choose the type', 'Set a price', 'Count the stock', 'Write the description']) {
    await expect(missing.getByRole('button', { name: new RegExp(need) })).toBeVisible();
  }

  // A tea already linked to its Curate record opens that shared record rather than
  // starting a new development (Develop this tea is for unlinked teas only).
  await expect(page.getByTestId('inventory-open-tea-record')).toHaveAttribute('data-compass-entry-id', 'entry-needs');
  await expect(page.getByRole('region', { name: 'Shop publication' }).getByText('Private · listing off', { exact: true })).toBeVisible();
  await expect(page.getByText(/\d+%/)).toHaveCount(0);
  await page.getByRole('button', { name: 'Review listing', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'Review listing' }).getByText('Complete before publishing: type, counted stock.')).toBeVisible();
});

test('listing review quotes the buyer total including handling and groups it with available stock', async ({ page }) => {
  await selectView(page, 'Working');
  await page.locator('tr[data-product-id="ready-hidden"]').dispatchEvent('click', { metaKey: true });
  await editDetails(page);
  await page.getByRole('button', { name: 'Review listing', exact: true }).click();
  const review = page.getByRole('dialog', { name: 'Review listing' });
  await expect(review.getByRole('group', { name: 'Buyer price' })).toContainText('80 g');
  await expect(review.getByRole('combobox', { name: 'Preview amount' })).toHaveValue('50');
  await expect(review.getByTestId('listing-buyer-total')).toHaveText('$22');
  await expect(review.getByText('Tea $20.00 · Handling $2.00', { exact: true })).toBeVisible();
  await review.getByRole('combobox', { name: 'Preview amount' }).selectOption('25');
  await expect(review.getByTestId('listing-buyer-total')).toHaveText('$12');
});

test('publishes the eligible part of a mixed Stock selection', async ({ page }) => {
  await selectView(page, 'Working');
  await page.locator('tr[data-product-id="ready-hidden"]').dispatchEvent('click', { metaKey: true });
  await page.locator('tr[data-product-id="needs"]').dispatchEvent('click', { ctrlKey: true });
  await page.getByRole('toolbar', { name: 'Selection actions' }).getByRole('button', { name: 'Publish selection' }).click();
  await expect(page.getByText('Public listing enabled for 1. Failed 1. Complete before publishing: type, counted stock.')).toBeVisible();
  expect(updateRequests.filter(request => request.url.endsWith('/publication')))
    .toEqual([{ url: expect.stringContaining('/ready-hidden/publication'), body: { is_public: true } }]);
});

test('purpose control replaces holding classification while sample-size offering stays separate', async ({ page }) => {
  await page.locator('tr[data-product-id="ready-hidden"]').dispatchEvent('click', { metaKey: true });
  await editDetails(page);
  await expect(page.getByRole('group', { name: 'Where this tea sits' })).toBeVisible();
  await expect(page.getByRole('group', { name: 'Where this tea sits' }).getByRole('button', { name: 'Shop', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('button', { name: 'Sample-size offering' })).toBeVisible();
  // The old Mine holding button is gone: the only Mine is the tea's own side in the rail's switch.
  await expect(page.getByRole('button', { name: 'Mine' })).toHaveCount(1);
  await expect(page.getByRole('group', { name: 'Quick, deep or mine' }).getByRole('button', { name: 'Mine' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Review listing', exact: true })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Shop publication' }).getByText('Private · listing off', { exact: true })).toBeVisible();
});

test('action views include tasting, reorder, and missing location', async ({ page }) => {
  for (const [view, product] of [['To taste', 'Field Sample'], ['Reorder', 'Legacy Selling Tea'], ['Missing location', 'Unplaced Working Tea']] as const) {
    await selectView(page, view);
    await expect(page.getByText(product)).toBeVisible();
  }
  // What is coming is a tab of its own.
  await page.getByRole('button', { name: /^On the way/ }).click();
  await expect(page).toHaveURL(/view=way/);
});

test('development handoff opens the exact linked record in Stock', async ({ page }) => {
  await selectView(page, 'Needs development');
  await page.locator('tr[data-product-id="needs"]').dispatchEvent('click', { metaKey: true });
  await editDetails(page);
  await page.getByTestId('inventory-open-tea-record').click();
  await expect(page).toHaveURL(/\/admin\/stock\?view=samples&panel=curate%3Aentry-needs/);
  await expect(page.getByText('Needs Four Things Encounter').filter({ visible: true }).first()).toBeVisible();
});

test('unlinked development waits for consent then creates exactly one linked draft', async ({ page }) => {
  await selectView(page, 'Needs development');
  await page.locator('tr[data-product-id="unlinked-needs"]').dispatchEvent('click', { metaKey: true });
  // On the tea's own Deep side, where a tea that has a record shows it.
  await page.getByRole('toolbar', { name: 'Selection actions' }).getByRole('button', { name: 'Edit', exact: true }).click();
  await page.getByRole('group', { name: 'Quick, deep or mine' }).getByRole('button', { name: 'Deep' }).click();
  const linkedCount = () => page.evaluate(() => {
    const compass = JSON.parse(localStorage.getItem('teajia-compass') || '{}').state;
    return [...(compass?.pendingEntries || []), ...(compass?.entries || [])]
      .filter((entry: { draftProductId?: string }) => entry.draftProductId === 'unlinked-needs').length;
  });
  await page.getByRole('button', { name: 'Develop this tea' }).click();
  await expect(page.getByText('Start a record for Unlinked Development Tea?')).toBeVisible();
  await page.getByRole('button', { name: 'Not now' }).click();
  expect(await linkedCount()).toBe(0);
  await page.getByRole('button', { name: 'Develop this tea' }).click();
  await page.getByRole('button', { name: 'Start', exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/stock\?.*bring=/);
  await expectInputValue(page, 'Unlinked Development Tea');
  await page.getByPlaceholder('Price').filter({ visible: true }).fill('24');
  await expect(page.getByPlaceholder('Price').filter({ visible: true })).toHaveValue('24');
  const compass = await page.evaluate(() => JSON.parse(localStorage.getItem('teajia-compass') || '{}').state);
  const linked = [...(compass?.pendingEntries || []), ...(compass?.entries || [])].filter((entry: { draftProductId?: string }) => entry.draftProductId === 'unlinked-needs');
  expect(linked).toHaveLength(1);
  // Back brings the tea again, now with its record.
  await page.goBack();
  await expect(page).toHaveURL(/panel=unlinked-needs/);
  await expect(page.getByRole('button', { name: 'The whole record' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Develop this tea' })).toHaveCount(0);
  expect(await linkedCount()).toBe(1);
});

test('the old Curate address of Develop this tea opens the tea in Stock', async ({ page }) => {
  await page.goto('/admin/compass?tab=sourcing&developProduct=unlinked-needs&developName=Unlinked&developType=Misc');
  await expect(page).toHaveURL(/\/admin\/stock\?panel=unlinked-needs/);
});

test('purpose and sample-size offering persist independently without changing publication gates', async ({ page }) => {
  await selectView(page, 'Samples');
  // A plain click opens a sample's sampling; Cmd or Ctrl selects it for bulk edits.
  await page.locator('tr[data-product-id="sample"]').dispatchEvent('click', { metaKey: true });
  await page.getByRole('toolbar', { name: 'Selection actions' }).getByRole('button', { name: 'Edit', exact: true }).click();
  await page.getByRole('group', { name: 'Where this tea sits' }).getByRole('button', { name: 'Shop', exact: true }).click();
  await expect.poll(() => updateRequests.find(r => r.url.endsWith('/sample/stock'))?.body).toEqual({ inventory_purpose: 'working' });
  expect(updateRequests.some(r => 'is_public' in r.body || 'shown_in_shop' in r.body)).toBe(false);

  // Samples keep the side bar too (2026-12-22), so the offering is under Deep.
  await page.getByRole('group', { name: 'Quick, deep or mine' }).getByRole('button', { name: 'Deep' }).click();
  await page.getByRole('button', { name: 'Everything else' }).click();
  await page.getByRole('button', { name: 'Sample-size offering' }).click();
  await expect.poll(() => updateRequests.find(r => r.url.endsWith('/sample/publication'))?.body).toEqual({ is_sample: 1 });
  expect(updateRequests.filter(r => r.url.endsWith('/sample/stock'))).toHaveLength(1);
  expect(updateRequests.some(r => 'is_public' in r.body || 'shown_in_shop' in r.body)).toBe(false);
});

test('All composes with category, search, sort, grouping, and visible columns', async ({ page }) => {
  await selectView(page, 'All');
  const search = await openInventorySearch(page);
  await search.fill('Personal Cake');
  await expect(page.getByText('Personal Cake')).toBeVisible();
  await expect(page.getByText('Ready Hidden Tea')).toHaveCount(0);
  await search.fill('');

  if ((page.viewportSize()?.width || 0) >= 768) {
    await page.getByRole('button', { name: /Sort by Product/ }).click();
    // Grouping is the side bar's icons on a laptop (Adrian, 2026-12-23).
    await page.getByRole('button', { name: 'By type', exact: true }).click();
    await openStockViewOptions(page);
    const options = page.getByRole('dialog', { name: 'View options' });
    await options.getByText('Table columns', { exact: true }).click();
    await options.getByRole('checkbox', { name: 'Year', exact: true }).uncheck();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('button', { name: /^Collapse Oolong/ }).first()).toBeVisible();
    await expect(page.getByRole('columnheader', { name: /Sort by Year/ })).toHaveCount(0);
  }

  await page.getByRole('button', { name: 'Wares' }).click();
  await expect(page.getByText('Field Gaiwan')).toBeVisible();
  await expect(page.getByText('Personal Cake')).toHaveCount(0);
});

test('a tab tapped before Wares has drawn keeps Wares', async ({ page }) => {
  const tabs = page.getByTestId('stock-path-words');
  test.skip(!await tabs.isVisible(), 'The tabs are the laptop bar.');
  const wares = await page.getByRole('button', { name: 'Wares' }).elementHandle();
  // Both taps land in one task, so the second runs before the first is drawn.
  await tabs.getByRole('button', { name: /^All (teas|wares)( \d+)?$/ }).evaluate((tab: HTMLElement, first) => {
    (first as HTMLElement).click();
    tab.click();
  }, wares);
  await expect(page.getByText('Field Gaiwan')).toBeVisible();
  await expect(page.getByText('Personal Cake')).toHaveCount(0);
});

test('Wares composes with Working, Samples, Personal, and All purpose views', async ({ page }) => {
  await page.getByRole('button', { name: 'Wares' }).click();

  await selectView(page, 'Working');
  await expect(page.getByText('Field Gaiwan')).toBeVisible();
  await expect(page.getByText('Clay Cup Sample')).toHaveCount(0);

  await selectView(page, 'Samples');
  await expect(page.getByText('Clay Cup Sample')).toBeVisible();
  await expect(page.getByText('Field Gaiwan')).toHaveCount(0);

  await selectView(page, 'Personal');
  await expect(page.getByText('Personal Silver Pot')).toBeVisible();
  await expect(page.getByText('Clay Cup Sample')).toHaveCount(0);

  await selectView(page, 'All');
  await expect(page.getByText('Field Gaiwan')).toBeVisible();
  await expect(page.getByText('Clay Cup Sample')).toBeVisible();
  await expect(page.getByText('Personal Silver Pot')).toBeVisible();
});

test('mobile labels and separates Purpose from Needs attention for Tea and Wares', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  for (const category of ['Tea', 'Wares']) {
    await page.getByRole('button', { name: category, exact: true }).click();
    const views = showTeas(page);
    await expect(views).toBeVisible();
    await expect(views.locator('optgroup[label="Collection"] option')).toContainText(['All', 'Shop stock', 'Samples', 'Personal']);
    await expect(views.locator('optgroup[label="Work to do"] option')).toContainText(['Low stock']);
  }
  await selectView(page, 'Samples');
  await expect(page.getByText('Clay Cup Sample')).toBeVisible();
  await expect(page.getByText('Field Gaiwan')).toHaveCount(0);
});

test('custom-view deletion is keyboard-operable, protects defaults and persists', async ({ page }, testInfo) => {
  const productWrites: string[] = [];
  page.on('request', request => {
    if (new URL(request.url()).pathname.startsWith('/api/products') && request.method() !== 'GET') productWrites.push(request.method());
  });
  await selectView(page, 'My selling list');
  await openViewTools(page);
  await page.screenshot({ path: testInfo.outputPath('saved-view-actions.png'), animations: 'disabled' });
  const removeSelling = page.getByRole('button', { name: 'Delete My selling list view', exact: true });
  await expect(removeSelling).toBeVisible();
  const deleteBounds = await removeSelling.boundingBox();
  expect(deleteBounds?.height).toBeGreaterThanOrEqual(tapFloor());
  await expect(removeSelling.locator('button')).toHaveCount(0);
  await removeSelling.focus();
  await page.keyboard.press('Enter');
  await expect(viewOffered(page, 'My selling list')).toHaveCount(0);
  await expectAllChosen(page);
  await expect(page.getByText('Ready Hidden Tea', { exact: true }).first()).toBeVisible();
  await expect(page.getByRole('button', { name: /^Delete .* view$/ })).toHaveCount(0);

  await selectView(page, 'My personal list');
  const removePersonal = page.getByRole('button', { name: 'Delete My personal list view', exact: true });
  await openViewTools(page);
  await removePersonal.focus();
  await page.keyboard.press('Space');
  await expectAllChosen(page);
  await page.reload();
  await expectAllChosen(page);
  await expect(viewOffered(page, 'My (selling|personal) list')).toHaveCount(0);
  for (const label of ['Shop stock', 'Samples', 'Personal']) {
    await selectView(page, label);
    await openViewTools(page);
    await expect(page.getByRole('button', { name: /^Delete .* view$/ })).toHaveCount(0);
    await page.keyboard.press('Escape');
  }
  expect(productWrites).toEqual([]);
  expect(updateRequests).toEqual([]);
  const persisted = await page.evaluate(() => JSON.parse(localStorage.getItem('teajia-storage') || '{}').state.savedViews);
  expect(persisted.some((view: { id: string }) => view.id.startsWith('custom-'))).toBe(false);
  expect(persisted.some((view: { id: string }) => view.id === 'default-all')).toBe(true);
});

test('editing one tea rereads that tea, never the whole shelf', async ({ page }) => {
  // Every product edit used to reload all of the shop's teas twice: once from
  // the write's own change signal and once from the screen's refresh. A write
  // that names its tea now refreshes just that row.
  let shelfReads = 0; let teaReads = 0;
  await page.route('**/api/products', r => { if (r.request().method() === 'GET') shelfReads++; return r.fulfill({ json: products }); });
  await page.route(/\/api\/products\/sample$/, r => { teaReads++; return r.fulfill({ json: { ...products.find(p => p.id === 'sample'), inventory_purpose: 'working' } }); });
  await selectView(page, 'Samples');
  await page.locator('tr[data-product-id="sample"]').dispatchEvent('click', { metaKey: true });
  await page.getByRole('toolbar', { name: 'Selection actions' }).getByRole('button', { name: 'Edit', exact: true }).click();
  // The shelf has already loaded in beforeEach; count only what the edit causes.
  const before = shelfReads;
  await page.getByRole('group', { name: 'Where this tea sits' }).getByRole('button', { name: 'Shop', exact: true }).click();
  await expect.poll(() => updateRequests.find(r => r.url.endsWith('/sample/stock'))?.body).toEqual({ inventory_purpose: 'working' });
  await expect.poll(() => teaReads).toBeGreaterThan(0);
  await page.waitForTimeout(1500);
  expect(shelfReads - before).toBe(0);
});
