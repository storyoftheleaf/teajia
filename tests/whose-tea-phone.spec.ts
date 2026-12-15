import { test, expect } from './fixtures';
import { installCompassHarness, openCompass } from './helpers/compassHarness';

test.use({ hasTouch: true });

const entryId = 'whose-tea-phone';
const source = { id: entryId, name: 'Chen Nian Mu Shu Dancong', given_name: 'Jilong Kan Mother Tree Dancong', chinese_name: '陳年母樹單丛', category: 'tea', type: 'Oolong', form: 'Loose', year: 2006, status: 'noted', photos: '[]', audio_clips: '[]', price_amount: 450, price_currency: 'Yuan', price_per_unit_grams: 250, created_at: '2026-12-15T00:00:00Z', updated_at: '2026-12-15T00:00:00Z' };

async function current(page: import('@playwright/test').Page) {
  return page.evaluate(async id => {
    // @ts-expect-error Vite source import in browser fixture.
    const { useTeaCompassStore } = await import('/src/lib/teaCompassStore.ts');
    return useTeaCompassStore.getState().getEntry(id);
  }, entryId);
}

test('phone: the top of Tea details picks the vendor by face, the type from the list, and types the grade', async ({ page }) => {
  await page.setViewportSize({ width: 393, height: 851 });
  await installCompassHarness(page, { compassEntries: [source] });
  await openCompass(page);
  await page.getByRole('tab', { name: 'Library', exact: true }).click();
  await page.getByTestId(`library-entry-${entryId}`).filter({ visible: true }).getByRole('button', { name: `Add information for ${source.name}`, exact: true }).click();
  const detail = page.getByTestId('library-entry-detail').filter({ visible: true });
  await expect(detail.getByTestId('tea-record-plate')).toBeVisible();
  // Tea details opens full height and the bottom bar steps away while it is open.
  await expect(page.getByTestId('bottom-tab-bar')).toBeHidden();
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-top.png` });

  // The faces open above the Tea details sheet and a tap saves the vendor.
  await detail.getByTestId('whose-tea-button').tap();
  await expect(page.getByRole('dialog', { name: 'Whose tea is it?', exact: true })).toBeVisible();
  await page.getByTestId('vendor-face-option').first().tap();
  await expect(page.getByRole('dialog', { name: 'Whose tea is it?', exact: true })).toHaveCount(0);
  await expect.poll(async () => (await current(page))?.vendorName).toBe('Chen Family');
  await expect(detail.getByTestId('whose-tea-button')).toContainText('Chen Family');

  // Type comes from the list.
  await detail.getByTestId('tea-record-type').tap();
  await page.getByRole('dialog', { name: 'Type' }).getByRole('button', { name: 'Red', exact: true }).tap();
  await expect.poll(async () => (await current(page))?.type).toBe('Red');

  // Grade is typed in its box.
  await detail.getByTestId('tea-record-top').getByRole('button', { name: 'Grade', exact: true }).tap();
  await detail.getByTestId('tea-record-top').getByRole('textbox', { name: 'Grade' }).fill('Reserve');
  await detail.getByTestId('tea-record-top').getByRole('textbox', { name: 'Grade' }).press('Enter');
  await expect.poll(async () => (await current(page))?.grade).toBe('Reserve');
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-picked.png` });
  await page.keyboard.press('Escape');
  await expect(detail).toHaveCount(0);
  await expect(page.getByTestId('bottom-tab-bar')).toBeVisible();
});
