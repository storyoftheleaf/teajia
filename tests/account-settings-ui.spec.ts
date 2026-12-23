import { test, expect, type Page } from './fixtures';
import { mkdir } from 'node:fs/promises';
import { findScreenEdgeOverruns } from './helpers/screenEdge';

const member = { id: 'settings-member', email: 'reader@example.com', name: 'Tea Reader', username: 'teareader', phone: '+886912345678', role: 'user', has_password: false, google_connected: true, email_verified: true };
const jwt = [Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url'), Buffer.from(JSON.stringify({ ...member, sub: member.id, exp: Math.floor(Date.now() / 1000) + 86400 * 30 })).toString('base64url'), 'test'].join('.');
async function setup(page: Page, theme = 'dark') {
  await page.addInitScript(({ token, theme }) => { localStorage.setItem('teajia_token', token); localStorage.setItem('teajia_theme', theme); }, { token: jwt, theme });
  await page.route('**/api/**', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({}) }));
  await page.route('**/api/auth/me', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(member) }));
}

for (const theme of ['dark', 'light']) {
  test(`account settings is compact, truthful and usable in ${theme}`, async ({ page }, testInfo) => {
    await setup(page, theme);
    await page.goto('/account/settings');
    await expect(page.getByRole('heading', { name: 'Settings', exact: true })).toBeVisible();
    await expect(page.getByLabel('WhatsApp / Phone')).toHaveValue(member.phone.replace('+886', ''));
    await expect(page.getByRole('heading', { name: 'Sign-in & security' })).toBeVisible();
    const security = page.getByRole('region', { name: 'Sign-in & security' });
    await expect(security.getByText('Connected', { exact: true })).toBeVisible();
    await expect(security.getByText('Verified', { exact: true })).toBeVisible();
    await expect(security.getByText('Not set', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Save changes' })).toBeDisabled();
    await expect(page.getByLabel('New password', { exact: true })).not.toBeVisible();
    await expect(page.getByLabel('Type DELETE to confirm')).not.toBeVisible();
    await expect(page.getByRole('radio', { name: theme === 'light' ? 'Light' : 'Dark', exact: true })).toHaveAttribute('aria-checked', 'true');
    expect(await findScreenEdgeOverruns(page)).toEqual([]);
    await mkdir('/tmp/teajia-account-ui', { recursive: true });
    await page.screenshot({ path: `/tmp/teajia-account-ui/account-settings-${theme}-${testInfo.project.name.replaceAll(' ', '-')}.png`, fullPage: true });
    await page.getByRole('radio', { name: theme === 'dark' ? 'Light' : 'Dark', exact: true }).click();
    await expect.poll(() => page.evaluate(() => localStorage.getItem('teajia_theme'))).toBe(theme === 'dark' ? 'light' : 'dark');
  });
}

test('late profile hydration fills missing details and preserves a name being edited', async ({ page }) => {
  await setup(page);
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  await page.route('**/api/auth/me', async route => { await gate; await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(member) }); });
  await page.goto('/account/settings');
  await page.getByLabel('Name', { exact: true }).fill('My new name');
  release();
  await expect(page.getByLabel('WhatsApp / Phone')).toHaveValue(member.phone.replace('+886', ''));
  await expect(page.getByLabel('Name', { exact: true })).toHaveValue('My new name');
  let saved: unknown;
  await page.route('**/api/auth/profile', async route => { saved = route.request().postDataJSON(); await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true }) }); });
  await page.route('**/api/auth/me', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ...member, name: 'My new name' }) }));
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByText('Changes saved.')).toBeVisible();
  expect(saved).toEqual({ name: 'My new name' });
  await expect(page.getByRole('button', { name: 'Save changes' })).toBeDisabled();
});

