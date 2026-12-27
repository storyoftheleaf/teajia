import { librarySearch } from './helpers/libraryView';
import { test, expect, tapFloor } from './fixtures';
import { expectNoUnhandledCompassApi, installCompassHarness, openCompass } from './helpers/compassHarness';

test.describe('Curate responsive preservation', () => {
  test.beforeEach(async ({ page }) => { await installCompassHarness(page); });
  test.afterEach(async ({ page }) => expectNoUnhandledCompassApi(page));

  test('fair capture gives each kind one unbroken name inside its tap target', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto('/admin/compass/fair');
    const words = page.getByTestId('fair-kinds').locator('label span:last-child');
    await expect(words).toHaveCount(12);
    for (const [width, height] of [[320, 640], [390, 844], [667, 320], [568, 320]]) {
      await page.setViewportSize({ width, height });
      await page.evaluate(() => document.fonts.ready);
      const first = page.getByText('Card first, then each bag', { exact: true });
      expect(await first.evaluate(node => {
        const line = document.createRange();
        line.selectNodeContents(node);
        return line.getClientRects().length;
      })).toBe(1);
      expect(await words.evaluateAll(labels => labels.flatMap(label => {
        const word = label.getBoundingClientRect();
        const tile = label.parentElement!.getBoundingClientRect();
        const range = document.createRange();
        range.selectNodeContents(label);
        return range.getClientRects().length === 1 && word.left > tile.left && word.right < tile.right
          && tile.width >= 44 && tile.height >= 44 ? [] : [label.textContent];
      }))).toEqual([]);
      await expect(page.getByTestId('fair-bag')).toBeInViewport({ ratio: 1 });
      await expect(page.getByTestId('fair-next-bag').locator('..').getByText('Not sure')).toBeInViewport({ ratio: 1 });
    }
  });

  test('fair capture lets a keyboard user choose and retain the next bag kind', async ({ page }) => {
    let respond!: () => void;
    const held = new Promise<void>(resolve => { respond = resolve; });
    await page.route('**/api/curate/journeys', async route => {
      if (route.request().method() === 'POST') await held;
      await route.fallback();
    });
    const starting = page.waitForRequest(request => request.url().endsWith('/api/curate/journeys') && request.method() === 'POST');
    await page.goto('/admin/compass/fair');
    const journey = (await starting).postDataJSON();
    const fair = page.getByRole('region', { name: 'Tea fair capture' });
    const kinds = fair.getByRole('radiogroup', { name: 'Kind of tea' });
    await kinds.getByText('Green', { exact: true }).click();
    await kinds.getByRole('radio', { name: /Green/ }).press('ArrowRight');
    await expect(kinds.getByRole('radio', { name: /White/ })).toBeChecked();
    respond();
    await expect.poll(() => page.evaluate(id => Object.keys(localStorage).some(key =>
      key.startsWith('teajia.fair.') && JSON.parse(localStorage.getItem(key)!).journeyId === id), journey.id)).toBe(true);
    await page.reload();
    await expect(kinds.getByRole('radio', { name: /White/ })).toBeChecked();
  });

  test('fair capture keeps a photo offline when the phone cannot store Blobs, and returns focus after preview', async ({ page }) => {
    await page.setViewportSize({ width: 667, height: 320 });
    await page.route('**/api/curate/imports', route => route.abort('internetdisconnected'));
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'onLine', { value: false });
      if (navigator.mediaDevices) navigator.mediaDevices.getUserMedia = async () => { throw new Error('No camera'); };
      let failFirst = true;
      const put = IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put = function (value, ...keys) {
        if (this.name === 'shots' && value.blob instanceof Blob) {
          if (failFirst) {
            failFirst = false;
            throw new DOMException('No room', 'QuotaExceededError');
          }
          throw new DOMException('Cannot store Blob', 'DataCloneError');
        }
        return put.call(this, value, ...keys);
      };
    });
    await page.goto('/admin/compass/fair');
    const fair = page.getByRole('region', { name: 'Tea fair capture' });
    const back = fair.getByRole('button', { name: 'Back', exact: true });
    const bag = fair.getByTestId('fair-bag');
    await expect(back).toBeFocused();
    await expect(bag).toBeInViewport({ ratio: 1 });
    await back.press('Shift+Tab');
    await expect(bag).toBeFocused();
    await bag.press('Tab');
    await expect(back).toBeFocused();

    const card = {
      name: 'card.png', mimeType: 'image/png',
      buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAoAAAAKCAYAAACNMs+9AAAAFUlEQVR42mP8z8Dwn4EIwDiqkL4KAcT9GO0U4BxoAAAAAElFTkSuQmCC', 'base64'),
    };
    await fair.locator('input[type=file][multiple]').setInputFiles([{ ...card, name: 'missed.png' }, card]);
    await expect(fair.getByTestId('fair-status')).toContainText('Couldn’t save missed.png.');
    await page.reload();
    await expect(fair.getByTestId('fair-status')).toContainText('1 on this phone');
    const thumb = fair.locator('button').filter({ has: page.locator('img[src^="blob:"]') });
    await expect.poll(() => thumb.locator('img').evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
    await thumb.press('Enter');
    const preview = page.getByRole('dialog', { name: 'Card' });
    await expect(preview.getByRole('button', { name: 'Close' })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(thumb).toBeFocused();
    await back.click();
    await expect(fair).toHaveCount(0);
    await expect(page.locator('#root')).toHaveJSProperty('inert', false);
  });

  test('capture document never overflows horizontally', async ({ page }) => {
    await openCompass(page);
    const dimensions = await page.evaluate(() => ({ width: document.documentElement.clientWidth, scrollWidth: document.documentElement.scrollWidth }));
    expect(dimensions.scrollWidth, `Curate document overflows viewport by ${dimensions.scrollWidth - dimensions.width}px`).toBeLessThanOrEqual(dimensions.width);
  });

  test('keeps the mobile Library header actions visible without crowding the screen tabs', async ({ page }, testInfo) => {
    test.skip(!testInfo.project.name.includes('Mobile'), 'Mobile header composition contract');
    await openCompass(page);
    await page.getByRole('tab', { name: 'Library', exact: true }).click();
    const screenTabs = page.getByRole('tablist', { name: 'Screen' });
    const newEntry = page.getByRole('button', { name: 'Add to Library', exact: true }).filter({ visible: true }).first();
    await expect(newEntry).toBeVisible();
    const viewportWidth = page.viewportSize()!.width;
    const actions = [
      page.locator('.curate-screen-nav').getByRole('button', { name: 'Back', exact: true }),
      screenTabs.getByRole('tab', { name: 'Source', exact: true }),
      screenTabs.getByRole('tab', { name: 'Library', exact: true }),
      screenTabs.getByRole('tab', { name: 'Orders', exact: true }),
      newEntry,
    ];
    for (const action of actions) {
      const box = await action.boundingBox();
      expect(box?.height).toBeGreaterThanOrEqual(tapFloor());
      expect(box!.x).toBeGreaterThanOrEqual(0);
      expect(box!.x + box!.width).toBeLessThanOrEqual(viewportWidth);
    }
    const [tabsBox, newBox] = await Promise.all([
      screenTabs.getByRole('tab', { name: 'Library', exact: true }).boundingBox(),
      newEntry.boundingBox(),
    ]);
    expect(newBox!.y).toBeGreaterThan(tabsBox!.y + tabsBox!.height - 1);
  });

  test('uses Tea, Teaware, and Import as capture methods with persistent sample access', async ({ page }) => {
    await openCompass(page);
    const captureMethodControls = page.getByRole('tablist', { name: 'Capture method' });
    await expect(captureMethodControls).toHaveCount(1);
    const methods = captureMethodControls.first();
    await expect(methods.getByRole('tab', { name: 'Tea', exact: true })).toBeVisible();
    await expect(methods.getByRole('tab', { name: 'Teaware', exact: true })).toBeVisible();
    await expect(methods.getByRole('tab', { name: 'Import', exact: true })).toBeVisible();
    await expect(methods.getByRole('tab', { name: 'Samples', exact: true })).toHaveCount(0);
    // An empty Sample list has no header button; it shows as a pill once it has teas.
    await expect(page.getByRole('button', { name: /^Sample list \(/ })).toHaveCount(0);

    const headerActions = [
      page.getByRole('button', { name: 'Back', exact: true }),
      page.getByRole('tablist', { name: 'Screen' }).getByRole('tab', { name: 'Source', exact: true }),
      page.getByRole('tablist', { name: 'Screen' }).getByRole('tab', { name: 'Library', exact: true }),
      page.getByRole('tablist', { name: 'Screen' }).getByRole('tab', { name: 'Orders', exact: true }),
      methods.getByRole('tab', { name: 'Tea', exact: true }),
      methods.getByRole('tab', { name: 'Teaware', exact: true }),
      methods.getByRole('tab', { name: 'Import', exact: true }),
      page.getByRole('button', { name: 'Record voice note', exact: true }),
    ];
    const viewportWidth = page.viewportSize()!.width;
    for (const action of headerActions) {
      await expect(action).toBeVisible();
      const box = await action.boundingBox();
      expect(box?.height).toBeGreaterThanOrEqual(tapFloor());
      expect(box!.x).toBeGreaterThanOrEqual(0);
      expect(box!.x + box!.width).toBeLessThanOrEqual(viewportWidth);
    }
  });

  test('Curate tabs support keyboard browsing and explicit activation', async ({ page }) => {
    await openCompass(page);
    const tabs = page.getByRole('tablist', { name: 'Screen' });
    await expect(page.getByRole('heading', { name: 'Curate', level: 1 })).toBeVisible();
    await expect(tabs.getByRole('tab')).toHaveCount(3);
    await expect(tabs.getByRole('button').or(tabs.getByRole('link'))).toHaveCount(0);
    await tabs.getByRole('tab', { name: 'Source' }).focus();
    for (const [key, name] of [['ArrowLeft', 'Orders'], ['Home', 'Source'], ['End', 'Orders'], ['ArrowRight', 'Source'], ['ArrowRight', 'Library']]) {
      await page.keyboard.press(key);
      await expect(tabs.getByRole('tab', { name })).toBeFocused();
      await expect(tabs.getByRole('tab', { name: 'Source', selected: true })).toBeVisible();
    }
    await page.keyboard.press('Enter');
    const panel = page.getByRole('tabpanel', { name: 'Library', exact: true });
    await expect(panel).toHaveCount(1);
    await expect(panel).toBeVisible();
    const selected = page.getByRole('tab', { name: 'Library', selected: true });
    expect((await selected.getAttribute('aria-controls'))?.split(' ')).toContain(await panel.getAttribute('id'));
    await expect(page.getByRole('heading', { name: 'No tea encounters yet' })).toBeVisible();
    await tabs.getByRole('tab', { name: 'Library', selected: true }).press('Home');
    await page.keyboard.press('Space');
    await expect(page.getByRole('tabpanel', { name: 'Source', exact: true })).toBeVisible();
    const methods = page.getByRole('tablist', { name: 'Capture method' });
    await methods.getByRole('tab', { name: 'Tea', exact: true }).press('End');
    await expect(methods.getByRole('tab', { name: 'Import' })).toBeFocused();
    await expect(methods.getByRole('tab', { name: 'Tea', exact: true })).toHaveAttribute('aria-selected', 'true');
    await page.keyboard.press('Home');
    await expect(methods.getByRole('tab', { name: 'Tea', exact: true })).toBeFocused();
  });

  test('grams can be adjusted by keyboard or separate non-overlapping presets', async ({ page }) => {
    if (test.info().project.use.hasTouch) await page.setViewportSize({ width: 320, height: 700 });
    await openCompass(page);
    const slider = page.getByRole('slider', { name: 'Grams' });
    await expect(slider.locator('button')).toHaveCount(0);
    const grams = page.getByRole('spinbutton', { name: 'Grams', exact: true });
    for (const [key, value] of [['End', '1000'], ['ArrowLeft', '995'], ['Home', '50'], ['ArrowRight', '55']]) {
      await slider.press(key);
      await expect(slider).toHaveAttribute('aria-valuenow', value);
      await expect(grams).toHaveValue(value);
    }
    const marks = page.getByRole('button', { name: /^\d+ grams$/ });
    await expect(marks).toHaveCount(7);
    await slider.click({ trial: true });
    const boxes = await slider.or(marks).evaluateAll(elements => elements.map(element => {
      const { x, y, width, height } = element.getBoundingClientRect();
      return { x, y, width, height };
    }));
    for (const [i, box] of boxes.entries()) {
      expect(box.width).toBeGreaterThanOrEqual(tapFloor());
      expect(box.height).toBeGreaterThanOrEqual(tapFloor());
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(page.viewportSize()!.width);
      for (const previous of boxes.slice(0, i)) {
        expect(box.x >= previous.x + previous.width || box.y >= previous.y + previous.height).toBe(true);
      }
    }
    for (const mark of await marks.all()) {
      const value = (await mark.getAttribute('aria-label'))!.split(' ')[0];
      if (test.info().project.use.hasTouch) await mark.tap();
      else await mark.click();
      await expect(grams).toHaveValue(value);
      await expect(mark).toHaveAttribute('aria-pressed', 'true');
    }
  });

  test('applies the Source input and touch contracts to Teaware', async ({ page }) => {
    await openCompass(page);
    await page.getByRole('tab', { name: 'Teaware', exact: true }).click();
    const source = page.locator('[data-curate-source]').filter({ visible: true });
    await expect(source).toHaveCount(1);
    for (const input of await source.locator('input:not([type="file"]), select, textarea').filter({ visible: true }).all()) {
      expect(parseFloat(await input.evaluate((element) => getComputedStyle(element).fontSize))).toBeGreaterThanOrEqual(16);
    }
    for (const action of [
      source.getByRole('button', { name: /^Category:/ }),
      source.getByRole('button', { name: 'Decrease quantity', exact: true }),
      source.getByRole('button', { name: 'Increase quantity', exact: true }),
      source.getByRole('button', { name: 'Save teaware', exact: true }),
    ]) {
      // A slim painted control keeps its full tap height in an absolute ::after (look B's Save).
      const height = await action.evaluate(element => {
        const box = element.getBoundingClientRect().height;
        const after = getComputedStyle(element, '::after');
        if (after.content === 'none' || after.position !== 'absolute') return box;
        const reach = (value: string) => Math.max(0, -parseFloat(value) || 0);
        return box + reach(after.top) + reach(after.bottom);
      });
      expect(height).toBeGreaterThanOrEqual(tapFloor());
    }
  });

  test('keeps a populated clay subtype valid, readable, and independently clearable', async ({ page }) => {
    await openCompass(page);
    await page.getByRole('tab', { name: 'Teaware', exact: true }).click();
    await page.evaluate(async () => {
      // @ts-expect-error Vite exposes source modules to the browser during Playwright runs.
      const { useTeaCompassStore } = await import('/src/lib/teaCompassStore.ts');
      const state = useTeaCompassStore.getState();
      state.updateEntry(state.activeEntryId!, { teawareCategory: 'Pot', material: 'Yixing', clayType: 'Zhuni' });
    });

    const material = page.getByTestId('curate-teaware-classification-row').getByRole('button').nth(1);
    await expect(material).toHaveAccessibleName('Material: Yixing · Zhuni');
    await expect.poll(async () => (await material.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(tapFloor());
    expect(parseFloat(await material.evaluate((element) => getComputedStyle(element).fontSize))).toBe(16);
    await expect(page.locator('[data-curate-source] button button')).toHaveCount(0);
    await material.click();
    await page.getByRole('button', { name: 'Yixing', exact: true }).filter({ visible: true }).click();
    const clear = page.getByRole('button', { name: 'Clear clay subtype' }).first();
    await clear.scrollIntoViewIfNeeded();
    await expect.poll(async () => (await clear.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(tapFloor());
    await clear.click();
    await expect(clear).toBeHidden();
    await expect(material).toHaveAccessibleName('Material: Yixing');

    await page.getByRole('button', { name: /^Era:/ }).filter({ visible: true }).first().click();
    await page.getByRole('button', { name: 'Add new era', exact: true }).click();
    const customEra = page.getByPlaceholder('e.g. Song Dynasty');
    await expect.poll(async () => (await customEra.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(tapFloor());
    expect(parseFloat(await customEra.evaluate((element) => getComputedStyle(element).fontSize))).toBe(16);
  });

  test('capture content clears the mobile bottom navigation', async ({ page }, testInfo) => {
    test.skip(!testInfo.project.name.includes('Mobile'), 'Bottom navigation clearance is a mobile contract');
    await openCompass(page);
    const saveTea = page.getByRole('button', { name: 'Save tea', exact: true });
    await saveTea.scrollIntoViewIfNeeded();
    const nav = page.getByTestId('bottom-tab-bar');
    await expect(nav).toBeVisible();
    const [saveBox, navBox] = await Promise.all([saveTea.boundingBox(), nav.boundingBox()]);
    expect(saveBox, 'Save tea button must have a layout box').not.toBeNull();
    expect(navBox, 'Bottom navigation must have a layout box').not.toBeNull();
    expect(saveBox!.y + saveBox!.height, 'Save tea button is obscured by mobile bottom navigation').toBeLessThanOrEqual(navBox!.y);
  });

  test('Library search resists mobile zoom and visible row actions keep 44px hit areas', async ({ page }) => {
    await openCompass(page);
    // Search shows once there is something to search.
    await page.evaluate(async () => {
      // @ts-expect-error Vite source imports.
      const { useTeaCompassStore } = await import('/src/lib/teaCompassStore.ts');
      // @ts-expect-error Vite source imports.
      const { createEmptyEntry } = await import('/src/components/TeaCompass/types.ts');
      useTeaCompassStore.setState({ entries: [{ ...createEmptyEntry('tea'), id: 'search-entry', name: 'Search entry', synced: true }] });
    });
    await page.getByRole('tab', { name: 'Library', exact: true }).click();
    const search = await librarySearch(page);
    expect(parseFloat(await search.evaluate((element) => getComputedStyle(element).fontSize))).toBeGreaterThanOrEqual(16);
    const firstRow = page.locator('[data-testid^="library-entry-"]').first();
    for (const action of await firstRow.locator('[data-library-action]').all()) {
      const box = await action.boundingBox();
      expect(box?.height).toBeGreaterThanOrEqual(tapFloor());
    }
    const dimensions = await page.evaluate(() => ({ width: document.documentElement.clientWidth, scrollWidth: document.documentElement.scrollWidth }));
    expect(dimensions.scrollWidth).toBeLessThanOrEqual(dimensions.width);
  });
});

test.describe('Curate legacy data resilience', () => {
  test.afterEach(async ({ page }) => expectNoUnhandledCompassApi(page));

  test('opens Source when a hydrated encounter has no name', async ({ page }) => {
    test.setTimeout(60_000);
    await installCompassHarness(page, {
      compassEntries: [{
        id: 'nameless-import',
        name: null,
        category: 'tea',
        notes: '',
        photos: '[]',
        audio_clips: '[]',
        status: 'noted',
        created_at: '2026-07-12T00:00:00.000Z',
        updated_at: '2026-07-12T00:00:00.000Z',
      }],
    });

    await page.goto('/admin/curate-parts?entry=nameless-import', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('tab', { name: 'Source', exact: true })).toHaveAttribute('aria-selected', 'true', { timeout: 30_000 });
    await expect(page.getByPlaceholder('Tea name').filter({ visible: true })).toHaveValue('', { timeout: 30_000 });
  });
});
