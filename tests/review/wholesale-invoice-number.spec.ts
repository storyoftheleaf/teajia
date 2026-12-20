import { expect, test } from '../fixtures';
import { BALI, REVIEW_API, REVIEW_SITE, call, login, signIn } from './helpers';

test.use({ launchOptions: { args: ['--mute-audio'] }, serviceWorkers: 'block' });

test('legacy short reference overlap still lets both wholesale invoices open', async ({ page, context }, info) => {
  const width = info.project.use.viewport?.width;
  test.skip(width !== 320 && width !== 390, 'The fixture contains orders for both phone widths.');
  expect(new URL(REVIEW_SITE).hostname).toBe('localhost');
  expect(new URL(REVIEW_API).hostname).toBe('127.0.0.1');
  await context.route('**/*', route => [REVIEW_SITE, REVIEW_API].includes(new URL(route.request().url()).origin)
    ? route.continue() : route.abort());
  const buyer = await signIn(page, 'buyerops', { account: 'acc_teajia_australia' });
  const owner = { ...await login(page, 'owner'), account: BALI };
  const scoped = await call(page, owner, '/api/accounts/switch', { method: 'POST', data: { account_id: BALI } });
  expect(scoped.status).toBe(200);
  const supplier = { token: scoped.body.token as string, account: BALI };
  const seen = new Set<string>();
  for (const sequence of [1, 2]) {
    const orderId = `abcde${width}${String(sequence).repeat(24)}`;
    const path = `/api/wholesale/orders/${orderId}`;
    await page.goto(`/admin/network/wholesale/${orderId}/timeline`, { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: /^WHOLESALE ORDER.*SHIPPED$/i })).toBeVisible({ timeout: 30_000 });
    await page.getByRole('button', { name: 'Record stock receipt', exact: true }).click();
    await page.getByRole('button', { name: 'Confirm stock receipt', exact: true }).click();
    await expect(page.getByRole('heading', { name: /^WHOLESALE ORDER.*RECEIVED$/i })).toBeVisible({ timeout: 20_000 });
    await page.getByRole('button', { name: 'Confirm invoicing', exact: true }).click();
    await page.getByRole('button', { name: 'Create invoices', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Open →' })).toBeVisible();
    const detail = await call(page, buyer, path);
    const { invoice_id_buyer: own, invoice_id_supplier: opposite } = detail.body.order;
    const invoices = await call(page, buyer, '/api/invoices');
    const invoice = invoices.body.find((item: { id: string }) => item.id === own);
    expect(invoice?.invoice_number).toMatch(new RegExp(`-WS-ABCDE${width}${sequence === 1 ? '$' : String(sequence).repeat(24) + '$'}`));
    seen.add(invoice.invoice_number);
    const items = await call(page, supplier, `/api/invoices/${opposite}/items`);
    expect(items.status).toBe(200);
    expect(items.body).toMatchObject([{ quantity: sequence === 1 ? 5.125 : 7.125, quantity_unit: 'g' }]);
    expect((await call(page, buyer, `/api/invoices/${opposite}/items`)).status).toBe(404);
    await page.getByRole('button', { name: 'Open →' }).click();
    await expect(page).toHaveURL(new RegExp(`invoice=${own}$`));
    await expect(page.getByText(invoice.invoice_number, { exact: true }).filter({ visible: true }).first()).toBeVisible();
  }
  expect(seen.size).toBe(2);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width!);
  await page.screenshot({ path: info.outputPath('wholesale-invoice-collision.png'), fullPage: true });
});
