import { expect, stubBrowserServices, test, type Page } from '../fixtures';
import { openYourTable } from '../helpers/navigation';
import { call, REVIEW_API, REVIEW_SITE, signIn } from './helpers';

const FIRST_SIT = 'First table, a test sit';
const MEI_WORDS = 'Fixture guest Mei remembers pale stone. ' + 'Nanjing'.repeat(12);
const SOL_WORDS = 'Fixture guest Sol remembers apricot skin.';

async function openHistory(page: Page, guest: string) {
  await page.context().route('**/*', route => [REVIEW_SITE, REVIEW_API].includes(new URL(route.request().url()).origin)
    ? route.continue()
    : route.abort());
  await stubBrowserServices(page.context());
  const session = await signIn(page, guest);
  expect(session.account).toBe('');
  await page.goto('/shop');
  await openYourTable(page);
  const history = page.getByRole('link', { name: 'Your tables', exact: true })
    .or(page.getByRole('button', { name: 'journey the tables you sat at', exact: true }));
  await history.click();
  await expect(page).toHaveURL(/\/account\/sits$/);
  const archived = page.getByTestId('your-sits-past');
  await expect(archived.getByText(FIRST_SIT, { exact: true })).toBeVisible();
}

test('a signed-in guest can see their own older tasting words without joining the host’s shop', async ({ page, browser }) => {
  expect(new URL(REVIEW_SITE).hostname).toBe('localhost');
  expect(new URL(REVIEW_API).hostname).toBe('127.0.0.1');
  for (const [token, words] of [['ft-magic-mei', MEI_WORDS], ['ft-magic-sol', SOL_WORDS]]) {
    const saved = await call(page, null, '/api/rsvp/' + token + '/tasting-notes', {
      method: 'POST',
      data: { notes: [{ tea_menu_id: 'ft-menu-1', impression: words, is_favorite: true }] },
    });
    expect(saved.status).toBe(201);
  }

  await openHistory(page, 'mei');
  const words = page.getByText(MEI_WORDS, { exact: false });
  await expect(words).toBeVisible({ timeout: 4000 });
  await page.evaluate(() => document.fonts.ready);
  expect(await words.evaluate(note => note.scrollWidth <= note.clientWidth)).toBe(true);
  await expect(page.getByText(SOL_WORDS, { exact: false })).toHaveCount(0);

  const other = await browser.newContext({ baseURL: REVIEW_SITE, viewport: page.viewportSize(), isMobile: true, hasTouch: true });
  try {
    const sol = await other.newPage();
    await openHistory(sol, 'sol');
    await expect(sol.getByText(SOL_WORDS, { exact: false })).toBeVisible();
    await expect(sol.getByText(MEI_WORDS, { exact: false })).toHaveCount(0);
  } finally {
    await other.close();
  }
});

test('a failed tasting history read can be retried from Your sits', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'phone-320', 'retry is also exercised on the narrowest screen');
  expect(new URL(REVIEW_SITE).hostname).toBe('localhost');
  expect(new URL(REVIEW_API).hostname).toBe('127.0.0.1');
  let requests = 0;
  await page.route('**/api/me/journey?view=sit-teas', route => ++requests === 1
    ? route.fulfill({ status: 503, json: { error: 'Synthetic read interruption' } })
    : route.continue());
  await openHistory(page, 'mei');
  const alert = page.getByRole('alert').filter({ hasText: 'We could not open your tasting words just now.' });
  await expect(alert).toBeVisible();
  await alert.getByRole('button', { name: 'Try again' }).click();
  await expect(alert).toHaveCount(0);
  expect(requests).toBe(2);
});
