import { test, expect, type Page } from './fixtures';
import { compassCreatedProducts, expectNoUnhandledCompassApi, installCompassHarness, openCompass } from './helpers/compassHarness';
import { closeRecord, openRecordSection, descriptionText, editDescription } from './helpers/teaRecord';
import { openViewAndSort, showTransferred } from './helpers/libraryView';

const entryId = 'workspace-source-record';
const photo = 'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" width="120" height="120"%3E%3Crect width="120" height="120" fill="%23728b63"/%3E%3C/svg%3E';
const sourceEntry = {
  id: entryId, name: 'Cloud Peak', chinese_name: '云峰', category: 'tea', type: 'Sheng', form: 'Loose',
  year: 2024, origin_region: 'Yunnan', vendor_name: 'Chen Family', status: 'noted',
  notes: 'Source notebook: smoky apricot and a long finish.', description: 'A spring tea from a mountain garden.',
  photos: JSON.stringify([photo]), audio_clips: '[]', price_amount: 70, price_currency: 'Yuan', price_per_unit_grams: 100,
  created_at: '2026-10-01T00:00:00.000Z', updated_at: '2026-10-01T00:00:00.000Z',
};
const unfinishedImport = { batch: { id: 'unfinished-source', title: 'Chen unfinished invoice', review_state: 'pending', state: 'review', created_at: '2026-10-01T00:00:00.000Z' }, sources: [], vendor_groups: [], items: [] };
const visible = (page: Page, testId: string) => page.getByTestId(testId).filter({ visible: true });
const row = (page: Page) => visible(page, `library-entry-${entryId}`);
const record = (page: Page) => visible(page, 'library-entry-detail');
const stockButton = (page: Page) => record(page).getByTestId('tea-panel-actions').getByRole('button', { name: 'Stock', exact: true });


async function noOverflow(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
}
async function openLibrary(page: Page) {
  await openCompass(page);
  await page.getByRole('tab', { name: 'Library', exact: true }).click();
  await expect(row(page)).toBeVisible();
}
async function sourceState(page: Page) {
  return page.evaluate(async id => {
    // @ts-expect-error Vite browser fixture source import.
    const { useTeaCompassStore } = await import('/src/lib/teaCompassStore.ts');
    return useTeaCompassStore.getState().entries.find((entry: any) => entry.id === id);
  }, entryId);
}

