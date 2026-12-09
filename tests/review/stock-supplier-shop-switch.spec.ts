import { expect, test } from '../fixtures';
import { openYourTable } from '../helpers/navigation';
import { BALI, REVIEW_API, REVIEW_SITE, call, login } from './helpers';

const AUSTRALIA = 'acc_teajia_australia';
test.use({ launchOptions: { args: ['--mute-audio'] }, serviceWorkers: 'block' });

for (const timing of ['visible', 'delayed'] as const) {
  test('Stock closes a ' + timing + ' supplier card after switching shops', async ({ page, context }, info) => {
    test.skip(!info.project.name.startsWith('phone-'), 'exercise both phone widths');
    expect(new URL(REVIEW_SITE).hostname).toBe('localhost');
    expect(new URL(REVIEW_API).hostname).toBe('127.0.0.1');
    await context.route('**/*', route => [REVIEW_SITE, REVIEW_API].includes(new URL(route.request().url()).origin)
      ? route.continue() : route.abort());
    const owner = await login(page, 'owner');
    const switched = await call(page, owner, '/api/accounts/switch', { method: 'POST', data: { account_id: BALI } });
    expect(switched.status).toBe(200);
    const initial = { token: switched.body.token as string, account: BALI };
    await context.addInitScript(token => {
      if (!localStorage.getItem('teajia_token')) localStorage.setItem('teajia_token', token);
    }, initial.token);
    const suffix = crypto.randomUUID().slice(0, 8);
    const supplierName = 'Fixture Bali tea supplier ' + suffix;
    const email = 'fixture-bali-' + suffix + '@example.test';
    const supplier = await call(page, initial, '/api/customers', { method: 'POST', data: {
      name: supplierName, type: 'supplier', tags: ['vendor'], email,
    } });
    expect(supplier.status).toBe(201);
    const supplierPath = '/api/customers/' + supplier.body.id;
    const tea = await call(page, initial, '/api/products', { method: 'POST', data: {
      product_name: 'Fixture supplier tea ' + suffix, type: 'White', status: 'Active', stock_grams: 73.125,
      vendor: supplierName, vendor_id: supplier.body.id, cost_amount: 80, cost_currency: 'Yuan',
      is_public: false, shown_in_shop: false,
    } });
    expect(tea.status, JSON.stringify(tea.body)).toBe(201);
    await page.goto('/admin/stock', { waitUntil: 'domcontentloaded' });
    const stock = page.getByTestId('stock-phone');
    const supplierGroup = stock.getByRole('navigation', { name: 'Groups' }).getByRole('button', { name: new RegExp('^' + supplierName + ',') });
    const menu = stock.getByRole('button', { name: 'Supplier actions for ' + supplierName });
    const openSupplier = async () => {
      await expect(supplierGroup).toBeVisible({ timeout: 25_000 });
      await supplierGroup.tap();
      await menu.tap();
      await page.getByRole('menuitem', { name: 'Supplier details' }).tap();
    };
    await expect(supplierGroup).toBeVisible({ timeout: 25_000 });
    const settings = await context.newPage();
    await settings.goto('/shop', { waitUntil: 'load' });
    await settings.bringToFront();
    await openYourTable(settings);
    const switchTo = async (label: string, account: string) => {
      await settings.getByRole('button', { name: /Switch table\. Current table:/ }).tap();
      const [response] = await Promise.all([
        settings.waitForResponse(reply => new URL(reply.url()).pathname === '/api/accounts/switch'),
        settings.getByRole('option', { name: label, exact: true }).tap(),
      ]);
      expect(response.status()).toBe(200);
      const body = await response.json();
      expect(body.active_account_id).toBe(account);
      await expect.poll(() => page.evaluate(() => {
        const encoded = localStorage.getItem('teajia_token')?.split('.')[1];
        return encoded ? JSON.parse(atob(encoded.replaceAll('-', '+').replaceAll('_', '/'))).active_account_id : null;
      })).toBe(account);
      return { token: body.token as string, account };
    };

    let releaseOld!: () => void;
    let oldResponse: number | undefined;
    const held = new Promise<void>(resolve => { releaseOld = resolve; });
    if (timing === 'delayed') {
      await page.route('**' + supplierPath, async route => {
        const response = await route.fetch();
        oldResponse = response.status();
        await held;
        await route.fulfill({ response }).catch(() => undefined);
      }, { times: 1 });
    }
    const sheet = page.getByTestId('supplier-sheet');
    try {
      await openSupplier();
      await expect(sheet).toBeVisible();
      if (timing === 'visible') await expect(sheet.getByText(email)).toBeVisible();
      else await expect.poll(() => oldResponse).toBe(200);

      const australia = await switchTo('Sandbox Australia', AUSTRALIA);
      expect((await call(page, australia, supplierPath)).status).toBe(404);
      releaseOld();
      await Promise.all([
        expect.soft(sheet).toHaveCount(0),
        expect.soft(page.getByText(email, { exact: true })).toHaveCount(0),
        expect.soft(page.getByRole('heading', { name: supplierName, exact: true })).toHaveCount(0),
      ]);

      await switchTo('Sandbox Bali', BALI);
      await expect(sheet).toHaveCount(0);
      await openSupplier();
      await expect(sheet.getByText(email)).toBeVisible();
    } finally {
      releaseOld();
      await settings.close();
    }
  });
}
