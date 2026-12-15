import { expect, type Page } from '@playwright/test';

/**
 * The tea record's sections, and which card now holds each part of the record.
 *
 * Until the 2026-10-25 Library redesign each part was its own collapsible
 * section; Tea, Notes, Orders and Files tabs replaced them, then a "Jump to"
 * row on one page. Since 2026-12-15 the Tea details sheet is tinted cards, one
 * per question (files and history folded under Orders) (CompassEntryDetailPanel, onePagePanel), and the jump row is
 * gone. A test that names a part still names the part: this scrolls to the
 * card it lives in and hands back that card.
 */
const CARD_FOR_SECTION: Record<string, string> = {
  'About this tea': 'What is this tea',
  'Tea photos': 'What is this tea',
  // His words and the shop's description are two cards side by side: these
  // parts are found across the record.
  'Story & description': 'Your words',
  'Source material': 'Your words',
  Purchasing: 'Orders',
  'Files & history': 'Orders',
};
const ACROSS_THE_RECORD = new Set(['Story & description', 'Source material']);

export async function openRecordSection(page: Page, name: string) {
  const card = CARD_FOR_SECTION[name];
  if (!card) throw new Error(`No tea record card is known to hold "${name}"`);
  const record = page.getByTestId('library-entry-detail').filter({ visible: true });
  const section = record.getByRole('region', { name: card, exact: true });
  await section.scrollIntoViewIfNeeded();
  await expect(section).toBeVisible();
  if (name === 'Files & history') await openFilesAndHistory(page);
  return ACROSS_THE_RECORD.has(name) ? record : section;
}

/** Files, change history and the Drive copy sit behind one closed line under Orders. */
export async function openFilesAndHistory(page: Page) {
  const record = page.getByTestId('library-entry-detail').filter({ visible: true });
  const fold = record.locator('details.tea-sheet-files');
  if (!(await fold.evaluate(element => (element as HTMLDetailsElement).open))) await fold.locator('summary').click();
}

/**
 * Close the tea record. From a Library card it opens embedded in the Tea details
 * sheet, which owns the close button; the record's own header (and its "Close
 * detail panel") only appears where the record is not embedded.
 */
export async function closeRecord(page: Page) {
  const sheet = page.getByRole('dialog', { name: 'Tea details' });
  if (await sheet.isVisible()) {
    await sheet.getByRole('button', { name: 'Close', exact: true }).click();
    await expect(sheet).toBeHidden();
    return;
  }
  await page.getByRole('button', { name: 'Close detail panel' }).filter({ visible: true }).click();
}

/** The description reads as text; a tap opens it in place, Save keeps it (Tea details, 2026-12-15). */
export async function editDescription(page: Page, text: string) {
  const record = page.getByTestId('library-entry-detail').filter({ visible: true });
  await record.getByRole('button', { name: 'Edit the description', exact: true }).click();
  await record.getByRole('textbox', { name: 'Edit the description', exact: true }).fill(text);
  await record.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(record.getByRole('textbox', { name: 'Edit the description', exact: true })).toHaveCount(0);
}

/** The description as it reads on the sheet. */
export function descriptionText(page: Page) {
  return page.getByTestId('library-entry-detail').filter({ visible: true }).getByRole('button', { name: 'Edit the description', exact: true });
}