test.describe('Library workspace handoffs', () => {
  test.beforeEach(async ({ page }, info) => {
    if (info.project.name.includes('Mobile')) await page.setViewportSize({ width: 393, height: 851 });
    await installCompassHarness(page, { compassEntries: [{ ...sourceEntry, decision: 'selected' }, { ...sourceEntry, id: 'workspace-white', name: 'Silver Needle', type: 'White', origin_region: 'Fuding' }, { ...sourceEntry, id: 'workspace-oolong', name: 'Mountain Oolong', type: 'Oolong', origin_region: 'Alishan' }], purchaseOrders: [{ id: 'workspace-white-order', vendor_name: 'Chen Family', status: 'ordered', display_currency: 'Yuan', items_json: JSON.stringify([{ compass_entry_id: 'workspace-white', name: 'Silver Needle', quantity: 500, priceIsPerGram: true, pricePerUnit: 0.7, currency: 'Yuan' }]) }, { id: 'workspace-oolong-order', vendor_name: 'Chen Family', status: 'ordered', display_currency: 'Yuan', items_json: JSON.stringify([{ compass_entry_id: 'workspace-oolong', name: 'Mountain Oolong', quantity: 100, priceIsPerGram: true, pricePerUnit: 0.7, currency: 'Yuan' }]) }], pendingReceipts: [{ id: 'workspace-accepted-arrival', compass_entry_id: 'workspace-oolong', acquisition_kind: 'purchase', quantity: 60, unit: 'g', status: 'accepted', ledger_id: 'workspace-ledger-arrival', idempotency_key: 'order:workspace-oolong-order:workspace-oolong' }], imports: [unfinishedImport], rates: [{ currency: 'USD', rate_to_usd: 1 }, { currency: 'Yuan', rate_to_usd: 7 }] });
  });
  test.afterEach(async ({ page }) => expectNoUnhandledCompassApi(page));

  test('the quote editor names the original currency and stays clear of weight and decisions', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await openLibrary(page);
    const card = row(page);
    const quote = card.getByRole('button', { name: 'Edit quote in CNY for Cloud Peak' });
    const weight = card.getByRole('button', { name: 'Edit quoted grams for Cloud Peak' });
    const editor = card.getByRole('textbox', { name: 'Edit quote in CNY for Cloud Peak' });
    await page.evaluate(() => document.fonts.ready);
    for (const width of [320, 390, 1280]) {
      await page.setViewportSize({ width, height: 844 });
      await expect(quote).toHaveText('10.00');
      await expect(card.getByText('USD', { exact: true })).toBeVisible();
      await quote.click();
      await expect(editor).toHaveValue('70');
      await expect(card.getByText('Original CNY', { exact: true })).toBeVisible();
      await expect(card.getByText('USD', { exact: true })).toBeHidden();
      const input = (await editor.boundingBox())!;
      const other = (await weight.boundingBox())!;
      const want = (await card.getByRole('button', { name: 'Want', exact: true }).boundingBox())!;
      expect(other.y + other.height).toBeLessThanOrEqual(input.y);
      expect(input.y + input.height).toBeLessThanOrEqual(want.y);
      await editor.fill('125.45');
      await editor.press('Escape');
      await expect(quote).toHaveText('10.00');
      await noOverflow(page);
    }
  });

  test('opens More directly into the same editable record and saves description separately from notes', async ({ page }, info) => {
    // One long walk through the record: three themes of the Library, every tab, and two saves.
    test.slow();
    await openLibrary(page);
    // Per gram is a bare number in the display currency (libraryCardAmounts).
    await expect(row(page).locator('span:text-is("Per gram") + strong')).toHaveText('0.1');
    // A chosen tea, and an ordered one, has Want lit on its card; the quantities live in the record's Orders section.
    for (const id of [entryId, 'workspace-white', 'workspace-oolong']) {
      await expect(visible(page, `library-entry-${id}`).getByRole('button', { name: 'Want', exact: true })).toHaveAttribute('aria-pressed', 'true');
    }
    await visible(page, 'library-entry-workspace-oolong').getByRole('button', { name: 'Add information for Mountain Oolong', exact: true }).click();
    const oolongOrders = await openRecordSection(page, 'Purchasing');
    await expect(oolongOrders).toContainText(/Ordered\s*100/);
    await expect(oolongOrders).toContainText(/Received\s*60/);
    await expect(oolongOrders).toContainText(/Incoming\s*40/);
    await closeRecord(page);
    await expect(row(page).getByRole('button', { name: /Save|Carry|Pass|Add to/ })).toHaveCount(0);
    for (const theme of ['light', 'dark']) {
      await page.evaluate(value => localStorage.setItem('teajia_theme', value), theme);
      await page.goto('/admin/curate-parts?tab=library', { waitUntil: 'domcontentloaded' });
      await expect(page.getByRole('tab', { name: 'Library', exact: true })).toHaveAttribute('aria-selected', 'true');
      await expect(row(page)).toBeVisible();
      await noOverflow(page);
      await page.screenshot({ path: `/tmp/library-workspace-${info.project.name.includes('Mobile') ? 'phone393' : 'desktop'}-${theme}.png`, fullPage: true, animations: 'disabled' });
    }
    await row(page).getByRole('button', { name: 'Add information for Cloud Peak', exact: true }).click();
    await expect(record(page)).toBeVisible();
    // From a card the record opens in the Tea details sheet, whose title row is
    // the record's fixed header; it stays compact and does not scroll away.
    const header = page.getByRole('dialog', { name: 'Tea details' }).getByRole('heading', { name: 'Tea details' });
    // Adding a note is the first thing on the Notes tab; the full notes field sits below it.
    await openRecordSection(page, 'Source material');
    // Measured once the sheet has finished sliding in.
    await expect.poll(async () => { const a = await header.boundingBox(); await page.waitForTimeout(150); const b = await header.boundingBox(); return a && b && Math.abs(a.y - b.y) < 0.5; }).toBe(true);
    const headerBox = await header.boundingBox();
    expect(headerBox!.height).toBeLessThanOrEqual(80);
    // Talk is the line; Type opens a box only when asked (Tea details, 2026-12-15).
    await expect(record(page).getByRole('button', { name: 'Type', exact: true })).toBeVisible();
    // Taste is on the record's own row and again on the tea's path; either opens the tasting.
    await expect(record(page).getByTestId('tea-record-scroll').getByRole('button', { name: 'Taste', exact: true }).first()).toBeVisible();
    // Stock is one of the record's six actions, once.
    await expect(stockButton(page)).toHaveCount(1);
    await page.screenshot({ path: `/tmp/library-workspace-${info.project.name.includes('Mobile') ? 'phone393' : 'desktop'}-record-top.png`, fullPage: false, animations: 'disabled' });
    await record(page).getByRole('button', { name: 'Type', exact: true }).click();
    await record(page).getByRole('textbox', { name: 'Add a note', exact: true }).fill('The farmer picked this before the spring rain.');
    await record(page).getByRole('button', { name: 'Keep these words', exact: true }).click();
    await expect(record(page).getByText('Note added to this tea.', { exact: true })).toBeVisible();
    await openRecordSection(page, 'Source material');
    await expect(record(page).getByRole('button', { name: 'Edit this note', exact: true })).toHaveText('The farmer picked this before the spring rain.');
    await expect(record(page).getByRole('textbox', { name: 'Notes', exact: true })).toHaveValue(sourceEntry.notes);
    const photos = await openRecordSection(page, 'Tea photos');
    await expect(photos.getByAltText('Photo 1').first()).toBeVisible();
    await openRecordSection(page, 'Story & description');
    await editDescription(page, 'Edited description with a clear origin and harvest.');
    await expect.poll(async () => (await sourceState(page))?.description).toBe('Edited description with a clear origin and harvest.');
    expect((await sourceState(page))?.notes).toBe(sourceEntry.notes);
    expect((await sourceState(page))?.photos).toEqual([photo]);
    await record(page).getByRole('textbox', { name: 'Notes', exact: true }).fill('Updated field notes, independent of the public description.');
    await record(page).getByRole('textbox', { name: 'Notes', exact: true }).press('Tab');
    await expect.poll(async () => (await sourceState(page))?.notes).toBe('Updated field notes, independent of the public description.');
    expect((await sourceState(page))?.description).toBe('Edited description with a clear origin and harvest.');
    await noOverflow(page);
    await record(page).getByTestId('tea-record-scroll').evaluate(element => { element.scrollTop = element.scrollHeight; });
    await stockButton(page).scrollIntoViewIfNeeded();
    await page.screenshot({ path: `/tmp/library-workspace-${info.project.name.includes('Mobile') ? 'phone393' : 'desktop'}-record-footer.png`, fullPage: false, animations: 'disabled' });
    expect((await header.boundingBox())!.y).toBeCloseTo(headerBox!.y, 0);
    // One screen (round 8): the sheet fits a phone, so the talk line can stay in view; only the header must hold still.
    if (info.project.name.includes('Mobile')) {
      const footerAction = await stockButton(page).boundingBox();
      // The open sheet hides the page from the accessibility tree, so find the bar by its markup.
      // The full Tea details sheet hides the bottom bar while open; when a bar shows, nothing sits under it.
      const nav = page.locator('nav[aria-label="Main navigation"]').filter({ visible: true });
      expect(footerAction).not.toBeNull();
      if (await nav.count()) {
        const bottomNav = await nav.boundingBox();
        expect(footerAction!.y + footerAction!.height).toBeLessThanOrEqual(bottomNav!.y + 1);
      }
    }
    await closeRecord(page);
    await expect(row(page)).toBeVisible();
  });

  test('keeps import work under Add and remembers the display currency and weight basis', async ({ page }) => {
    await openLibrary(page);
    await expect(page.getByRole('button', { name: 'Open Chen unfinished invoice' })).toBeHidden();
    await page.getByRole('button', { name: 'Add to Library' }).filter({ visible: true }).click();
    await expect(page.getByRole('button', { name: 'Open Chen unfinished invoice' })).toBeVisible();
    await expect(page.getByRole('button', { name: /Several teas at once/ })).toBeVisible();
    await page.keyboard.press('Escape');
    // The display currency is one choice in Price display; cards always compare per gram.
    const perGram = row(page).locator('span:text-is("Per gram") + strong');
    await expect(perGram).toHaveText('0.1');
    // On a phone the price currency sits in the View sheet; the desktop keeps its $ button.
    const priceButton = page.getByRole('button', { name: 'Price display settings' }).filter({ visible: true });
    if (!(await priceButton.count())) await openViewAndSort(page);
    await page.getByRole('button', { name: 'Price display settings' }).filter({ visible: true }).click();
    await page.getByRole('dialog', { name: 'Price display' }).getByRole('button', { name: /^CNY/ }).click();
    await page.keyboard.press('Escape');
    // 70 Yuan for 100 g is 0.7 a gram in yuan, where it was 0.1 in dollars at 7 to 1.
    await expect(perGram).toHaveText('0.7');
    await page.goto('/admin/curate-parts?tab=library', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('tab', { name: 'Library', exact: true })).toHaveAttribute('aria-selected', 'true');
    await expect(perGram).toHaveText('0.7');
    await noOverflow(page);
  });

  test('explicit promotion leaves the active Library and retains its same shared record under Transferred', async ({ page }) => {
    await openLibrary(page);
    await row(page).getByRole('button', { name: 'Add information for Cloud Peak', exact: true }).click();
    await stockButton(page).click();
    await expect.poll(() => compassCreatedProducts(page).length).toBe(1);
    await expect.poll(async () => (await sourceState(page))?.draftProductId).toBe(`product-${entryId}`);
    await closeRecord(page);
    // A transferred tea stays discoverable in All (BrowseView.scope.test.tsx) and is
    // also listed on its own under Transferred.
    await expect(row(page)).toBeVisible();
    await showTransferred(page, true);
    await expect(row(page)).toBeVisible();
    await expect(page.getByText('Silver Needle', { exact: true }).filter({ visible: true })).toHaveCount(0);
    await row(page).getByRole('button', { name: 'Add information for Cloud Peak', exact: true }).click();
    await openRecordSection(page, 'Source material');
    await expect(record(page).getByRole('textbox', { name: 'Notes', exact: true })).toHaveValue(sourceEntry.notes);
    await expect(record(page).getByTestId('tea-panel-actions').getByRole('button', { name: /In Stock/ })).toBeVisible();
    const photos = await openRecordSection(page, 'Tea photos');
    await expect(photos.getByAltText('Photo 1').first()).toBeVisible();
    await noOverflow(page);
  });
});

