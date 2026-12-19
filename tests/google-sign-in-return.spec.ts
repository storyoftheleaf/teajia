import { test, expect } from './fixtures';

const token = [
  Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url'),
  Buffer.from(JSON.stringify({
    sub: 'oauth-return-test', email: 'oauth@example.com', name: 'Google Reader',
    role: 'user', memberships: [], active_account_id: null,
    exp: Math.floor(Date.now() / 1000) + 86400 * 30,
  })).toString('base64url'),
  'test-signature',
].join('.');

// The tab that pressed Continue with Google holds this nonce; the worker hands it back.
const nonce = 'tab-started-this-sign-in';
test.beforeEach(async ({ page }) => {
  await page.addInitScript(n => sessionStorage.setItem('teajia.googleSignInNonce', n), nonce);
});

test('Google return keeps the signed-in identity when the profile request is temporarily unavailable', async ({ page }) => {
  await page.route('**/api/**', route => route.fulfill({
    status: 503, contentType: 'application/json', body: JSON.stringify({ error: 'Temporarily unavailable' }),
  }));
  await page.goto(`/?account=1#oauth_token=${token}&oauth_nonce=${nonce}`);
  await expect(page.getByText('Google Reader', { exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Sign in', exact: true })).toHaveCount(0);
  await expect(page).not.toHaveURL(/oauth_token/);
  expect(await page.evaluate(() => !!localStorage.getItem('teajia_token'))).toBe(true);
  await page.screenshot({ path: `test-results/google-return-${test.info().project.name.replaceAll(' ', '-')}.png` });
});

test('Google return discards a session explicitly rejected by the server', async ({ page }) => {
  await page.route('**/api/**', route => route.fulfill({
    status: 401, contentType: 'application/json', body: JSON.stringify({ error: 'Unauthorized' }),
  }));
  await page.goto(`/?account=1#oauth_token=${token}&oauth_nonce=${nonce}`);
  await expect(page.getByRole('button', { name: 'Sign in', exact: true })).toBeVisible();
  await expect.poll(() => page.evaluate(() => localStorage.getItem('teajia_token'))).toBeNull();
});

test('a Google token this tab did not ask for is dropped, not signed in', async ({ page }) => {
  await page.route('**/api/**', route => route.fulfill({ status: 503, json: { error: 'Temporarily unavailable' } }));
  await page.goto(`/?account=1#oauth_token=${token}&oauth_nonce=someone-elses-nonce`);
  await expect(page.getByText('Google sign-in did not finish here. Please try again.')).toBeVisible();
  await expect(page).not.toHaveURL(/oauth_token/);
  expect(await page.evaluate(() => localStorage.getItem('teajia_token'))).toBeNull();
});
