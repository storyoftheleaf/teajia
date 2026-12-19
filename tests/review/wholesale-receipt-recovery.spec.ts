import { expect, stubBrowserServices, test } from '../fixtures';
import { BALI, REVIEW_API, REVIEW_SITE, call, login, signIn } from './helpers';

const AUSTRALIA = 'acc_teajia_australia';
test.use({ launchOptions: { args: ['--mute-audio'] } });

test('a lost wholesale receipt acknowledgement reconciles once with the same two invoices', async ({ page, context }, testInfo) => {
  test.skip(!testInfo.project.name.startsWith('phone-'), 'exercise the wholesale timeline on a phone');
  expect(new URL(REVIEW_SITE).hostname).toBe('localhost');
  expect(new URL(REVIEW_API).hostname).toBe('127.0.0.1');
  await context.route('**/*', route => [REVIEW_SITE, REVIEW_API].includes(new URL(route.request().url()).origin)
    ? route.continue() : route.abort());
  await stubBrowserServices(context);
  const buyer = await signIn(page, 'buyerops', { account: AUSTRALIA });
  const owner = { ...await login(page, 'owner'), account: BALI };
  const scoped = await call(page, owner, '/api/accounts/switch', { method: 'POST', data: { account_id: BALI } });
  expect(scoped.status).toBe(200);
  const supplier = { token: scoped.body.token as string, account: BALI };
  const orderRoot = '/api/wholesale/orders';
  const created = await call(page, buyer, orderRoot, {
    method: 'POST', data: {
      supplier_account_id: BALI, currency: 'USD', shipping_address: 'Fixture delivery address',
      items: [{ supplier_listing_id: 'rv-wholesale-listing', grams: 7.125, unit_price_amount: 0.25, unit_price_currency: 'USD' }],
    },
  });
  expect(created.status, JSON.stringify(created.body)).toBe(201);
  const order = created.body.order_id as string;
  const orderPath = orderRoot + '/' + order;
  const path = orderPath + '/transition';
  for (const [person, next] of [
    [buyer, { to: 'submitted' }],
    [supplier, { to: 'confirmed', shipping_amount: 0 }],
    [supplier, { to: 'shipped', tracking_number: 'FIXTURE-RECEIPT-367', carrier: 'Fixture carrier' }],
  ] as const) {
    const moved = await call(page, person, path, { method: 'POST', data: next });
    expect(moved.status, JSON.stringify(moved.body)).toBe(200);
  }

  const address = '/admin/network/wholesale/' + order + '/timeline';
  await page.goto(address, { waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('heading', { name: /^WHOLESALE ORDER.*SHIPPED$/i })).toBeVisible({ timeout: 30_000 });
  const sent = { received: 0, invoiced: 0 };
  await page.route('**' + path, async route => {
    if (route.request().method() !== 'POST') return route.continue();
    const { to } = route.request().postDataJSON() as { to: keyof typeof sent };
    expect(route.request().postDataJSON()).toEqual({ to });
    if (++sent[to] > 1) return route.continue();
    const response = await route.fetch();
    expect(response.status(), await response.text()).toBe(200);
    return route.fulfill({
      status: 502, json: { error: 'Fixture wholesale acknowledgement lost' },
      headers: { 'Access-Control-Allow-Origin': REVIEW_SITE },
    });
  });

  const recover = async (action: keyof typeof sent, start: string, label: string) => {
    await page.getByRole('button', { name: start, exact: true }).click();
    const confirm = page.getByRole('button', { name: label, exact: true });
    const submit = async () => {
      const [reply] = await Promise.all([
        page.waitForResponse(response => new URL(response.url()).pathname === path && response.request().method() === 'POST'),
        confirm.click(),
      ]);
      expect(reply.request().postDataJSON()).toEqual({ to: action });
      return reply;
    };
    expect((await submit()).status()).toBe(502);
    await expect(confirm).toBeEnabled();
    const done = await call(page, buyer, orderPath);
    expect(done.status, JSON.stringify(done.body)).toBe(200);
    const id = action === 'received' ? null : expect.any(String);
    expect(done.body.order).toMatchObject({
      status: 'received', shipping_amount: 0, invoice_id_buyer: id, invoice_id_supplier: id,
    });
    const replay = await submit();
    expect(replay.status()).toBe(200);
    expect(await replay.json()).toMatchObject({ status: 'received', idempotent: true });
    await expect(confirm).toHaveCount(0);
    expect(sent[action]).toBe(2);
    return done.body.order;
  };
  await recover('received', 'Record stock receipt', 'Confirm stock receipt');
  await expect(page.getByRole('heading', { name: /^WHOLESALE ORDER.*RECEIVED$/i })).toBeVisible();
  const { invoice_id_buyer, invoice_id_supplier } = await recover('invoiced', 'Confirm invoicing', 'Create invoices');
  expect(invoice_id_buyer).not.toBe(invoice_id_supplier);
  await expect(page.getByText(invoice_id_buyer, { exact: true })).toBeVisible();
  for (const person of [buyer, supplier]) {
    const detail = await call(page, person, orderPath);
    expect(detail.status).toBe(200);
    expect(detail.body.order).toMatchObject({ invoice_id_buyer, invoice_id_supplier });
  }
  const ledger = await call(page, buyer, '/api/stock-ledger');
  expect(ledger.status).toBe(200);
  expect(ledger.body.entries.filter((entry: { note: string }) => entry.note === 'Wholesale order ' + order))
    .toMatchObject([{ delta: 7.125 }]);
});

test('two wholesale receipts and repeat lines reach the same Stock holding', async ({ page, context }, info) => {
  test.skip(!info.project.name.startsWith('phone-'), 'exercise the wholesale timeline on a phone');
  expect(new URL(REVIEW_SITE).hostname).toBe('localhost');
  expect(new URL(REVIEW_API).hostname).toBe('127.0.0.1');
  await context.route('**/*', route => [REVIEW_SITE, REVIEW_API].includes(new URL(route.request().url()).origin)
    ? route.continue() : route.abort());
  const buyer = await signIn(page, 'buyerops', { account: AUSTRALIA });
  const owner = { ...await login(page, 'owner'), account: BALI };
  const scoped = await call(page, owner, '/api/accounts/switch', { method: 'POST', data: { account_id: BALI } });
  expect(scoped.status).toBe(200);
  const supplier = { token: scoped.body.token as string, account: BALI };

  const start = async (amounts: number[]) => {
    const created = await call(page, buyer, '/api/wholesale/orders', { method: 'POST', data: {
      supplier_account_id: BALI, currency: 'USD', shipping_address: 'Fixture delivery address',
      items: amounts.map(grams => ({ supplier_listing_id: 'rv-wholesale-listing', grams, unit_price_amount: 0.25, unit_price_currency: 'USD' })),
    } });
    expect(created.status, JSON.stringify(created.body)).toBe(201);
    const id = created.body.order_id as string;
    const path = '/api/wholesale/orders/' + id;
    for (const [person, data] of [
      [buyer, { to: 'submitted' }],
      [supplier, { to: 'confirmed', shipping_amount: 0 }],
      [supplier, { to: 'shipped', tracking_number: 'FIXTURE-RECEIVING', carrier: 'Fixture carrier' }],
    ] as const) {
      const moved = await call(page, person, path + '/transition', { method: 'POST', data });
      expect(moved.status, JSON.stringify(moved.body)).toBe(200);
    }
    return { id, path };
  };
  const first = await start([5.125]);
  const second = await start([7.125, 4.375]);
  const otherTab = await context.newPage();
  for (const [tab, order] of [[page, first], [otherTab, second]] as const) {
    await tab.goto('/admin/network/wholesale/' + order.id + '/timeline', { waitUntil: 'domcontentloaded' });
    await expect(tab.getByRole('heading', { name: /^WHOLESALE ORDER.*SHIPPED$/i })).toBeVisible({ timeout: 30_000 });
    await tab.getByRole('button', { name: 'Record stock receipt', exact: true }).click();
  }
  await page.getByRole('button', { name: 'Confirm stock receipt', exact: true }).click();
  await expect(page.getByRole('heading', { name: /^WHOLESALE ORDER.*RECEIVED$/i })).toBeVisible();
  const retry = otherTab.getByRole('button', { name: 'Confirm stock receipt', exact: true });
  await otherTab.route('**' + second.path + '/transition', async route => {
    if (route.request().method() !== 'POST') return route.continue();
    return route.fulfill({ status: 409, headers: { 'Access-Control-Allow-Origin': REVIEW_SITE }, json: {
      code: 'wholesale_receipt_stock_changed', error: 'Stock changed while this receipt was being prepared. Try receiving again.',
    } });
  }, { times: 1 });
  await retry.click();
  await expect(otherTab.getByRole('alert')).toContainText('Stock changed while this receipt was being prepared');
  await retry.click();
  await expect(otherTab.getByRole('heading', { name: /^WHOLESALE ORDER.*RECEIVED$/i })).toBeVisible();
  for (const tab of [page, otherTab]) {
    await tab.getByRole('button', { name: 'Confirm invoicing', exact: true }).click();
    await tab.getByRole('button', { name: 'Create invoices', exact: true }).click();
    await expect(tab.getByRole('button', { name: 'Open →' })).toBeVisible();
  }
  const invoices = new Set<string>();
  const listings = new Set<string>();
  for (const order of [first, second]) {
    const detail = await call(page, buyer, order.path);
    expect(detail.status).toBe(200);
    expect(detail.body.order).toMatchObject({ status: 'received', invoice_id_buyer: expect.any(String), invoice_id_supplier: expect.any(String) });
    invoices.add(detail.body.order.invoice_id_buyer);
    invoices.add(detail.body.order.invoice_id_supplier);
    for (const item of detail.body.items) listings.add(item.buyer_listing_id);
  }
  expect(invoices.size).toBe(4);
  expect([...listings]).toEqual([expect.any(String)]);
  const ledger = await call(page, buyer, '/api/stock-ledger');
  expect(ledger.status).toBe(200);
  const notes = new Set([first, second].map(order => 'Wholesale order ' + order.id));
  const movements = ledger.body.entries.filter((entry: { note: string }) => notes.has(entry.note));
  expect(movements.map((move: { delta: number }) => move.delta).sort((a: number, b: number) => a - b)).toEqual([4.375, 5.125, 7.125]);
  expect(new Set(movements.map((move: { product_id: string }) => move.product_id)).size).toBe(1);
  await otherTab.screenshot({ path: info.outputPath('received-into-one-holding.png'), fullPage: true });
});
