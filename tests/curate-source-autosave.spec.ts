import { expect, test } from './fixtures';
import { expectNoUnhandledCompassApi, installCompassHarness, openCompass } from './helpers/compassHarness';

test('Source saves a tea once when the person leaves it, with no Save at the top', async ({ page }) => {
  await installCompassHarness(page);
  const savedIds: string[] = [];
  await page.route('**/api/compass/entries/*/save', async route => { savedIds.push(route.request().postDataJSON().entry.id); await route.fallback(); });
  await openCompass(page);
  await expect(page.getByRole('button', { name: 'Save changes to this tea', exact: true }).filter({ visible: true })).toHaveCount(0);
  const name = page.getByPlaceholder('Tea name').filter({ visible: true });
  await name.fill('Left without Save');
  await page.getByRole('tab', { name: 'Library', exact: true }).filter({ visible: true }).click();
  await expect.poll(() => savedIds.length).toBe(1);
  const library = page.getByRole('tab', { name: 'Library', exact: true }).filter({ visible: true });
  await expect(library).toHaveAttribute('aria-selected', 'true');
  await page.getByRole('tab', { name: 'Source', exact: true }).filter({ visible: true }).click();
  await expect(name).toHaveValue('Left without Save');
  await library.click();
  await expect(library).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('button', { name: 'Edit tea name: Left without Save', exact: true })).toBeVisible();
  // Nothing changed since: leaving again sends nothing more.
  expect(new Set(savedIds).size).toBe(1);
  expect(savedIds).toHaveLength(1);
  expectNoUnhandledCompassApi(page);
});

test("Source's notes sit at the foot of the card, newest three first, then Show all", async ({ page }) => {
  await installCompassHarness(page);
  await openCompass(page);
  await page.getByPlaceholder('Tea name').filter({ visible: true }).fill('Five notes');
  await page.evaluate(async () => {
    const { useTeaCompassStore } = await import('/src/lib/teaCompassStore.ts');
    const { useNotesStore } = await import('/src/lib/notesStore.ts');
    const state = useTeaCompassStore.getState();
    for (let i = 1; i <= 5; i++) {
      useNotesStore.getState().addNote({ accountId: state.accountScopeId!, compassEntryId: state.activeEntryId!, text: `Note ${i}`, sourceType: 'manual', authorId: state.userScopeId!, authorName: 'You', visibility: 'private' });
      await new Promise(resolve => setTimeout(resolve, 5));
    }
  });
  const list = page.getByTestId('curate-source-note-list').filter({ visible: true });
  await expect(list.locator('.note-brief-words')).toHaveText(['Note 5', 'Note 4', 'Note 3']);
  const save = page.getByRole('button', { name: 'Save tea', exact: true }).filter({ visible: true });
  expect((await list.boundingBox())!.y).toBeGreaterThan((await save.boundingBox())!.y);
  await list.getByRole('button', { name: 'Show all 5', exact: true }).click();
  await expect(list.locator('.note-brief-words')).toHaveCount(5);
  await expect(page).toHaveURL(/notes=all/);
});
