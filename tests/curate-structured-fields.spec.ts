import { test, expect } from './fixtures';
import { installCompassHarness, expectNoUnhandledCompassApi } from './helpers/compassHarness';

for (const [tree, path] of [['Curate', '/admin/compass']] as const) {
  test(`${tree} stores sourcing facts in fields and keeps incomplete route prices local`, async ({ page }, testInfo) => {
    await installCompassHarness(page, { compassEntries: [{ id: 'structured-tea', account_id: 'acct-bali', name: 'LKY sample', type: 'Shou', category: 'tea', status: 'noted', notes: '', photos: '[]', audio_clips: '[]', created_at: '2026-10-08T00:00:00Z', updated_at: '2026-10-08T00:00:00Z' }] });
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
    await page.getByRole('tablist', { name: 'Jump to' }).filter({ visible: true }).getByRole('tab', { name: 'Files', exact: true }).click();
    const tools = page.getByRole('region', { name: 'Files and change history' }).filter({ visible: true }).first();
    await expect(tools.getByRole('button', { name: /agent-leaf.png/ })).toBeVisible();
    await tools.getByRole('button', { name: 'View photo', exact: true }).click();
    await expect(tools.getByRole('img', { name: 'agent-leaf.png' })).toBeVisible();
    await tools.getByRole('button', { name: 'Hide photo', exact: true }).click();
    const section = page.getByTestId('structured-tea-fields').filter({ visible: true }).first();
    // Curate keeps the pack facts in the record's Tea section. Discount,
    // shop, shipping and route prices live on the supplier quote, which
    // tests/curate-vendor-quotes.spec.ts covers.
    const record = page.getByTestId('library-entry-detail').filter({ visible: true });
    await record.getByRole('tablist', { name: 'Jump to' }).getByRole('tab', { name: 'Tea', exact: true }).click();
    await section.getByLabel('Quoted age', { exact: true }).fill('About 20 years old');
    await section.getByLabel('Grade', { exact: true }).fill('Special');
    await section.getByLabel('Pack weight (g)', { exact: true }).fill('357');
    await section.getByLabel('Pack description', { exact: true }).fill('Cake');
    await section.getByLabel('Vendor item number', { exact: true }).fill('PE1');
    await section.getByLabel('Grade', { exact: true }).focus();
    const entry = () => page.evaluate(async () => {
      // @ts-expect-error Vite source modules are exposed by the local dev server.
      const { useTeaCompassStore } = await import('/src/lib/teaCompassStore.ts');
      return useTeaCompassStore.getState().getEntry('structured-tea');
    });
    expect(await entry()).toMatchObject({ ageQuoted: 'About 20 years old', grade: 'Special', packSizeGrams: 357, packSizeLabel: 'Cake', vendorItemNumber: 'PE1', notes: '' });
    await section.getByLabel('Quoted age', { exact: true }).fill('');
    await section.getByLabel('Grade', { exact: true }).focus();
    expect(await entry()).toMatchObject({ ageQuoted: null, grade: 'Special', notes: '' });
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