test('failed security lookup offers retry without guessing connected or verified', async ({ page }) => {
  await setup(page);
  await page.route('**/api/auth/me', route => route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ error: 'Unavailable' }) }));
  await page.goto('/account/settings');
  const security = page.getByRole('region', { name: 'Sign-in & security' });
  await expect(security.getByRole('button', { name: 'Try again' })).toBeVisible();
  await expect(security.getByText('Connected', { exact: true })).toHaveCount(0);
  await expect(security.getByText('Verified', { exact: true })).toHaveCount(0);
  await expect(security.getByText('Status unavailable')).toHaveCount(3);
  const password = security.getByRole('button', { name: 'Change password' });
  await expect(password).toBeDisabled();
  await page.route('**/api/auth/me', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ...member, has_password: true, google_connected: false, email_verified: false }) }));
  await security.getByRole('button', { name: 'Try again' }).click();
  await expect(security.getByText('Not connected', { exact: true })).toBeVisible();
  await expect(security.getByText('Not verified', { exact: true })).toBeVisible();
  await password.click();
  await expect(page.getByLabel('Current password', { exact: true })).toBeVisible();
});

test('Cancel and Escape clear sensitive fields and keep keyboard focus in Settings', async ({ page }) => {
  await setup(page);
  await page.route('**/api/auth/me', route => route.fulfill({ json: { ...member, has_password: true } }));
  const writes: string[] = [];
  page.on('request', request => {
    if (request.method() === 'DELETE' || (request.method() === 'POST' && request.url().includes('/api/auth/'))) {
      writes.push(request.method());
    }
  });
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/account/settings');
  const name = page.getByLabel('Name', { exact: true });
  await expect(name).toHaveValue(member.name);
  await page.evaluate(() => document.fonts.ready);
  const aligned = await name.evaluate(input => input.getBoundingClientRect().top -
    document.getElementById('profile-username')!.getBoundingClientRect().top);
  expect(Math.abs(aligned)).toBeLessThanOrEqual(1);
  for (const action of ['Change password', 'Delete account']) {
    const open = page.getByRole('button', { name: action, exact: true });
    await open.click();
    const editor = page.getByRole('dialog', { name: action });
    const fields = await editor.locator('input').all();
    expect(fields).toHaveLength(action === 'Change password' ? 3 : 2);
    for (const field of fields) await field.fill('discard this example');
    await expect(editor.getByRole('button', { name: 'Cancel' })).toBeInViewport();
    await editor.getByRole('button', { name: 'Cancel' }).click();
    await expect(open).toBeFocused();
    await open.click();
    for (const field of fields) await expect(field).toHaveValue('');
    await fields[0].fill('clear on Escape');
    await page.keyboard.press('Escape');
    await expect(open).toBeFocused();
    await open.click();
    await expect(fields[0]).toHaveValue('');
    await editor.getByRole('button', { name: 'Close' }).click();
  }
  expect(writes).toEqual([]);
  await page.getByRole('radio', { name: 'Dark' }).press('ArrowLeft');
  const light = page.getByRole('radio', { name: 'Light' });
  await expect(light).toBeChecked();
  await expect(light).toBeFocused();
});

test('a new email is saved only with the code sent to it', async ({ page }) => {
  await setup(page);
  const sent: unknown[] = [];
  const saved: unknown[] = [];
  await page.route('**/api/verify/request', async route => { sent.push(route.request().postDataJSON()); await route.fulfill({ status: 202, contentType: 'application/json', body: JSON.stringify({ success: true }) }); });
  await page.route('**/api/auth/profile', async route => { saved.push(route.request().postDataJSON()); await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true }) }); });
  await page.goto('/account/settings');
  await page.getByRole('textbox', { name: 'Email', exact: true }).fill('new.reader@example.com');
  await page.getByRole('button', { name: 'Save changes' }).click();
  const code = page.getByLabel('Code sent to new.reader@example.com');
  await expect(code).toBeVisible();
  expect(sent).toEqual([{ contact: 'new.reader@example.com', method: 'email', purpose: 'signin' }]);
  expect(saved).toEqual([]);
  await code.fill('246810');
  await page.route('**/api/auth/me', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ...member, email: 'new.reader@example.com' }) }));
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByText('Changes saved.')).toBeVisible();
  expect(saved).toEqual([{ email: 'new.reader@example.com', email_code: '246810' }]);
  await expect(code).not.toBeVisible();
});
