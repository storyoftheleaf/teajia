import { expect, stubBrowserServices, test, type BrowserContext, type Page } from '../fixtures';
import { call, login, noSideScroll, REVIEW_API, REVIEW_SITE, signIn } from './helpers';

const sit = 'First table, a test sit';
const seat = '/m/ft-magic-mei';
const otherSeat = '/m/ft-magic-sol';
const tea = 'Old tree white, test';
const teaPath = /\/shop\/product\/ft-old-tree-white(?:\?|$)/;
const privateNote = 'Synthetic private reflection about the white tea';
const contribution = 'Synthetic Guest Book contribution about the white tea';
const thanksCredential = 'f1a5'.repeat(16);

async function localOnly(context: BrowserContext) {
  await context.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin === REVIEW_SITE || url.origin === REVIEW_API) return route.continue();
    return route.abort();
  });
  await stubBrowserServices(context);
}

async function signInFromSeat(page: Page, path: string, user: string, viaSignup = false) {
  const [destination, fragment] = path.split('#');
  const privateValue = fragment ?? path.split('/').at(-1)!;
  await page.goto(path);
  await expect(page.getByRole('heading', { name: sit, exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'sign in', exact: true }).click();
  await expect(page).toHaveURL(REVIEW_SITE + '/signin');
  expect(await page.getByRole('link', { name: 'Continue with Google' }).getAttribute('href')).not.toContain(privateValue);
  if (viaSignup) {
    await page.getByRole('button', { name: /Create an account/ }).click();
    await expect(page).toHaveURL(/\/signup\?returnTo=/);
    expect(page.url()).not.toContain(privateValue);
    expect(await page.getByRole('link', { name: 'Continue with Google' }).getAttribute('href')).not.toContain(privateValue);
    await page.getByRole('button', { name: /Already have an account/ }).click();
  }
  await page.reload();
  await page.getByLabel('Email or Username').fill(user);
  await page.getByLabel('Password', { exact: true }).fill(user);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page).toHaveURL(REVIEW_SITE + destination);
  await expect(page.getByRole('heading', { name: sit, exact: true })).toBeVisible();
  expect(await page.evaluate(() => sessionStorage.getItem('teajia-sit-signin'))).toBeNull();
}

test.beforeEach(async ({ context }) => {
  expect(new URL(REVIEW_SITE).hostname).toBe('localhost');
  expect(new URL(REVIEW_API).hostname).toBe('127.0.0.1');
  await localOnly(context);
});

test('the invitation signs in to its own sit', async ({ page }) => {
  await signInFromSeat(page, seat, 'mei', true);
  await noSideScroll(page, 'signed-in seat recap');
});

test('the exact tea returns to its seat after a reload', async ({ page }, info) => {
  await signInFromSeat(page, seat, 'mei');
  await page.getByRole('button', { name: `Open ${tea}`, exact: true }).click();
  await expect(page).toHaveURL(teaPath);
  await expect(page.getByRole('heading', { name: tea, exact: true, level: 1 })).toBeVisible();
  await page.reload();
  const back = page.getByRole('button', { name: 'Back to sit' });
  await expect(back).toBeVisible();
  await noSideScroll(page, 'tea page and return button');
  await page.screenshot({ path: info.outputPath('tea-and-back.png') });
  await back.click();
  await expect(page).toHaveURL(REVIEW_SITE + seat);
  await expect(page.getByRole('heading', { name: sit, exact: true })).toBeVisible();
  await page.screenshot({ path: info.outputPath('returned-to-sit.png') });
});

test('a direct recap survives reload without putting its credential on the tea', async ({ page }) => {
  await signInFromSeat(page, '/after-sit#' + thanksCredential, 'mei');
  const teaLink = page.getByRole('button', { name: `Open ${tea}`, exact: true });
  await expect(teaLink).toBeVisible();
  await teaLink.click();
  await page.reload();
  const back = page.getByRole('button', { name: 'Back to sit' });
  await expect(back).toBeVisible();
  expect(page.url()).not.toContain(thanksCredential);
  expect(await page.evaluate(() => JSON.stringify(history.state))).not.toContain(thanksCredential);
  await back.click();
  await expect(page).toHaveURL(REVIEW_SITE + '/after-sit');
  await expect(page.getByRole('heading', { name: sit, exact: true })).toBeVisible();

  // A shared copy of the current tea address has no previous sit entry.
  await page.getByRole('button', { name: `Open ${tea}`, exact: true }).click();
  const direct = await page.context().newPage();
  await direct.goto(page.url());
  await expect(direct.getByRole('heading', { name: tea, exact: true, level: 1 })).toBeVisible();
  await expect(direct.getByRole('button', { name: 'Back to sit' })).toHaveCount(0);
  await direct.close();
});

