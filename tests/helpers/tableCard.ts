// Writing a table's card on /account/host (src/components/host/tableCard), the
// one way the browser specs make a table: the day and hour through the
// device's own pickers, the seats with the cups, the door from its drawn choices.
import { expect, type Page } from '@playwright/test';

/** The three ways a guest gets a seat, always open on the card. */
export async function openDoors(page: Page) {
  return page.getByRole('group', { name: 'How guests get a seat' });
}

/** The seats are typed into the number, the quick way a host reaches a large table. */
export async function setSeats(page: Page, seats: number) {
  const number = page.getByTestId('table-card-seats-number');
  await number.fill(String(seats));
  await number.press('Enter');
  await expect(number).toHaveValue(String(seats));
}

export async function writeTableCard(page: Page, card: {
  date: string; time?: string; seats?: number; name?: string; area?: string; door?: string | RegExp;
}) {
  // Counting does not wait, and a tap on the open day tray would close it.
  await expect(page.getByTestId('table-card')).toBeVisible();
  if (!(await page.locator('input[name=date]').count())) await page.getByTestId('table-card-day').click();
  await page.locator('input[name=date]').fill(card.date);
  if (!(await page.locator('input[name=time]').count())) await page.getByTestId('table-card-time').click();
  await page.locator('input[name=time]').fill(card.time ?? '19:00');
  if (card.name) await page.getByLabel('Name', { exact: true }).fill(card.name);
  if (card.area !== undefined) await page.getByLabel('Area', { exact: true }).fill(card.area);
  if (card.seats) await setSeats(page, card.seats);
  if (card.door) {
    const ways = await openDoors(page);
    await ways.getByRole('radio', { name: card.door }).click();
  }
}

/** The ending: "The table is set.", with the link and the table's page. */
export async function expectTableSet(page: Page) {
  await expect(page.getByRole('heading', { level: 1, name: 'The table is set.' })).toBeVisible();
}
