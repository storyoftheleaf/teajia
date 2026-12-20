import { test, expect } from './fixtures';
import { installCompassHarness, openCompass } from './helpers/compassHarness';

test('a measured free sample stays private and only confirmation changes Inventory', async ({ page }) => {
  await installCompassHarness(page);
  let proposed: any;
  let accepted = false;
  let cancelled = false;
  await page.route('**/api/compass/entries/sample-entry/receipt-proposals', async route => {
    proposed = route.request().postDataJSON();
    await route.fulfill({ json: { id: 'proposal-1', account_id: 'acct-bali', compass_entry_id: 'sample-entry', status: 'pending', created_at: '', updated_at: '', proposed_by_user_id: 'test', ...proposed } });
  });
  await page.route('**/api/curate/receipt-proposals/proposal-1/reject', async route => {
    cancelled = true;
    await route.fulfill({ json: { id: 'proposal-1', status: 'rejected' } });
  });
  await page.route('**/api/curate/receipt-proposals/proposal-1/accept', async route => {
    accepted = true;
    await route.fulfill({ json: { proposal: { id: 'proposal-1', status: 'accepted' }, product_id: 'product-1', ledger_id: 'ledger-1', alreadyAccepted: false } });
  });
  await openCompass(page);
  await page.evaluate(async () => {
    const { useTeaCompassStore } = await import('/src/lib/teaCompassStore.ts');
    const { createEmptyEntry } = await import('/src/components/TeaCompass/types.ts');
    const entry = { ...createEmptyEntry('tea'), id: 'sample-entry', name: 'Free sample', vendorName: 'Fixture Supplier', sampleState: 'received', isSample: true, status: 'noted' };
    useTeaCompassStore.setState({ entries: [entry], pendingEntries: [], activeEntryId: 'sample-entry' });
  });
  // Sample, then "It is here" (already in hand): weighing it is optional, and
  // only a weight typed offers the receipt.
  const sample = page.getByTestId('capture-action-footer').filter({ visible: true }).getByRole('button', { name: 'Sample', exact: true });
  await sample.click();
  const quantity = page.getByRole('spinbutton', { name: 'Received quantity' });
  const review = page.getByRole('button', { name: 'Review sample receipt' });
  await expect(quantity).toHaveValue('');
  await expect(review).toHaveCount(0);
  await expect(page.getByLabel('Acquisition', { exact: true })).toHaveCount(0);
  await quantity.fill('10');
  await review.click();
  const confirmation = page.getByRole('dialog', { name: 'Confirm sample receipt' });
  await expect(confirmation.getByText('Confirm only what you received. This sample stays private.')).toBeVisible();
  await expect(confirmation.getByRole('heading', { name: 'Free sample' })).toBeVisible();
  await expect(confirmation.getByText('Fixture Supplier', { exact: true })).toBeVisible();
  await expect(confirmation.getByText('10 g', { exact: true })).toBeVisible();
  await expect(confirmation.getByRole('button', { name: 'Cancel', exact: true })).toBeVisible();
  expect(proposed).toMatchObject({ purpose: 'sample', acquisition_kind: 'free_sample', quantity: 10, unit: 'g' });
  expect(accepted).toBe(false);
  expect(await page.evaluate(async () => (await import('/src/lib/teaCompassStore.ts')).useTeaCompassStore.getState().entries[0].status)).toBe('noted');
  await confirmation.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(confirmation).toHaveCount(0);
  expect(cancelled).toBe(true);
  expect(accepted).toBe(false);

  if (!(await quantity.isVisible())) await sample.click();
  await quantity.fill('10');
  await review.click();
  await confirmation.getByRole('button', { name: 'Record 10 g', exact: true }).click();
  expect(accepted).toBe(true);
  await expect(page.getByRole('link', { name: 'Open tea in Library' })).toHaveAttribute('href', '/admin/compass?tab=library&entry=sample-entry');
  await expect(page.getByRole('link', { name: 'Waiting, under Samples to taste' })).toHaveAttribute('href', '/admin/compass?tab=library&show=waiting&group=taste');
});

test('Library possession filters use linked Inventory purpose, never legacy status', async ({ page }) => {
  await installCompassHarness(page, { products: [
    { id: 'w', source_compass_entry_id: 'working', inventory_purpose: 'working' },
    { id: 's', source_compass_entry_id: 'sample', inventory_purpose: 'sample' },
    { id: 'p', source_compass_entry_id: 'personal', inventory_purpose: 'personal' },
  ] });
  await openCompass(page);
  await page.evaluate(async () => {
    const { useTeaCompassStore } = await import('/src/lib/teaCompassStore.ts');
    const { createEmptyEntry } = await import('/src/components/TeaCompass/types.ts');
    useTeaCompassStore.setState({ entries: ['working', 'sample', 'personal', 'none'].map((id) => ({ ...createEmptyEntry('tea'), id, name: id, status: id === 'none' ? 'in_stock' : 'noted', synced: true })), pendingEntries: [] });
  });
  await page.getByRole('tab', { name: 'Library' }).click();
  await page.getByRole('button', { name: /^View and sort/ }).click();
  await page.getByRole('button', { name: /More filters/ }).click();
  await page.getByLabel('Kept as').selectOption('none');
  await page.getByRole('button', { name: 'Apply filters' }).click();
  await expect(page.locator('span:visible').filter({ hasText: /^none$/ })).toBeVisible();
  await expect(page.getByText('working', { exact: true })).toHaveCount(0);
});

