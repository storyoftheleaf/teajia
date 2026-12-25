import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { injectAuth, mockInventoryApi } from './helpers/inventoryMocks';

// People > Suppliers has one bar, and "No way to reach" gathers whoever has no
// WeChat, WhatsApp or phone, each with Add contact on the row (2026-12-25).
const supplier = (id: string, name: string, over: Record<string, unknown> = {}) => ({
  id, name, type: 'supplier', tags: ['vendor'], contacts: [], created_at: '2026-12-01 00:00:00', updated_at: '2026-12-01 00:00:00', ...over,
});

const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' }).filter({ visible: true });
const add = (page: Page, name: string) => page.getByRole('link', { name: `Add contact for ${name}` }).filter({ visible: true });
const named = (page: Page, name: string) => page.getByText(name, { exact: true }).filter({ visible: true });

test.beforeEach(async ({ page }) => {
  await page.route('**/api/**', route => route.fulfill({ json: [] }));
  await injectAuth(page);
  await mockInventoryApi(page);
  await page.route(/\/api\/customers(\?.*)?$/, route => route.fulfill({ json: [
    supplier('s1', 'Hazel Wen'),
    supplier('s2', 'Cloud Ridge', { contacts: [{ channel: 'wechat', handle: 'cloudridge' }] }),
    supplier('s3', 'Stone Bridge', { email: 'hello@stone.example' }),
  ] }));
  await page.goto('/admin/people?tab=sources');
  await expect(button(page, /^No way to reach/)).toBeVisible({ timeout: 20_000 });
});

test('a supplier with no way to reach them carries Add contact, and one word gathers them', async ({ page }) => {
  await expect(add(page, 'Hazel Wen')).toHaveAttribute('href', '/admin/vendors/s1');
  await expect(add(page, 'Stone Bridge')).toBeVisible();
  await expect(add(page, 'Cloud Ridge')).toHaveCount(0);
  await button(page, /^No way to reach/).click();
  await expect(page).toHaveURL(/reach=none/);
  await expect(named(page, 'Cloud Ridge')).toHaveCount(0);
  await expect(named(page, 'Hazel Wen')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test('views, sorting and export open as words under the bar', async ({ page, isMobile }) => {
  await button(page, 'View').click();
  const words = page.getByTestId('suppliers-view');
  await words.getByRole('button', { name: 'Most teas' }).click();
  await expect(words.getByRole('button', { name: 'Most teas' })).toHaveAttribute('aria-pressed', 'true');
  await expect(words.getByRole('button', { name: 'CSV' })).toBeVisible();
  await words.getByRole('button', { name: 'Save view' }).click();
  await words.getByLabel('Name of the view').fill('Mine');
  await words.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(words.getByRole('button', { name: 'Mine', exact: true })).toBeVisible();
  await expect(words.getByRole('group', { name: isMobile ? 'Sort' : 'Group by' })).toBeVisible();
});
