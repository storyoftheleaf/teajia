import { expect, type Page } from '@playwright/test';

/**
 * The Library's one View sheet, behind the sliders icon in the controls row.
 * Since 2026-11-29 it holds sort, List/Photos, Rejected, Transferred, the price
 * currency, the long filter list and sample batches. Each choice closes it.
 */
export async function openViewAndSort(page: Page) {
  const sheet = page.getByRole('dialog', { name: 'View' });
  // A click that lands while the previous drawer's backdrop is still fading out
  // reaches the backdrop, not the button, so open until the sheet is really open.
  await expect(async () => {
    await page.getByTestId('library-controls').filter({ visible: true }).getByTitle('View and sort').click();
    await expect(sheet).toHaveAttribute('data-state', 'open', { timeout: 1500 });
  }).toPass({ timeout: 10_000 });
  await expect(sheet).toBeInViewport();
  return sheet;
}

/**
 * The sheet is a Vaul drawer: on close it reports data-state="closed" at once and
 * then slides away, staying in the DOM (and visible to Playwright) meanwhile.
 */
async function sheetClosed(sheet: ReturnType<Page['getByRole']>) {
  await expect(sheet).toHaveAttribute('data-state', 'closed');
  await expect(sheet).not.toBeInViewport();
}

/** Switch between List and Photos. */
export async function toggleLibraryPhotos(page: Page) {
  const sheet = await openViewAndSort(page);
  await sheet.getByRole('button', { name: /^(Photos|List)$/, pressed: false }).click();
  await sheetClosed(sheet);
}

/** Show the Transferred teas (true) or go back to the active Library (false). */
export async function showTransferred(page: Page, transferred: boolean) {
  // The Transferred view shows a "Showing Transferred" chip under the controls,
  // so the current view is read off the page and the sheet opens only to change it.
  const chip = page.getByRole('button', { name: 'Stop showing transferred teas' }).filter({ visible: true });
  if ((await chip.count()) > 0 === transferred) return;
  const sheet = await openViewAndSort(page);
  await sheet.getByRole('button', { name: 'Transferred', exact: true }).click();
  await sheetClosed(sheet);
  if (transferred) await expect(chip).toBeVisible();
  else await expect(chip).toHaveCount(0);
}

/**
 * Rejected teas have their own view: the active views (All, To taste, Chosen)
 * leave them out. It is chosen in the View sheet and shows a chip to leave it.
 */
export async function showRejected(page: Page, rejected: boolean) {
  const chip = page.getByRole('button', { name: 'Stop showing rejected teas' }).filter({ visible: true });
  if ((await chip.count()) > 0 === rejected) return;
  const sheet = await openViewAndSort(page);
  await sheet.getByRole('button', { name: /^Rejected/ }).click();
  await sheetClosed(sheet);
  if (rejected) await expect(chip).toBeVisible();
  else await expect(chip).toHaveCount(0);
}

/** The long filter sheet, reached from the View sheet's "More filters" row. */
export async function openLibraryFilters(page: Page) {
  const sheet = await openViewAndSort(page);
  await sheet.getByRole('button', { name: /^More filters/ }).click();
  await expect(page.getByLabel('Decision', { exact: true })).toBeVisible();
}

/** Batch review of tasted teas, reached from the View sheet. */
export async function openTastingReview(page: Page) {
  const sheet = await openViewAndSort(page);
  await sheet.getByRole('button', { name: /^Review \d+ tasted teas$/ }).click();
}

/**
 * The Library search field. On a phone it sits behind the search icon in the
 * controls row and opens in place of the tabs; the desktop shows it always.
 */
export async function librarySearch(page: Page) {
  const field = page.getByPlaceholder('Search Library').filter({ visible: true });
  if (await field.count() === 0) {
    await page.getByTestId('library-controls').filter({ visible: true }).getByRole('button', { name: 'Search Library', exact: true }).click();
  }
  await expect(field).toBeVisible();
  return field;
}
