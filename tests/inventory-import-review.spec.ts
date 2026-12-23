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

  test('keeps review fields and actions within reach on short screens and desktop', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await page.goto('/admin/stock?bring=1');
    await page.getByRole('button', { name: /A stock sheet/ }).click();
    const dialog = page.getByRole('dialog', { name: 'CSV import' });
    const picker = dialog.getByRole('button', { name: 'Select CSV file' });
    await picker.click({ trial: true });
    await expect(dialog).toBeFocused();
    const choosing = page.waitForEvent('filechooser');
    for (const name of ['Close', 'Download template', 'Select CSV file']) {
      await page.keyboard.press('Tab');
      await expect(dialog.getByRole('button', { name, exact: true })).toBeFocused();
    }
    await picker.press('Enter');
    await (await choosing).setFiles({
      name: 'small.csv', mimeType: 'text/csv',
      buffer: Buffer.from('Type,Product Name,Cost Amount,Cost Currency,Stock,Purpose\nOolong,Cloud,0,USD,35,sample\n,Missing Type,,USD,30,personal\n'),
    });
    const purpose = dialog.getByLabel('Purpose for all rows');
    await expect(purpose).toHaveValue('');
    await expect(dialog.getByText(/0 USD/)).toBeVisible();
    const touch = !await page.evaluate(() => matchMedia('(hover: hover) and (pointer: fine)').matches);
    for (const [width, height] of [[320, 568], [667, 320], [768, 900], [1280, 800]]) {
      await page.setViewportSize({ width, height });
      for (const target of [
        purpose, dialog.getByLabel('Type for Cloud'), dialog.getByLabel('Product name for Missing Type'),
        dialog.getByRole('button', { name: 'New', exact: true }), dialog.getByRole('button', { name: /Import Ready/ }),
      ]) {
        await target.click({ trial: true });
        const box = (await target.boundingBox())!;
        expect(box.y + box.height).toBeLessThanOrEqual(height);
        expect(box.height).toBeGreaterThanOrEqual(touch ? 44 : 28);
      }
      expect(await dialog.evaluate(el => [el, ...el.querySelectorAll('*')].filter(node => node.clientWidth &&
        node.scrollWidth > node.clientWidth + 1 && getComputedStyle(node).overflowX === 'auto').length)).toBe(0);
      expect(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    }
    await page.setViewportSize({ width: 320, height: 568 });
    await dialog.getByRole('button', { name: /1 Issue/ }).click();
    const type = dialog.getByLabel('Type for Missing Type');
    await type.pressSequentially('White');
    await expect(type).toHaveValue('White');
    await dialog.getByRole('button', { name: '2 Total' }).click();
    await expect(type).toHaveValue('White');
    const edit = dialog.getByRole('button', { name: /Edit stock and cost for Cloud/ });
    await edit.click();
    const editor = page.getByRole('dialog', { name: 'Stock and cost' });
    await editor.getByLabel('Total cost').fill('9');
    await page.keyboard.press('Escape');
    await expect(editor).toHaveCount(0);
    await expect(edit).toBeFocused();
    await expect(edit).toContainText('0 USD');
    await edit.click();
    await editor.getByLabel('Stock in grams').fill('0');
    await editor.getByRole('button', { name: 'Save row' }).click();
    await expect(edit).toContainText('0 g · 0 USD');
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
  });

  test('returns only unconfirmed rows after an interrupted multi-part import', async ({ page }) => {
    const requests: string[][] = [];
    await page.route('**/api/products/bulk', async route => {
      const ids = route.request().postDataJSON().products.map((row: { client_row_id: string }) => row.client_row_id);
      requests.push(ids);
      if (requests.length === 2) {
        return route.fulfill({ status: 500, json: { error: 'Import line failed atomically',
          results: [{ client_row_id: ids[0], status: 'inserted' }] } });
      }
      return route.fulfill({ json: { results: ids.map((client_row_id: string) => ({ client_row_id, status: 'inserted' })) } });
    });
    await page.goto('/admin/stock?bring=1');
    await page.getByRole('button', { name: /A stock sheet/ }).click();
    const dialog = page.getByRole('dialog', { name: 'CSV import' });
    const upload = dialog.locator('input[type=file]');
    const columns = 'Type,Product Name,Cost Amount,Cost Currency,Stock';
    await upload.setInputFiles({ name: 'empty.csv', mimeType: 'text/csv', buffer: Buffer.from(columns) });
    await expect(dialog.getByRole('alert')).toContainText('no stock rows');
    await upload.setInputFiles({
      name: 'large.csv', mimeType: 'text/csv',
      buffer: Buffer.from([columns, ...Array.from({ length: 52 }, (_, i) => `Oolong,Tea ${i},10,USD,10`)].join('\n')),
    });
    await dialog.getByRole('button', { name: 'Import Ready (52)' }).click();
    await expect(dialog.getByRole('alert')).toContainText('51 rows confirmed');
    await expect(dialog.getByRole('button', { name: '1 Total' })).toBeVisible();
    await expect(dialog.getByLabel('Product name for Tea 51')).toHaveValue('Tea 51');
    await dialog.getByRole('button', { name: 'Retry 1 row' }).click();
    await expect(dialog).toHaveCount(0);
    expect(requests.map(ids => ids.length)).toEqual([50, 2, 1]);
    expect(requests[2]).toEqual(['row-51']);
  });

  test('freezes only uncertain rows with the original receipt until the reply is confirmed', async ({ page }) => {
    const attempts: Array<{ products: Record<string, unknown>[]; batch_id: string; receipt_label: string }> = [];
    await page.route('**/api/batches**', r => r.fulfill({ json: { batches: [{ id: 'may', label: 'May' }] } }));
    await page.route('**/api/products/bulk', route => {
      attempts.push(route.request().postDataJSON());
      if (attempts.length === 1) return route.fulfill({ status: 500, json: { results: [
        { client_row_id: 'row-1', status: 'skipped', reason: 'cost_amount (missing: amount)' },
      ] } });
      return route.fulfill({ json: { results: [{ client_row_id: 'row-0', status: 'replayed' }] } });
    });
    await page.goto('/admin/stock?bring=1');
    await page.getByRole('button', { name: /A stock sheet/ }).click();
    const dialog = page.getByRole('dialog', { name: 'CSV import' });
    await dialog.locator('input[type=file]').setInputFiles({
      name: 'unknown.csv', mimeType: 'text/csv',
      buffer: Buffer.from('Type,Product Name,Stock,Cost Amount,Cost Currency\nOolong,Cloud,20,15,USD\nOolong,Mist,10,,USD'),
    });
    const receipt = dialog.getByLabel('Receipt / invoice label');
    const batch = dialog.getByLabel('Add this import to batch');
    await receipt.fill('Invoice 27');
    await batch.selectOption('may');
    await dialog.getByRole('button', { name: 'Import Ready (2)' }).click();
    await expect(dialog.getByRole('alert')).toContainText('Import interrupted');
    await expect(dialog.getByLabel('Product name for Cloud')).toBeDisabled();
    await expect(dialog.getByLabel('Product name for Mist')).toBeEnabled();
    await expect(dialog.getByLabel('Purpose for all rows')).toBeDisabled();
    await expect(receipt).toBeDisabled();
    await expect(batch).toBeDisabled();
    await dialog.getByRole('button', { name: 'Retry 1 row' }).click();
    await expect(dialog.getByLabel('Product name for Cloud')).toHaveCount(0);
    await expect(dialog.getByLabel('Product name for Mist')).toBeEditable();
    expect(attempts[1]).toEqual({ ...attempts[0], products: [attempts[0].products[0]] });
    await expect(receipt).toBeEditable();
  });

  test('checks the count used for the chosen type and keeps rejected requests editable', async ({ page }) => {
    let sent: Record<string, unknown>[] = [];
    await page.route('**/api/products/bulk', route => {
      sent = route.request().postDataJSON().products;
      return route.fulfill({ status: 400, json: { error: 'Intake batch does not belong to the active account', code: 'batch_account_mismatch' } });
    });
    await page.goto('/admin/stock?bring=1');
    await page.getByRole('button', { name: /A stock sheet/ }).click();
    const dialog = page.getByRole('dialog', { name: 'CSV import' });
    await dialog.locator('input[type=file]').setInputFiles({
      name: 'counts.csv', mimeType: 'text/csv',
      buffer: Buffer.from('Type,Product Name,Stock,Units\nOolong,Cloud,10,N/A\nOolong,Mist,-3,\nTeaware,Cup,,0.5\nTeaware,Bowl,N/A,1'),
    });
    await expect(dialog.getByText('2 Issues')).toBeVisible();
    await expect(dialog.getByText('Stock cannot be negative.')).toBeVisible();
    await expect(dialog.getByText('Enter a whole number of units.')).toBeVisible();
    await dialog.getByRole('button', { name: 'Import Ready (2)' }).click();
    await expect(dialog.getByRole('alert')).toContainText('batch');
    await expect(dialog.getByLabel('Product name for Cloud')).toBeEditable();
    expect(sent.map(row => row.product_name)).toEqual(['Cloud', 'Bowl']);
    expect(sent[0]).not.toHaveProperty('quantity_units');
    expect(sent[1]).not.toHaveProperty('stock_grams');
  });

  test('repairs a rejected gift and sends the selected purpose with its zero values', async ({ page }) => {
    const attempts: Record<string, unknown>[][] = [];
    await page.route('**/api/products/bulk', route => {
      attempts.push(route.request().postDataJSON().products);
      return route.fulfill({ json: { results: [attempts.length === 1
        ? { client_row_id: 'row-0', status: 'skipped', reason: 'cost_amount (missing: amount)' }
        : { client_row_id: 'row-0', status: 'inserted' }] } });
    });
    await page.goto('/admin/stock?bring=1');
    await page.getByRole('button', { name: /A stock sheet/ }).click();
    const dialog = page.getByRole('dialog', { name: 'CSV import' });
    await dialog.locator('input[type=file]').setInputFiles({
      name: 'gift.csv', mimeType: 'text/csv',
      buffer: Buffer.from('Type,Product Name,Stock,Purpose,Personal Collection\nOolong,Cloud,0,sample,Yes'),
    });
    const add = dialog.getByRole('button', { name: 'Import Ready (1)' });
    await add.click();
    await expect(dialog.getByText('What did this cost? Enter the price, or 0 if it was a gift.')).toBeVisible();
    await dialog.getByRole('button', { name: /Edit stock and cost for Cloud/ }).click();
    const editor = page.getByRole('dialog', { name: 'Stock and cost' });
    await editor.getByLabel('Total cost').fill('0');
    await editor.getByLabel('Currency').fill('USD');
    await editor.getByRole('button', { name: 'Save row' }).click();
    await add.click();
    await expect(dialog).toHaveCount(0);
    expect(attempts[0][0]).not.toHaveProperty('cost_amount');
    expect(attempts[1]).toMatchObject([{
      cost_amount: 0, cost_currency: 'USD', stock_grams: 0, inventory_purpose: 'sample', is_personal: false,
    }]);
  });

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
    await expect(page.getByText('1 Issue', { exact: true })).toBeVisible();
    await expect(page.getByText('2 opening balances')).toBeVisible();
    await page.getByRole('button', { name: '1 Issue', exact: true }).click();
    await expect(page.getByLabel('Type for Unnamed Row')).toBeVisible();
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
