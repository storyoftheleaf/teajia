import { expect, stubBrowserServices, test } from '../fixtures';
import { openYourTable } from '../helpers/navigation';
import { call, login, REVIEW_API, REVIEW_SITE, signIn } from './helpers';

const switchPath = '/api/accounts/switch';

for (const signInAgain of [false, true]) {
  test(signInAgain ? 'a held switch cannot restore the previous guest after another guest signs in' :
    'signing out in another tab clears the private view and cancels a held table switch', async ({ page, context }) => {
    expect(new URL(REVIEW_SITE).hostname).toBe('localhost');
    expect(new URL(REVIEW_API).hostname).toBe('127.0.0.1');
    await context.route('**/*', route => [REVIEW_SITE, REVIEW_API].includes(new URL(route.request().url()).origin)
      ? route.continue() : route.abort());
    await stubBrowserServices(context);
    const buyer = await signIn(page, 'guestbuyer');
    if (signInAgain) {
      const keep = await call(page, buyer, '/api/public/people/rv-invoice-seller/pay-access/keep', {
        method: 'POST', data: { token: 'b'.repeat(32) },
      });
      expect(keep.status).toBe(200);
      expect((await call(page, buyer, '/api/me/orders/rv-guest-invoice')).status).toBe(200);
    }
    const otherTab = await context.newPage();
    await Promise.all([page.goto('/shop'), otherTab.goto('/shop')]);
    await Promise.all([openYourTable(page), openYourTable(otherTab)]);

    const button = page.getByRole('button', { name: /Switch table\. Current table:/ });
    await button.click();
    const table = buyer.account === 'acc_teajia_australia' ? 'Fixture guest table' : 'Sandbox Australia';
    let release!: () => void;
    const held = new Promise<void>(resolve => { release = resolve; });
    let captured = false;
    await page.route('**' + switchPath, async route => {
      const response = await route.fetch();
      captured = response.ok();
      await held;
      await route.fulfill({ response }).catch(() => {});
    });
    const oldResponse = page.waitForResponse(response => new URL(response.url()).pathname === switchPath, { timeout: 25_000 });

    try {
      await page.getByRole('option', { name: new RegExp(table) }).click();
      await expect.poll(() => captured).toBe(true);
      await otherTab.getByRole('button', { name: 'Sign out', exact: true }).click();
      await expect(otherTab.getByRole('button', { name: 'Sign in', exact: true })).toBeVisible();
      await expect.soft(page.getByRole('button', { name: 'Sign in', exact: true })).toBeVisible({ timeout: 2500 });
      if (signInAgain) {
        await otherTab.getByRole('button', { name: 'Sign in', exact: true }).click();
        await otherTab.getByLabel('Email or Username').fill('sol');
        await otherTab.getByLabel('Password', { exact: true }).fill('sol');
        await otherTab.getByRole('button', { name: 'Sign in', exact: true }).click();
        await expect(page.getByRole('button', { name: 'Sign out', exact: true })).toBeVisible();
      }
    } finally {
      release();
    }
    expect((await oldResponse).ok()).toBe(true);
    if (signInAgain) {
      const expected = await login(page, 'sol');
      const newPerson = await call(page, expected, '/api/auth/me');
      const currentToken = await page.evaluate(() => localStorage.getItem('teajia_token'));
      expect(currentToken).toBeTruthy();
      const active = await call(page, { token: currentToken!, account: '' }, '/api/auth/me');
      expect(active.body.email).toBe(newPerson.body.email);
      const oldOrder = await call(page, { token: currentToken!, account: '' }, '/api/me/orders/rv-guest-invoice');
      expect(oldOrder.status).toBe(404);
    } else {
      await expect(page.getByRole('button', { name: 'Sign in', exact: true })).toBeVisible();
      await expect.poll(() => page.evaluate(() => localStorage.getItem('teajia_token'))).toBeNull();
      await expect(page.getByRole('button', { name: 'Sign out', exact: true })).toHaveCount(0);
    }
  });
}
