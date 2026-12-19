import { expect, test } from './fixtures';

// The Google Drive line lives in Settings (the Curate and Waiting plan,
// slice 5). Every API request is answered here; no live account is touched.
test('Settings shows where Curate photos are copied, and Reconnect sends Google back to Settings', async ({ page, context }) => {
  const accountId = 'fixture-drive-store';
  const memberships = [{ account_id: accountId, account_name: 'Drive test store', role: 'owner', slug: 'drive-test' }];
  const user = { id: 'fixture-drive-owner', email: 'owner@example.invalid', name: 'Fixture Owner', role: 'owner', platform_role: null, active_account_id: accountId, memberships };
  const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const token = `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode({ ...user, sub: user.id, exp: Math.floor(Date.now() / 1000) + 86400 * 30 })}.fixture-signature`;
  const account = { id: accountId, name: 'Drive test store', slug: 'drive-test', location_city: '', location_country: '', timezone: 'Asia/Makassar', currency_default: 'IDR', whatsapp_number: '', contact_email: '', public_enabled: false };
  const connects: unknown[] = [];
  await page.addInitScript(({ token, accountId, memberships }) => {
    localStorage.setItem('teajia_token', token);
    localStorage.setItem('teajia-storage', JSON.stringify({ version: 6, state: { activeAccountId: accountId, memberships } }));
  }, { token, accountId, memberships });
  await context.route('**/api/**', async route => {
    const request = route.request();
    const pathname = new URL(request.url()).pathname;
    let body: unknown = [];
    if (pathname === '/api/auth/me') body = user;
    else if (pathname === '/api/accounts/me') body = { memberships, active_account_id: accountId };
    else if (pathname === `/api/accounts/${accountId}`) body = account;
    else if (pathname === '/api/me/public-profile') body = { profile: null };
    else if (pathname.endsWith('/features')) body = { features: {} };
    else if (pathname === '/api/curate/drive') body = { connected: true, email: 'shop@example.invalid', needs_reconnect: true };
    else if (pathname === '/api/curate/drive/connect') {
      connects.push(request.postDataJSON());
      body = { url: '/admin/account-settings?drive=connected' };
    }
    else if (pathname === '/api/curate/drive/save') body = { copied: 0, teas: 0 };
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
  });

  await page.goto('/admin/account-settings', { waitUntil: 'domcontentloaded' });
  const section = page.getByRole('region', { name: 'Curate photos' });
  const line = section.getByTestId('curate-drive-line');
  await expect(line).toContainText('Google Drive needs connecting again', { timeout: 15_000 });
  await line.getByRole('button', { name: 'Reconnect' }).click();
  // Back from Google, the line copies the earlier photos once and tidies the address.
  await expect.poll(() => connects).toEqual([{ return: '/admin/account-settings' }]);
  await expect(page.getByRole('region', { name: 'Curate photos' })).toContainText('No photos waiting to copy', { timeout: 15_000 });
  await expect(page).not.toHaveURL(/drive=/);
});