test('The Stock panel shows the same next step as the tea in the Library', async ({ page }, info) => {
  if (info.project.name.includes('Mobile')) await page.setViewportSize({ width: 393, height: 851 });
  const productId = 'inventory-path';
  await installCompassHarness(page, { compassEntries: [{ ...sourceEntry, draft_product_id: productId }], products: [{
    id: productId, source_compass_entry_id: entryId, product_name: 'Cloud Peak', given_name: 'Cloud Peak', type: 'Sheng', form: 'Loose', year: 2024,
    origin_country: 'China', origin_region: 'Yunnan', stock_grams: 100, stock_known_at: '2026-10-01T00:00:00.000Z',
    cost_amount: 70, cost_currency: 'Yuan', cost_per_gram_usd: 0.1, retail_price_per_gram_usd: 0.3,
    status: 'Draft', inventory_purpose: 'working', tasting_source: 'common', description: '',
    vendor: 'Chen Family', is_public: 0, shown_in_shop: 0, can_reorder: 1, shipping_rate_per_kg: null,
  }] });
  await page.goto(`/admin/stock?panel=${productId}`, { waitUntil: 'domcontentloaded' });
  const stockLine = page.getByTestId('stock-path-line').filter({ visible: true });
  await expect(stockLine).toBeVisible({ timeout: 15_000 });
  const stockNext = (await stockLine.getByText(/^Next:/).first().innerText()).split(' · ')[0];
  expect(stockNext).toMatch(/^Next: /);
  await page.getByTestId('inventory-open-tea-record').filter({ visible: true }).click();
  await expect(page).toHaveURL(new RegExp(`view=samples&panel=curate%3A${entryId}`));
  const libraryLine = page.getByTestId('tea-path').filter({ visible: true }).first();
  await expect(libraryLine).toContainText(stockNext);
});