test('retrying a failed receipt proposal keeps exactly one local purchase line', async ({ page }) => {
  await installCompassHarness(page);
  let attempts = 0;
  await page.route('**/api/compass/entries/retry-entry/receipt-proposals', async route => {
    attempts += 1;
    if (attempts === 1) return route.fulfill({ status: 503, json: { error: 'Temporary failure' } });
    return route.fulfill({ json: { id: 'proposal-retry', account_id: 'acct-bali', compass_entry_id: 'retry-entry', status: 'pending', created_at: '', updated_at: '', proposed_by_user_id: 'test', ...route.request().postDataJSON() } });
  });
  await openCompass(page);
  await page.evaluate(async () => {
    const { useTeaCompassStore } = await import('/src/lib/teaCompassStore.ts');
    const { createEmptyEntry } = await import('/src/components/TeaCompass/types.ts');
    const entry = { ...createEmptyEntry('tea'), id: 'retry-entry', name: 'Retry tea', status: 'noted', priceAmount: 10, pricePerUnitGrams: 100 };
    useTeaCompassStore.setState({ entries: [entry], pendingEntries: [], activeEntryId: entry.id });
  });
  await page.getByRole('button', { name: 'Draft supplier order', exact: true }).last().click();
  // A purchase waits in Ledger and proposes its receipt on confirmation (2026-10-28);
  // a gift has no order to confirm, so adding it proposes the receipt at once.
  await page.getByLabel('Acquisition').filter({ visible: true }).selectOption('gift');
  await page.getByRole('button', { name: 'Review receipt' }).click();
  await expect(page.getByRole('alert')).toContainText('Temporary failure');
  await page.getByRole('button', { name: 'Retry receipt' }).click();
  await expect(page.getByText('Inventory changes only after you accept this receipt.').filter({ visible: true }).first()).toBeVisible();
  expect(attempts).toBe(2);
  expect(await page.evaluate(async () => {
    const { useLedgerStore } = await import('/src/lib/ledgerStore.ts');
    return useLedgerStore.getState().transactions.flatMap((transaction) => transaction.items)
      .filter((item) => item.compassEntryId === 'retry-entry').length;
  })).toBe(1);
});

test('removing a tea from the Sample list takes it off the list and leaves its Curate sample status to the shop', async ({ page }) => {
  await installCompassHarness(page, { sampleCart: [{ id: 'bagged-entry', name: 'Bagged tea', compassEntryId: 'bagged-entry' }] });
  await openCompass(page);
  await page.evaluate(async () => {
    const { useTeaCompassStore } = await import('/src/lib/teaCompassStore.ts');
    const { createEmptyEntry } = await import('/src/components/TeaCompass/types.ts');
    const entry = { ...createEmptyEntry('tea'), id: 'bagged-entry', name: 'Bagged tea', isSample: true, sampleState: 'requested', status: 'noted' };
    useTeaCompassStore.setState({ entries: [entry], pendingEntries: [], activeEntryId: entry.id });
  });
  // The Sample list is a picking list for the next batch. Since 2fdccb55 a
  // tea's sample status ("requested", "received", "tasted") is the shop's own
  // record, written by the worker with the sample it describes and read back
  // into Curate; the list no longer edits it from the browser. So taking a tea
  // off the list removes the row and nothing else: the tea is still the
  // requested sample the shop recorded. (Until then the list cleared those
  // marks itself, which is what this test used to assert.)
  await page.getByRole('button', { name: /Sample list/ }).first().click();
  await page.getByRole('button', { name: 'Remove Bagged tea from Sample list' }).click();
  await expect(page.getByRole('button', { name: 'Remove Bagged tea from Sample list' })).toHaveCount(0);
  expect(await page.evaluate(async () => {
    const { useSampleCartStore } = await import('/src/samples/sampleCartStore.ts');
    const { useTeaCompassStore } = await import('/src/lib/teaCompassStore.ts');
    const entry = useTeaCompassStore.getState().getEntry('bagged-entry')!;
    return { onList: useSampleCartStore.getState().items.length, isSample: entry.isSample, sampleState: entry.sampleState };
  })).toEqual({ onList: 0, isSample: true, sampleState: 'requested' });
});

