import { test, expect } from './fixtures';

test.beforeEach(async ({ page }) => {
  await page.route('**/api/**', route => route.fulfill({ status: 503, json: { error: 'Temporarily unavailable' } }));
});

test('shared sign-in keeps methods and recovery compact above mobile navigation', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 700 });
  await page.goto('/signin');
  const code = page.getByRole('button', { name: 'Use email code instead' });
  const forgot = page.getByRole('button', { name: 'Forgot password?' });
  await expect(code).toBeVisible();
  const a = await code.boundingBox();
  const b = await forgot.boundingBox();
  expect(Math.abs(a!.y - b!.y)).toBeLessThan(5);
  const signup = await page.getByRole('button', { name: /Create an account/ }).boundingBox();
  const nav = await page.getByTestId('bottom-tab-bar').boundingBox();
  expect(signup!.y + signup!.height).toBeLessThan(nav!.y);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: `/tmp/teajia-signin-ui/compact-${test.info().project.name.replaceAll(' ', '-')}.png` });
});

test('sign-in names the pending reservation and exposes accessible reset feedback', async ({ page }) => {
  await page.goto(`/signin?returnTo=${encodeURIComponent('/event/tea-evening?rsvp=1')}`);
  await expect(page.getByText('After signing in, you’ll return to your reservation.', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Forgot password?' }).click();
  await page.getByLabel('Recovery email').fill('reader@example.com');
  await page.getByRole('button', { name: 'Send reset link', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('Temporarily unavailable');
  await expect(page.getByLabel('Recovery email')).toHaveValue('reader@example.com');
});

for (const theme of ['dark', 'light']) {
  test(`sign-in stays readable in ${theme}`, async ({ page }, testInfo) => {
    await page.addInitScript(theme => localStorage.setItem('teajia_theme', theme), theme);
    await page.goto('/signin');
    await expect(page.getByRole('heading', { name: 'Sign in', exact: true })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Continue with Google' })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: `/tmp/teajia-signin-ui/${theme}-${testInfo.project.name.replaceAll(' ', '-')}.png`, fullPage: true });
  });
}

test('a missing reset link offers a private replacement on the same page', async ({ page }, info) => {
  await page.setViewportSize({ width: 320, height: 568 });
  const requests: unknown[] = [];
  await page.route('**/api/auth/forgot-password', route => {
    requests.push(route.request().postDataJSON());
    return route.fulfill({ json: { success: true } });
  });
  await page.goto('/reset-password');
  const email = page.getByLabel('Recovery email');
  await expect(email).toBeEditable();
  await expect(page.getByText(/administrator/i)).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Go home' })).toBeInViewport({ ratio: 1 });
  const send = page.getByRole('button', { name: 'Send reset link' });
  await expect(send).toBeDisabled();
  await email.fill('reader@example.invalid');
  expect(requests).toEqual([]);
  const home = page.getByRole('button', { name: 'Go home' });
  expect(Math.abs((await send.boundingBox())!.y - (await home.boundingBox())!.y)).toBeLessThan(5);
  await page.screenshot({ path: info.outputPath('replacement.png'), scale: 'css' });
  await send.click();
  await expect(page.getByRole('status').filter({ hasText: 'Check your email' })).toContainText('If an account exists');
  await expect(page.getByText('Request a new link by email.')).toHaveCount(0);
  expect(requests).toEqual([{ email: 'reader@example.invalid' }]);
  await expect(page).toHaveURL('/reset-password');
  await home.click();
  await expect(page).toHaveURL('/');
});

test('an expired link offers recovery only after the reset is refused', async ({ page }) => {
  let requests = 0;
  await page.route('**/api/auth/reset-password', route => {
    requests++;
    return route.fulfill({ status: 400, json: { error: 'Invalid or expired reset token' } });
  });
  await page.goto('/reset-password?token=expired');
  await page.getByLabel('New password', { exact: true }).fill('a handful of new leaves');
  const confirmation = page.getByLabel('Confirm new password');
  await confirmation.fill('different');
  const reset = page.getByRole('button', { name: 'Reset password', exact: true });
  await reset.click();
  await expect(confirmation).toHaveAccessibleDescription('Passwords do not match.');
  expect(requests).toBe(0);
  await confirmation.fill('a handful of new leaves');
  await reset.click();
  await expect(page.getByLabel('Recovery email')).toBeEditable();
  await expect(page.getByRole('alert')).toContainText('This link no longer works.');
  await expect(page.getByText(/token/i)).toHaveCount(0);
  await expect(confirmation).toHaveCount(0);
  expect(requests).toBe(1);
});

test('a temporary failure keeps the password form and allows retry', async ({ page }) => {
  let requests = 0;
  await page.route('**/api/auth/reset-password', route => ++requests === 1
    ? route.fulfill({ status: 503, json: { error: 'Temporarily unavailable' } })
    : route.fulfill({ json: { success: true } }));
  await page.goto('/reset-password?token=active&returnTo=%2Fread');
  await page.getByLabel('New password', { exact: true }).fill('a handful of new leaves');
  await page.getByLabel('Confirm new password').fill('a handful of new leaves');
  const reset = page.getByRole('button', { name: 'Reset password', exact: true });
  await reset.click();
  await expect(page.getByRole('alert')).toContainText('Temporarily unavailable');
  await expect(page.getByLabel('Recovery email')).toHaveCount(0);
  await reset.click();
  await page.getByRole('button', { name: 'Go to Sign In' }).click();
  await expect(page).toHaveURL('/signin?returnTo=%2Fread');
  expect(requests).toBe(2);
});
