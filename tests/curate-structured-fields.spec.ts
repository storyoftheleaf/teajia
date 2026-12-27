import { test, expect } from './fixtures';
import { installCompassHarness, expectNoUnhandledCompassApi } from './helpers/compassHarness';
import { openFilesAndHistory, openPart } from './helpers/teaRecord';

for (const [tree, path] of [['Curate', '/admin/curate-parts']] as const) {
  test(`${tree} stores sourcing facts in fields and keeps incomplete route prices local`, async ({ page }, testInfo) => {
    await installCompassHarness(page, { compassEntries: [{ id: 'structured-tea', account_id: 'acct-bali', name: 'HTH sample', type: 'Shou', category: 'tea', status: 'noted', notes: '', photos: '[]', audio_clips: '[]', created_at: '2026-10-08T00:00:00Z', updated_at: '2026-10-08T00:00:00Z' }] });
    for (const [endpoint, body] of [['suggestions', { suggestions: [] }], ['todos', { todos: [] }], ['receipt-proposals', { proposals: [] }], ['drive', { files: [], folders: [] }]] as const) {
      await page.route(`**/api/curate/${endpoint}*`, route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) }));
    }
    const privateReads: string[] = [];
    await page.route('**/api/curate/attachments?*', route => {
      const target = new URL(route.request().url()).searchParams;
      privateReads.push(target.get('entity_id') || '');
      const files = target.get('entity_type') === 'tea' && target.get('entity_id') === 'structured-tea'
        ? [{ id: 'agent-photo', filename: 'agent-leaf.png', role: 'leaf', mime_type: 'image/png' }] : [];
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(files) });
    });
    await page.route('**/api/curate/attachments/agent-photo/content', route => route.fulfill({ status: 200, contentType: 'image/png', body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64') }));
    // An entry link alone opens Source; the record and its files open from the Library.
    await page.goto(`${path}?tab=library&entry=structured-tea`);
    await page.getByTestId('library-entry-detail').filter({ visible: true }).getByRole('region', { name: 'Orders', exact: true }).scrollIntoViewIfNeeded();
    await openFilesAndHistory(page);
    const tools = page.getByRole('region', { name: 'Files and change history' }).filter({ visible: true }).first();
    await expect(tools.getByRole('button', { name: /agent-leaf.png/ })).toBeVisible();
    await tools.getByRole('button', { name: 'View photo', exact: true }).click();
    await expect(tools.getByRole('img', { name: 'agent-leaf.png' })).toBeVisible();
    await tools.getByRole('button', { name: 'Hide photo', exact: true }).click();
    // Curate keeps the pack facts on the record's cost card (one line, its
    // fields in a sheet) and the quoted age in "What it stands on". Discount,
    // shop, shipping and route prices live on the supplier quote, which
    // tests/curate-vendor-quotes.spec.ts covers.
    const record = page.getByTestId('library-entry-detail').filter({ visible: true });
    const typeIn = async (label: string, value: string) => {
      await record.getByRole('button', { name: label, exact: true }).click();
      const box = record.getByRole('textbox', { name: label, exact: true });
      await box.fill(value);
      await box.press('Enter');
    };
    await openPart(page, 'Stands on');
    await openPart(page, 'Price');
    await typeIn('Quoted age', 'About 20 years old');
    // The pack is one quiet line; a tap opens its three fields.
    await record.getByRole('button', { name: 'Edit the pack', exact: true }).click();
    const pack = page.getByTestId('tea-pack-sheet').filter({ visible: true });
    const typeInPack = async (label: string, value: string) => {
      await pack.getByRole('button', { name: label, exact: true }).click();
      const box = pack.getByRole('textbox', { name: label, exact: true });
      await box.fill(value);
      await box.press('Enter');
    };
    await typeInPack('Pack weight (g)', '357');
    await typeInPack('Pack description', 'Cake');
    await typeInPack('Vendor item number', 'PE1');
    await page.keyboard.press('Escape');
    await expect(record.getByTestId('structured-tea-fields')).toContainText('357 g · Cake · Item PE1');
    const entry = () => page.evaluate(async () => {
      // @ts-expect-error Vite source modules are exposed by the local dev server.
      const { useTeaCompassStore } = await import('/src/lib/teaCompassStore.ts');
      return useTeaCompassStore.getState().getEntry('structured-tea');
    });
    await expect.poll(entry).toMatchObject({ ageQuoted: 'About 20 years old', packSizeGrams: 357, packSizeLabel: 'Cake', vendorItemNumber: 'PE1', notes: '' });
    await typeIn('Quoted age', '');
    await expect.poll(entry).toMatchObject({ ageQuoted: null, packSizeGrams: 357, notes: '' });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.screenshot({ path: `/tmp/teajia-structured-${tree}-${testInfo.project.name.replace(/ /g, '-')}.png`, fullPage: true });
    const localId = await page.evaluate(async () => {
      // @ts-expect-error Vite source modules are exposed by the local dev server.
      const { useTeaCompassStore } = await import('/src/lib/teaCompassStore.ts');
      return useTeaCompassStore.getState().startNewCapture('tea');
    });
    // A new local capture has no files or history of its own to read.
    await expect(page.locator('[data-curate-source]').getByRole('region', { name: 'Files and change history' })).toHaveCount(0);
    expect(privateReads).not.toContain(localId);
    await expectNoUnhandledCompassApi(page);
  });
}
