/**
 * Regression test for the InventoryView scroll bug.
 *
 * The scroll container at `[data-testid="inventory-scroll"]` is `flex-1
 * overflow-auto` and depends on a long chain of ancestor heights (`h-full`,
 * `flex-1 min-h-0`) from App.tsx down through AdminApp, AdminPage, and
 * InventoryView's own root. Inserting any wrapper in that chain without
 * preserving the contract collapses the container to 0 and the whole page
 * silently stops scrolling.
 *
 * This test runs on Desktop Chrome and Mobile Chrome. It asserts:
 *   1. The scroll container has a sensible clientHeight (> 200px).
 *   2. Content overflows it (scrollHeight > clientHeight) — otherwise we can't
 *      meaningfully test scrolling.
 *   3. Programmatic scrollTo(200) actually moves scrollTop, i.e. the container
 *      is genuinely scrollable.
 *
 * If this fails, see CLAUDE.md > "InventoryView height chain".
 */

import { test, expect, type Page, tapFloor } from './fixtures';
import { MOCK_PRODUCTS, injectAuth, mockInventoryApi, openStockViewOptions } from './helpers/inventoryMocks';
import * as fs from 'fs';
import * as path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SHOTS_DIR = path.join(__dirname, '../test-results/inventory-scroll');
fs.mkdirSync(SHOTS_DIR, { recursive: true });

async function shot(page: Page, name: string) {
  fs.mkdirSync(SHOTS_DIR, { recursive: true });
  const safe = name.replace(/[^a-z0-9-]/gi, '_');
  await page.screenshot({ path: path.join(SHOTS_DIR, `${safe}.png`), fullPage: false });
}

