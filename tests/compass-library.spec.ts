import { test, expect, type Page, tapFloor } from './fixtures';
import { compassRequestCount, expectNoUnhandledCompassApi, installCompassHarness, openCompass } from './helpers/compassHarness';
import { closeRecord, openRecordSection } from './helpers/teaRecord';
import { librarySearch, openLibraryFilters, openViewAndSort, showRejected, showTransferred, toggleLibraryPhotos } from './helpers/libraryView';


test.describe('Curate context retrieval', () => {
  test.beforeEach(async ({ page }) => installCompassHarness(page));
  test.afterEach(async ({ page }) => expectNoUnhandledCompassApi(page));

  test('keeps context editable after the capture has other information', async ({ page }) => {
    await openCompass(page);
    await page.getByPlaceholder('Tea name').filter({ visible: true }).fill('Context tea');
    await page.getByRole('button', { name: 'Source context' }).click();
    await page.getByRole('button', { name: /Taiwan, Spring 2026/ }).click();
    await page.getByRole('button', { name: 'Chen Family · Taipei' }).click();
    await page.getByRole('button', { name: 'Apply context' }).click();
    await page.getByRole('button', { name: 'Source context' }).click();
    await expect(page.getByRole('button', { name: 'Clear context' })).toBeVisible();
  });

  test('reopens a committed Library entry and persists a later context edit', async ({ page }) => {
    await openCompass(page);
    await page.getByPlaceholder('Tea name').filter({ visible: true }).fill('Committed context tea');
    await page.getByRole('button', { name: 'Source context' }).click();
    await page.getByRole('button', { name: /Taiwan, Spring 2026/ }).click();
    await page.getByRole('button', { name: 'Chen Family · Taipei' }).click();
    await page.getByRole('button', { name: 'Apply context' }).click();
    const entryId = await page.evaluate(async () => {
      // @ts-expect-error Vite exposes source modules to the browser during Playwright runs.
      const { useTeaCompassStore } = await import('/src/lib/teaCompassStore.ts');
      const id = useTeaCompassStore.getState().activeEntryId!;
      useTeaCompassStore.getState().commitEntry(id);
      return id;
    });

    await page.getByRole('tab', { name: 'Library', exact: true }).click();
    await page.getByRole('button', { name: 'Add information for Committed context tea', exact: true }).filter({ visible: true }).click();
    await expect(page.getByTestId('library-entry-detail').filter({ visible: true })).toBeVisible();
    await closeRecord(page);
    await page.evaluate(async id => {
      // @ts-expect-error Vite source module.
      const { useTeaCompassStore } = await import('/src/lib/teaCompassStore.ts');
      useTeaCompassStore.getState().setActiveEntry(id);
    }, entryId);
    await page.getByRole('tab', { name: 'Source', exact: true }).click();
    await page.getByRole('button', { name: 'Source context' }).click();
    await page.getByRole('button', { name: 'Clear context' }).click();

    const persisted = await page.evaluate(async id => {
      // @ts-expect-error Vite exposes source modules to the browser during Playwright runs.
      const { useTeaCompassStore } = await import('/src/lib/teaCompassStore.ts');
      const entry = useTeaCompassStore.getState().entries.find((item: any) => item.id === id);
      return { journeyId: entry?.journeyId, visitId: entry?.visitId, synced: entry?.synced };
    }, entryId);
    expect(persisted).toEqual({ journeyId: null, visitId: null, synced: false });
  });
});

test.describe('Curate Library account-scoped context resilience', () => {
  test('clears old context immediately and ignores late responses after account switch', async ({ page }) => {
    await installCompassHarness(page, {
      contextByAccount: {
        'acct-bali': { journeys: [{ id: 'old-journey', name: 'Old Account Journey' }], visits: [] },
      },
      contextAfterInitial: { journeys: [{ id: 'new-journey', name: 'New Account Journey' }], visits: [] },
      contextDelayByAccount: { 'acct-bali': 400 },
    });
    await openCompass(page);
    await page.evaluate(async () => {
      // @ts-expect-error Vite source imports.
      const { useTeaCompassStore } = await import('/src/lib/teaCompassStore.ts');
      // @ts-expect-error Vite source imports.
      const { createEmptyEntry } = await import('/src/components/TeaCompass/types.ts');
      // @ts-expect-error Vite source imports.
      const { useAppStore } = await import('/src/lib/store.ts');
      useAppStore.getState().setActiveAccountId('acct-empty');
      useTeaCompassStore.getState().switchAccount('acct-empty');
      useTeaCompassStore.setState({ entries: [{ ...createEmptyEntry('tea'), id: 'context-entry', name: 'Context entry', synced: true }] });
    });
    await page.getByRole('tab', { name: 'Library', exact: true }).click();
    await openLibraryFilters(page);
    await expect(page.getByLabel('Trip')).not.toContainText('Old Account Journey');
    await expect(page.getByLabel('Trip')).toContainText('New Account Journey');
    await page.waitForTimeout(500);
    await expect(page.getByLabel('Trip')).not.toContainText('Old Account Journey');
  });

  test('retains partial context success and retries only after a visible error', async ({ page }) => {
    await installCompassHarness(page, { contextJourneyFailOnce: true });
    await openCompass(page);
    await page.evaluate(async () => {
      // @ts-expect-error Vite source imports.
      const { useTeaCompassStore } = await import('/src/lib/teaCompassStore.ts');
      // @ts-expect-error Vite source imports.
      const { createEmptyEntry } = await import('/src/components/TeaCompass/types.ts');
      useTeaCompassStore.setState({ entries: [{ ...createEmptyEntry('tea'), id: 'partial-entry', name: 'Partial entry', synced: true }] });
    });
    await page.getByRole('tab', { name: 'Library', exact: true }).click();
    await expect(page.getByText('journeys unavailable', { exact: true }).filter({ visible: true })).toBeVisible();
    await openLibraryFilters(page);
    await expect(page.getByLabel('Place')).toContainText('Taipei');
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Retry' }).click();
    await expect(page.getByText('journeys unavailable', { exact: true }).filter({ visible: true })).toHaveCount(0);
    await openLibraryFilters(page);
    await expect(page.getByLabel('Trip')).toContainText('Taiwan');
  });
});

