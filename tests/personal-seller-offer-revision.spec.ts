import { expect, stubBrowserServices, test, type Page } from './fixtures';

test.skip(process.env.TEAJIA_PERSONAL_PILOT_BROWSER !== '1', 'Requires the isolated personal seller Worker');
test.use({ launchOptions: { args: ['--mute-audio'] }, serviceWorkers: 'block' });

async function publishOffer(page: Page, name: string, grams: number, price: number) {
  const editor = page.getByRole('region', { name: 'Seller offer' });
  await editor.getByRole('button', { name: 'Offer for sale' }).click();
  const form = page.getByRole('dialog', { name: 'Offer for sale' });
  await form.getByLabel('Public tea name').fill(name);
  await form.getByRole('spinbutton', { name: /Pack weight/ }).fill(String(grams));
  await form.getByRole('spinbutton', { name: 'Pack price' }).fill(String(price));
  await form.getByRole('combobox', { name: 'Currency' }).selectOption('USD');
  await form.getByRole('button', { name: 'Preview offer' }).click();
  const preview = page.getByRole('dialog', { name: 'Review your offer' });
  await expect(preview.getByRole('heading', { name, exact: true })).toBeVisible();
  const [reply] = await Promise.all([
    page.waitForResponse(response => response.request().method() === 'POST' && new URL(response.url()).pathname.endsWith('/personal-offer')),
    preview.getByRole('button', { name: 'Publish offer' }).click(),
  ]);
  expect(reply.ok(), await reply.text()).toBe(true);
  return (await reply.json()).product_id as string;
}

test('a delayed withdrawal keeps the newer offer and returns its unsold weight just once', async ({ page, context, request, baseURL }) => {
  test.setTimeout(65_000);
  if (!baseURL || !/^http:\/\/127\.0\.0\.1:\d+$/.test(baseURL)) {
    throw new Error('Use an isolated loopback Vite site for the personal seller pilot.');
  }
  await context.route('**/*', route => new URL(route.request().url()).origin === baseURL ? route.continue() : route.abort());
  await stubBrowserServices(context);
  const fixtures = await request.get('/api/pilot-test-fixtures');
  expect(fixtures.ok()).toBe(true);
  const { other: seller, privateLabel } = await fixtures.json();
  const auth = { Authorization: 'Bearer ' + seller.token, 'X-Teajia-Account': seller.accountId };
  await context.addInitScript(token => localStorage.setItem('teajia_token', token), seller.token);
  const stockPath = '/admin/stock?panel=' + seller.holdingId;
  const sourcePath = '/api/products/' + seller.holdingId;
  const offerPath = sourcePath + '/personal-offer';
  const old = await request.get(offerPath, { headers: auth });
  expect(old.ok()).toBe(true);
  expect(await old.json()).toMatchObject({ offer: null });
  const ledgerPath = '/api/stock-ledger?product_id=' + seller.holdingId;
  const before = await request.get(ledgerPath, { headers: auth });
  expect(before.ok()).toBe(true);
  const previous = new Set((await before.json()).entries.map((entry: { id: string }) => entry.id));

  await page.goto(stockPath, { waitUntil: 'domcontentloaded' });
  const elder = await publishOffer(page, 'Fixture first shelf offer', 50, 25);
  const editor = page.getByRole('region', { name: 'Seller offer' });
  await expect(editor.getByText('50 g available')).toBeVisible();
  let waiting!: () => void;
  let release!: () => void;
  const asked = new Promise<void>(resolve => { waiting = resolve; });
  const gate = new Promise<void>(resolve => { release = resolve; });
  let paused = false;
  await page.route(new RegExp(offerPath + '(?:\\?.*)?$'), async route => {
    if (paused || route.request().method() !== 'DELETE') return route.continue();
    paused = true;
    waiting();
    await gate;
    await route.continue();
  });

  const second = await context.newPage();
  try {
    await editor.getByRole('button', { name: 'Withdraw offer', exact: true }).click();
    await asked;
    await second.goto(stockPath, { waitUntil: 'domcontentloaded' });
    const latest = second.getByRole('region', { name: 'Seller offer' });
    const takeBack = latest.getByRole('button', { name: 'Withdraw offer', exact: true });
    const [withdrawn] = await Promise.all([
      second.waitForResponse(response => response.request().method() === 'DELETE' && new URL(response.url()).pathname === offerPath),
      takeBack.click(),
    ]);
    expect(await withdrawn.json()).toMatchObject({ restored_grams: 50 });
    await expect(latest.getByText('Private stock')).toBeVisible();
    const replacement = await publishOffer(second, 'Fixture current shelf offer', 40, 30);
    expect(replacement).not.toBe(elder);
    await expect(latest.getByText('40 g available')).toBeVisible();

    const lateResponse = page.waitForResponse(response => response.request().method() === 'DELETE' && new URL(response.url()).pathname === offerPath);
    release();
    const late = await lateResponse;
    expect.soft(late.status(), await late.text()).toBe(409);
    const after = await request.get(offerPath, { headers: auth });
    expect.soft(await after.json()).toMatchObject({ offer: { product_id: replacement, available_grams: 40, price_usd: 30 } });
    expect.soft(await (await request.get(sourcePath, { headers: auth })).json()).toMatchObject({ stock_grams: 110, is_public: 0 });
    expect.soft((await request.get('/api/s/' + seller.slug + '/products/' + replacement)).status()).toBe(200);
    expect((await request.get('/api/s/' + seller.slug + '/products/' + elder)).status()).toBe(404);

    await expect(editor.getByRole('alert')).toContainText('This offer changed');
    await expect(editor.getByText('40 g available')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Change stock for ' + privateLabel, exact: true })).toHaveText('110 g');
    const [returned] = await Promise.all([
      page.waitForResponse(response => response.request().method() === 'DELETE' && new URL(response.url()).pathname === offerPath),
      editor.getByRole('button', { name: 'Withdraw offer', exact: true }).click(),
    ]);
    expect(await returned.json()).toMatchObject({ restored_grams: 40 });
    const balance = await request.get(ledgerPath, { headers: auth });
    expect(balance.ok()).toBe(true);
    const entries = (await balance.json()).entries as { id: string; delta: number; note: string }[];
    expect(entries.filter(entry => !previous.has(entry.id) && entry.note === 'Personal offer withdrawn')
      .map(entry => entry.delta).sort((a, b) => a - b)).toEqual([40, 50]);
    expect(await (await request.get(sourcePath, { headers: auth })).json()).toMatchObject({ stock_grams: 150, is_public: 0 });
  } finally {
    release();
    await second.close();
  }
});
