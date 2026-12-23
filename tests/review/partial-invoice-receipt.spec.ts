import { expect, stubBrowserServices, test, type Page } from '../fixtures';
import { openYourTable } from '../helpers/navigation';
import { BALI, call, REVIEW_API, REVIEW_SITE, login, signIn } from './helpers';

test.use({ launchOptions: { args: ['--mute-audio'] }, serviceWorkers: 'block' });

const product = 'ft-tea-white';
const tea = 'Old tree white, test';
const receiptList = '/api/inventory/receipts';
const invoicePath = '/api/invoices/rv-guest-invoice/items';

test('a partial invoice receipt survives a failed attempt, lost response and reload without a second stock movement', async ({ context, page }, info) => {
  expect(new URL(REVIEW_SITE).hostname).toBe('localhost');
  expect(new URL(REVIEW_API).hostname).toBe('127.0.0.1');
  await context.route('**/*', route => [REVIEW_SITE, REVIEW_API].includes(new URL(route.request().url()).origin)
    ? route.continue() : route.abort());
  await stubBrowserServices(context);
  const operator = await signIn(page, 'owner', { account: BALI });
  const invoice = await call(page, operator, invoicePath);
  expect(invoice.status).toBe(200);

  const prepare = async (sourceRef: string) => {
    const created = await call(page, operator, receiptList, { method: 'POST', data: {
      idempotency_key: `${sourceRef}:${crypto.randomUUID()}`,
      state: 'in_transit', source_kind: 'invoice', source_ref: sourceRef, vendor_name: 'Garden ' + sourceRef,
      lines: [{ product_id: product, quantity: 100, unit: 'g', intended_purpose: 'working' }],
    } });
    expect(created.status).toBe(201);
    return created.body.id as string;
  };
  const matching = await prepare('RV-INBOUND-A');
  const neighbour = await prepare('RV-INBOUND-B');
  const receipts = async () => (await call(page, operator, receiptList)).body;
  const ourLine = (await receipts()).find((row: { id: string }) => row.id === matching).lines[0];
  const initialStock = ourLine.current_on_hand;
  const receivePath = `/api/inventory/receipt-lines/${ourLine.id}/receive`;
  const keys: string[] = [];
  let dropResponses = true;

  await page.route(`**${receivePath}`, async route => {
    keys.push(route.request().postDataJSON().idempotency_key);
    if (keys.length === 1) {
      await route.fulfill({ status: 500, json: { error: 'Fixture write failed before commit' },
        headers: { 'Access-Control-Allow-Origin': REVIEW_SITE } });
    } else if (dropResponses) {
      const committed = await route.fetch();
      expect(committed.ok()).toBe(true);
      await route.abort();
    } else {
      await route.continue();
    }
  });
  const movements = async () => {
    const response = await page.request.get(REVIEW_API + '/api/stock-ledger?product_id=' + product, {
      headers: { Authorization: 'Bearer ' + operator.token, 'X-Teajia-Account': operator.account }, maxRetries: 2,
    });
    expect(response.status()).toBe(200);
    const body = await response.json();
    return body.entries.filter((row: { inventory_receipt_line_id: string }) => row.inventory_receipt_line_id === ourLine.id);
  };

  await page.goto('/admin/stock?incoming=1&receipt=' + matching);
  await expect(page.getByRole('heading', { name: 'Receipt details' })).toBeVisible({ timeout: 25_000 });
  await page.getByLabel('Quantity received for ' + tea).fill('30');
  await page.getByRole('button', { name: 'Receive', exact: true }).click();
  const retry = page.getByRole('button', { name: 'Retry receive', exact: true });
  await expect(retry).toBeVisible();
  await expect(retry).toHaveAccessibleDescription('30 g · ' + tea + ' · Garden RV-INBOUND-A');
  expect(await movements()).toEqual([]);

  await retry.click();
  await expect.poll(movements).toMatchObject([{ delta: 30, balance_after: initialStock + 30 }]);
  await page.goto('/admin/stock?incoming=1&receipt=' + neighbour);
  await expect(page.getByRole('heading', { name: 'Garden RV-INBOUND-B' })).toBeVisible({ timeout: 25_000 });
  await expect(page.getByRole('button', { name: 'Receive', exact: true })).toBeDisabled();
  await expect(retry).toHaveAccessibleDescription('30 g · ' + tea + ' · Garden RV-INBOUND-A');
  await expect(page.getByRole('alert')).not.toContainText('Garden RV-INBOUND-B');
  await page.screenshot({ path: info.outputPath('retry-on-another-receipt.png') });
  await page.goto('/admin/stock?incoming=1&receipt=' + matching);
  await expect(retry).toBeEnabled({ timeout: 25_000 });
  await page.reload();
  await expect(retry).toBeEnabled({ timeout: 25_000 });
  dropResponses = false;
  await retry.click();
  const item = page.locator('.purchase-tracking-item').filter({ hasText: tea });
  await expect(item).toContainText('Arrived 30 g');
  await expect(item).toContainText('Coming 70 g');
  await expect(item).toContainText(`Shelf stock: ${initialStock + 30} g`);
  expect(keys.length).toBeGreaterThanOrEqual(3);
  expect(new Set(keys).size).toBe(1);
  const replayCount = keys.length;

  await page.getByLabel('Quantity received for ' + tea).fill('20');
  await page.getByRole('button', { name: 'Receive', exact: true }).click();
  await expect(item).toContainText('Arrived 50 g');
  await expect(item).toContainText(`Shelf stock: ${initialStock + 50} g`);
  expect(keys[replayCount]).not.toBe(keys[0]);
  expect(await movements()).toMatchObject([
    { delta: 20, balance_after: initialStock + 50 },
    { delta: 30, balance_after: initialStock + 30 },
  ]);
  expect((await receipts()).find((row: { id: string }) => row.id === neighbour).lines[0].received_quantity).toBe(0);
  expect((await call(page, operator, receivePath, { method: 'POST', account: 'acc_teajia_australia',
    data: { quantity: 1, idempotency_key: 'wrong-account' } })).status).toBe(404);
  expect((await call(page, operator, invoicePath)).body).toEqual(invoice.body);
  await page.screenshot({ path: info.outputPath('partial-receipt.png') });
});

