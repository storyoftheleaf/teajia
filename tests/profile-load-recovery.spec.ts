import { expect, test, type Page } from './fixtures';
import { mockCreatorApi, noHorizontalOverflow, weiChen } from './helpers/creatorFixtures';
import { injectAuth, mockInventoryApi } from './helpers/inventoryMocks';

const customer = { id: 'visitor', name: 'Test Visitor', contacts: [], tags: [] };
const refusal = { error: 'Private server details' };

async function retryFromBack(page: Page) {
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Try again' })).toBeFocused();
  await page.keyboard.press('Enter');
}

test.describe('Manage customer profile', () => {
  test.beforeEach(async ({ page }) => {
    await injectAuth(page);
    await page.route('**/api/**', route => route.fulfill({ json: [] }));
    await mockInventoryApi(page);
  });

  test('a failed lookup can be retried by keyboard before any history is read', async ({ page }) => {
    let recovered = false;
    let release!: () => void;
    const blocked = new Promise<void>(resolve => { release = resolve; });
    const details: string[] = [];
    page.on('request', request => {
      const path = new URL(request.url()).pathname;
      if (path.includes('/customers/visitor/')) details.push(path);
    });
    await page.route('**/api/customers/visitor', async route => {
      if (!recovered) return route.fulfill({ status: 503, json: refusal });
      await blocked;
      return route.fulfill({ json: customer });
    });
    await page.goto('/admin/people/visitor');
    await expect(page.getByRole('alert')).toContainText('Could not load this profile.');
    await expect(page.getByRole('heading', { level: 1, name: 'Customer profile' })).toBeVisible();
    await expect(page.getByText('Customer not found.')).toHaveCount(0);
    await expect(page.getByText(refusal.error)).toHaveCount(0);
    expect(await noHorizontalOverflow(page)).toBe(true);
    await page.getByRole('button', { name: 'Back', exact: true }).focus();
    await page.screenshot({ path: test.info().outputPath('customer-retry.png') });
    recovered = true;
    try {
      await retryFromBack(page);
      await expect(page.getByRole('status', { name: /customer profile/i })).toBeVisible();
      expect(details).toEqual([]);
    } finally {
      release();
    }
    await expect(page.getByRole('heading', { level: 1, name: customer.name })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Try again' })).toHaveCount(0);
    await expect.poll(() => details).toContain('/api/customers/visitor/orders');
  });

  test('a missing customer has a quiet way back to People', async ({ page }) => {
    await page.route('**/api/customers/visitor', route => route.fulfill({ status: 404, json: refusal }));
    await page.goto('/admin/people/visitor');
    await expect(page.getByRole('status').filter({ hasText: 'Customer not found.' })).toBeVisible();
    await expect(page.getByRole('heading', { level: 1, name: 'Customer profile' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Try again' })).toHaveCount(0);
    await expect(page.getByText('Failed to load profile')).toHaveCount(0);
    await expect(page.getByText(refusal.error)).toHaveCount(0);
    await page.screenshot({ path: test.info().outputPath('customer-missing.png') });
    await page.getByRole('button', { name: 'Back', exact: true }).press('Enter');
    await expect(page).toHaveURL(/\/admin\/people\?tab=customers$/);
  });
});

test('an unavailable public profile gives no private details and can be reopened by keyboard', async ({ page }) => {
  await mockCreatorApi(page);
  let status = 503;
  await page.route('**/api/people/wei-chen', route => status === 200
    ? route.fallback()
    : route.fulfill({ status, json: refusal }));
  await page.goto('/people/wei-chen');
  await expect(page.getByRole('heading', { level: 1, name: 'This page did not open.' })).toBeVisible();
  await expect(page.getByText(refusal.error)).toHaveCount(0);
  await page.getByRole('link', { name: 'Back to all people' }).focus();
  status = 404;
  await retryFromBack(page);
  await expect(page.getByRole('heading', { level: 1, name: 'Profile unavailable' })).toBeVisible();
  await expect(page.getByText(refusal.error)).toHaveCount(0);
  await expect(page.getByText(weiChen.display_name)).toHaveCount(0);
  await expect(page).toHaveTitle('People · Teajia');
  await page.screenshot({ path: test.info().outputPath('public-missing.png') });
  await expect(page.getByRole('link', { name: 'All the people' })).toHaveAttribute('href', '/people');
  expect(await noHorizontalOverflow(page)).toBe(true);
  await page.getByRole('link', { name: 'Back to all people' }).focus();
  status = 200;
  await retryFromBack(page);
  await expect(page.getByRole('heading', { level: 1, name: weiChen.display_name })).toBeVisible();
});