for (const width of [320, 390]) {
  test(`recording a measured sample keeps the supplier order for the same tea at ${width}px`, async ({ page, context, baseURL }) => {
    await context.route('**/*', route => new URL(route.request().url()).origin === new URL(baseURL!).origin
      ? route.continue() : route.abort());
    await page.setViewportSize({ width, height: 844 });
    await installCompassHarness(page);
    const submitted: Array<{ quantity: number; purpose: string; acquisition_kind: string }> = [];
    let confirmations = 0;
    await page.route('**/api/compass/entries/*/receipt-proposals', route => {
      const data = route.request().postDataJSON();
      submitted.push(data);
      return route.fulfill({ json: { id: 'measured-sample-receipt', status: 'pending', ...data } });
    });
    await page.route('**/api/curate/receipt-proposals/measured-sample-receipt/accept', route => {
      confirmations++;
      return route.fulfill({ json: { proposal: { id: 'measured-sample-receipt', status: 'accepted' },
        product_id: 'sample-product', ledger_id: 'sample-ledger', alreadyAccepted: false } });
    });

    await openCompass(page);
    await page.getByPlaceholder('Tea name').filter({ visible: true }).fill('Separate order and sample');
    await page.getByLabel('Price', { exact: true }).filter({ visible: true }).fill('123.45');
    await page.getByRole('spinbutton', { name: 'Grams', exact: true }).filter({ visible: true }).fill('100');
    await page.getByRole('button', { name: 'Draft supplier order', exact: true }).filter({ visible: true }).first().click();
    await page.getByLabel('Purchase quantity').filter({ visible: true }).fill('250');
    await page.getByRole('button', { name: 'Add to order draft', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Review supplier order', exact: true })).toBeVisible();
    await page.getByTestId('capture-action-footer').filter({ visible: true }).getByRole('button', { name: 'Sample', exact: true }).click();
    await page.getByRole('button', { name: 'It is here', exact: true }).click();
    await page.getByRole('spinbutton', { name: 'Received quantity' }).fill('8.25');
    await page.getByRole('button', { name: 'Review sample receipt', exact: true }).click();
    const confirmation = page.getByRole('dialog', { name: 'Confirm sample receipt' });
    await confirmation.getByRole('button', { name: 'Record 8.25 g', exact: true }).click();
    await expect(page.getByRole('link', { name: 'Open tea in Library' })).toBeVisible();
    expect(submitted).toMatchObject([{ quantity: 8.25, purpose: 'sample', acquisition_kind: 'free_sample' }]);
    expect(confirmations).toBe(1);

    await page.getByRole('tab', { name: 'Orders', exact: true }).click();
    await expect(page.getByText('Separate order and sample', { exact: true }).filter({ visible: true })).toBeVisible();
    const order = page.getByRole('group', { name: 'Order details for Separate order and sample' });
    await expect(order.getByRole('spinbutton', { name: 'Quantity for Separate order and sample' })).toHaveValue('250');
    await expect(order).toContainText('308.63');
  });
}

for (const status of ['accepted', 'rejected']) {
  test(`a sample ${status} in another tab no longer appears pending on reload`, async ({ page, context, baseURL }) => {
    await context.route('**/*', route => new URL(route.request().url()).origin === new URL(baseURL!).origin
      ? route.continue() : route.abort());
    await installCompassHarness(page);
    let proposal: Record<string, unknown> = {};
    await page.route('**/api/compass/entries/restored-sample/receipt-proposals', route => {
      proposal = { id: 'restored-proposal', status: 'pending', ...route.request().postDataJSON() };
      return route.fulfill({ json: proposal });
    });
    const openSavedTea = async () => page.evaluate(async () => {
      const { useTeaCompassStore } = await import('/src/lib/teaCompassStore.ts');
      const { createEmptyEntry } = await import('/src/components/TeaCompass/types.ts');
      const entry = { ...createEmptyEntry('tea'), id: 'restored-sample', name: 'Sample from another tab',
        sampleState: 'received', isSample: true, status: 'noted' };
      useTeaCompassStore.setState({ entries: [entry], pendingEntries: [], activeEntryId: entry.id });
    });

    await openCompass(page);
    await openSavedTea();
    const sample = page.getByTestId('capture-action-footer').filter({ visible: true }).getByRole('button', { name: 'Sample', exact: true });
    await sample.click();
    await page.getByRole('spinbutton', { name: 'Received quantity' }).fill('8.25');
    await page.getByRole('button', { name: 'Review sample receipt', exact: true }).click();
    await expect(page.getByRole('dialog', { name: 'Confirm sample receipt' })).toBeVisible();

    let checkedClosedStatus = false;
    await page.route('**/api/curate/receipt-proposals?*', route => {
      const query = new URL(route.request().url()).searchParams;
      const matched = query.get('status') === 'all' && query.get('idempotency_key') === proposal.idempotency_key;
      if (matched) checkedClosedStatus = true;
      return route.fulfill({ json: { pending: matched ? [{ ...proposal, status }] : [] } });
    });
    await page.reload();
    await openSavedTea();
    await expect.poll(() => checkedClosedStatus).toBe(true);
    await expect(page.getByText('Pending private sample · 8.25 g', { exact: true })).toHaveCount(0);
    if (status === 'accepted') await expect(page.getByText('Private sample received · 8.25 g').filter({ visible: true })).toBeVisible();
    await sample.click();
    await expect(page.getByRole('spinbutton', { name: 'Received quantity' })).toHaveValue('');
  });
}
