import { expect, test } from '../fixtures';
import { openYourTable } from '../helpers/navigation';
import { REVIEW_API, REVIEW_SITE, signIn } from './helpers';

test.use({ launchOptions: { args: ['--mute-audio'] }, serviceWorkers: 'block' });
test('a bought tea dock leaves the phone account Sign out control tappable', async ({ page, context }, info) => {
  test.skip(!info.project.name.startsWith('phone-'), 'exercise both phone widths');
  expect(new URL(REVIEW_SITE).hostname).toBe('localhost');
  expect(new URL(REVIEW_API).hostname).toBe('127.0.0.1');
  await context.route('**/*', route => [REVIEW_SITE, REVIEW_API].includes(new URL(route.request().url()).origin)
    ? route.continue() : route.abort());
  // The linked red tea is public and sold out. An unlisted tea has no purchase dock.
  await signIn(page, 'guestbuyer');
  await page.goto('/shop/product/ft-tea-red?store=bali', { waitUntil: 'domcontentloaded' });
  const dock = page.locator('.commerce-dock[data-page-order]');
  await expect(dock.getByText('Sold out', { exact: true })).toBeVisible({ timeout: 25_000 });
  await openYourTable(page);
  const signOut = page.getByRole('button', { name: 'Sign out', exact: true });
  await expect(signOut).toBeVisible();
  await signOut.scrollIntoViewIfNeeded();
  await signOut.tap({ timeout: 5000 });
  await expect.poll(() => page.evaluate(() => localStorage.getItem('teajia_token'))).toBeNull();
  await expect(page.getByRole('button', { name: 'Sign in', exact: true })).toBeVisible();
});