test('a shared phone preserves an interrupted receipt only for the Stock operator who started it', async ({ page, context }, info) => {
  const width = info.project.use.viewport?.width;
  test.skip(width !== 320 && width !== 390, 'The review fixture has separate Stock staff for both widths.');
  expect(new URL(REVIEW_SITE).hostname).toBe('localhost');
  expect(new URL(REVIEW_API).hostname).toBe('127.0.0.1');
  await context.route('**/*', route => [REVIEW_SITE, REVIEW_API].includes(new URL(route.request().url()).origin)
    ? route.continue() : route.abort());
  await stubBrowserServices(context);
  const owner = { ...await login(page, 'owner'), account: BALI };
  const created = await call(page, owner, receiptList, { method: 'POST', data: {
    idempotency_key: crypto.randomUUID(), state: 'in_transit', source_kind: 'invoice', source_ref: 'FIXTURE-RECEIPT-SHARED-PHONE-' + crypto.randomUUID(),
    lines: [{ product_id: product, quantity: 100, unit: 'g', intended_purpose: 'working' }],
  } });
  expect(created.status).toBe(201);
  const receiptId = created.body.id as string;
  const route = '/admin/stock?incoming=1&receipt=' + receiptId;
  const listing = await call(page, owner, receiptList);
  const line = listing.body.find((row: { id: string }) => row.id === receiptId).lines[0];
  const receivePath = '/api/inventory/receipt-lines/' + line.id + '/receive';
  const attempts: unknown[] = [];
  await page.route('**' + receivePath, async request => {
    attempts.push(request.request().postDataJSON());
    if (attempts.length > 1) return request.continue();
    const response = await request.fetch();
    expect(response.status()).toBe(200);
    return request.fulfill({ status: 502, json: { error: 'Fixture lost acknowledgement' }, headers: { 'Access-Control-Allow-Origin': REVIEW_SITE } });
  });
  const enter = async (who: string) => {
    await page.goto('/signin?returnTo=' + encodeURIComponent(route));
    await page.getByLabel('Email or Username').fill(who);
    await page.getByLabel('Password', { exact: true }).fill(who);
    await page.getByRole('button', { name: 'Sign in', exact: true }).tap();
    await expect(page.getByRole('heading', { name: 'Receipt details' })).toBeVisible({ timeout: 25_000 });
  };
  const leave = async (settings: Page) => {
    await settings.goto('/shop', { waitUntil: 'domcontentloaded' });
    await openYourTable(settings);
    await settings.getByRole('button', { name: 'Sign out', exact: true }).tap();
  };
  const settings = await context.newPage();
  try {
    const retry = page.getByRole('button', { name: 'Retry receive', exact: true });
    await enter('sandbox');
    const quantity = page.getByLabel('Quantity received for ' + tea);
    await quantity.fill('30.125');
    await expect(quantity).toHaveValue('30.125');
    await page.getByRole('button', { name: 'Receive', exact: true }).tap();
    await expect(retry).toBeVisible();
    expect(attempts[0]).toMatchObject({ quantity: 30.125 });
    await leave(settings);
    await enter(`stockstaff${width}`);
    await expect(page.locator('.purchase-tracking-item').filter({ hasText: tea })).toContainText('Arrived 30.125 g');
    await expect.soft(retry).toHaveCount(0);
    await expect.soft(quantity).toHaveValue('69.875');
    await expect.soft(quantity).toBeEnabled();
    await leave(settings);
    await enter('sandbox');
    await expect(retry).toBeEnabled();
    await retry.tap();
    await expect(retry).toHaveCount(0);
    expect(attempts).toHaveLength(2);
    expect(attempts[1]).toEqual(attempts[0]);
    const ledger = await call(page, owner, '/api/stock-ledger?product_id=' + product);
    expect(ledger.body.entries.filter((entry: { inventory_receipt_line_id: string }) => entry.inventory_receipt_line_id === line.id))
      .toMatchObject([{ delta: 30.125 }]);
  } finally {
    await settings.close();
  }
});