test.describe('Curate server-hydrated sample identity', () => {
  test.beforeEach(async ({ page }) => {
    await installCompassHarness(page, { compassEntries: [
      { id: 'server-received', name: 'Server Received', category: 'tea', status: 'in_stock', sample_state: 'received', created_at: '2026-07-01T00:00:00.000Z' },
      { id: 'server-requested', name: 'Server Requested', category: 'tea', status: 'noted', sample_state: 'requested', created_at: '2026-07-02T00:00:00.000Z' },
    ] });
    await openCompass(page);
    await page.getByRole('tab', { name: 'Library', exact: true }).click();
  });
  test.afterEach(async ({ page }) => expectNoUnhandledCompassApi(page));

  test('uses durable sample_state without a local isSample boolean', async ({ page }) => {
    await page.getByTestId('library-controls').filter({ visible: true }).getByRole('button', { name: /^To taste/ }).click();
    await expect(page.getByText('Server Requested', { exact: true }).filter({ visible: true })).toBeVisible();
    await expect(page.getByText('Server Received', { exact: true }).filter({ visible: true })).toBeVisible();
    await toggleLibraryPhotos(page);
    await expect(page.getByRole('button', { name: 'Server Requested', exact: true }).filter({ visible: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Server Received', exact: true }).filter({ visible: true })).toBeVisible();
    await expect(page.getByText('Sample', { exact: true }).filter({ visible: true })).toHaveCount(2);
  });
});

test.describe('Curate context recovery', () => {
  test.beforeEach(async ({ page }) => installCompassHarness(page, { contextEmpty: true, contextFailOnce: true }));
  test.afterEach(async ({ page }) => expectNoUnhandledCompassApi(page));

  test('preserves a failed form for retry and prevents duplicate submissions', async ({ page }) => {
    await openCompass(page);
    await page.getByRole('button', { name: 'Source context' }).click();
    await page.getByRole('button', { name: 'New trip' }).click();
    await page.getByLabel('Trip name').fill('Yunnan');
    await page.getByRole('button', { name: 'Save trip' }).dblclick();
    await expect(page.getByRole('alert')).toContainText('Could not save the trip');
    await expect(page.getByLabel('Trip name')).toHaveValue('Yunnan');
    expect(compassRequestCount(page, 'POST /api/curate/journeys')).toBe(1);
    await page.getByRole('button', { name: 'Save trip' }).click();
    await expect(page.getByRole('button', { name: 'Edit trip Yunnan' })).toBeVisible();
    expect(compassRequestCount(page, 'POST /api/curate/journeys')).toBe(2);
  });
});

test.describe('Curate context management', () => {
  test.beforeEach(async ({ page }) => installCompassHarness(page, { contextEmpty: true }));
  test.afterEach(async ({ page }) => expectNoUnhandledCompassApi(page));

  test('creates, edits, and deletes Journeys and Visits from a useful empty state', async ({ page }) => {
    await openCompass(page);
    await page.getByRole('button', { name: 'Source context' }).click();
    await expect(page.getByText('No saved trips.')).toBeVisible();
    await expect(page.getByText('A supplier visit can stand alone or belong to a trip.')).toBeVisible();
    await page.getByRole('button', { name: 'New trip' }).click();
    await page.getByLabel('Trip name').fill('Yunnan');
    await page.getByLabel('Trip season').fill('Autumn');
    await page.getByLabel('Trip year').fill('2026');
    await page.getByRole('button', { name: 'Save trip' }).click();
    await page.getByRole('button', { name: 'Edit trip Yunnan' }).click();
    await page.getByLabel('Trip name').fill('Yunnan edited');
    await page.getByRole('button', { name: 'Save trip' }).click();
    await page.getByRole('button', { name: 'New visit' }).click();
    await page.getByLabel('Visit vendor').selectOption('vendor-chen');
    await page.getByLabel('Visit place').fill('Kunming');
    await page.getByRole('button', { name: 'Save visit' }).click();
    await page.getByRole('button', { name: 'Edit visit Chen Family' }).click();
    await page.getByLabel('Visit place').fill('Dali');
    await page.getByRole('button', { name: 'Save visit' }).click();
    await page.evaluate(async () => {
      // @ts-expect-error Vite exposes source modules to the browser during Playwright runs.
      const { useTeaCompassStore } = await import('/src/lib/teaCompassStore.ts');
      // @ts-expect-error Vite source import.
      const { createEmptyEntry } = await import('/src/components/TeaCompass/types.ts');
      const state = useTeaCompassStore.getState();
      const pending = createEmptyEntry('tea');
      pending.name = 'Pending reference'; pending.journeyId = 'journey-created'; pending.visitId = 'visit-created'; pending.synced = true;
      const committed = createEmptyEntry('tea');
      committed.name = 'Other reference'; committed.journeyId = 'journey-created'; committed.visitId = 'visit-created'; committed.synced = true;
      state.addEntry(committed);
      useTeaCompassStore.setState(current => ({ pendingEntries: [...current.pendingEntries, pending] }));
    });
    await page.getByRole('button', { name: 'Delete visit Chen Family' }).click();
    await page.getByRole('button', { name: 'Delete trip Yunnan edited' }).click();
    await expect(page.getByText('No saved trips.')).toBeVisible();
    expect(await page.evaluate(async () => {
      // @ts-expect-error Vite exposes source modules to the browser during Playwright runs.
      const { useTeaCompassStore } = await import('/src/lib/teaCompassStore.ts');
      const state = useTeaCompassStore.getState();
      return [...state.entries, ...state.pendingEntries].filter((entry: any) => entry.journeyId || entry.visitId).length;
    })).toBe(0);
  });
});

test.describe('Curate Library decisions and retrieval', () => {
  test.beforeEach(async ({ page }) => {
    const fixtures = [
        { id: 'unresolved', name: 'Cloud Peak', vendorName: 'Chen Family', originRegion: 'Yunnan', type: 'Sheng', notes: 'smoky apricot', status: 'incoming', verdict: 'love', decision: null, isSample: true, sampleState: 'requested', journeyId: 'journey-taiwan', visitId: 'visit-chen', priceAmount: 20, pricePerUnitGrams: 10, year: 2024, photos: ['cloud.jpg'], tasting: { quality: 9 }, createdAt: '2026-06-10T00:00:00.000Z' },
        { id: 'selected', name: 'River Stone', vendorName: 'Lin Tea', originRegion: 'Alishan', type: 'Oolong', notes: 'mountain floral', status: 'noted', verdict: 'pass', decision: 'selected', priceAmount: 5, pricePerUnitGrams: 10, tasting: { quality: 5 }, createdAt: '2026-06-12T00:00:00.000Z' },
        { id: 'held-sample', name: 'Held Sample', category: 'tea', notes: '', sampleState: 'tasted', status: 'in_stock', tasting: { quality: 7 }, createdAt: '2024-01-01T00:00:00.000Z' },
        { id: 'passed', name: 'Old Kiln Cup', vendorName: 'Wang Studio', originRegion: 'Jingdezhen', category: 'teaware', notes: 'invoice ceramic', status: 'in_stock', decision: 'passed_on', createdAt: '2025-06-11T00:00:00.000Z' },
      ];
    const compassEntries = fixtures.map(fixture => {
      const row: Record<string, unknown> = { notes: '', photos: '[]', audio_clips: '[]', category: 'tea', price_currency: 'Yuan' };
      for (const [key, value] of Object.entries(fixture)) {
        if (key === 'isSample') continue;
        row[key.replace(/[A-Z]/g, letter => '_' + letter.toLowerCase())] = ['photos', 'tasting'].includes(key) ? JSON.stringify(value) : value;
      }
      row.updated_at = row.created_at;
      return row;
    });
    await installCompassHarness(page, { compassEntries, products: [
      { id: 'product-cloud', is_public: 1, shown_in_shop: 0, status: 'Draft', given_name: 'Cloud Peak' },
      { id: 'product-held', source_compass_entry_id: 'held-sample', inventory_purpose: 'sample', stock_grams: 10, given_name: 'Held Sample' },
      { id: 'product-old', source_compass_entry_id: 'passed', inventory_purpose: 'working', quantity_units: 1, given_name: 'Old Kiln Cup' },
    ] });
    await openCompass(page);
    await page.getByRole('tab', { name: 'Library', exact: true }).click();
  });
  test.afterEach(async ({ page }) => expectNoUnhandledCompassApi(page));

  test('creates one Inventory record explicitly and replaces the action with its Inventory link', async ({ page }) => {
    let promotions = 0;
    await page.route('**/api/compass/entries/selected/promote', route => {
      promotions += 1;
      return route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify({ id: 'inventory-river', alreadyPromoted: false }) });
    });
    await page.getByRole('button', { name: 'Add information for River Stone', exact: true }).filter({ visible: true }).click();
    // The one-page tea record's Stock action (Taste, Photo, Talk; Sample, Order, Stock).
    const actions = page.getByTestId('tea-panel-actions').filter({ visible: true });
    const createAction = actions.getByRole('button', { name: 'Stock', exact: true });
    // The control is a .pill now rather than a .tap-target. Both carry the
    // 44px floor, so assert the floor itself: which class delivers it is an
    // implementation detail, and the reason this assertion exists is the
    // target size.
    await expect.poll(async () => (await createAction.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(tapFloor());
    await createAction.click();
    const inStock = actions.getByRole('button', { name: /In Stock/ });
    await expect(inStock).toBeVisible();
    // Same as above: .pill carries the same 44px floor, so measure the floor.
    await expect
      .poll(async () => (await inStock.boundingBox())?.height ?? 0)
      .toBeGreaterThanOrEqual(tapFloor());
    expect(promotions).toBe(1);
    await inStock.click();
    await expect(page).toHaveURL(/\/admin\/stock\?panel=inventory-river/);
  });

  test('persists a failed explicit Inventory request and resumes it through sync', async ({ page }) => {
    let fail = true;
    let promotions = 0;
    await page.route('**/api/compass/entries/selected/promote', route => {
      promotions += 1;
      if (fail) return route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ error: 'Offline' }) });
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ id: 'inventory-river', alreadyPromoted: true }) });
    });
    await page.getByRole('button', { name: 'Add information for River Stone', exact: true }).filter({ visible: true }).click();
    await page.getByTestId('tea-panel-actions').filter({ visible: true }).getByRole('button', { name: 'Stock', exact: true }).click();
    await expect(page.getByText('Queued until the connection returns', { exact: true })).toBeVisible();
    expect(await page.evaluate(async () => {
      // @ts-expect-error Vite source import.
      const { useTeaCompassStore } = await import('/src/lib/teaCompassStore.ts');
      return useTeaCompassStore.getState().pendingPromotions;
    })).toContain('selected');
    fail = false;
    await page.evaluate(async () => {
      // @ts-expect-error Vite source import.
      const { syncCompassEntries } = await import('/src/lib/teaCompassSync.ts');
      await syncCompassEntries();
    });
    await expect.poll(() => page.evaluate(async () => {
      // @ts-expect-error Vite source import.
      const { useTeaCompassStore } = await import('/src/lib/teaCompassStore.ts');
      const state = useTeaCompassStore.getState();
      return { pending: state.pendingPromotions, productId: state.entries.find((entry: any) => entry.id === 'selected')?.draftProductId };
    })).toEqual({ pending: [], productId: 'inventory-river' });
    expect(promotions).toBe(2);
  });

  test('shows permanent promotion errors without adding a retry queue', async ({ page }) => {
    await page.route('**/api/compass/entries/selected/promote', route =>
      route.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ error: 'Compass entry not found' }) }),
    );
    await page.getByRole('button', { name: 'Add information for River Stone', exact: true }).filter({ visible: true }).click();
    await page.getByTestId('tea-panel-actions').filter({ visible: true }).getByRole('button', { name: 'Stock', exact: true }).click();
    await expect(page.getByText('Could not add to Stock: Compass entry not found', { exact: true })).toBeVisible();
    expect(await page.evaluate(async () => {
      // @ts-expect-error Vite source import.
      const { useTeaCompassStore } = await import('/src/lib/teaCompassStore.ts');
      return useTeaCompassStore.getState().pendingPromotions;
    })).not.toContain('selected');
  });

  test('uses independent four-state sourcing decisions without changing verdict or stock status', async ({ page }) => {
    const publicationBefore = await page.evaluate(async () => {
      const response = await fetch('/api/products');
      const [product] = await response.json();
      return { is_public: product.is_public, shown_in_shop: product.shown_in_shop };
    });
    await page.getByRole('button', { name: 'Add information for Cloud Peak', exact: true }).filter({ visible: true }).click();
    // Reject and Want are the same two words as the card; neither pressed is considering.
    const decision = page.getByTestId('library-entry-detail').filter({ visible: true }).getByRole('group', { name: /^Want(,| or) reject/ });
    const read = () => page.evaluate(async () => {
      // @ts-expect-error Vite source import.
      const { useTeaCompassStore } = await import('/src/lib/teaCompassStore.ts');
      const entry = useTeaCompassStore.getState().entries.find((item: any) => item.id === 'unresolved');
      return { decision: entry.decision, verdict: entry.verdict, status: entry.status };
    });
    const want = decision.getByRole('button', { name: 'Want', exact: true });
    const reject = decision.getByRole('button', { name: 'Reject', exact: true });
    await want.click();
    await expect(want).toHaveAttribute('aria-pressed', 'true');
    await expect.poll(read).toEqual({ decision: 'selected', verdict: 'love', status: 'incoming' });
    await want.click();
    await expect(want).toHaveAttribute('aria-pressed', 'false');
    await expect.poll(read).toEqual({ decision: 'considering', verdict: 'love', status: 'incoming' });
    await reject.click();
    await expect(reject).toHaveAttribute('aria-pressed', 'true');
    await expect.poll(async () => (await read()).decision).toBe('passed_on');
    for (const control of await decision.getByRole('button').all()) {
      expect((await control.boundingBox())?.height).toBeGreaterThanOrEqual(tapFloor());
    }
    await reject.click();
    await expect(reject).toHaveAttribute('aria-pressed', 'false');
    await expect.poll(read).toEqual({ decision: 'considering', verdict: 'love', status: 'incoming' });
    const publicationAfter = await page.evaluate(async () => {
      const response = await fetch('/api/products');
      const [product] = await response.json();
      return { is_public: product.is_public, shown_in_shop: product.shown_in_shop };
    });
    expect(publicationAfter).toEqual(publicationBefore);
  });

  test('applies every supported dimensional filter to the result set', async ({ page }) => {
    // Seventeen filters, each switching Transferred and Rejected in the View sheet,
    // whose drawer slides in and out: more than the default 30 seconds on a phone.
    test.setTimeout(90_000);
    const cases: Array<[Record<string, string>, string]> = [
      [{ decision: 'none' }, 'Cloud Peak'], [{ verdict: 'pass' }, 'River Stone'],
      [{ possession: 'none' }, 'Cloud Peak'], [{ possession: 'sample' }, 'Held Sample'], [{ journey: 'journey-taiwan' }, 'Cloud Peak'],
      [{ vendor: 'Lin Tea' }, 'River Stone'], [{ place: 'visit-chen' }, 'Cloud Peak'],
      [{ date: 'this_year' }, 'Cloud Peak'], [{ category: 'teaware' }, 'Old Kiln Cup'],
      [{ type: 'Sheng' }, 'Cloud Peak'], [{ origin: 'Alishan' }, 'River Stone'],
      [{ year: '2024' }, 'Cloud Peak'], [{ price: 'known' }, 'Cloud Peak'],
      [{ sampleState: 'requested' }, 'Cloud Peak'], [{ sampleState: 'tasted' }, 'Held Sample'], [{ photos: 'with' }, 'Cloud Peak'],
      [{ missing: 'price' }, 'Old Kiln Cup'],
    ];
    // A closing drawer can already be offscreen while it still hides the page
    // from the accessibility tree. Finish closing it before reading the next chip.
    const view = page.getByRole('dialog', { name: 'View', exact: true, includeHidden: true });
    const transferred = page.getByRole('button', { name: 'Stop showing transferred teas' });
    const rejected = page.getByRole('button', { name: 'Stop showing rejected teas' });
    for (const [filters, expected] of cases) {
      await page.evaluate(async (next) => {
        // @ts-expect-error Vite source import.
        const { useTeaCompassStore } = await import('/src/lib/teaCompassStore.ts');
        useTeaCompassStore.getState().setLibraryFilters(next);
      }, filters);
      const isTransferred = expected === 'Held Sample' || expected === 'Old Kiln Cup';
      await showTransferred(page, isTransferred);
      await expect(view).toHaveCount(0);
      await expect(transferred).toHaveCount(isTransferred ? 1 : 0);
      // The cup was passed on, so it lives in the Rejected view as well as Transferred.
      const isRejected = expected === 'Old Kiln Cup';
      await showRejected(page, isRejected);
      await expect(view).toHaveCount(0);
      await expect(rejected).toHaveCount(isRejected ? 1 : 0);
      await expect(page.getByText(expected, { exact: true }).filter({ visible: true })).toBeVisible();
      const excluded = expected === 'Old Kiln Cup' ? 'Cloud Peak' : 'Old Kiln Cup';
      await expect(page.getByText(excluded, { exact: true }).filter({ visible: true })).toHaveCount(0);
    }
  });

  test('clearing Transferred keeps the rejected view and its price filter', async ({ page }) => {
    await showTransferred(page, true);
    await showRejected(page, true);
    await openLibraryFilters(page);
    await page.getByLabel('Missing information', { exact: true }).selectOption('price');
    await page.getByRole('button', { name: 'Apply filters' }).click();
    const cup = page.getByText('Old Kiln Cup', { exact: true }).filter({ visible: true });
    await expect(cup).toBeVisible();
    const transferred = page.getByRole('button', { name: 'Stop showing transferred teas' });
    await transferred.click();
    await expect(transferred).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Remove Missing information: Price' })).toBeVisible();
    await expect(cup).toBeVisible();
    await page.getByRole('button', { name: 'Stop showing rejected teas' }).click();
    await expect(cup).toHaveCount(0);
    await expect(page.getByText('Held Sample', { exact: true }).filter({ visible: true })).toBeVisible();
  });

  test('never treats an incoming sample as possessed or received', async ({ page }) => {
    for (const filters of [{ possession: 'none' }, { sampleState: 'requested' }]) {
      await page.evaluate(async (next) => {
        // @ts-expect-error Vite source import.
        const { useTeaCompassStore } = await import('/src/lib/teaCompassStore.ts');
        useTeaCompassStore.getState().setLibraryFilters(next);
      }, filters);
      await expect(page.getByText('Cloud Peak', { exact: true }).filter({ visible: true })).toBeVisible();
    }
    for (const filters of [{ possession: 'sample' }, { possession: 'working' }, { sampleState: 'received' }, { sampleState: 'tasted' }]) {
      await page.evaluate(async (next) => {
        // @ts-expect-error Vite source import.
        const { useTeaCompassStore } = await import('/src/lib/teaCompassStore.ts');
        useTeaCompassStore.getState().setLibraryFilters(next);
      }, filters);
      await expect(page.getByText('Cloud Peak', { exact: true }).filter({ visible: true })).toHaveCount(0);
    }
  });

  test('orders by every sort option and switches between List and Photos', async ({ page }) => {
    // Sorting orders the teas within each supplier, so put the two active teas
    // under one supplier and read the order there.
    await page.evaluate(async () => {
      // @ts-expect-error Vite source import.
      const { useTeaCompassStore } = await import('/src/lib/teaCompassStore.ts');
      useTeaCompassStore.setState((state: any) => ({ entries: state.entries.map((entry: any) => ['unresolved', 'selected'].includes(entry.id) ? { ...entry, vendorName: 'Shared Supplier', vendorId: null } : entry) }));
    });
    const cases: Array<[string, string]> = [['Most recent', 'River Stone'], ['Highest score', 'Cloud Peak'], ['Price · low to high', 'River Stone'], ['Name · A–Z', 'Cloud Peak']];
    for (const [label, expectedFirst] of cases) {
      const sheet = await openViewAndSort(page);
      await sheet.getByRole('button', { name: label, exact: true }).click();
      const titles = page.getByRole('region', { name: 'Shared Supplier' }).locator('article button[aria-label^="Edit tea name:"]').filter({ visible: true });
      await expect(titles.first()).toHaveText(expectedFirst);
    }
    await toggleLibraryPhotos(page);
    let sheet = await openViewAndSort(page);
    await expect(sheet.getByRole('button', { name: 'Photos', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await sheet.getByRole('button', { name: 'List', exact: true }).click();
    sheet = await openViewAndSort(page);
    await expect(sheet.getByRole('button', { name: 'Photos', exact: true })).toHaveAttribute('aria-pressed', 'false');
    await page.keyboard.press('Escape');
  });

  test('shows only All, To taste, Chosen, and Waiting as primary Library views', async ({ page }) => {
    const controls = page.getByTestId('library-controls').filter({ visible: true });
    for (const label of ['All', 'To taste', 'Chosen', 'Waiting']) await expect(controls.getByRole('button', { name: new RegExp(`^${label}`) })).toBeVisible();
    // Rejected moved into the View sheet (2026-11-29).
    await expect(controls.getByRole('button', { name: /^Rejected/ })).toHaveCount(0);
    for (const legacy of ['Mine', 'Queue', 'Loved', 'Want', 'Pass', 'Selected']) await expect(controls.getByRole('button', { name: new RegExp(`^${legacy}`) })).toHaveCount(0);
    await controls.getByRole('button', { name: /^Chosen/ }).click();
    // Chosen is a decision to buy or a tea already ordered or held (libraryEntryChosen),
    // so River Stone (selected) and Cloud Peak (on its way) both belong; the rejected cup does not.
    await expect(page.getByText('River Stone', { exact: true }).filter({ visible: true })).toBeVisible();
    await expect(page.getByText('Cloud Peak', { exact: true }).filter({ visible: true })).toBeVisible();
    await expect(page.getByText('Old Kiln Cup', { exact: true }).filter({ visible: true })).toHaveCount(0);
  });

  test('Waiting and Search are separate targets on a narrow Library screen', async ({ page }) => {
    const controls = page.getByTestId('library-controls').filter({ visible: true });
    const waiting = controls.getByRole('button', { name: /^Waiting/ });
    const search = controls.getByRole('button', { name: 'Search Library', exact: true });
    await expect(controls.getByTestId('library-waiting-dot')).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    for (const width of [320, 360, 375, 390, 430]) {
      await page.setViewportSize({ width, height: 740 });
      // The desktop rail retracts during a resize. Wait for the moving tab to
      // stabilise, then measure both targets in the same animation frame.
      await waiting.click({ trial: true });
      await expect(search).toBeVisible();
      const checkTargets = async (enlarged = false) => {
        const [lastTab, icon] = await waiting.or(search).evaluateAll(buttons =>
          buttons.map(button => {
            const { top, right, left, height } = button.getBoundingClientRect();
            return { top, right, left, height };
          }),
        );
        if (enlarged && icon.top > lastTab.top) {
          expect(lastTab.top + lastTab.height, 'Search has a clear row at ' + width).toBeLessThanOrEqual(icon.top);
        } else {
          expect(lastTab.top, 'One row at ' + width).toBeCloseTo(icon.top);
          expect(lastTab.right, 'Waiting finishes before Search at ' + width).toBeLessThanOrEqual(icon.left);
        }
        expect(Math.min(lastTab.height, icon.height)).toBeGreaterThanOrEqual(tapFloor());
      };
      await checkTargets();
      // Wider lettering can use an extra line, but never cover an action.
      const wider = await page.addStyleTag({ content: '.library-segment { letter-spacing: 0.12em !important }' });
      await checkTargets(true);
      await wider.evaluate(style => style.remove());
      await waiting.click();
      await expect(waiting).toHaveAttribute('aria-pressed', 'true');
      await search.click();
      await expect(controls.getByRole('textbox', { name: 'Search Library' })).toBeFocused();
      await controls.getByRole('button', { name: 'Close search' }).click();
      await controls.getByRole('button', { name: /^All/ }).click();
    }
  });

  test('a second tap lands even before the first one has been drawn', async ({ page }) => {
    const controls = page.getByTestId('library-controls').filter({ visible: true });
    const waiting = controls.getByRole('button', { name: /^Waiting/ });
    const all = controls.getByRole('button', { name: /^All/ });
    await waiting.click();
    await expect(waiting).toHaveAttribute('aria-pressed', 'true');
    // Both taps in one go, so the screen cannot catch up in between.
    const [first, second] = [await all.elementHandle(), await waiting.elementHandle()];
    await page.evaluate(([one, two]) => {
      (one as HTMLElement).click();
      (two as HTMLElement).click();
    }, [first, second]);
    await expect(waiting).toHaveAttribute('aria-pressed', 'true');
    await expect(page).toHaveURL(/show=waiting/);
    // Each tap is its own step back.
    await page.goBack();
    await expect(all).toHaveAttribute('aria-pressed', 'true');
  });

  test('keeps dimensional filters, sorting, and List/Photos as separate controls', async ({ page }) => {
    await showTransferred(page, true);
    await openLibraryFilters(page);
    for (const label of ['Decision', 'Verdict', 'Kept as', 'Trip', 'Vendor', 'Place', 'Date', 'Category', 'Type', 'Origin', 'Year', 'Price', 'Sample state', 'Photos', 'Missing information']) {
      await expect(page.getByLabel(label, { exact: true })).toBeVisible();
    }
    await page.getByLabel('Decision').selectOption('passed_on');
    await page.getByRole('button', { name: 'Apply filters' }).click();
    // A passed-on tea is shown by the Rejected view, and the filter stays applied there.
    await showRejected(page, true);
    await expect(page.getByText('Old Kiln Cup', { exact: true }).filter({ visible: true })).toBeVisible();
    await expect(page.getByText('Cloud Peak', { exact: true }).filter({ visible: true })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Remove Decision: Passed on' })).toBeVisible();
    // Sorting and List/Photos stay their own controls in View & sort, untouched by the filter.
    const sheet = await openViewAndSort(page);
    await expect(sheet.getByRole('button', { name: 'Most recent' })).toBeVisible();
    await expect(sheet.getByRole('button', { name: 'Photos', exact: true })).toBeVisible();
    await page.keyboard.press('Escape');
  });

  test('searches broadly across vendor, origin, notes, and journey/place fragments', async ({ page }) => {
    const search = await librarySearch(page);
    for (const query of ['Chen', 'Yunnan', 'Taiwan', 'Taipei', 'Sheng']) {
      await search.fill(query);
      await expect(page.getByText('Cloud Peak', { exact: true }).filter({ visible: true })).toBeVisible();
    }
  });

  test('resolves Journey and Visit records for filters instead of matching opaque ids', async ({ page }) => {
    const search = await librarySearch(page);
    for (const query of ['Taiwan', 'Spring 2026', 'Taipei']) {
      await search.fill(query);
      await expect(page.getByText('Cloud Peak', { exact: true }).filter({ visible: true })).toBeVisible();
    }
    await search.fill('');
    await openLibraryFilters(page);
    await page.getByLabel('Trip').selectOption('journey-taiwan');
    await page.getByLabel('Place').selectOption('visit-chen');
    await page.getByRole('button', { name: 'Apply filters' }).click();
    await expect(page.getByText('Cloud Peak', { exact: true }).filter({ visible: true })).toBeVisible();
  });

  test('keeps verdict separate and asks for the sourcing decision in Waiting', async ({ page }) => {
    // The redesign folds "Sort your tasting" into Waiting's "Tasted, want it?":
    // the tasting keeps its verdict, and Want there sets only the decision.
    await page.evaluate(async () => {
      // @ts-expect-error Vite source import.
      const { useTeaCompassStore } = await import('/src/lib/teaCompassStore.ts');
      useTeaCompassStore.setState((state: any) => ({ entries: state.entries.map((entry: any) => ({ ...entry, tasting: { quality: 8 }, verdict: entry.id === 'unresolved' ? 'love' : undefined, decision: null, status: 'noted' })) }));
    });
    await page.getByRole('button', { name: /^Waiting \d+$/ }).click();
    const card = page.getByTestId('library-waiting-decide').filter({ visible: true }).getByTestId('library-entry-unresolved');
    await card.getByRole('button', { name: 'Want', exact: true }).click();
    await expect.poll(() => page.evaluate(async () => {
      // @ts-expect-error Vite source import.
      const { useTeaCompassStore } = await import('/src/lib/teaCompassStore.ts');
      const entry = useTeaCompassStore.getState().entries.find((item: any) => item.id === 'unresolved');
      return { verdict: entry.verdict, decision: entry.decision, status: entry.status };
    })).toEqual({ verdict: 'love', decision: 'selected', status: 'noted' });
    await expect(page.getByText(/want list/i)).toHaveCount(0);
  });

  test('migrates legacy persisted filters and keeps every Library control at least 44px', async ({ page }) => {
    const migrated = await page.evaluate(async () => {
      localStorage.setItem('teajia-compass', JSON.stringify({ state: { browseFilter: 'loved' }, version: 3 }));
      // @ts-expect-error Vite source import.
      const { migrateCompassPersistedState } = await import('/src/lib/teaCompassStore.ts');
      return migrateCompassPersistedState({ browseFilter: 'loved' }, 3);
    });
    expect(migrated).toMatchObject({ browseFilter: 'all', libraryFilters: {} });
    const legacyWant = await page.evaluate(async () => {
      // @ts-expect-error Vite source import.
      const { migrateCompassPersistedState } = await import('/src/lib/teaCompassStore.ts');
      return migrateCompassPersistedState({ browseFilter: 'want', entries: [{ id: 'legacy-sample', isSample: true }] }, 3);
    });
    expect(legacyWant).toMatchObject({ browseFilter: 'all', entries: [{ sampleState: 'requested' }] });
    // Measured once the controls are on screen; a button hidden by the layout is not a tap target.
    await expect(page.locator('[data-testid="library-controls"]').filter({ visible: true }).first()).toBeVisible();
    for (const button of await page.locator('[data-testid="library-controls"] button').filter({ visible: true }).all()) {
      const box = await button.boundingBox();
      expect(box?.height).toBeGreaterThanOrEqual(tapFloor());
    }
  });

  test('routes Order to a single draft without proposing receipt or changing Inventory', async ({ page }) => {
    await expect(page.getByText('Co-Tasting', { exact: true })).toHaveCount(0);
    expect(await page.locator('[data-testid^="library-entry-"] button button').count()).toBe(0);

    // A tea on its way counts as chosen, so its card's Want is lit.
    await expect(page.getByTestId('library-entry-unresolved').filter({ visible: true }).getByRole('button', { name: 'Want', exact: true })).toHaveAttribute('aria-pressed', 'true');

    let proposals = 0;
    await page.route('**/api/compass/entries/selected/receipt-proposals', async route => {
      proposals += 1;
      const proposed = route.request().postDataJSON();
      await route.fulfill({ json: { id: 'library-proposal', account_id: 'acct-bali', compass_entry_id: 'selected', status: 'pending', created_at: '', updated_at: '', proposed_by_user_id: 'test', ...proposed } });
    });
    // The order action lives on the tea record's Orders tab.
    await page.getByRole('button', { name: 'Add information for River Stone', exact: true }).filter({ visible: true }).click();
    await openRecordSection(page, 'Purchasing');
    await page.getByRole('group', { name: 'Next step for this tea' }).getByRole('button', { name: 'Order shop stock', exact: true }).click();
    await expect(page.getByRole('tab', { name: 'Source', exact: true })).toHaveAttribute('aria-selected', 'true');
    const purpose = page.getByLabel('Inventory purpose').filter({ visible: true });
    await expect(purpose).toHaveValue('working');
    await expect(page.getByLabel('Acquisition').filter({ visible: true })).toHaveValue('purchase');
    const sourceBuy = page.getByTestId('capture-action-footer').filter({ visible: true }).getByRole('button', { name: 'Draft supplier order', exact: true });
    await expect(sourceBuy).toHaveAttribute('aria-expanded', 'true');
    await sourceBuy.click();
    await expect(purpose).toBeHidden();
    await page.evaluate(async () => {
      // @ts-expect-error Vite source import.
      const { useTeaCompassStore } = await import('/src/lib/teaCompassStore.ts');
      useTeaCompassStore.getState().updateEntry('selected', { notes: 'picker stays closed after this update' });
    });
    await expect(purpose).toBeHidden();
    await sourceBuy.click();
    await expect(purpose).toBeVisible();
    // Found by what the controls are called, not by the panel's wrapper, so a restyle cannot hide them from this check.
    await page.getByLabel('Purchase quantity').filter({ visible: true }).fill('25');
    await page.getByRole('button', { name: 'Add to order draft' }).filter({ visible: true }).evaluate((button: HTMLButtonElement) => { button.click(); button.click(); });
    await expect(page.getByText('Added to supplier order draft', { exact: true })).toBeVisible();
    expect(proposals).toBe(0);
    expect(compassRequestCount(page, 'POST /api/products')).toBe(0);
    expect(compassRequestCount(page, 'POST /api/inventory/receipts')).toBe(0);
    expect(await page.evaluate(async () => {
      // @ts-expect-error Vite source import.
      const { useLedgerStore } = await import('/src/lib/ledgerStore.ts');
      return useLedgerStore.getState().transactions.flatMap((transaction: any) => transaction.items)
        .filter((item: any) => item.compassEntryId === 'selected').map((item: any) => item.quantityGrams);
    })).toEqual([25]);
  });

  test('names every active filter and removes one without clearing the others', async ({ page }) => {
    await page.evaluate(async () => {
      // @ts-expect-error Vite source import.
      const { useTeaCompassStore } = await import('/src/lib/teaCompassStore.ts');
      useTeaCompassStore.getState().setLibraryFilters({ decision: 'passed_on', category: 'teaware' });
    });
    await expect(page.getByRole('button', { name: 'Remove Decision: Passed on' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Remove Category: Teaware' })).toBeVisible();
    await page.getByRole('button', { name: 'Remove Decision: Passed on' }).click();
    await expect(page.getByRole('button', { name: 'Remove Decision: Passed on' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Remove Category: Teaware' })).toBeVisible();
  });

  test('groups all fifteen filters without hiding a dimension', async ({ page }) => {
    await openLibraryFilters(page);
    for (const group of ['Where and when', 'Tea', 'State', 'Samples & Inventory', 'Completeness']) {
      await expect(page.getByRole('heading', { name: group, exact: true })).toBeVisible();
    }
    for (const label of ['Trip', 'Vendor', 'Place', 'Date', 'Category', 'Type', 'Origin', 'Year', 'Price', 'Decision', 'Verdict', 'Kept as', 'Sample state', 'Photos', 'Missing information']) {
      await expect(page.getByLabel(label, { exact: true })).toBeVisible();
    }
  });

  test('shows honest local-data state when Library hydration fails', async ({ page }) => {
    await page.evaluate(async () => {
      // @ts-expect-error Vite source import.
      const { useTeaCompassStore } = await import('/src/lib/teaCompassStore.ts');
      useTeaCompassStore.setState({ hydrationStatus: 'error' });
    });
    await expect(page.getByRole('alert')).toContainText('Showing local Library data');
    await expect(page.getByRole('button', { name: 'Retry Library sync' })).toBeVisible();
  });

  test('desktop detail keeps Share and the complete action set reachable', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name.includes('Mobile'), 'Desktop split-pane contract');
    const selectedRail = page.getByTestId('library-entry-selected').filter({ visible: true });
    await selectedRail.getByRole('button', { name: 'Add information for River Stone', exact: true }).click();
    const detail = page.getByTestId('library-entry-detail').filter({ visible: true });
    // The one-page record: Taste; Sample, Order, Stock under the pair (photos
    // have their places by the name, talk its own line), Share at its head,
    // Delete in Files. The Queue star is gone (Q5).
    const actions = detail.getByTestId('tea-panel-actions');
    await expect(actions.getByTestId('tea-panel-taste')).toHaveText('Tasted 5/10');
    for (const name of ['Sample', 'Order', 'Stock']) await expect(actions.getByRole('button', { name, exact: true })).toBeVisible();
    await openRecordSection(page, 'Files & history');
    await expect(detail.getByRole('button', { name: 'Delete entry', exact: true })).toBeVisible();
    await expect(detail.getByRole('button', { name: 'Queue', exact: true })).toHaveCount(0);
    await detail.getByRole('button', { name: 'Share', exact: true }).click();
    await expect(page.locator('p').filter({ hasText: /^Share$/ }).filter({ visible: true })).toBeVisible();
  });

  test('mobile photo dialog traps focus, inerts the app, and restores its trigger', async ({ page }, testInfo) => {
    test.skip(!testInfo.project.name.includes('Mobile'), 'Mobile card lightbox contract');
    await page.evaluate(async () => {
      // @ts-expect-error Vite source import.
      const { useTeaCompassStore } = await import('/src/lib/teaCompassStore.ts');
      useTeaCompassStore.setState((state: any) => ({ entries: state.entries.map((entry: any) => entry.id === 'selected' ? { ...entry, photos: ['data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg"/%3E', 'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 2 2"/%3E'] } : entry) }));
    });
    await page.getByTestId('library-entry-selected').filter({ visible: true }).getByRole('button', { name: 'Add information for River Stone', exact: true }).click();
    await openRecordSection(page, 'Tea photos');
    const trigger = page.getByTestId('library-entry-detail').filter({ visible: true }).getByRole('button', { name: 'Frame photo 1', exact: true }).first();
    await trigger.click();
    await page.getByRole('button', { name: 'View original', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Photo viewer' });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Close photo viewer' })).toBeFocused();
    expect(await page.locator('#root').evaluate((root: HTMLElement) => root.inert)).toBe(true);
    await page.keyboard.press('Shift+Tab');
    await expect(dialog.getByRole('button', { name: 'View photo 2' })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(trigger).toBeFocused();
    expect(await page.locator('#root').evaluate((root: HTMLElement) => root.inert)).toBe(false);
  });
});

test.describe('Library Waiting in the address', () => {
  test.beforeEach(async ({ page }) => installCompassHarness(page, { compassEntries: [
    { id: 'waiting-sample', name: 'Waiting Sample', category: 'tea', status: 'noted', sample_state: 'received', created_at: '2026-11-20T00:00:00.000Z' },
  ] }));
  test.afterEach(async ({ page }) => expectNoUnhandledCompassApi(page));

  test('opens Waiting from a link, and back returns to All', async ({ page }) => {
    await page.goto('/admin/curate-parts?tab=library', { waitUntil: 'domcontentloaded' });
    const all = page.getByRole('button', { name: /^All \d+$/ });
    await expect(all).toHaveAttribute('aria-pressed', 'true', { timeout: 15_000 });
    await page.getByRole('button', { name: /^Waiting \d+$/ }).click();
    await expect(page).toHaveURL(/show=waiting/);
    await expect(page.getByTestId('library-waiting').filter({ visible: true })).toContainText('Waiting Sample');
    await page.goBack();
    await expect(all).toHaveAttribute('aria-pressed', 'true');
    await expect(page).not.toHaveURL(/show=/);
    await page.goto('/admin/curate-parts?tab=library&show=waiting', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('button', { name: /^Waiting \d+$/ })).toHaveAttribute('aria-pressed', 'true', { timeout: 15_000 });
  });
});

test.describe('Library Waiting brings in Stock teas with no Library card', () => {
  test.beforeEach(async ({ page }) => installCompassHarness(page, {
    compassEntries: [{ id: 'just-noted', name: 'Just Noted', category: 'tea', status: 'noted', created_at: '2026-11-20T00:00:00.000Z' }],
    products: [{ id: 'bulk-1', given_name: 'Bulk Intake Oolong', type: 'Oolong', status: 'Draft', stock_grams: 500, cost_amount: null, quantity_purchased: 0, inventory_purpose: 'working' }],
  }));
  test.afterEach(async ({ page }) => expectNoUnhandledCompassApi(page));

  test('a Stock tea with no cost waits under what it cost, and opens in Stock', async ({ page }) => {
    await page.goto('/admin/curate-parts?tab=library&show=waiting', { waitUntil: 'domcontentloaded' });
    const group = page.getByTestId('library-waiting-cost').filter({ visible: true });
    await expect(group).toContainText('Bulk Intake Oolong', { timeout: 15_000 });
    await expect(group.getByRole('link', { name: 'Open in Stock' })).toHaveAttribute('href', '/admin/stock?panel=bulk-1');
    await expect(page.getByText('Nothing is waiting on you.')).toHaveCount(0);
  });
});

test.describe('Library Waiting holds what agents left and suppliers to reach', () => {
  const find = { batch_id: 'b-1', found_by: 'GrokBot', url: 'https://shop.example', vendor: 'Wang Laoshi', contact: null, note: null, found_at: '2026-11-27T00:00:00Z',
    teas: [{ id: 's-1', name: 'Yiwu Gushu', category: 'tea', type: 'Puerh', year: 2019, price: null, note: null }, { id: 's-2', name: 'Bulang', category: 'tea', type: 'Puerh', year: null, price: null, note: null }] };
  const todo = { id: 't-1', text: 'Ask Wang for the 2018', compass_entry_id: null, vendor_id: null, from_agent: 'Hermes', created_at: '2026-11-27T00:00:00Z', tea_name: null, vendor_name: null };
  test.afterEach(async ({ page }) => expectNoUnhandledCompassApi(page));

  test('a find opens from its row, a to-do ticks and undoes, and a supplier with no way to reach shows', async ({ page }) => {
    await installCompassHarness(page, {
      compassEntries: [{ id: 'chen-tea', name: 'Chen Oolong', category: 'tea', status: 'noted', vendor_id: 'vendor-chen', linked_customer_id: 'vendor-chen', vendor_name: 'Chen Family', created_at: '2026-11-20T00:00:00.000Z' }],
      agentSuggestions: [find], todos: [todo],
    });
    await page.goto('/admin/curate-parts?tab=library&show=waiting', { waitUntil: 'domcontentloaded' });
    const found = page.getByTestId('library-waiting-found').filter({ visible: true });
    await expect(found).toContainText('GrokBot', { timeout: 15_000 });
    await found.getByRole('button', { name: 'Pick' }).click();
    await expect(page).toHaveURL(/find=b-1/);
    await expect(page.getByTestId('agent-finds-sheet')).toBeVisible();
    await page.goBack();
    await expect(page.getByTestId('agent-finds-sheet')).toHaveCount(0);

    const todos = page.getByTestId('library-waiting-todo-row').filter({ visible: true });
    await expect(todos).toContainText('Ask Wang for the 2018');
    await todos.getByRole('button', { name: 'Done: Ask Wang for the 2018' }).click();
    await todos.getByRole('button', { name: 'Undo' }).click();
    await expect(todos.getByRole('button', { name: 'Done: Ask Wang for the 2018' })).toBeVisible();

    const reach = page.getByTestId('library-waiting-reach').filter({ visible: true });
    await expect(reach).toContainText('Chen Family');
    await expect(reach.getByRole('link', { name: 'Add a way to reach them' })).toHaveAttribute('href', '/admin/vendors/vendor-chen');
  });

  test('when what agents left cannot be read, Waiting says so and the tea groups still show', async ({ page }) => {
    await installCompassHarness(page, {
      compassEntries: [{ id: 'waiting-sample', name: 'Waiting Sample', category: 'tea', status: 'noted', sample_state: 'received', created_at: '2026-11-20T00:00:00.000Z' }],
      failRequests: [{ match: 'GET /api/curate/todos', times: 10 }],
    });
    await page.goto('/admin/curate-parts?tab=library&show=waiting', { waitUntil: 'domcontentloaded' });
    const waiting = page.getByTestId('library-waiting').filter({ visible: true });
    await expect(waiting).toContainText('Waiting Sample', { timeout: 15_000 });
    await expect(waiting.getByText('What your agent left could not be read', { exact: false })).toBeVisible({ timeout: 15_000 });
  });
});

test.describe('Library Waiting says when Google Drive needs connecting again', () => {
  test.afterEach(async ({ page }) => expectNoUnhandledCompassApi(page));
  test('one row, opening Settings, and only while the link is broken', async ({ page }) => {
    await installCompassHarness(page, {
      compassEntries: [{ id: 'just-noted', name: 'Just Noted', category: 'tea', status: 'noted', created_at: '2026-11-20T00:00:00.000Z' }],
      drive: { connected: true, needs_reconnect: true },
    });
    await page.goto('/admin/curate-parts?tab=library&show=waiting', { waitUntil: 'domcontentloaded' });
    const drive = page.getByTestId('library-waiting-drive').filter({ visible: true });
    await expect(drive).toContainText('Curate photos are not being copied', { timeout: 15_000 });
    await expect(drive.getByRole('link', { name: 'Reconnect in Settings' })).toHaveAttribute('href', '/admin/account-settings#drive');
  });
});

test.describe('Library Waiting opens at a group named in the address', () => {
  test.afterEach(async ({ page }) => expectNoUnhandledCompassApi(page));
  test('&group=reach brings Suppliers to reach into view below a long list of samples', async ({ page }) => {
    const samples = Array.from({ length: 14 }, (_, i) => ({ id: `s-${i}`, name: `Sample ${i}`, category: 'tea', status: 'noted', sample_state: 'received', created_at: '2026-11-20T00:00:00.000Z' }));
    await installCompassHarness(page, {
      compassEntries: [...samples, { id: 'chen-tea', name: 'Chen Oolong', category: 'tea', status: 'noted', vendor_id: 'vendor-chen', linked_customer_id: 'vendor-chen', vendor_name: 'Chen Family', created_at: '2026-11-20T00:00:00.000Z' }],
    });
    await page.goto('/admin/curate-parts?tab=library&show=waiting&group=reach', { waitUntil: 'domcontentloaded' });
    const reach = page.getByTestId('library-waiting-reach').filter({ visible: true });
    await expect(reach).toContainText('Chen Family', { timeout: 15_000 });
    await expect(reach).toBeInViewport();
    await expect(page.getByTestId('library-waiting-taste').filter({ visible: true }).getByText('Sample 0', { exact: true })).not.toBeInViewport();
  });
});

test.describe('Library Waiting rows stay where they were tapped', () => {
  test.afterEach(async ({ page }) => expectNoUnhandledCompassApi(page));
  test('Want saves in place, and the card asks how much for the next order', async ({ page }) => {
    await installCompassHarness(page, {
      compassEntries: [{ id: 'tasted', name: 'Honey Orchid Dancong', category: 'tea', type: 'Oolong', status: 'noted', sample_state: 'received', tasting: JSON.stringify({ quality: 8 }), vendor_name: 'Li', created_at: '2026-11-19T00:00:00.000Z' }],
    });
    await page.goto('/admin/curate-parts?tab=library&show=waiting', { waitUntil: 'domcontentloaded' });
    // Waiting is the Library, guided: the tea is its Library card under a guide line.
    const decide = page.getByTestId('library-waiting-decide').filter({ visible: true });
    const card = decide.getByTestId('library-entry-tasted');
    await expect(card).toContainText('Honey Orchid Dancong', { timeout: 15_000 });
    await card.getByRole('button', { name: 'Want', exact: true }).click();
    // It stays where it was tapped. Want is not an order (Adrian, 2026-11-30):
    // the card now asks how much for the supplier's next order.
    await expect(card).toContainText('You want it. How many grams for your next order?');
    await expect(card.getByRole('button', { name: 'Add to next order', exact: true })).toBeDisabled();
    await expect.poll(() => page.evaluate(async () => {
      // @ts-expect-error Vite source import.
      const { useTeaCompassStore } = await import('/src/lib/teaCompassStore.ts');
      return useTeaCompassStore.getState().entries.find((entry: any) => entry.id === 'tasted')?.decision;
    })).toBe('selected');
    // One line a tea, never wider than the phone.
    const width = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(width).toBeLessThanOrEqual(0);
  });
});

test.describe('One arrival sheet', () => {
  test.afterEach(async ({ page }) => expectNoUnhandledCompassApi(page));
  test('Review in Waiting shows what came; approving one line leaves the other waiting', async ({ page }) => {
    const receipt = (id: string, quantity: number) => ({ id, compass_entry_id: 'arriving', product_id: null, product_name: 'Jingmai Gushu', purpose: 'working', quantity, unit: 'g', acquisition_kind: 'purchase', created_at: '2026-11-27T00:00:00Z', tea_name: 'Jingmai Gushu', vendor_name: 'Wang', status: 'pending', idempotency_key: id, ledger_id: null });
    await installCompassHarness(page, {
      compassEntries: [{ id: 'arriving', name: 'Jingmai Gushu', category: 'tea', type: 'Puerh', status: 'incoming', decision: 'selected', vendor_name: 'Wang', created_at: '2026-11-20T00:00:00.000Z' }],
      pendingReceipts: [receipt('r-1', 357), receipt('r-2', 200)],
    });
    await page.goto('/admin/curate-parts?tab=library&show=waiting', { waitUntil: 'domcontentloaded' });
    const arrivals = page.getByTestId('library-waiting-arrival').filter({ visible: true });
    await arrivals.getByRole('button', { name: 'Review' }).click({ timeout: 15_000 });
    await expect(page).toHaveURL(/arrival=tea%3Aarriving|arrival=tea:arriving/);
    const lines = page.getByTestId('arrival-review').getByTestId('arrival-line');
    await expect(lines).toHaveCount(2);
    await expect(lines.nth(0)).toContainText('Wang · 357 g');
    await lines.nth(0).getByRole('button', { name: 'Approve' }).click();
    await expect(lines.nth(0)).toContainText('In Stock');
    await expect(lines.nth(1).getByRole('button', { name: 'Approve' })).toBeVisible();
    await page.goBack();
    await expect(page.getByTestId('arrival-review')).toHaveCount(0);
  });
});