test('a failed seat recap can be retried after reloading a saved private reflection', async ({ page }) => {
  await signIn(page, 'mei');
  await page.goto(seat);
  const reflection = page.getByRole('region', { name: 'Private reflection' });
  const note = reflection.getByRole('textbox', { name: 'Only you can read this' });
  const savedNote = 'Synthetic recap retry ' + crypto.randomUUID();
  await note.fill(savedNote);
  await reflection.getByRole('button', { name: 'Save reflection' }).click();
  await expect(reflection.getByRole('status')).toHaveText('Private reflection saved');

  let attempts = 0;
  await page.route('**/api/rsvp/ft-magic-mei/after-sit', route => ++attempts === 1
    ? route.fulfill({ status: 503, json: { error: 'Synthetic recap interruption' } })
    : route.continue());
  await page.reload();
  const retry = page.getByRole('button', { name: 'Try again', exact: true });
  await expect(retry).toBeVisible({ timeout: 5000 });
  const unsolicitedRetry = page.waitForRequest('**/api/rsvp/ft-magic-mei/after-sit', { timeout: 800 })
    .then(() => true, () => false);
  await page.context().setOffline(true);
  await page.context().setOffline(false);
  expect(await unsolicitedRetry).toBe(false);
  expect(attempts).toBe(1);
  if (test.info().project.use.hasTouch) await retry.tap();
  else await retry.click();
  await expect(note).toHaveValue(savedNote);
  expect(attempts).toBe(2);
});

test('the guest keeps a reflection private and controls their contribution', async ({ page, browser }, info) => {
  await signIn(page, 'mei');
  await page.goto(seat);
  const reflection = page.getByRole('region', { name: 'Private reflection' });
  await reflection.getByRole('textbox', { name: 'Only you can read this' }).fill(privateNote);
  await reflection.getByRole('button', { name: 'Save reflection' }).click();
  await expect(reflection.getByRole('status')).toHaveText('Private reflection saved');
  await page.reload();
  await expect(reflection.getByRole('textbox', { name: 'Only you can read this' })).toHaveValue(privateNote);
  await reflection.scrollIntoViewIfNeeded();
  await page.screenshot({ path: info.outputPath('private-reflection.png') });

  const entry = page.getByRole('region', { name: 'Your Guest Book entry' });
  const guestNote = entry.getByRole('textbox', { name: /Note/ });
  const withdraw = entry.getByRole('button', { name: 'Withdraw entry', exact: true });
  // W1 can leave this same fixture guest's public entry pending. Begin with a new, private draft.
  await expect(guestNote.or(withdraw)).toBeVisible();
  if (await withdraw.isVisible()) {
    await withdraw.click();
    await expect(entry.getByText('Entry withdrawn.')).toBeVisible();
  }
  await guestNote.fill(contribution);
  await expect(entry.getByRole('checkbox', { name: /public recap/ })).not.toBeChecked();
  await entry.getByRole('button', { name: 'Send to the host', exact: true }).click();
  await expect(entry.getByText(contribution)).toBeVisible();

  const peerContext = await browser.newContext({ viewport: page.viewportSize()!, isMobile: true, hasTouch: true });
  try {
    await localOnly(peerContext);
    const peer = await peerContext.newPage();
    await signInFromSeat(peer, otherSeat, 'sol');
    // Sol's seat starts unclaimed. Signing in alone must not attach a guest's
    // attendance to an account. Later widths can reuse the same fixture shop.
    // A seat already linked to Sol can separately offer to keep its setup.
    const keep = peer.getByRole('region', { name: 'Keep this sit' }).filter({ hasText: 'Its teas, your photos and your words' })
      .getByRole('button', { name: 'Keep this sit', exact: true });
    const peerEntry = peer.getByRole('region', { name: 'Your Guest Book entry' });
    await expect(keep.or(peerEntry)).toBeVisible();
    if (await keep.isVisible()) {
      await expect(peer.getByRole('region', { name: 'Private reflection' })).toHaveCount(0);
      await keep.click();
    }
    await expect(peerEntry).toBeVisible();
    await expect(peer.getByText(contribution)).toHaveCount(0);
    await expect(peer.getByRole('textbox', { name: 'Only you can read this' })).toHaveValue('');
    const peerSession = await login(peer, 'sol');
    const authorReflection = await call(peer, peerSession, '/api/rsvp/ft-magic-mei/reflection?scope=seat');
    expect(authorReflection.status).toBe(404);
    expect(JSON.stringify(authorReflection.body)).not.toContain(privateNote);

    const host = await login(page, 'owner');
    const review = await call(page, host, '/api/admin/events/ft-event/guest-book');
    expect(review.status).toBe(200);
    const submitted = review.body.entries.find((row: { note: string }) => row.note === contribution);
    expect(submitted).toBeDefined();
    expect(JSON.stringify(review.body)).not.toContain(privateNote);
    const included = await call(page, host, `/api/admin/events/ft-event/guest-book/${submitted.id}/review`, {
      method: 'POST', data: { action: 'include', revision: submitted.revision },
    });
    expect(included.status).toBe(200);
    await peer.reload();
    await expect(peer.getByText(contribution)).toBeVisible();
    await expect(peer.getByText(privateNote)).toHaveCount(0);

    await entry.getByRole('button', { name: 'Withdraw entry' }).click();
    await expect(entry.getByText('Entry withdrawn.')).toBeVisible();
    await page.screenshot({ path: info.outputPath('entry-withdrawn.png') });
    await peer.reload();
    await expect(peer.getByRole('region', { name: 'Your Guest Book entry' })).toBeVisible();
    await expect(peer.getByText(contribution)).toHaveCount(0);
    await noSideScroll(peer, 'second guest after withdrawal');
  } finally {
    await peerContext.close();
  }
});
