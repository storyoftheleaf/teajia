import { test, expect } from './fixtures';
import { installCompassHarness, openCompass } from './helpers/compassHarness';

test.use({ hasTouch: true });

const entryId = 'whose-tea-phone';
const source = { id: entryId, name: 'Chen Nian Mu Shu Dancong', given_name: 'Aged Mother Tree Dancong', category: 'tea', type: 'Oolong', form: 'Loose', year: 2006, status: 'noted', photos: '[]', audio_clips: '[]', price_amount: 450, price_currency: 'Yuan', price_per_unit_grams: 250, created_at: '2026-12-15T00:00:00Z', updated_at: '2026-12-15T00:00:00Z' };

test('phone: Whose tea is it? opens the faces above Tea details, and a tap saves the vendor', async ({ page }) => {
  await page.setViewportSize({ width: 393, height: 851 });
  await installCompassHarness(page, { compassEntries: [source] });
  await openCompass(page);
  await page.getByRole('tab', { name: 'Library', exact: true }).click();
  await page.getByTestId(`library-entry-${entryId}`).filter({ visible: true }).getByRole('button', { name: `Add information for ${source.name}`, exact: true }).click();
  const detail = page.getByTestId('library-entry-detail').filter({ visible: true });
  await expect(detail).toBeVisible();
  await detail.getByText('Chen Nian Mu Shu Dancong', { exact: true }).first().tap();
  await page.waitForTimeout(400);
  await detail.getByTestId('whose-tea-button').tap();
  await expect(page.getByRole('dialog', { name: 'Whose tea is it?', exact: true })).toBeVisible();
  await page.getByTestId('vendor-face-option').first().tap({ timeout: 5000 });
  await expect(page.getByRole('dialog', { name: 'Whose tea is it?', exact: true })).toHaveCount(0);
  await expect.poll(() => page.evaluate(async id => {
    // @ts-expect-error Vite source import in browser fixture.
    const { useTeaCompassStore } = await import('/src/lib/teaCompassStore.ts');
    return useTeaCompassStore.getState().getEntry(id)?.vendorName;
  }, entryId)).toBe('Chen Family');
  await expect(detail.getByTestId('whose-tea-button')).toHaveCount(0);
});
