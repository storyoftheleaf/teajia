import { test, expect } from './fixtures';
import { compassRequestCount, expectNoUnhandledCompassApi, installCompassHarness, openCompass } from './helpers/compassHarness';

const CART_ITEM = { id: 'compass-tea-1', name: '1998 Dong Ding', chineseName: '凍頂', type: 'Oolong', vendorName: 'Chen Family', grams: 10, compassEntryId: 'compass-tea-1' };

test.describe('Sample workflows remain reachable outside the capture method row', () => {
  test.afterEach(async ({ page }) => expectNoUnhandledCompassApi(page));

  test('typing through a preset preserves every digit, a measured zero and an unweighed bag', async ({ page }) => {
    await installCompassHarness(page);
    await page.goto('/admin/compass?sampleOrder=manage');
    const workspace = page.getByRole('dialog', { name: 'Samples workspace' });
    await workspace.getByRole('button', { name: 'New batch' }).click();
    await workspace.getByPlaceholder('e.g. July Wuyi samples').fill('Sample measurements');
    await workspace.getByRole('button', { name: 'Create batch' }).click();
    await workspace.getByRole('button', { name: 'Add', exact: true }).click();
    const sheet = workspace.getByRole('dialog', { name: 'Add sample' });
    const grams = sheet.getByRole('textbox', { name: 'Grams' });
    const submit = sheet.getByRole('button', { name: 'Add sample' });
    const portions = [['Dong Ding', '58'], ['Mao Feng', '9.375'], ['Jin Jun Mei', ''], ['Rou Gui', '0']];
    for (const [name, value] of portions) {
      await sheet.getByLabel(/Tea Name/).fill(name);
      await expect(grams).toHaveValue('');
      if (name === 'Dong Ding') {
        await grams.fill('876');
        await expect(submit).toBeDisabled();
        await sheet.getByRole('button', { name: '10g', exact: true }).click();
      }
      if (value) await grams.pressSequentially(value);
      await expect(grams).toHaveValue(value);
      await submit.click();
      await expect(sheet.getByLabel(/Tea Name/)).toHaveValue('');
    }
    await page.keyboard.press('Escape');
    await expect(sheet).toBeHidden();
    const readWeights = () => page.evaluate(() => {
      const saved = JSON.parse(localStorage.getItem('teajia-samples') || '{}').state.samples;
      return Object.fromEntries(saved.map((s: { name: string; grams: number | null }) => [s.name, s.grams]));
    });
    const expected = { 'Dong Ding': 58, 'Mao Feng': 9.375, 'Jin Jun Mei': null, 'Rou Gui': 0 };
    await expect.poll(readWeights).toMatchObject(expected);
    const editTea = workspace.getByRole('button', { name: 'Edit Dong Ding', exact: true });
    await editTea.click();
    const edit = workspace.getByRole('dialog', { name: 'Edit sample' });
    const custom = edit.getByRole('textbox', { name: 'Grams' });
    await expect(custom).toHaveValue('58');
    await custom.fill('');
    await custom.pressSequentially('8.25');
    await custom.press('Tab');
    await expect.poll(readWeights).toMatchObject({ ...expected, 'Dong Ding': 8.25 });
    await expect(edit.getByLabel('Name', { exact: true })).toHaveValue('Dong Ding');
    for (const label of ['Chinese name', 'Year', 'Region', 'Notes']) await expect(edit.getByLabel(label, { exact: true })).toHaveCount(1);
    await page.keyboard.press('Escape');
    await expect(edit).toBeHidden();
    await expect(editTea).toBeFocused();
  });

  test('Quick Add keeps the supplier, shows the first portion and counts only tasted teas', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await installCompassHarness(page);
    await page.goto('/admin/compass?sampleOrder=manage');
    const workspace = page.getByRole('dialog', { name: 'Samples workspace' });
    await workspace.getByRole('button', { name: 'New batch' }).click();
    await workspace.getByPlaceholder('e.g. July Wuyi samples').fill('Wuyi in spring');
    await workspace.getByRole('button', { name: 'Create batch' }).click();
    await workspace.getByRole('button', { name: 'Add', exact: true }).click();
    const sheet = workspace.getByRole('dialog', { name: 'Add sample' });
    await sheet.getByPlaceholder('Type a name').fill('Chen');
    await sheet.getByRole('button', { name: /Chen Family/ }).first().click();
    await expect(sheet.getByRole('status')).toContainText('supplier for this empty batch');
    const name = sheet.getByLabel(/Tea Name/);
    const submit = sheet.getByRole('button', { name: 'Add sample' });
    await name.fill('Rou Gui');
    await submit.click();
    await expect(name).toHaveValue('');
    await sheet.getByRole('button', { name: 'Clear supplier' }).click();
    await name.fill('Shui Xian');
    await expect(submit).toBeDisabled();
    await name.press('Enter');
    await expect(sheet.getByRole('alert')).toContainText('Chen Family');
    await sheet.getByRole('button', { name: 'Use batch supplier' }).click();
    await expect(name).toHaveValue('Shui Xian');
    await expect(name).toBeFocused();
    await expect(submit).toBeEnabled();
    await sheet.getByRole('button', { name: 'Close', exact: true }).click();
    await expect(sheet).toBeHidden();
    await expect.poll(() => page.evaluate(() => {
      const { sampleSets, samples } = JSON.parse(localStorage.getItem('teajia-samples') || '{}').state;
      return samples.length === 1 && samples[0].synced && sampleSets[0].sourceId;
    })).toBe('vendor-chen');

    const edit = workspace.getByRole('button', { name: 'Edit Rou Gui' });
    await expect(edit).toBeInViewport({ ratio: 1 });
    await expect.poll(() => edit.evaluate(el => {
      const rect = el.getBoundingClientRect();
      return el.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2));
    })).toBe(true);
    const remove = workspace.getByRole('button', { name: 'Delete Rou Gui', exact: true });
    await remove.click();
    const confirm = workspace.getByRole('group', { name: 'Delete Rou Gui?' });
    await expect(confirm.getByRole('button', { name: 'Confirm delete Rou Gui' })).toHaveText('Delete sample');
    await confirm.getByRole('button', { name: 'Cancel' }).click();
    await expect(remove).toBeFocused();
    const filters = workspace.getByRole('group', { name: 'Filter samples by status' });
    await expect(filters.getByRole('button')).toHaveCount(2);
    await filters.getByRole('button', { name: 'Untasted' }).click();
    await workspace.getByTitle('Click to change status').click();
    await expect(filters.getByRole('button', { name: 'Untasted' })).toHaveAccessibleDescription('0 samples');
    await filters.getByRole('button', { name: 'All' }).click();
    await expect(edit).toBeVisible();
    await workspace.getByRole('button', { name: 'Back to batches' }).click();
    const card = workspace.getByRole('button', { name: /Wuyi in spring/ });
    await expect(card).toContainText('1 / 1 tasted');
    await card.click();
    await edit.click();
    const dialog = workspace.getByRole('dialog', { name: 'Edit sample' });
    await dialog.getByRole('button', { name: 'Received', exact: true }).click();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await workspace.getByRole('button', { name: 'Back to batches' }).click();
    await expect(card).toContainText('0 / 1 tasted');
  });

  test('a late first save keeps the editor open while typing a decimal', async ({ page }) => {
    await installCompassHarness(page);
    let release!: () => void;
    const pending = new Promise<void>(resolve => { release = resolve; });
    await page.route('**/api/admin/samples', async route => {
      if (route.request().method() === 'POST') await pending;
      await route.fallback();
    });
    await page.goto('/admin/compass?sampleOrder=manage');
    const workspace = page.getByRole('dialog', { name: 'Samples workspace' });
    const editTea = workspace.getByRole('button', { name: 'Edit Da Hong Pao' });
    const edit = workspace.getByRole('dialog', { name: 'Edit sample' });
    const grams = edit.getByLabel('Grams', { exact: true });
    try {
      await workspace.getByRole('button', { name: 'New batch' }).click();
      await workspace.getByPlaceholder('e.g. July Wuyi samples').fill('Late confirmation');
      await workspace.getByRole('button', { name: 'Create batch' }).click();
      const sheet = workspace.getByRole('dialog', { name: 'Add sample' });
      await workspace.getByRole('button', { name: 'Add', exact: true }).click();
      await sheet.getByLabel(/Tea Name/).fill('Da Hong Pao');
      await sheet.getByRole('button', { name: 'Add sample' }).click();
      await expect(sheet.getByLabel(/Tea Name/)).toHaveValue('');
      await page.keyboard.press('Escape');
      await expect(sheet).toBeHidden();
      await editTea.click();
      await grams.fill('8.');
    } finally {
      release();
    }
    const portion = () => page.evaluate(() => JSON.parse(localStorage.getItem('teajia-samples') || '{}').state.samples[0]);
    await expect.poll(portion).toMatchObject({ synced: true, name: 'Da Hong Pao' });
    await expect(grams).toBeFocused();
    await expect(grams).toHaveValue('8.');
    await grams.pressSequentially('25');
    await grams.press('Tab');
    await expect.poll(portion).toMatchObject({ grams: 8.25 });
    await page.keyboard.press('Escape');
    await expect(edit).toBeHidden();
    await expect(editTea).toBeFocused();
  });

  test('add, import and cost sheets keep focus and submit a gift once on a short screen', async ({ page, isMobile }) => {
    if (isMobile) await page.setViewportSize({ width: 320, height: 568 });
    await installCompassHarness(page);
    page.on('dialog', dialog => dialog.accept());
    const writes: Record<string, unknown>[] = [];
    let release!: () => void;
    const pending = new Promise<void>(resolve => { release = resolve; });
    await page.route('**/api/products', async route => {
      if (route.request().method() !== 'POST') return route.fallback();
      writes.push(route.request().postDataJSON());
      await pending;
      await route.fulfill({ json: { id: 'fixture-gift' } });
    });
    await page.goto('/admin/compass?sampleOrder=manage');
    const workspace = page.getByRole('dialog', { name: 'Samples workspace' });
    await workspace.getByRole('button', { name: 'New batch' }).click();
    await workspace.getByPlaceholder('e.g. July Wuyi samples').fill('Wuyi gift');
    await workspace.getByRole('button', { name: 'Create batch' }).click();
    const fromLibrary = workspace.getByRole('button', { name: 'Import from Library' });
    await fromLibrary.click();
    const library = workspace.getByRole('dialog', { name: 'Import from Library' });
    await expect(library.getByRole('button', { name: 'Close', exact: true })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(library).toBeHidden();
    await expect(fromLibrary).toBeFocused();
    const add = workspace.getByRole('button', { name: 'Add', exact: true });
    await add.click();
    const sheet = workspace.getByRole('dialog', { name: 'Add sample' });
    await sheet.getByLabel(/Tea Name/).fill('Shui Xian');
    const submit = sheet.getByRole('button', { name: 'Add sample' });
    if (isMobile) await submit.tap();
    else await submit.click();
    await expect(sheet.getByLabel(/Tea Name/)).toHaveValue('');
    await expect(sheet.getByLabel(/Tea Name/)).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(sheet).toBeHidden();
    await expect(add).toBeFocused();
    await page.evaluate(() => window.dispatchEvent(new Event('online')));
    await expect.poll(() => page.evaluate(() => {
      const { samples, sampleSets } = JSON.parse(localStorage.getItem('teajia-samples') || '{}').state;
      const tea = samples.find((sample: { name: string }) => sample.name === 'Shui Xian');
      return tea?.synced && sampleSets.find((set: { id: string }) => set.id === tea.setId)?.name;
    })).toBe('Wuyi gift');
    const status = workspace.getByTitle('Click to change status').first();
    for (let i = 0; i < 8 && !/^favorite/i.test((await status.innerText()).trim()); i++) await status.click();
    await workspace.getByTitle('Graduate to inventory').first().click();
    const prompt = workspace.getByRole('dialog', { name: 'What did this cost?' });
    const price = prompt.getByLabel('Price paid');
    await expect(price).toBeFocused();
    await price.press('Enter');
    await expect(prompt.getByRole('alert')).toContainText('Leaving it empty is not an answer.');
    expect(writes).toHaveLength(0);
    await price.fill('0');
    try {
      await price.press('Enter');
      await expect.poll(() => writes.length).toBe(1);
      await price.press('Enter');
      await page.keyboard.press('Escape');
      await expect(prompt.getByRole('button', { name: 'Adding' })).toBeDisabled();
    } finally {
      release();
    }
    await expect(prompt).toBeHidden();
    expect(writes).toEqual([expect.objectContaining({ cost_amount: 0, cost_currency: 'Yuan' })]);
    await expect(workspace).toBeVisible();
  });
  test("Stock's Samples opens the batches from its own word, ready to use", async ({ page }, testInfo) => {
    await installCompassHarness(page);
    await page.goto('/admin/stock?view=samples', { waitUntil: 'domcontentloaded' });
    // On the phone the word sits in View options, which must give its place to the sheet.
    if (testInfo.project.name.startsWith('Mobile')) await page.getByRole('button', { name: /^View options/ }).first().click();
    await page.getByRole('link', { name: 'Sample batches', exact: true }).filter({ visible: true }).click();
    const workspace = page.getByRole('dialog', { name: 'Samples workspace' });
    await workspace.getByRole('button', { name: 'New batch' }).click();
    await expect(workspace.getByPlaceholder('e.g. July Wuyi samples')).toBeVisible();
    await workspace.getByRole('button', { name: 'Close Samples workspace' }).click();
    await expect(page).toHaveURL(/\/admin\/stock\?view=samples$/);
  });

  test('an empty Sample list has no header button and still opens from its address', async ({ page }) => {
    await installCompassHarness(page);
    await openCompass(page);
    // The pill shows only while the list has teas in it (Adrian, 2026-11-29).
    await expect(page.getByRole('button', { name: /^Sample list \(/ })).toHaveCount(0);
    await page.goto('/admin/compass?sampleOrder=open', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('dialog', { name: 'Samples workspace' })).toBeVisible();
    // One Samples sheet (the redesign's Q8): the list on top, its batches under it.
    await expect(page.getByRole('heading', { name: 'Samples', exact: true })).toBeVisible();
    await expect(page.getByRole('dialog', { name: 'Samples workspace' }).getByText('Sample batches', { exact: true })).toBeVisible();
    await expect(page.getByText('Your Sample list is empty', { exact: true }).filter({ visible: true })).toBeVisible();
    await page.getByRole('button', { name: 'Capture tea' }).click();
    await expect(page.getByRole('dialog', { name: 'Samples workspace' })).toBeHidden();
    await expect(page).toHaveURL(/\/admin\/stock\?view=samples&bring=1$/);
    await page.goto('/admin/compass?sampleOrder=open', { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: 'Browse library' }).click();
    await expect(page).toHaveURL(/\/admin\/stock\?view=samples$/);
    await expect(page.getByRole('dialog', { name: 'Samples workspace' })).toBeHidden();
  });

  test('a lost batch reply never overwrites a newer name on reload', async ({ page }) => {
    await installCompassHarness(page, { preserveSamplesOnNavigation: true });
    const nameAtShop = 'Updated at the shop';
    let saved: Record<string, unknown> | undefined;
    const updates: string[] = [];
    await page.route(/\/api\/admin\/sample-sets(?:\/[^/?]+)?$/, async route => {
      const request = route.request();
      if (request.method() === 'GET') return route.fulfill({ json: { sets: saved ? [saved] : [] } });
      const input = request.postDataJSON();
      if (request.method() === 'PUT') {
        updates.push(input.name);
        saved = { ...saved, ...input };
        return route.fulfill({ json: saved });
      }
      if (request.method() !== 'POST') return route.fallback();
      if (!saved) {
        // Another window renamed the batch after the insert but before the retry.
        const now = new Date().toISOString();
        saved = { ...input, name: nameAtShop, account_id: 'acct-bali', user_id: 'test-admin-uid', created_at: now, updated_at: now };
        return route.abort('failed');
      }
      if (input.id !== saved.id || input.name !== saved.name) {
        return route.fulfill({ status: 409, json: { error: 'Batch changed', shop_name: nameAtShop } });
      }
      return route.fulfill({ json: saved });
    });

    await page.goto('/admin/compass?sampleOrder=manage');
    const workspace = page.getByRole('dialog', { name: 'Samples workspace' });
    await workspace.getByRole('button', { name: 'New batch' }).click();
    await workspace.getByPlaceholder('e.g. July Wuyi samples').fill('Original name');
    await workspace.getByRole('button', { name: 'Create batch' }).click();
    await expect.poll(() => saved?.id, { timeout: 15000 }).toBeTruthy();
    await page.reload();
    const name = workspace.getByRole('textbox', { name: 'Batch name' });
    const conflict = workspace.getByRole('alert').filter({ hasText: nameAtShop });
    await expect(conflict).toBeVisible();
    await expect(name).toHaveValue('Original name');
    const accept = workspace.getByRole('button', { name: 'Use shop name' });
    await accept.focus();
    await page.keyboard.press('Enter');
    await expect(name).toBeFocused();
    await page.evaluate(() => window.dispatchEvent(new Event('online')));
    await expect(name).toHaveValue(nameAtShop);
    await expect(conflict).toHaveCount(0);
    await expect.poll(() => page.evaluate(() =>
      JSON.parse(localStorage.getItem('teajia-samples') || '{}').state?.sampleSets?.[0]?.synced
    )).toBe(true);
    expect(updates).toEqual([]);
    await page.reload();
    await expect(name).toHaveValue(nameAtShop);
    expect(updates).toEqual([]);
  });

  test('a link waits for its own batch and never substitutes the newest one', async ({ page }) => {
    await installCompassHarness(page);
    const base = { account_id: 'acct-bali', purpose: 'sourcing', created_at: '2026-12-01', updated_at: '2026-12-01' };
    const sets = [
      { ...base, id: 'newest', name: 'New delivery' },
      { ...base, id: 'older', name: 'Earlier delivery' },
      { ...base, id: 'closed', name: 'Archived delivery', archived: 1 },
    ];
    let release!: () => void;
    const pending = new Promise<void>(resolve => { release = resolve; });
    await page.route('**/api/admin/sample-sets', async route => {
      if (route.request().method() !== 'GET') return route.fallback();
      await pending;
      await route.fulfill({ json: { sets } });
    });
    const workspace = page.getByRole('dialog', { name: 'Samples workspace' });
    const name = workspace.getByRole('textbox', { name: 'Batch name' });
    try {
      await page.goto('/admin/compass?sampleOrder=manage&set=older');
      await expect(workspace).toBeVisible();
      await expect(name).toHaveCount(0);
    } finally {
      release();
    }
    await expect(name).toHaveValue('Earlier delivery');
    for (const id of ['closed', 'unknown']) {
      await page.goto('/admin/compass?sampleOrder=manage&set=' + id);
      await expect.poll(() => page.evaluate(() =>
        JSON.parse(localStorage.getItem('teajia-samples') || '{}').state?.sampleSets?.length
      )).toBe(sets.length);
      await expect(workspace.getByText('This batch is not in the active list.')).toBeVisible();
      await expect(name).toHaveCount(0);
      await expect(workspace.getByRole('button', { name: 'Batch details' })).toHaveCount(0);
      await workspace.getByRole('button', { name: 'Back to batches' }).click();
      await expect(workspace.getByRole('button', { name: /New delivery/ })).toBeVisible();
      await expect(workspace.getByRole('button', { name: /Earlier delivery/ })).toBeVisible();
    }
  });

  test('/admin/samples and linked set query open visible sample management UI', async ({ page }) => {
    await installCompassHarness(page, { sampleCart: [CART_ITEM] });
    await openCompass(page);
    await page.getByRole('button', { name: 'Sample list (1)' }).first().click();
    await page.getByRole('button', { name: 'Save as sample batch' }).click();
    // The list has a temporary id while saving. Only the acknowledged
    // supplier batch has a link that can be opened in a new browser.
    await expect(page.getByText('Saved as sample batch. List cleared.')).toBeVisible();
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('teajia-samples') || '{}').state.sampleSets[0]);
    expect(saved).toMatchObject({ id: 'vendor-set-Chen Family', synced: true });
    const setId = saved.id;
    await page.goto(`/admin/samples?set=${encodeURIComponent(setId)}`);
    // A link to a batch opens that batch in the Samples sheet.
    await expect(page.getByRole('dialog', { name: 'Samples workspace' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Batch details' })).toBeVisible();
    await expect(page.getByRole('textbox', { name: 'Batch name' })).toHaveValue('Sample list — Chen Family');
    await expect(page.getByRole('button', { name: 'Edit 1998 Dong Ding' })).toBeVisible();
    await page.getByRole('button', { name: 'Close Samples workspace' }).click();
    await expect(page.getByRole('dialog', { name: 'Samples workspace' })).toBeHidden();
    await expect(page).not.toHaveURL(/samples=1|sampleBatch=/);
  });

  test('nested label and edit overlays own Escape before the Sample list', async ({ page }) => {
    await installCompassHarness(page, { sampleCart: [CART_ITEM] });
    await openCompass(page);
    await page.getByRole('button', { name: 'Sample list (1)' }).first().click();
    await page.getByRole('button', { name: 'Save as sample batch' }).click();
    await page.getByRole('dialog', { name: 'Samples workspace' }).getByRole('button', { name: /Sample list —/ }).click();
    const labels = page.getByRole('button', { name: 'Print labels' });
    await labels.click();
    await expect(page.getByText('Print labels', { exact: true }).filter({ visible: true })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByText('Print labels', { exact: true }).filter({ visible: true })).toBeHidden();
    await expect(page.getByRole('dialog', { name: 'Samples workspace' })).toBeVisible();
    await expect(labels).toBeFocused();
    const edit = page.getByRole('button', { name: 'Edit 1998 Dong Ding' });
    await edit.click();
    await expect(page.getByText('Edit sample', { exact: true })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByText('Edit sample', { exact: true })).toBeHidden();
    await expect(page.getByRole('dialog', { name: 'Samples workspace' })).toBeVisible();
    await expect(edit).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog', { name: 'Samples workspace' })).toBeHidden();
  });

  test('opens the exact sample set from a Library batch link, over Stock', async ({ page }) => {
    await installCompassHarness(page);
    await openCompass(page);
    await page.evaluate(async () => {
      // @ts-expect-error Vite source modules are available in Playwright.
      const { useSampleStore } = await import('/src/samples/sampleStore.ts');
      // @ts-expect-error Vite source modules are available in Playwright.
      const { useTeaCompassStore } = await import('/src/lib/teaCompassStore.ts');
      // @ts-expect-error Vite source modules are available in Playwright.
      const { createEmptySampleSet } = await import('/src/samples/types.ts');
      // @ts-expect-error Vite source modules are available in Playwright.
      const { createEmptyEntry } = await import('/src/components/TeaCompass/types.ts');
      // Both stores persist independently. Rehydrate them before injecting the
      // runtime-only fixture so a late hydration cannot replace it after the
      // Library tab renders (most visible on slower mobile runs).
      await Promise.all([
        useSampleStore.persist.rehydrate(),
        useTeaCompassStore.persist.rehydrate(),
      ]);
      const set = createEmptySampleSet({ purpose: 'sourcing' });
      set.id = 'set-library-click';
      set.name = 'Library Click Batch';
      useSampleStore.getState().addSampleSet(set);
      const entry = createEmptyEntry('tea');
      entry.id = 'library-sample-entry';
      entry.name = 'Library Sample Tea';
      entry.isSample = true;
      entry.sampleSetId = set.id;
      entry.status = 'noted';
      useTeaCompassStore.getState().addEntry(entry);
    });
    await page.getByRole('tab', { name: 'Library', exact: true }).click();
    await page.getByRole('button', { name: /To taste/ }).click();
    await page.getByRole('button', { name: 'Library Click Batch' }).click();
    // A link to a batch opens that batch in the Samples sheet.
    await expect(page.getByRole('dialog', { name: 'Samples workspace' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Batch details' })).toBeVisible();
    await page.getByRole('button', { name: 'Close Samples workspace' }).click();
    await expect(page.getByRole('dialog', { name: 'Samples workspace' })).toBeHidden();
    await expect(page).not.toHaveURL(/samples=1|sampleBatch=/);
    await page.goBack();
    await expect(page).toHaveURL(/\/admin\/stock\?view=samples&samples=1&sampleBatch=set-library-click$/);
    await expect(page.getByRole('dialog', { name: 'Samples workspace' })).toBeVisible();
    await page.goForward();
    await expect(page.getByRole('dialog', { name: 'Samples workspace' })).toBeHidden();
  });

  test('shows count and saves a nonempty cart as a historical set', async ({ page }) => {
    await installCompassHarness(page, { sampleCart: [CART_ITEM] });
    await openCompass(page);
    await expect(page.getByRole('button', { name: 'Sample list (1)' }).first()).toBeVisible();
    await page.getByRole('button', { name: 'Sample list (1)' }).first().click();
    await expect(page.getByText('1 tea · 10g').filter({ visible: true })).toBeVisible();
    await page.getByRole('button', { name: 'Save as sample batch' }).click();
    await expect.poll(async () => page.evaluate(() => {
      const saved = JSON.parse(localStorage.getItem('teajia-samples') || '{}');
      return saved.state?.sampleSets?.length ?? 0;
    }), { message: 'Save as sample batch must persist a historical set' }).toBe(1);

    await page.goto('/admin/samples', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('dialog', { name: 'Samples workspace' })).toBeVisible();
    await expect(page.getByRole('dialog', { name: 'Samples workspace' }).getByText('Sample batches', { exact: true })).toBeVisible();
  });

  test('saving a sample list links the same requested batch into the Library tasting queue', async ({ page }, testInfo) => {
    await installCompassHarness(page, { sampleCart: [CART_ITEM], preserveSamplesOnNavigation: true, compassEntries: [{
      id: 'compass-tea-1', name: '1998 Dong Ding', category: 'tea', status: 'noted', decision: 'selected', verdict: 'love',
      notes: '', photos: '[]', audio_clips: '[]', created_at: '2026-07-13T00:00:00.000Z', updated_at: '2026-07-13T00:00:00.000Z',
    }] });
    await openCompass(page);
    await page.getByRole('button', { name: 'Sample list (1)' }).first().click();
    await page.getByRole('button', { name: 'Save as sample batch' }).click();
    await expect(page.getByText('Saved as sample batch. List cleared.')).toBeVisible();
    await page.getByRole('button', { name: 'Close Samples workspace' }).click();
    await page.getByRole('tab', { name: 'Library', exact: true }).click();
    await page.getByRole('button', { name: /To taste/ }).click();
    // The tea joins the tasting queue; its sample state is the quiet line under the card's Reject and Want.
    const card = page.getByTestId('library-entry-compass-tea-1').filter({ visible: true });
    await expect(card).toBeVisible();
    await expect(card.getByTestId('library-card-pair')).toContainText('Sample requested');
    const setName = await page.evaluate(async () => {
      // @ts-expect-error Vite source modules are available in Playwright.
      const { useTeaCompassStore } = await import('/src/lib/teaCompassStore.ts');
      const linked = useTeaCompassStore.getState().entries.find((entry: { id: string }) => entry.id === 'compass-tea-1');
      return { setId: linked.sampleSetId, decision: linked.decision, verdict: linked.verdict, status: linked.status };
    });
    expect(setName).toMatchObject({ decision: 'selected', verdict: 'love', status: 'noted' });
    // The batch is opened from Curate's one Samples sheet: its pill stays while
    // a batch is kept, even with the list empty, and the batches sit under the list.
    await page.getByRole('button', { name: 'Sample list (0)' }).first().click();
    await expect(page.getByRole('dialog', { name: 'Samples workspace' })).toBeVisible();
    await page.getByRole('dialog', { name: 'Samples workspace' }).getByRole('button', { name: /^Sample list — / }).click();
    await expect(page.getByRole('button', { name: 'Batch details' })).toBeVisible();
    const status = page.locator('button[title="Click to change status"]').filter({ visible: true });
    await expect(status).toHaveText('Requested');
    await status.click();
    await expect(status).toHaveText('Received');
    await expect.poll(() => page.evaluate(async () => {
      // @ts-expect-error Vite source modules are available in Playwright.
      const { useTeaCompassStore } = await import('/src/lib/teaCompassStore.ts');
      const entry = useTeaCompassStore.getState().entries.find((candidate: { id: string }) => candidate.id === 'compass-tea-1');
      return { sampleState: entry.sampleState, decision: entry.decision, verdict: entry.verdict, status: entry.status };
    })).toEqual({ sampleState: 'received', decision: 'selected', verdict: 'love', status: 'noted' });
    await page.evaluate(async () => {
      // @ts-expect-error Vite source modules are available in Playwright.
      const { useSampleStore } = await import('/src/samples/sampleStore.ts');
      const sample = useSampleStore.getState().samples[0];
      useSampleStore.getState().addTasting(sample.id, {
        id: 'actual-tasting', tasterId: 'admin', tasting: { aroma: ['orchid'] }, verdict: 'pass', wouldBuy: false,
        createdAt: '2026-07-13T01:00:00.000Z',
      });
      // @ts-expect-error Vite source modules are available in Playwright.
      const { sampleRepository } = await import('/src/samples/sampleRepository.ts');
      await sampleRepository.sync('acct-bali');
    });
    await expect.poll(() => page.evaluate(async () => {
      // @ts-expect-error Vite source modules are available in Playwright.
      const { useTeaCompassStore } = await import('/src/lib/teaCompassStore.ts');
      const entry = useTeaCompassStore.getState().entries.find((candidate: { id: string }) => candidate.id === 'compass-tea-1');
      return { sampleState: entry.sampleState, decision: entry.decision, verdict: entry.verdict, status: entry.status };
    })).toEqual({ sampleState: 'tasted', decision: 'selected', verdict: 'love', status: 'noted' });
    await page.evaluate(async () => {
      // @ts-expect-error Vite source modules are available in Playwright.
      const { syncCompassEntries } = await import('/src/lib/teaCompassSync.ts');
      await syncCompassEntries('acct-bali');
    });
    await page.getByRole('button', { name: 'Close Samples workspace' }).click();
    await page.evaluate(() => localStorage.removeItem('teajia-compass'));
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.getByRole('tab', { name: 'Library', exact: true }).click();
    await expect(page.getByRole('button', { name: /To taste/ })).toHaveText(/To taste\s*0/);
    await page.getByRole('button', { name: /To taste/ }).click();
    await expect(page.getByText('No teas waiting to be tasted.', { exact: true }).filter({ visible: true }).first()).toBeVisible();
    // Tasted, it has left the queue and stays in All.
    await page.getByRole('button', { name: /^All / }).click();
    await expect(page.getByTestId('library-entry-compass-tea-1').filter({ visible: true })).toBeVisible();
    await page.screenshot({ path: `/tmp/teajia-curate-sample-${testInfo.project.name.replace(/ /g, '-')}.png`, fullPage: true });
  });

  test('a failed portion write keeps the list and retries the same batch', async ({ page }) => {
    await installCompassHarness(page, { sampleCart: [CART_ITEM] });
    let failed = false;
    await page.route('**/api/admin/samples', async route => {
      if (route.request().method() === 'POST' && !failed) {
        failed = true;
        return route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ error: 'Temporary sample write failure' }) });
      }
      return route.fallback();
    });
    await openCompass(page);
    await page.getByRole('button', { name: 'Sample list (1)' }).first().click();
    await page.getByRole('button', { name: 'Save as sample batch' }).click();
    await expect(page.getByRole('alert')).toContainText('Temporary sample write failure');
    await expect(page.getByText('1 tea · 10g').filter({ visible: true })).toBeVisible();
    const firstSetId = await page.evaluate(() => JSON.parse(localStorage.getItem('teajia-samples') || '{}').state.sampleSets[0].id);
    await page.getByRole('button', { name: 'Retry saving sample batch' }).click();
    await expect(page.getByText('Saved as sample batch. List cleared.')).toBeVisible();
    const savedSetIds = await page.evaluate(() => JSON.parse(localStorage.getItem('teajia-samples') || '{}').state.sampleSets.map((set: { id: string }) => set.id));
    expect(savedSetIds).toEqual(['vendor-set-Chen Family']);
    expect(savedSetIds).not.toContain(firstSetId);
    expect(compassRequestCount(page, 'POST /api/admin/sample-sets')).toBe(0);
  });

  test('rejects a missing scoped Curate entry and safely unlocks the local draft', async ({ page }) => {
    await installCompassHarness(page, { sampleCart: [{ ...CART_ITEM, compassEntryId: 'missing-entry' }], compassEntries: [] });
    await openCompass(page);
    await page.getByRole('button', { name: 'Sample list (1)' }).first().click();
    await page.getByRole('button', { name: 'Save as sample batch' }).click();
    await expect(page.getByRole('alert')).toContainText('Curate entry not found');
    await expect(page.getByRole('button', { name: 'Clear all' })).toBeDisabled();
    await page.getByRole('button', { name: 'Discard saved draft' }).click();
    await expect(page.getByRole('button', { name: 'Clear all' })).toBeEnabled();
    expect(compassRequestCount(page, 'POST /api/admin/sample-sets')).toBe(0);
    expect(compassRequestCount(page, 'POST /api/compass/sync')).toBe(0);
    const state = await page.evaluate(() => JSON.parse(localStorage.getItem('teajia-samples') || '{}').state);
    expect(state.samples).toEqual([]);
    expect(state.sampleSets).toEqual([]);
  });

  test('retries after a lost final read and preserves canonical server rows when unlocking', async ({ page }) => {
    await installCompassHarness(page, { sampleCart: [CART_ITEM], preserveSamplesOnNavigation: true, preserveSampleCartOnNavigation: true });
    let blockFinalRead = false;
    let failRead = true;
    await page.route('**/api/admin/samples', async route => {
      if (route.request().method() === 'POST') {
        blockFinalRead = failRead;
        return route.fallback();
      }
      if (blockFinalRead) return route.fulfill({ status: 400, contentType: 'application/json', body: JSON.stringify({ error: 'Final sample read unavailable' }) });
      return route.fallback();
    });
    await openCompass(page);
    await page.getByRole('button', { name: 'Sample list (1)' }).first().click();
    await page.getByRole('button', { name: 'Save as sample batch' }).click();
    await expect(page.getByRole('alert')).toContainText('Final sample read unavailable');
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('teajia-samples') || '{}').state.samples[0]);
    expect(saved.id).toBe('canonical-sample-compass-tea-1');
    expect(saved.accountId).toBe('acct-bali');
    await page.getByRole('button', { name: 'Discard saved draft' }).click();
    await expect(page.getByRole('button', { name: 'Clear all' })).toBeEnabled();
    const retained = await page.evaluate(() => JSON.parse(localStorage.getItem('teajia-samples') || '{}').state.samples[0]);
    expect(retained.id).toBe(saved.id);
    expect(compassRequestCount(page, 'POST /api/compass/sync')).toBe(0);
    expect(compassRequestCount(page, `DELETE /api/admin/sample-sets/${saved.setId}`)).toBe(0);
    blockFinalRead = false;
    failRead = false;
    await page.getByRole('button', { name: 'Save as sample batch' }).click();
    await expect(page.getByText('Saved as sample batch. List cleared.')).toBeVisible();
    const samples = await page.evaluate(() => JSON.parse(localStorage.getItem('teajia-samples') || '{}').state.samples);
    expect(samples).toHaveLength(1);
    expect(samples[0].id).toBe(saved.id);
    expect(compassRequestCount(page, 'POST /api/admin/sample-sets')).toBe(0);
  });

  test('historical sample preserves label identity and tasting linkage', async ({ page }) => {
    await installCompassHarness(page, { sampleCart: [CART_ITEM] });
    await openCompass(page);
    await page.getByRole('button', { name: 'Sample list (1)' }).first().click();
    await page.getByRole('button', { name: 'Save as sample batch' }).click();
    const historical = await page.evaluate(() => {
      const saved = JSON.parse(localStorage.getItem('teajia-samples') || '{}');
      return saved.state?.samples?.[0];
    });
    expect(historical, 'Saved sample must remain available to the historical sample tools').toMatchObject({
      name: '1998 Dong Ding', chineseName: '凍頂', type: 'Oolong', compassEntryId: 'compass-tea-1', tastings: [],
    });
    await page.getByRole('dialog', { name: 'Samples workspace' }).getByRole('button', { name: /Sample list —/ }).click();
    await page.getByRole('button', { name: 'Open to taste' }).click();
    await expect(page).toHaveURL(/\/admin\/stock\?view=samples&panel=curate%3Acompass-tea-1/);
  });

  test('makes historical sets, labels, tasting management, and purpose semantics reachable', async ({ page }) => {
    await installCompassHarness(page, { sampleCart: [CART_ITEM], customers: [{ id: 'customer-1', name: 'Mina Chen' }] });
    await openCompass(page);
    await page.getByRole('button', { name: 'Sample list (1)' }).first().click();
    await page.getByRole('button', { name: 'Save as sample batch' }).click();
    await expect(page.getByRole('dialog', { name: 'Samples workspace' }).getByText('Sample batches', { exact: true })).toBeVisible();
    await page.getByRole('dialog', { name: 'Samples workspace' }).getByRole('button', { name: /Sample list —/ }).click();
    await page.getByRole('button', { name: 'Batch details' }).click();
    await expect(page.getByRole('button', { name: 'Sourcing', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Gifted', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Event', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Panel', exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Gifted', exact: true }).click();
    const recipient = page.getByRole('combobox', { name: 'Customer', exact: true });
    await expect(recipient).toHaveAccessibleDescription('Only on this device');
    await recipient.fill('Mina');
    const customer = page.getByRole('option', { name: 'Mina Chen' });
    await expect(customer).toBeVisible();
    await recipient.press('Escape');
    await expect(customer).toBeHidden();
    await expect(recipient).toBeFocused();
    await recipient.press('ArrowDown');
    await expect(customer).toHaveAttribute('aria-selected', 'true');
    await recipient.press('Enter');
    await expect(recipient).toHaveValue('Mina Chen');
    await expect(recipient).toBeFocused();
    await page.evaluate(() => window.dispatchEvent(new Event('online')));
    await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('teajia-samples') || '{}').state.sampleSets[0]))
      .toMatchObject({ synced: true, customerName: 'Mina Chen', customerId: 'customer-1' });
    await expect(recipient).toHaveValue('Mina Chen');
    await recipient.fill('Chen');
    await customer.click();
    await expect(recipient).toHaveValue('Mina Chen');
    await expect(customer).toBeHidden();
    await expect(page.getByRole('button', { name: /Print labels/i })).toBeVisible();
    const filters = page.getByRole('group', { name: 'Filter samples by status' });
    await expect(filters.getByRole('button', { name: 'Requested' })).toHaveAccessibleDescription('1 sample');
    await expect(page.getByRole('button', { name: 'Open to taste' })).toBeVisible();
    const visibleStatusControl = page.locator('button[title="Click to change status"]').filter({ visible: true });
    await expect(visibleStatusControl).toHaveCount(1);
    for (const stage of ['Requested', 'Received', 'Untasted', 'Tasted']) {
      await expect(visibleStatusControl).toHaveText(stage);
      await visibleStatusControl.click();
    }
    await expect(visibleStatusControl).toHaveText('Favorite');
    await expect(page.getByRole('button', { name: 'Graduate to inventory' })).toBeVisible();
    await page.evaluate(async () => {
      // @ts-expect-error Vite source modules are available in Playwright.
      const { useSampleStore } = await import('/src/samples/sampleStore.ts');
      const sample = useSampleStore.getState().samples[0];
      useSampleStore.getState().updateSample(sample.id, { productId: 'product-42' });
    });
    await page.getByRole('button', { name: 'Open inventory product' }).click();
    await expect(page).toHaveURL(/\/admin\/stock\?panel=product-42/);
  });
});