test('Inventory opens the same source record through the Library route', async ({ page }, info) => {
  if (info.project.name.includes('Mobile')) await page.setViewportSize({ width: 393, height: 851 });
  const productId = 'inventory-cloud';
  await installCompassHarness(page, { compassEntries: [{ ...sourceEntry, draft_product_id: productId }], products: [{
    id: productId, source_compass_entry_id: entryId, product_name: 'Cloud Peak', given_name: 'Cloud Peak', type: 'Sheng', form: 'Loose', year: 2024,
    origin_country: 'China', origin_region: 'Yunnan', stock_grams: 100, stock_known_at: '2026-10-01T00:00:00.000Z',
    cost_amount: 70, cost_currency: 'Yuan', cost_per_gram_usd: 0.1, retail_price_per_gram_usd: 0.3,
    status: 'Draft', inventory_purpose: 'working', tasting_source: 'common', description: sourceEntry.description,
    vendor: 'Chen Family', is_public: 0, shown_in_shop: 0, can_reorder: 1, shipping_rate_per_kg: null,
  }] });
  await page.goto(`/admin/stock?panel=${productId}`, { waitUntil: 'domcontentloaded' });
  const sourceAction = page.getByTestId('inventory-open-tea-record').filter({ visible: true });
  await expect(sourceAction).toBeVisible({ timeout: 15_000 });
  await expect(sourceAction).toHaveAttribute('data-compass-entry-id', entryId);
  await sourceAction.click();
  await expect(page).toHaveURL(new RegExp(`view=samples&panel=curate%3A${entryId}`));
  await expect(record(page)).toBeVisible();
  await openRecordSection(page, 'Source material');
  await expect(record(page).getByRole('textbox', { name: 'Notes', exact: true })).toHaveValue(sourceEntry.notes);
  await openRecordSection(page, 'Story & description');
  await expect(descriptionText(page)).toHaveText(sourceEntry.description);
  await noOverflow(page);
  // Closing the record returns to the tea it was opened from.
  await page.getByRole('button', { name: 'Close', exact: true }).filter({ visible: true }).first().click();
  await expect(page).toHaveURL(new RegExp(`panel=${productId}`));
  await expectNoUnhandledCompassApi(page);
});
