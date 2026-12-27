/** The default Source form ('flow'): what the owner asked of it, held on a phone.
 *  He captures a tea standing in a shop, so the decision must be on the first
 *  screen once a price is typed, and order and receipt actions open in context. */
import { test, expect, tapFloor } from './fixtures';
import { expectNoUnhandledCompassApi, installCompassHarness, openCompass } from './helpers/compassHarness';

test.describe('Curate Source form, default layout', () => {
  test.beforeEach(async ({ page }) => {
    await installCompassHarness(page);
    await page.setViewportSize({ width: 390, height: 844 });
  });
  test.afterEach(async ({ page }) => expectNoUnhandledCompassApi(page));

  const fill = async (page: import('@playwright/test').Page) => {
    await openCompass(page);
    await page.getByPlaceholder('Tea name').filter({ visible: true }).fill('Dahongpao Reserve');
    await page.getByPlaceholder('Price').filter({ visible: true }).fill('420');
    await page.getByPlaceholder('Grams').filter({ visible: true }).fill('250');
  };
  const button = (page: import('@playwright/test').Page, name: string) =>
    page.getByRole('button', { name, exact: true }).filter({ visible: true }).first();

  // The decision is one Reject and Want pair (the Curate redesign); neither lit is no answer yet.
  const pair = (page: import('@playwright/test').Page) =>
    page.getByRole('group', { name: 'Want or reject this tea' }).filter({ visible: true }).first();

  test('an unmatched tea name leaves the type control tappable', async ({ page }) => {
    await openCompass(page);
    await page.getByPlaceholder('Tea name').filter({ visible: true }).fill('Fixture New Tea 7029');
    const type = page.getByTestId('curate-type-control').filter({ visible: true });
    await type.click();
    await button(page, 'Oolong').click();
    await expect(type).toHaveText('Oolong');
  });

  test('with a price typed, capture and the decision are on the first screen', async ({ page }) => {
    await fill(page);
    for (const name of ['Reject', 'Want']) {
      await expect(pair(page).getByRole('button', { name, exact: true })).toBeInViewport({ ratio: 1 });
    }
    for (const name of ['Draft supplier order', 'Sample']) {
      await expect(button(page, name)).toBeInViewport({ ratio: 1 });
    }
    await expect(page.getByRole('button', { name: 'Save tea', exact: true }).filter({ visible: true }).first()).toBeInViewport({ ratio: 1 });
    await expect(page.getByRole('button', { name: /photo/i }).filter({ visible: true }).first()).toBeInViewport({ ratio: 1 });
    await expect(page.getByRole('button', { name: /^Taste/ }).filter({ visible: true }).first()).toBeInViewport({ ratio: 1 });
    await expect(button(page, 'Record a note')).toBeInViewport({ ratio: 1 });
  });

  test('a narrow phone shows the full supplier quote alongside its currency and weight', async ({ page }) => {
    await fill(page);
    const price = page.getByPlaceholder('Price').filter({ visible: true });
    const grams = page.getByPlaceholder('Grams').filter({ visible: true });
    await price.fill('1234.56');
    await grams.fill('250.125');
    await grams.blur();
    await page.evaluate(() => document.fonts.ready);
    for (const width of [320, 375, 390, 430, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 844 });
      await expect(price).toHaveValue('1234.56');
      await expect(grams).toHaveValue('250.125');
      for (const field of [price, grams]) {
        await expect(field).toHaveAttribute('inputmode', 'decimal');
        await expect(field).toHaveAttribute('step', 'any');
        await expect.poll(() => field.evaluate(el => el.scrollWidth - el.clientWidth), { message: 'Entire figure fits at ' + width }).toBeLessThanOrEqual(1);
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    }
  });

  test('a supplier preview distinguishes a blank quote from zero and keeps cents', async ({ page }) => {
    await openCompass(page);
    await page.getByPlaceholder('Tea name').filter({ visible: true }).fill('Tieguanyin');
    const price = page.getByPlaceholder('Price').filter({ visible: true });
    await page.getByPlaceholder('Grams').filter({ visible: true }).fill('250');
    await button(page, 'Draft supplier order').click();
    const total = page.getByTestId('supplier-order-total').filter({ visible: true });
    await expect(total).toHaveCount(0);
    await page.getByLabel('Purchase quantity').filter({ visible: true }).fill('250');
    await price.fill('0');
    await expect(total).toHaveText('= 0.00 Yuan');
    await price.fill('125.45');
    await expect(total).toHaveText('= 125.45 Yuan');
  });

  test('the decision comes after the tea and its notes, with Save tea last', async ({ page }) => {
    await fill(page);
    const y = async (locator: import('@playwright/test').Locator) => (await locator.boundingBox())!.y;
    const x = async (locator: import('@playwright/test').Locator) => (await locator.boundingBox())!.x;
    const name = await y(page.getByPlaceholder('Tea name').filter({ visible: true }));
    const notes = await y(button(page, 'Record a note'));
    const decision = await y(pair(page));
    const buy = button(page, 'Draft supplier order');
    const done = page.getByRole('button', { name: 'Save tea', exact: true }).filter({ visible: true }).first();
    expect(name).toBeLessThan(notes);
    expect(notes).toBeLessThan(decision);
    expect(decision).toBeLessThan(await y(buy));
    // Taste, Sample and Order on one row, then Save on the last.
    expect(await x(button(page, 'Taste'))).toBeLessThan(await x(button(page, 'Sample')));
    expect(await x(button(page, 'Sample'))).toBeLessThan(await x(buy));
    expect(await y(buy)).toBeLessThan(await y(done));
  });

  test('saving a tasting keeps the decision in place and the rating editable', async ({ page }) => {
    await fill(page);
    const decision = page.getByTestId('curate-cluster-decide').filter({ visible: true });
    const before = (await decision.boundingBox())!.y;

    await page.getByTestId('curate-taste-button').filter({ visible: true }).click();
    await page.getByRole('button', { name: 'Open your impression', exact: true }).click();
    await page.getByRole('button', { name: 'Love', exact: true }).click();
    await page.getByRole('button', { name: 'Leave tasting', exact: true }).click();

    const rating = page.getByRole('radiogroup', { name: 'Quality rating' });
    await expect(rating).toBeVisible();
    expect((await decision.boundingBox())!.y).toBeCloseTo(before, 0);
    expect((await rating.boundingBox())!.y).toBeGreaterThan((await decision.boundingBox())!.y);
    const nine = rating.getByRole('radio', { name: '9', exact: true });
    await nine.click();
    await expect(nine).toHaveAttribute('aria-checked', 'true');
  });

  test('desktop keeps one compact tasting summary and edits its rating in the tasting screen', async ({ page }, info) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await fill(page);
    await page.getByTestId('curate-taste-button').filter({ visible: true }).click();
    await button(page, 'Open your impression').click();
    await button(page, 'Love').click();
    await button(page, 'Rate 8 out of 10').click();
    await page.getByRole('button', { name: /^(Leave tasting|Close)$/ }).filter({ visible: true }).click();

    const summary = page.getByTestId('curate-taste-button').filter({ visible: true });
    await expect(summary.getByText('Tasting 8/10', { exact: true })).toBeVisible();
    await expect(page.getByRole('radiogroup', { name: 'Quality rating' }).filter({ visible: true })).toHaveCount(0);
    await expect(button(page, 'Save tea')).toBeInViewport();
    // A weight is one tap on the slider's marks.
    await button(page, '500 grams').click();
    // The typed weight, not the slider beside it that shares its name.
    await expect(page.getByRole('spinbutton', { name: 'Grams', exact: true }).filter({ visible: true })).toHaveValue('500');
    await page.screenshot({ path: info.outputPath('desktop-source.png') });
  });

  test('Draft supplier order answers where it was tapped', async ({ page }) => {
    await fill(page);
    await button(page, 'Draft supplier order').click();
    await expect(page.getByLabel('Purchase quantity').filter({ visible: true })).toBeInViewport();
  });

  test('Sample in hand needs no weight, offers the optional weighing, and no purchase form', async ({ page }) => {
    await fill(page);
    await button(page, 'Sample').click();
    await button(page, 'It is here').click();
    await expect(page.getByText('Sample in hand. Taste it when you like; it never has to be weighed.').filter({ visible: true })).toBeVisible();
    const quantity = page.getByLabel('Received quantity').filter({ visible: true });
    await expect(quantity).toBeInViewport();
    await expect(quantity).toHaveValue('');
    await expect(page.getByLabel('Inventory purpose').filter({ visible: true })).toHaveCount(0);
  });

  test('adding a photo saves it independently of optional label scanning', async ({ page }) => {
    let scans = 0;
    await page.route('**/api/extract-from-image', async route => {
      scans++;
      await route.fulfill({ status: 503, json: { error: 'no_ai_provider' } });
    });
    await openCompass(page);
    const upload = { name: 'tea-label.svg', mimeType: 'image/svg+xml', buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16"><rect width="16" height="16" fill="#8a6d4b"/></svg>') };
    const photo = page.waitForEvent('filechooser');
    await button(page, 'Add photo').click();
    await (await photo).setFiles(upload);
    await expect(button(page, 'Frame photo 1')).toBeVisible();
    expect(scans).toBe(0);

    await button(page, 'Scan label').click();
    const labelPhoto = page.waitForEvent('filechooser');
    await button(page, 'Choose label photo').click();
    await (await labelPhoto).setFiles(upload);
    await expect(page.getByText('Label scan unavailable', { exact: true }).filter({ visible: true })).toBeVisible();
    expect(scans).toBe(1);
    await expect(button(page, 'Frame photo 2')).toBeVisible();
  });

  test('the where header is one row, and Share sits on the details row', async ({ page }) => {
    await openCompass(page);
    const header = page.getByTestId('curate-supplier-header').filter({ visible: true }).first();
    const parts = [
      header.getByRole('button', { name: /^Vendor/ }),
      header.getByRole('button', { name: 'Source context', exact: true }),
      header.getByRole('button', { name: 'Start a new entry', exact: true }),
    ];
    const middles: number[] = [];
    for (const part of parts) {
      const box = (await part.first().boundingBox())!;
      expect(box.height).toBeGreaterThanOrEqual(tapFloor());
      middles.push(box.y + box.height / 2);
    }
    expect(Math.max(...middles) - Math.min(...middles)).toBeLessThanOrEqual(4);
    await expect(header.getByRole('button', { name: 'Share', exact: true })).toHaveCount(0);
    const share = page.getByTestId('curate-details-row').filter({ visible: true }).getByRole('button', { name: 'Share', exact: true });
    await expect(share).toBeVisible();
  });

  test('a Library photo opens its reversible framing editor', async ({ page }) => {
    const now = new Date().toISOString();
    await page.route('https://img.test/**', (route) => route.fulfill({ status: 200, contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"><rect width="8" height="8" fill="#8a6d4b"/></svg>' }));
    await installCompassHarness(page, { compassEntries: [{
      id: 'photo-tea', category: 'tea', status: 'noted', name: 'Yiwu Gushu Spring', type: 'Sheng', year: '2021', vendor_name: 'Hazel Wen',
      notes: '', photos: JSON.stringify(['https://img.test/one.svg', 'https://img.test/two.svg']), audio_clips: '[]', created_at: now, updated_at: now,
    }] });
    await page.goto('/admin/curate-parts?tab=library', { waitUntil: 'domcontentloaded' });
    const card = page.getByTestId('library-entry-photo-tea').filter({ visible: true }).first();
    await expect(card.getByTestId('library-photo-thumb')).toContainText('2', { timeout: 15_000 });
    await card.getByRole('button', { name: /^Photos for/ }).click();
    const editor = page.getByRole('dialog', { name: 'Frame photo', exact: true });
    await expect(editor).toBeVisible();
    await expect(editor.getByRole('button', { name: 'Square', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await expect(editor.locator('.reactEasyCrop_Image')).toHaveJSProperty('naturalWidth', 8);
    await editor.getByRole('button', { name: 'Cancel', exact: true }).click();
    await expect(editor).toHaveCount(0);
  });

  test('the earlier form is still there at its own address', async ({ page }) => {
    await openCompass(page, 'classic');
    await expect(page.getByRole('button', { name: 'Add tasting profile', exact: true })).toBeVisible();
  });
});
