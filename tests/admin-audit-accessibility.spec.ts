import { expect, test } from './fixtures';
import { FAKE_TOKEN, injectAuth } from './helpers/inventoryMocks';

test.use({ timezoneId: 'Asia/Makassar' });

test.beforeEach(async ({ page }) => {
  await injectAuth(page);
  await page.route('**/api/**', route => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/auth/refresh') return route.fulfill({ json: { token: FAKE_TOKEN } });
    if (path === '/api/platform/accounts') return route.fulfill({ json: { accounts: [] } });
    return route.fulfill({ json: {} });
  });
});

test('People audit identifies each contributor’s own contact selector under its heading', async ({ page }) => {
  await page.route('**/api/admin/contributors', route => route.fulfill({ json: { contributors: [
    { id: 'ana', display_name: 'Ana Lee', contact_customer_id: 'a' },
    { id: 'mei', display_name: 'Mei Lau' },
  ] } }));
  await page.route('**/api/customers', route => route.fulfill({ json: [
    { id: 'a', name: 'Ana Lee, tea room and community events organiser' },
  ] }));
  await page.goto('/admin/audit');
  await expect(page.getByRole('heading', { level: 2, name: 'Suggested relationship updates' })).toBeVisible();
  await expect(page.getByRole('heading', { level: 2, name: 'Contributor contact bridge' })).toBeVisible();
  const ana = page.getByRole('combobox', { name: 'Linked contact for Ana Lee' });
  const mei = page.getByRole('combobox', { name: 'Linked contact for Mei Lau' });
  await expect(ana).toHaveValue('a');
  await expect(mei).toHaveValue('');
  await ana.press('Tab');
  await expect(mei).toBeFocused();
  expect(await mei.evaluate(field => field.getBoundingClientRect().right <= innerWidth)).toBe(true);
});

test('Audit log labels activate the correct filter and select the displayed local day', async ({ page }) => {
  const accountId = '998b55de-0a19-47fd-8c33-05b0eab62313';
  await page.route('**/api/platform/audit-log?*', route => route.fulfill({ json: { entries: [
    // D1's datetime('now') is UTC without an offset. This is midnight on July 12 in Bali.
    { id: 'a', action: 'account.created', details: '{}', created_at: '2026-07-11 16:00:00',
      actor_email: 'tea-room-owner@example.test', target_type: 'account', target_id: accountId },
    { id: 'b', action: 'account.suspended', details: '{}', created_at: '2026-07-12T16:00:00Z' },
  ] } }));
  await page.goto('/admin/platform/audit-log');
  const from = page.getByLabel('From', { exact: true });
  const to = page.getByLabel('To', { exact: true });
  await page.getByText('From', { exact: true }).click();
  await expect(from).toBeFocused();
  await from.fill('2026-07-12');
  await to.fill('2026-07-12');
  await expect(page.getByText('1 of 2 entries')).toBeVisible();
  await expect(page.getByText('Account created', { exact: true }).filter({ visible: true })).toBeVisible();
  await expect(page.getByText('Jul 12, 2026, 12:00 AM', { exact: true })).toBeVisible();
  for (const value of [accountId, 'tea-room-owner@example.test']) {
    const line = page.locator('p').filter({ hasText: value });
    expect(await line.evaluate(text => text.scrollWidth <= text.clientWidth)).toBe(true);
  }
  await page.getByLabel('Filter by action type').fill('suspended');
  await expect(page.getByText('0 of 2 entries')).toBeVisible();
  await page.getByRole('button', { name: 'Clear filters', exact: true }).click();
  await expect(from).toHaveValue('');
  await expect(to).toHaveValue('');
});

test('All Stock exposes separate location and text filters', async ({ page }) => {
  await page.route('**/api/platform/all-stock', route => route.fulfill({ json: { stock: [
    { id: 'a', account_id: 'one', account_name: 'West tea house and teaching studio in the mountains', product_name: 'Sencha', stock_grams: 80.125 },
    { id: 'b', account_id: 'two', account_name: 'East tea house', product_name: 'Bai Hao', stock_grams: 0 },
    { id: 'c', account_id: 'two', account_name: 'East tea house', product_name: 'Bai Mu Dan', stock_grams: null },
    { id: 'd', account_id: 'two', account_name: 'East tea house', product_name: 'Silver pot', type: 'Teaware', quantity_units: 1 },
    { id: 'e', account_id: 'two', account_name: 'East tea house', product_name: 'Pitcher', type: 'Teaware', quantity_units: null },
    { id: 'f', account_id: 'two', account_name: 'East tea house', product_name: 'Tea cup', type: 'Teaware', quantity_units: 0 },
  ] } }));
  await page.goto('/admin/platform/all-stock');
  const locations = page.getByRole('combobox', { name: 'Filter by location' });
  const search = page.getByRole('textbox', { name: 'Search tea, origin, owner' });
  await expect(page.getByText('Sencha', { exact: true })).toBeVisible();
  await expect(page.getByText('80.125g', { exact: true })).toBeVisible();
  await expect(page.getByText('0g', { exact: true })).toHaveCount(1);
  await expect(page.getByText('1 unit', { exact: true })).toBeVisible();
  await expect(page.getByText('0 units', { exact: true })).toHaveCount(1);
  await expect(page.getByText('Not counted', { exact: true })).toHaveCount(2);
  expect(await locations.evaluate(field => field.getBoundingClientRect().right <= innerWidth)).toBe(true);
  await locations.selectOption('two');
  await expect(page.getByText('Sencha', { exact: true })).toBeHidden();
  await expect(page.getByText('Bai Hao', { exact: true })).toBeVisible();
  await search.fill('Sencha');
  await expect(page.getByText('No stock matches.')).toBeVisible();
  await locations.selectOption('');
  await expect(page.getByText('Sencha', { exact: true })).toBeVisible();
});
