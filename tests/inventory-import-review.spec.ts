import { test, expect, type Page } from './fixtures';

const enc = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
const token = `${enc({ alg: 'HS256', typ: 'JWT' })}.${enc({ sub: 'u1', email: 'owner@test.dev', role: 'owner', platform_role: 'platform_owner', active_account_id: 'acct-bali', memberships: [{ account_id: 'acct-bali', account_name: 'Teajia Bali', role: 'owner', slug: 'teajia-bali' }], exp: Math.floor(Date.now() / 1000) + 86400 })}.sig`;

async function setup(page: Page) {
  await page.addInitScript(value => localStorage.setItem('teajia_token', value), token);
  await page.route('**/api/auth/me', route => route.fulfill({ json: { id: 'u1', email: 'owner@test.dev', role: 'owner' } }));
  await page.route('**/api/auth/refresh', route => route.fulfill({ json: { token } }));
  await page.route('**/api/products', route => route.fulfill({ json: [] }));
  await page.route('**/api/rates', route => route.fulfill({ json: [{ currency: 'USD', rate_to_usd: 1, last_updated: new Date().toISOString() }] }));
  await page.route('**/api/accounts/acct-bali', route => route.fulfill({ json: { id: 'acct-bali', name: 'Teajia Bali' } }));
  await page.route('**/api/batches**', route => route.fulfill({ json: [] }));
  for (const endpoint of ['admin/events', 'compass/incoming', 'user/favorites', 'tea-discovery', 'compass/entries', 'tasting-journal', 'notes', 'customers']) {
    await page.route(`**/api/${endpoint}**`, route => route.fulfill({ json: [] }));
  }
}

test.describe('structured stock import review', () => {
  test.beforeEach(async ({ page }) => setup(page));

  test('filters issues, edits required fields, applies purpose, and previews opening movements', async ({ page }) => {
    let submitted: Record<string, any> | null = null;
    await page.route('**/api/products/bulk', async route => {
      submitted = route.request().postDataJSON();
      await route.fulfill({ json: { inserted: 1, movements: 1, skipped: 1, results: [
        { client_row_id: 'row-0', status: 'inserted' },
        { client_row_id: 'row-2', status: 'skipped', reason: 'A product with this type and name already exists' },
      ] } });
    });
    await page.goto('/admin/stock');
    // A stock sheet comes in through + (Bring in) since Stock lost its menu (Adrian, 2026-12-23).
    const add = page.getByRole('button', { name: 'Add new tea' }).filter({ visible: true }).first();
    const actions = page.getByRole('button', { name: 'Open inventory actions' }).filter({ visible: true }).first();
    await add.or(actions).first().waitFor();
    // Stock draws its laptop top once the teas arrive, so try + first.
    try { await add.click({ timeout: 3000 }); } catch {
      await actions.click();
      await page.getByRole('button', { name: 'Add tea' }).click();
    }
    const importAction = page.getByRole('button', { name: /A stock sheet/ });
    await importAction.scrollIntoViewIfNeeded();
    await importAction.click();
    await page.locator('input[type=file]').setInputFiles({
      name: 'stock.csv', mimeType: 'text/csv',
      buffer: Buffer.from('Type,Product Name,Stock,Purpose\nOolong,Mountain Tea,25,sample\n,Unnamed Row,10,\nTeaware,Cup,,personal'),
    });

    await expect(page.getByText('3 Total')).toBeVisible();
    await expect(page.getByText('1 Issues')).toBeVisible();
    await expect(page.getByText('2 opening balances')).toBeVisible();
    await page.getByRole('button', { name: /1 Issues/ }).click();
    if ((page.viewportSize()?.width || 1000) < 768) await page.getByRole('button', { name: /Unnamed Row/ }).click();
    const type = page.locator('input[aria-label^="Type"]:visible').first();
    await type.fill('White');
    await expect(page.getByText('0 Issues')).toBeVisible();
    await page.getByRole('button', { name: /3 Total/ }).click();
    const typeInputs = page.locator('input[aria-label^="Type"]:visible');
    const whiteIndex = await typeInputs.evaluateAll(inputs => inputs.findIndex(input => (input as HTMLInputElement).value === 'White'));
    await typeInputs.nth(whiteIndex).fill('');
    await page.getByLabel('Purpose for all rows').selectOption('working');
    await page.getByLabel('Receipt / invoice label').fill('Invoice 88');
    await page.getByRole('button', { name: 'Import Ready (2)' }).click();
    await expect.poll(() => submitted).not.toBeNull();
    expect(submitted?.receipt_label).toBe('Invoice 88');
    expect(submitted?.products).toHaveLength(2);
    expect(submitted?.products.every((row: any) => row.inventory_purpose === 'working')).toBe(true);
    const cup = submitted?.products.find((row: any) => row.product_name === 'Cup');
    expect(cup).not.toHaveProperty('quantity_units');
    await expect(page.getByText('2 Total')).toBeVisible();
    await expect(page.getByText('2 Issues')).toBeVisible();
    await expect(page.locator('[title="A product with this type and name already exists"]:visible, [aria-label="A product with this type and name already exists"]:visible')).toBeVisible();
  });
});
