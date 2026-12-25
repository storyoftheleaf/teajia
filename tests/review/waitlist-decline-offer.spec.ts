import { expect, stubBrowserServices, test } from '../fixtures';
import { REVIEW_API, REVIEW_SITE } from './helpers';

test.beforeEach(async ({ context }, testInfo) => {
  test.skip(!testInfo.project.name.startsWith('phone-'), 'exercise the reservation on a phone');
  expect(new URL(REVIEW_SITE).hostname).toBe('localhost');
  expect(new URL(REVIEW_API).hostname).toBe('127.0.0.1');
  await context.route('**/*', route => [REVIEW_SITE, REVIEW_API].includes(new URL(route.request().url()).origin)
    ? route.continue() : route.abort());
  await stubBrowserServices(context);
});

test('a guest can give up an active offer and pass its seat to the next person', async ({ page }, testInfo) => {
  const width = testInfo.project.name.replace('phone-', '');
  const token = (position: number) => 'rv-offer-token-' + width + '-' + position;
  const rsvpPath = '/api/rsvp/' + token(1);
  await page.goto('/m/' + token(1));
  const claim = page.getByRole('button', { name: 'Claim my seat', exact: true });
  await expect(claim).toBeEnabled();
  const decline = page.getByRole('button', { name: 'Cancel my waitlist spot', exact: true });
  await expect(decline).toBeVisible();

  await decline.click();
  const confirm = page.getByRole('dialog', { name: 'Cancel reservation?' });
  await confirm.getByRole('button', { name: 'Keep my seat', exact: true }).click();
  await expect(claim).toBeEnabled();
  await decline.click();

  const [declined] = await Promise.all([
    page.waitForResponse(response => new URL(response.url()).pathname === rsvpPath && response.request().method() === 'PUT'),
    confirm.getByRole('button', { name: 'Cancel reservation', exact: true }).click(),
  ]);
  expect(declined.ok()).toBe(true);
  await expect(page.getByRole('heading', { name: 'Your seat is given back', exact: true })).toBeVisible();

  await page.goto('/m/' + token(2));
  await expect(claim).toBeEnabled();
  const [accepted] = await Promise.all([
    page.waitForResponse(response => new URL(response.url()).pathname === '/api/rsvp/' + token(2) + '/claim'),
    claim.click(),
  ]);
  expect(accepted.ok()).toBe(true);
  await expect(claim).toHaveCount(0);
  await page.goto('/m/' + token(3));
  await expect(page.getByRole('heading', { name: "You're on the list.", exact: true })).toBeVisible();
  await expect(claim).toHaveCount(0);
});


test('a waiting guest can retry a cancellation after a lost reply', async ({ page }, testInfo) => {
  const width = testInfo.project.name.replace('phone-', '');
  const token = 'rv-offer-token-' + width + '-3';
  const path = '/api/rsvp/' + token;
  await page.goto('/m/' + token);
  await page.getByRole('button', { name: 'Cancel my waitlist spot', exact: true }).click();

  let release!: () => void;
  const held = new Promise<void>(resolve => { release = resolve; });
  let didCommit = false;
  await page.route('**' + path, async route => {
    if (route.request().method() !== 'PUT' || didCommit) return route.continue();
    const response = await route.fetch();
    expect(response.ok()).toBe(true);
    didCommit = true;
    await held;
    await route.fulfill({ status: 502, json: { error: 'Fixture lost the committed cancellation reply' }, headers: { 'Access-Control-Allow-Origin': REVIEW_SITE } });
  });

  const dialog = page.getByRole('dialog', { name: 'Cancel reservation?' });
  const cancel = dialog.getByRole('button', { name: 'Cancel reservation', exact: true });
  try {
    await cancel.click();
    await expect.poll(() => didCommit).toBe(true);
    await expect.soft(dialog.getByRole('button', { name: 'Keep my seat', exact: true })).toBeDisabled({ timeout: 1000 });
  } finally {
    release();
  }
  await expect(dialog.getByRole('alert')).toHaveText('The cancellation could not be confirmed. Try again.');
  const [retried] = await Promise.all([
    page.waitForResponse(response => new URL(response.url()).pathname === path && response.request().method() === 'PUT'),
    cancel.click(),
  ]);
  expect(retried.ok()).toBe(true);
  await expect(page.getByRole('heading', { name: 'Your seat is given back', exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Your seat is given back', exact: true })).toBeVisible();
});