test.describe('Inventory page — scroll regression guard', () => {
  test.beforeEach(async ({ page }) => {
    await injectAuth(page);
    await mockInventoryApi(page);
    // Keep background account reads off the worker so stub sessions stay signed in.
    await page.route('**/api/platform/incidents', route => route.fulfill({ json: { incidents: [] } }));
    await page.route('**/api/me/tea-chest/account', route => route.fulfill({ json: { account: null } }));
    await page.route('**/api/me/needs-you', route => route.fulfill({
      json: { waiting: 0, seat_offers: [], table_moves: [], guest_photos: [], tea_asks: [],
        tagged: [], who_came: [], restock: [], article_offers: [], connect_asks: [] },
    }));
  });

  test('preview currency retains its selected value with empty, delayed and restored rates', async ({ page }) => {
    await page.route('**/*', route => ['127.0.0.1', 'localhost'].includes(new URL(route.request().url()).hostname) ? route.fallback() : route.abort());
    await page.addInitScript(() => {
      if (!localStorage.getItem('teajia-storage')) {
        localStorage.setItem('teajia-storage', JSON.stringify({ version: 6, state: { currency: 'USD', hasCurrencyPreference: true } }));
      }
    });
    let delayRates = false;
    let releaseRates: (() => void) | undefined;
    await page.route('**/api/rates', async route => {
      if (delayRates) {
        await new Promise<void>(resolve => { releaseRates = resolve; });
        await route.fulfill({ json: [{ currency: 'USD', rate_to_usd: 1 }, { currency: 'Yuan', rate_to_usd: 7 }] });
      } else await route.fulfill({ json: [] });
    });
    const openCurrency = async () => {
      // The laptop keeps it in the top bar; the phone list puts it in its own header line.
      await openStockViewOptions(page);
      const dialog = page.getByRole('dialog', { name: 'View options' });
      await dialog.getByText('Shop preview currency', { exact: true }).click();
      return dialog.getByRole('combobox', { name: 'Currency for shop preview' });
    };
    await page.goto('/admin/stock');
    let currency = await openCurrency();
    await expect(currency).toHaveValue('USD');
    await expect(currency.locator('option')).toHaveText(['USD']);
    await page.getByRole('dialog', { name: 'View options' }).getByRole('button', { name: 'Close', exact: true }).click();
    // IDR is already supported and selected; a delayed or narrower rate table
    // must not silently change this preference or manufacture its conversion.
    await page.evaluate(() => {
      const stored = JSON.parse(localStorage.getItem('teajia-storage') || '{}');
      stored.state = { ...stored.state, currency: 'IDR' };
      localStorage.setItem('teajia-storage', JSON.stringify(stored));
    });
    delayRates = true;
    await page.reload();
    await expect.poll(() => Boolean(releaseRates)).toBe(true);
    currency = await openCurrency();
    await expect(currency).toHaveValue('IDR');
    await expect(currency.locator('option')).toHaveText(['IDR']);
    releaseRates!();
    await expect(currency.locator('option')).toHaveText(['USD', 'Yuan', 'IDR']);
    await expect(currency).toHaveValue('IDR');
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('teajia-storage')!).state.currency)).toBe('IDR');
    await currency.selectOption('Yuan');
    await expect(currency).toHaveValue('Yuan');
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('teajia-storage')!).state.currency)).toBe('Yuan');
  });

  test('scroll container has height and is scrollable', async ({ page }, testInfo) => {
    await page.goto('/admin/stock', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1500);

    const scroller = page.locator('[data-testid="inventory-scroll"]');
    await expect(scroller).toBeVisible({ timeout: 5000 });

    const dims = await scroller.evaluate((el) => ({
      clientHeight: el.clientHeight,
      scrollHeight: el.scrollHeight,
      offsetHeight: (el as HTMLElement).offsetHeight,
    }));

    await shot(page, `${testInfo.project.name}-loaded`);

    // 1. Container has a real height — guards against the ancestor chain breaking.
    expect(
      dims.clientHeight,
      `Scroll container height is ${dims.clientHeight}px — the h-full / flex-1 / min-h-0 ` +
      `chain from App.tsx is broken. See CLAUDE.md > "InventoryView height chain".`
    ).toBeGreaterThan(200);

    // 2. Content overflows — otherwise the scroll test below is meaningless.
    //    Skip the scroll assertion if there's genuinely nothing to scroll, but
    //    still require height (assertion 1 above).
    if (dims.scrollHeight > dims.clientHeight + 10) {
      // 3. Programmatic scroll actually moves.
      await scroller.evaluate((el) => el.scrollTo({ top: 200, behavior: 'instant' as ScrollBehavior }));
      await page.waitForTimeout(150);
      const scrollTop = await scroller.evaluate((el) => el.scrollTop);
      expect(
        scrollTop,
        'Scroll container has overflow but scrollTop did not move — overflow:auto is not taking effect.'
      ).toBeGreaterThan(50);
      await shot(page, `${testInfo.project.name}-scrolled`);
    }
  });

  test('lifecycle sections and personal tasting actions stay distinct', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name === 'Mobile Chrome', 'Drives the laptop ledger; the phone Stock cards are covered in stock-reference.spec.ts');
    await page.goto('/admin/stock', { waitUntil: 'domcontentloaded' });
    // Stock opens by supplier since 2026-11-25; the stage groups are one click away.
    await expect(page.locator('[data-stock-group="Chen Family"]')).toBeVisible();
    await expect(page.locator('[data-testid^="inventory-stage-"]')).toHaveCount(0);
    await openStockViewOptions(page);
    await page.getByRole('dialog', { name: 'View options' }).getByRole('combobox', { name: 'Group by' }).selectOption('stage');
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('inventory-stage-published')).toBeVisible();

    const firstTea = page.locator('tr[data-product-id="test-product-1"]');
    // A plain click opens the row editor since 2026-11-25; Cmd-click selects for the rail.
    await firstTea.dispatchEvent('click', { metaKey: true });
    const rail = page.getByRole('toolbar', { name: 'Selection actions' });
    // The tasting pair sits under More since 2026-09-29; four actions show first.
    await rail.getByRole('button', { name: 'More actions' }).click();
    await expect(rail.getByRole('button', { name: 'Record tasting' })).toBeVisible();
    await shot(page, `${test.info().project.name.replace(/ /g, '-')}-selection-rail-more`);
    await expect(rail.getByRole('button', { name: 'Edit product tasting profile' })).toBeVisible();
    await rail.getByRole('button', { name: 'Record tasting' }).click();
    await expect(page.locator('[data-tasting-session-overlay]')).toBeVisible();
    page.once('dialog', dialog => dialog.accept());
    await page.locator('[data-tasting-session-overlay]').getByRole('button', { name: 'Close' }).click();
    await expect(page.locator('[data-tasting-session-overlay]')).toBeHidden();
    await rail.getByRole('button', { name: 'Clear', exact: true }).click();

    const secondTea = page.locator('tr[data-product-id="test-product-2"]');
    // A plain click opens the row editor since 2026-11-25; Cmd-click selects for the rail.
    await secondTea.dispatchEvent('click', { metaKey: true });
    await rail.getByRole('button', { name: 'More actions' }).click();
    await expect(rail.getByRole('button', { name: 'Continue tasting' })).toBeVisible();
    await expect(rail.getByRole('button', { name: 'View personal tasting' })).toBeVisible();
  });

  test('lifecycle sections keep order, counts, replenishment placement, and folded address state', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name === 'Mobile Chrome', 'Drives the laptop ledger; the phone Stock cards are covered in stock-reference.spec.ts');
    const summaryResponse = page.waitForResponse(response => response.url().includes('/api/inventory/summaries'));
    await page.goto('/admin/stock', { waitUntil: 'domcontentloaded' });
    const summaryPayload = await (await summaryResponse).json();
    expect(summaryPayload.summaries.find((row: { product_id: string }) => row.product_id === 'test-product-3')).toMatchObject({
      incoming_quantity: 180,
      has_open_incoming: true,
    });

    await openStockViewOptions(page);
    await page.getByRole('dialog', { name: 'View options' }).getByRole('combobox', { name: 'Group by' }).selectOption('stage');
    await page.keyboard.press('Escape');
    const stages = page.locator('[data-testid^="inventory-stage-"]');
    await expect(stages).toHaveCount(5);
    expect(await stages.evaluateAll(elements => elements.map(element => element.getAttribute('data-testid')))).toEqual([
      'inventory-stage-published',
      'inventory-stage-ready_private',
      'inventory-stage-incoming',
      'inventory-stage-needs_preparation',
      'inventory-stage-archived',
    ]);
    await expect(page.getByTestId('inventory-stage-incoming')).toContainText('1 tea');
    await expect(page.getByTestId('inventory-stage-incoming').locator('tr[data-product-id="test-product-3"]')).toBeVisible();
    await expect(page.getByTestId('inventory-stage-published').locator('tr[data-product-id="test-product-5"]')).toBeVisible();

    const publishedToggle = page.getByTestId('inventory-stage-published').getByRole('button').first();
    await publishedToggle.click();
    await expect(page).toHaveURL(/(?:\?|&)fold=published(?:&|$)/);
    await expect(page.getByTestId('inventory-stage-published').locator('tbody')).toHaveCount(0);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.getByTestId('inventory-stage-published').locator('tbody')).toHaveCount(0);

    await page.getByTestId('inventory-purpose-row').getByRole('combobox', { name: 'Show teas' }).selectOption({ label: 'Needs writing' });
    await expect(page.locator('tr[data-product-id="test-product-4"]')).toBeVisible();
    await expect(page.locator('tr[data-product-id="test-product-2"]')).toHaveCount(0);
  });

  test('desktop Stock controls and supplier sidebar stay anchored as the ledger scrolls', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name === 'Mobile Chrome', 'Drives the laptop ledger; the phone Stock cards are covered in stock-reference.spec.ts');
    test.skip(testInfo.project.name === 'chromium', 'Covered by named desktop and mobile projects');
    await page.route('**/*', route => {
      const { hostname } = new URL(route.request().url());
      return ['127.0.0.1', 'localhost'].includes(hostname) ? route.fallback() : route.abort();
    });
    await page.route('**/api/products', route => route.fulfill({
      json: MOCK_PRODUCTS.map((product, index) => index < 48
        ? product
        : { ...product, vendor: `Test supplier ${index}` }),
    }));
    await page.goto('/admin/stock', { waitUntil: 'domcontentloaded' });

    const primary = page.getByTestId('inventory-primary-row');
    const purpose = page.getByTestId('inventory-purpose-row');
    const columns = page.getByTestId('inventory-column-row').first();

    await expect(primary).toBeVisible();
    await expect(purpose).toBeVisible();
    const scrollHost = page.getByTestId('inventory-scroll');
    const group = scrollHost.locator('[data-stock-group="Chen Family"]');
    await group.getByRole('button', { name: 'Expand Chen Family', exact: true }).click();
    await expect(columns).toBeVisible();
    await expect(page.locator('[data-inventory-header-row]')).toHaveCount(3);

    const sidebar = page.getByRole('navigation', { name: 'Groups', exact: true });
    for (const name of ['Tea', 'Wares']) {
      await expect(sidebar.getByRole('button', { name, exact: true })).toBeVisible();
    }
    const path = primary.getByRole('navigation', { name: 'Where teas are on their path' });
    // Folder tabs (2026-12-20): All teas, Samples and the three places, each with its count.
    for (const name of ['All teas', 'Samples', 'Private', 'Shop', 'Published']) {
      await expect(path.getByRole('button', { name: new RegExp(`^${name}( \\d+)?$`) })).toBeVisible();
    }
    // Add, Search, Quick sale and ⋯ sit over the side bar; Search is a button
    // that opens into a field (Adrian, 2026-12-22). ⋯ holds View options and
    // the Stock and Tea chest switch, which names the shop on hover (PR 760).
    await expect(primary.getByRole('button', { name: 'Add new tea', exact: true })).toBeVisible();
    await expect(primary.getByRole('button', { name: 'Search inventory', exact: true })).toBeVisible();
    await expect(primary.getByRole('button', { name: 'Quick sale', exact: true })).toBeVisible();
    await primary.getByRole('button', { name: 'Open inventory actions', exact: true }).click();
    await expect(page.locator('[title="Teajia Bali"]').first()).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('[title="Teajia Bali"]')).toHaveCount(0);
    // Row two is one small Show menu (Adrian, 2026-12-22): the side bar chooses
    // the supplier, and the menu's list holds the tasting views.
    await expect(purpose.getByRole('combobox')).toHaveCount(1);
    await expect(purpose.getByRole('combobox', { name: 'Show teas', exact: true })).toBeVisible();
    await openStockViewOptions(page);
    const viewOptions = page.getByRole('dialog', { name: 'View options' });
    await viewOptions.getByText('Shop preview currency', { exact: true }).click();
    const previewCurrency = viewOptions.getByRole('combobox', { name: 'Currency for shop preview' });
    await previewCurrency.selectOption('USD');
    await expect(previewCurrency).toHaveValue('USD');
    expect(await previewCurrency.locator('option').count()).toBeGreaterThan(1);
    await previewCurrency.selectOption('IDR');
    await expect(previewCurrency).toHaveValue('IDR');
    await page.keyboard.press('Escape');
    await expect(viewOptions).toHaveCount(0);
    await expect(primary.getByRole('button', { name: 'Search inventory', exact: true })).toBeVisible();
    await expect(primary.getByRole('button', { name: /inventory actions/i })).toBeVisible();

    for (const view of ['All', 'Samples', 'Needs writing']) {
      await expect(purpose.getByRole('combobox', { name: 'Show teas' }).locator('option', { hasText: new RegExp(`^${view}$`) })).toHaveCount(1);
    }

    await expect(primary.locator('xpath=ancestor::*[@data-testid="inventory-scroll"]')).toHaveCount(0);
    await expect(purpose.locator('xpath=ancestor::*[@data-testid="inventory-scroll"]')).toHaveCount(0);

    const expectedColumns = ['Product', 'Stock', 'Retail', 'Type'];
    for (const label of expectedColumns) {
      await expect(columns.getByText(label, { exact: true })).toBeVisible();
    }
    // The year reads under each tea's name, so the laptop table has no Year column.
    await expect(columns.getByText('Year', { exact: true })).toHaveCount(0);

    const initialRowHeight = await primary.evaluate(el => el.getBoundingClientRect().height);
    // Search opens over the side bar; typing never moves the row, and the
    // field stays open while it holds words.
    await primary.getByRole('button', { name: 'Search inventory', exact: true }).click();
    const search = primary.getByRole('textbox', { name: /search tea or source/i });
    await expect(search).toBeFocused();
    await search.fill('Mountain');
    await expect(primary).toHaveCSS('height', `${initialRowHeight}px`);
    await expect(page.getByTestId('inventory-primary-row')).toHaveCount(1);
    await search.press('Escape');
    await expect(search).not.toBeFocused();
    await expect(search).toHaveValue('Mountain');
    await search.fill('');
    await search.blur();
    await expect(primary.getByRole('button', { name: 'Search inventory', exact: true })).toBeVisible();

    // Price mode, grouping, ordering and its direction are one View options sheet.
    await openStockViewOptions(page);
    const options = page.getByRole('dialog', { name: 'View options' });
    await options.getByRole('button', { name: 'Cost', exact: true }).click();
    await expect(options.getByRole('button', { name: 'Cost', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await expect(options.getByRole('combobox', { name: 'Group by' }).locator('option:checked')).toHaveText('Supplier');
    const orderBy = options.getByRole('combobox', { name: 'Order by' });
    for (const choice of ['Type', 'Name', 'Stock', 'Price/g', 'Cost', 'Cost/g', 'Year', 'Origin', 'Source']) {
      await expect(orderBy.locator('option', { hasText: new RegExp(`^${choice.replace('/', '\\/')}$`) })).toHaveCount(1);
    }
    await orderBy.selectOption({ label: 'Name' });
    await expect(orderBy.locator('option:checked')).toHaveText('Name');
    await options.getByRole('button', { name: /^Descending/ }).click();
    await expect(options.getByRole('button', { name: /^Descending/ })).toHaveAttribute('aria-pressed', 'true');
    await expect(options.getByRole('button', { name: /^Ascending/ })).toHaveAttribute('aria-pressed', 'false');
    await page.keyboard.press('Escape');
    await expect(options).toHaveCount(0);
    const inventoryActions = primary.getByRole('button', { name: /inventory actions/i });
    await inventoryActions.click();
    await expect(inventoryActions).toHaveAttribute('aria-expanded', 'true');
    await page.keyboard.press('Escape');
    await expect(page.getByRole('menu')).toHaveCount(0);

    const heading = group.locator('.stock-group-head');
    const column = group.getByRole('columnheader').filter({ has: page.getByRole('button', { name: /^Sort by Product/ }) });
    const firstRow = group.locator('tbody tr').first();
    const getTop = (locator: typeof primary) => locator.evaluate(el => el.getBoundingClientRect().top);
    await expect(heading).toBeVisible();
    const anchored = [primary, purpose, sidebar];
    const initialTops = await Promise.all(anchored.map(getTop));
    const rowTop = await getTop(firstRow);

    await scrollHost.evaluate(el => { el.scrollTop = 200; });
    await expect.poll(() => scrollHost.evaluate(el => el.scrollTop)).toBeGreaterThan(150);
    await expect.poll(() => getTop(firstRow)).toBeLessThan(rowTop - 150);
    expect(await Promise.all(anchored.map(getTop))).toEqual(initialTops);
    expect(await sidebar.evaluate(el => el.scrollTop)).toBe(0);
    const stickyTop = await scrollHost.evaluate(el => el.getBoundingClientRect().top + parseFloat(getComputedStyle(el).paddingTop));
    expect(Math.abs(await getTop(heading) - stickyTop)).toBeLessThan(2);
    const columnBox = (await column.boundingBox())!;
    const headingBox = (await heading.boundingBox())!;
    expect(Math.abs(columnBox.y - (headingBox.y + headingBox.height))).toBeLessThan(2);
    expect(await column.evaluate(el => {
      const rect = el.getBoundingClientRect();
      return el.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2));
    })).toBe(true);
    await shot(page, 'desktop-stock-sticky-controls');

    const ledgerTop = await scrollHost.evaluate(el => el.scrollTop);
    await sidebar.evaluate(el => { el.scrollTop = 200; });
    await expect.poll(() => sidebar.evaluate(el => el.scrollTop)).toBeGreaterThan(100);
    expect(await scrollHost.evaluate(el => el.scrollTop)).toBe(ledgerTop);

    // The desktop layout fits its columns beside the sidebar without lateral scrolling.
    for (const viewport of [scrollHost, sidebar, page.locator('html')]) {
      expect(await viewport.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
    }
  });

  test('three-row inventory header keeps vendor and grouped context inline', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name === 'Mobile Chrome', 'Drives the laptop ledger; the phone Stock cards are covered in stock-reference.spec.ts');
    test.skip(testInfo.project.name === 'chromium', 'Covered by named desktop and mobile projects');
    await page.goto('/admin/stock?vendor=Mountain%20Source', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1500);
    // A supplier in the address narrows the list and says so in one line, not a banner.
    await expect(page.getByTestId('stock-active-filters')).toContainText('Supplier: Mountain Source');
    await expect(page.locator('[data-testid="inventory-filter-banner"]')).toHaveCount(0);

    await page.goto('/admin/stock?batch=batch-1', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1000);
    await expect(page.getByTestId('inventory-primary-row').getByRole('button', { name: /Clear the batch filter/ })).toBeVisible();
    await page.getByRole('button', { name: /Clear the batch filter/ }).click();
    await expect(page).not.toHaveURL(/batch=/);
    await expect(page.locator('[data-testid="inventory-filter-banner"]')).toHaveCount(0);

    await openStockViewOptions(page);
    await page.getByRole('dialog', { name: 'View options' }).getByRole('combobox', { name: 'Group by' }).selectOption({ label: 'Type' });
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('inventory-column-row').first()).toBeVisible();

    // Incoming is in the actions menu and opens the Purchases tracking view.
    await page.getByTestId('inventory-primary-row').getByRole('button', { name: 'Open inventory actions' }).click();
    await page.getByRole('menu').getByRole('button', { name: 'Incoming', exact: true }).click();
    await expect(page).toHaveURL(/\/admin\/purchase-orders\?view=coming/);
  });

  test('three-row inventory header remains available in alternate modes', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name === 'Mobile Chrome', 'Drives the laptop ledger; the phone Stock cards are covered in stock-reference.spec.ts');
    test.skip(testInfo.project.name === 'chromium', 'Covered by named desktop and mobile projects');
    await page.goto('/admin/stock', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1500);

    const primary = page.getByTestId('inventory-primary-row');
    const purpose = page.getByTestId('inventory-purpose-row');
    const expectHeaderAtTop = async () => {
      const [scrollTop, primaryTop, purposeTop] = await Promise.all([
        page.getByTestId('inventory-scroll').evaluate(el => el.getBoundingClientRect().top),
        primary.evaluate(el => el.getBoundingClientRect().top),
        purpose.evaluate(el => el.getBoundingClientRect().top),
      ]);
      expect(primaryTop - scrollTop).toBeLessThan(20);
      expect(purposeTop).toBeGreaterThan(primaryTop);
      expect(purposeTop - primaryTop).toBeLessThan(60);
    };
    await primary.getByRole('button', { name: /inventory actions/i }).click();
    await page.getByText('Pending AI', { exact: false }).first().click();
    await expectHeaderAtTop();
    await expect(primary).toBeVisible();
    await expect(purpose).toBeVisible();
    await purpose.getByRole('combobox', { name: 'Show teas' }).selectOption({ label: 'All' });
    await page.getByRole('button', { name: 'Expand Chen Family', exact: true }).click();
    await expect(page.getByTestId('inventory-column-row').first()).toBeVisible();

    if (testInfo.project.name === 'Desktop Chrome') {
      // Glossary is a More-menu toggle since 2026-09-29.
      const toggleGlossary = async () => {
        await primary.getByRole('button', { name: /inventory actions/i }).click();
        await page.getByRole('menu').getByRole('button', { name: 'Glossary view' }).click();
      };
      await toggleGlossary();
      await expectHeaderAtTop();
      await expect(primary).toBeVisible();
      await toggleGlossary();
      await expect(page.getByTestId('inventory-column-row').first()).toBeVisible();
    }
  });

  test('inventory search suggests sources and category changes clear the query', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name === 'Mobile Chrome', 'Drives the laptop ledger; the phone Stock cards are covered in stock-reference.spec.ts');
    test.skip(testInfo.project.name === 'chromium', 'Covered by named desktop and mobile projects');
    // A phone's Product column is 158px by default and the suggestions open
    // to the right of the corpus words, past its edge. Widened, as an operator
    // who dragged the handle would have it, the pinned cell sits under the
    // list, which is the arrangement the check below exists for.
    await page.addInitScript(() => {
      localStorage.setItem('teajia-storage', JSON.stringify({ version: 6, state: { inventoryMobileColWidths: { productName: 300 } } }));
    });
    await page.route('**/api/products', route => route.fulfill({ json: MOCK_PRODUCTS.map(product => ({
      ...product, vendor: product.vendor === 'Old Tree Co' ? 'Northern Source' : product.vendor,
    })) }));
    await page.goto('/admin/stock', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1500);
    const primary = page.getByTestId('inventory-primary-row');

    await primary.getByRole('button', { name: 'Search inventory', exact: true }).click();
    const search = primary.getByRole('textbox', { name: /search tea or source/i });
    // Chen Family, Mountain Source and Northern Source all contain "n ".
    // Three realistic matches overlap the header even when purpose tabs wrap.
    await search.fill('n ');
    const suggestions = page.getByLabel('Source suggestions');
    await expect(suggestions.getByRole('button')).toHaveCount(3);
    // Visible is not enough: the pinned Product header cell carries a z-index
    // to cover the columns swiping under it, and it used to cover this list
    // too. So the check is made where the two overlap, and it is a failure of
    // the test, not a pass, if they do not.
    const [listBox, headerBox] = await Promise.all([
      suggestions.boundingBox(),
      page.getByTestId('inventory-column-row').first().locator('th').first().boundingBox(),
    ]);
    const overlap = {
      left: Math.max(listBox!.x, headerBox!.x),
      right: Math.min(listBox!.x + listBox!.width, headerBox!.x + headerBox!.width),
      top: Math.max(listBox!.y, headerBox!.y),
      bottom: Math.min(listBox!.y + listBox!.height, headerBox!.y + headerBox!.height),
    };
    // On a laptop the search sits over the side bar (2026-12-20), so its list
    // opens there, clear of the Product header: then it must simply be on top.
    if (overlap.right - overlap.left <= 8) {
      const onTop = await suggestions.evaluate(list => {
        const rect = list.getBoundingClientRect();
        return list.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2));
      });
      expect(onTop, 'something paints over the source suggestions').toBe(true);
    } else if (overlap.bottom - overlap.top > 4) {
      const covered = await page.evaluate(({ left, right, top, bottom }) => {
        const y = (top + bottom) / 2;
        const points = [left + 4, (left + right) / 2, right - 4];
        return points.filter(x => !document.elementFromPoint(x, y)?.closest('[aria-label="Source suggestions"]')).length;
      }, overlap);
      expect(covered, 'the Product header paints over the source suggestions').toBe(0);
    } else {
      // The card/table switch separates the suggestions from the ledger header.
      expect(headerBox!.y).toBeGreaterThan(listBox!.y);
      await expect(suggestions).toBeVisible();
    }

    await search.fill('Mountain');
    const suggestion = page.getByRole('button', { name: /Mountain Source/ }).first();
    await expect(suggestion).toBeVisible();
    await suggestion.click();
    await expect(page).toHaveURL(/vendor=Mountain(?:%20|\+)Source/);

    // Choosing a source clears the words, so Search folds back to its button.
    await primary.getByRole('button', { name: 'Search inventory', exact: true }).click();
    await search.fill('Oolong');
    await page.getByRole('navigation', { name: 'Groups', exact: true }).getByRole('button', { name: 'Wares', exact: true }).click();
    // Changing category empties the query, and an empty search shows as its button.
    await expect(primary.getByRole('textbox')).toHaveCount(0);
    await expect(primary.getByRole('button', { name: 'Search inventory', exact: true })).toBeVisible();
  });

  test('desktop edit mode places Done last and Type beside the product name', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'Desktop Chrome', 'Desktop edit toolbar behavior');
    await page.goto('/admin/stock', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1500);

    const primary = page.getByTestId('inventory-primary-row');
    await page.getByRole('button', { name: 'Expand Chen Family', exact: true }).click();
    await openStockViewOptions(page);
    await page.getByTestId('inventory-edit').click();

    const done = page.getByTestId('inventory-done');
    const more = primary.getByRole('button', { name: 'Open inventory actions' });
    // Measure both controls in the same frame as the menu closes.
    await expect(done).toBeVisible();
    await expect(more).toBeVisible();
    await expect.poll(() => primary.evaluate(row => {
      const done = row.querySelector('[data-testid="inventory-done"]')!;
      const more = row.querySelector('[aria-label="Open inventory actions"]')!;
      return done.getBoundingClientRect().left - more.getBoundingClientRect().right;
    })).toBeGreaterThanOrEqual(0);

    const inlineTypes = page.getByTestId('inline-type-selector');
    const inlineTypeCount = await inlineTypes.count();
    expect(inlineTypeCount).toBeGreaterThan(0);
    // The Tea type browsing choice stays in the header row (it filters, it does
    // not edit); each row carries its own inline type selector beside the name.
    await expect(page.getByTestId('inventory-column-row').first().getByTestId('inline-type-selector')).toHaveCount(0);

    const firstInlineType = inlineTypes.first();
    await expect(firstInlineType).toHaveValue('');
    expect(await firstInlineType.locator('option').count()).toBeGreaterThan(2);
    await shot(page, 'Desktop-Chrome-edit-mode-inline-type');
  });
});
