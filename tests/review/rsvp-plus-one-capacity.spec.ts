import { expect, stubBrowserServices, test, type Page } from '../fixtures';
import { REVIEW_API, REVIEW_SITE } from './helpers';

test.beforeEach(async ({ context }, testInfo) => {
  test.skip(!testInfo.project.name.startsWith('phone-'), 'exercise the reservation on a phone');
  expect(new URL(REVIEW_SITE).hostname).toBe('localhost');
  expect(new URL(REVIEW_API).hostname).toBe('127.0.0.1');
  await context.route('**/*', route => [REVIEW_SITE, REVIEW_API].includes(new URL(route.request().url()).origin)
    ? route.continue() : route.abort());
  await stubBrowserServices(context);
});

function plusOne(page: Page, token: string, button: 'Add +1' | '1 guest added') {
  return Promise.all([
    page.waitForResponse(response => new URL(response.url()).pathname === '/api/rsvp/' + token && response.request().method() === 'PUT'),
    page.getByRole('button', { name: button, exact: true }).click(),
  ]).then(([response]) => response);
}

test('Add +1 does not take the seat already offered to a waiting guest', async ({ page }, testInfo) => {
  const width = testInfo.project.name.replace('phone-', '');
  const confirmed = 'rv-capacity-held-' + width + '-1';
  const waiting = 'rv-capacity-held-' + width + '-2';
  await page.goto('/m/' + confirmed);
  const added = await plusOne(page, confirmed, 'Add +1');
  expect(added.status()).toBe(409);
  await expect(page.getByText('No capacity for plus one', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Add +1', exact: true })).toBeEnabled();
  await expect(page.getByRole('button', { name: '1 guest added', exact: true })).toHaveCount(0);

  await page.goto('/m/' + waiting);
  const [claimed] = await Promise.all([
    page.waitForResponse(response => new URL(response.url()).pathname === '/api/rsvp/' + waiting + '/claim'),
    page.getByRole('button', { name: 'Claim my seat', exact: true }).click(),
  ]);
  expect(claimed.ok()).toBe(true);
  await expect(page.getByRole('button', { name: 'Claim my seat', exact: true })).toHaveCount(0);
});

test('two confirmed guests cannot add companions into the same last seat', async ({ page, context }, testInfo) => {
  const width = testInfo.project.name.replace('phone-', '');
  const tokens = ['rv-capacity-race-' + width + '-1', 'rv-capacity-race-' + width + '-2'];
  const second = await context.newPage();
  const pages = [page, second];
  await Promise.all(pages.map((browser, index) => browser.goto('/m/' + tokens[index])));
  const results = await Promise.all(pages.map((browser, index) => plusOne(browser, tokens[index], 'Add +1')));
  expect(results.map(response => response.status()).sort()).toEqual([200, 409]);
  const winner = results.findIndex(response => response.ok());
  const other = winner === 0 ? 1 : 0;
  await expect(pages[winner].getByRole('button', { name: '1 guest added', exact: true })).toBeVisible();
  await expect(pages[other].getByRole('button', { name: 'Add +1', exact: true })).toBeEnabled();

  await pages[winner].reload();
  expect((await plusOne(pages[winner], tokens[winner], '1 guest added')).ok()).toBe(true);
  expect((await plusOne(pages[other], tokens[other], 'Add +1')).ok()).toBe(true);
  await expect(pages[other].getByRole('button', { name: '1 guest added', exact: true })).toBeVisible();
});
