import { expect, stubBrowserServices, test, type Page } from '../fixtures';
import { BALI, REVIEW_API, REVIEW_SITE, call, login, signIn, type Session } from './helpers';

test.use({ launchOptions: { args: ['--mute-audio'] } });

test.beforeEach(async ({ context }, testInfo) => {
  test.skip(!testInfo.project.name.startsWith('phone-'), 'exercise the table on a phone');
  expect(new URL(REVIEW_SITE).hostname).toBe('localhost');
  expect(new URL(REVIEW_API).hostname).toBe('127.0.0.1');
  await context.route('**/*', route => [REVIEW_SITE, REVIEW_API].includes(new URL(route.request().url()).origin)
    ? route.continue() : route.abort());
  await stubBrowserServices(context);
});

async function prepareTable(page: Page) {
  const owner = { ...await login(page, 'owner'), account: BALI };
  const host = await signIn(page, 'host');
  const named = await call(page, owner, '/api/admin/pour/pourers', {
    method: 'POST', data: { email: 'ana@sandbox.test' },
  });
  expect(named.status, JSON.stringify(named.body)).toBe(201);
  const tea = 'Fixture host pour ' + crypto.randomUUID().slice(0, 8);
  const created = await call(page, owner, '/api/products', {
    method: 'POST', data: {
      product_name: tea, type: 'White', status: 'Active', stock_grams: 100, owner_user_id: null,
      cost_amount: 15, cost_currency: 'Yuan', fixed_retail_price_usd: 0.5,
      is_public: false, shown_in_shop: false,
    },
  });
  expect(created.status, JSON.stringify(created.body)).toBe(201);
  const date = new Date(Date.now() + 2 * 86400_000).toISOString().slice(0, 10);
  const made = await call(page, host, '/api/me/tables', {
    method: 'POST', data: { date, time: '10:00', timezone: 'Asia/Makassar', seats: 4, door: 'link' },
  });
  expect(made.status, JSON.stringify(made.body)).toBe(201);
  const tableId = made.body.id as string;
  expect(typeof tableId).toBe('string');
  return { owner, tea, product: created.body.id as string, tableId };
}

async function openPour(page: Page, tableId: string, tea: string) {
  await page.goto('/account/host/' + tableId, { waitUntil: 'domcontentloaded' });
  const open = page.getByRole('link', { name: 'Pour', exact: true });
  await expect(open).toBeVisible({ timeout: 30_000 });
  await open.tap();
  await expect(page.getByRole('heading', { name: 'Pour', exact: true })).toBeVisible();
  await page.getByRole('searchbox', { name: 'Find a tea' }).fill(tea);
  const shelfTea = page.getByRole('button', { name: new RegExp('^' + tea) }).first();
  await expect(shelfTea).toBeVisible({ timeout: 20_000 });
  return shelfTea;
}

async function checkLedger(page: Page, owner: Session, product: string, deltas: number[], balance: number) {
  const ledger = await call(page, owner, '/api/stock-ledger?product_id=' + product);
  expect(ledger.status).toBe(200);
  const movements = ledger.body.entries.filter((entry: { delta: number }) => Math.abs(entry.delta) === 5);
  expect(movements.map((entry: { delta: number }) => entry.delta).sort()).toEqual(deltas);
  expect(ledger.body.balance ?? ledger.body.entries[0].balance_after).toBe(balance);
}

async function openUndo(page: Page, tea: string) {
  const undo = page.getByRole('button', { name: 'Take back ' + tea });
  if (!await undo.isVisible()) {
    const servings = page.getByText('1 tea poured, 5 g', { exact: true });
    await expect(servings).toBeVisible();
    await servings.tap();
  }
  return undo;
}

async function delayFiveGramReply(page: Page, path: string, tea: string) {
  let committed!: () => void;
  let release!: () => void;
  const didCommit = new Promise<void>(resolve => { committed = resolve; });
  const hold = new Promise<void>(resolve => { release = resolve; });
  await page.route('**' + path, async route => {
    if (route.request().method() !== 'POST') return route.continue();
    const result = await route.fetch();
    try {
      expect(result.status(), await result.text()).toBe(201);
      expect(await result.json()).toMatchObject({ sit: { teas: [{ name: tea, grams: 5 }] } });
    } finally {
      committed();
    }
    await hold;
    await route.fulfill({ response: result });
  });
  return { didCommit, release };
}

async function submitFiveGrams(page: Page, tea: string) {
  await page.getByRole('button', { name: new RegExp('^' + tea) }).tap();
  const pad = page.getByRole('dialog', { name: tea });
  const enter = pad.getByRole('button', { name: 'Enter', exact: true });
  await expect(enter).toBeInViewport({ ratio: 1 });
  await pad.getByRole('button', { name: '5', exact: true }).tap();
  await enter.tap();
  return pad;
}

test('a later take-back wins over the delayed acknowledgement of a five-gram pour', async ({ page, context }) => {
  const { owner, tea, product, tableId } = await prepareTable(page);
  const path = '/api/me/tables/' + tableId + '/pour';
  const shelfTea = await openPour(page, tableId, tea);
  await expect(shelfTea).toContainText('100 g');

  const { didCommit, release } = await delayFiveGramReply(page, path, tea);
  const pad = await submitFiveGrams(page, tea);
  await didCommit;
  try {
    const other = await context.newPage();
    const otherShelf = await openPour(other, tableId, tea);
    await expect(otherShelf).toContainText('95 g');
    await checkLedger(other, owner, product, [-5], 95);
    const undo = await openUndo(other, tea);
    const [undoReply] = await Promise.all([
      other.waitForResponse(response => new URL(response.url()).pathname.startsWith(path + '/') && response.request().method() === 'DELETE'),
      undo.tap(),
    ]);
    expect(undoReply.status(), await undoReply.text()).toBe(200);
    expect(await undoReply.json()).toMatchObject({ sit: { teas: [] } });
    await expect(otherShelf).toContainText('100 g');
    await checkLedger(other, owner, product, [-5, 5], 100);
    await other.close();
  } finally {
    release();
  }

  await expect(pad).toHaveCount(0);
  await expect(shelfTea).toContainText('100 g');
  await expect(page.getByText('1 tea poured, 5 g', { exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Take back ' + tea, includeHidden: true })).toHaveCount(0);
});

test('a completed pour does not navigate back again after the host closes its keypad', async ({ page }) => {
  const { owner, tea, product, tableId } = await prepareTable(page);
  const path = '/api/me/tables/' + tableId + '/pour';
  const shelfTea = await openPour(page, tableId, tea);
  const { didCommit, release } = await delayFiveGramReply(page, path, tea);
  const pad = await submitFiveGrams(page, tea);
  await didCommit;
  try {
    await pad.getByRole('button', { name: 'Close', exact: true }).tap();
    await expect(pad).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Pour', exact: true })).toBeVisible();
  } finally {
    release();
  }
  await expect(shelfTea).toContainText('95 g');
  await expect(page.getByText('1 tea poured, 5 g', { exact: true })).toBeVisible();
  await checkLedger(page, owner, product, [-5], 95);
});

test('reload and retry keep one exact stock move for a pour and its take-back', async ({ page }) => {
  const { owner, tea, product, tableId } = await prepareTable(page);
  const path = '/api/me/tables/' + tableId + '/pour';
  const shelfTea = await openPour(page, tableId, tea);
  const sent: Record<string, { key: string; body: unknown }[]> = { POST: [], DELETE: [] };
  await page.route(new RegExp(path + '(?:/[^/?]+)?$'), async route => {
    const request = route.request();
    const attempts = sent[request.method()];
    if (!attempts) return route.continue();
    attempts.push({ key: request.headers()['idempotency-key'], body: request.postDataJSON() });
    if (attempts.length > 1) return route.continue();
    const response = await route.fetch();
    expect(response.ok(), await response.text()).toBe(true);
    return route.fulfill({
      status: 502, json: { error: 'Fixture committed pour reply lost' },
      headers: { 'Access-Control-Allow-Origin': REVIEW_SITE },
    });
  });
  const became = (method: string, status: number) => page.waitForResponse(response =>
    new URL(response.url()).pathname.startsWith(path) && response.request().method() === method && response.status() === status);

  const [interruptedPour] = await Promise.all([became('POST', 502), submitFiveGrams(page, tea)]);
  expect(interruptedPour.status()).toBe(502);
  const retry = page.getByRole('button', { name: 'Retry', exact: true });
  await expect(retry).toBeEnabled();
  await page.reload();
  await expect(retry).toBeEnabled({ timeout: 20_000 });
  await Promise.all([became('POST', 201), retry.tap()]);
  await expect(shelfTea).toContainText('95 g');
  await checkLedger(page, owner, product, [-5], 95);
  expect(sent.POST).toEqual([
    { key: expect.any(String), body: { product_id: product, grams: 5 } },
    sent.POST[0],
  ]);

  const undo = await openUndo(page, tea);
  await Promise.all([became('DELETE', 502), undo.tap()]);
  await expect(retry).toBeEnabled();
  await page.reload();
  await expect(retry).toBeEnabled({ timeout: 20_000 });
  await Promise.all([became('DELETE', 200), retry.tap()]);
  await expect(retry).toHaveCount(0);
  await expect(shelfTea).toContainText('100 g');
  await expect(page.getByText('1 tea poured, 5 g', { exact: true })).toHaveCount(0);
  await checkLedger(page, owner, product, [-5, 5], 100);
  expect(sent.DELETE).toEqual([
    { key: expect.any(String), body: { pour_id: expect.any(String) } },
    sent.DELETE[0],
  ]);
});

for (const update of ['foreground', 'late shelf reply', 'refused pour'] as const) {
  test('a revoked shop shelf leaves an open hosted Pour screen after ' + update, async ({ page }, info) => {
    const { owner, tea, product, tableId } = await prepareTable(page);
    const teaRow = await openPour(page, tableId, tea);
    await expect(teaRow).toContainText('100 g');
    const path = '/api/me/tables/' + tableId + '/pour';
    await teaRow.tap();
    const pad = page.getByRole('dialog', { name: tea });
    await pad.getByRole('button', { name: '5', exact: true }).tap();
    let lateRead: { release: () => void; returned: Promise<void> } | undefined;
    if (update === 'late shelf reply') {
      let fetched!: () => void;
      let release!: () => void;
      let returned!: () => void;
      const started = new Promise<void>(resolve => { fetched = resolve; });
      const wait = new Promise<void>(resolve => { release = resolve; });
      lateRead = { release, returned: new Promise<void>(resolve => { returned = resolve; }) };
      await page.route('**' + path, async route => {
        if (route.request().method() !== 'GET') return route.continue();
        const response = await route.fetch();
        expect((await response.json()).teas.some((item: { id: string }) => item.id === product)).toBe(true);
        fetched();
        await wait;
        await route.fulfill({ response });
        returned();
      }, { times: 1 });
      await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
      await started;
    }
    const revoked = await call(page, owner, '/api/admin/pour/pourers/fh-user-ana', { method: 'DELETE' });
    expect(revoked.status, JSON.stringify(revoked.body)).toBe(200);
    expect(revoked.body.pourers.find((person: { id: string }) => person.id === 'fh-user-ana')).toBeUndefined();

    if (update !== 'refused pour') {
      await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    } else {
      const reply = page.waitForResponse(response => new URL(response.url()).pathname === path && response.request().method() === 'POST');
      await pad.getByRole('button', { name: 'Enter', exact: true }).tap();
      const refused = await reply;
      expect(refused.status()).toBe(404);
      expect(await refused.json()).toMatchObject({ code: 'pour_tea' });
    }
    try {
      await expect.soft(pad).toHaveCount(0);
      await expect.soft(teaRow).toHaveCount(0);
    } finally {
      lateRead?.release();
      await lateRead?.returned;
    }
    const current = await call(page, owner, '/api/products/' + product);
    expect(current.status).toBe(200);
    expect(current.body.stock_grams).toBe(100);
    const host = await login(page, 'host');
    const result = await call(page, host, path);
    expect(result.status).toBe(200);
    expect(result.body.sit.teas).toEqual([]);
    expect(result.body.teas.some((item: { id: string }) => item.id === product)).toBe(false);
    if (await pad.count()) return;

    const chestName = 'Ana’s chest oolong, test';
    await page.getByRole('searchbox', { name: 'Find a tea' }).fill(chestName);
    const chestTea = page.getByRole('button', { name: new RegExp('^' + chestName) }).first();
    await expect(chestTea).toContainText('40 g');
    await submitFiveGrams(page, chestName);
    await expect(chestTea).toContainText('35 g');
    await (await openUndo(page, chestName)).tap();
    await expect(chestTea).toContainText('40 g');
    await expect(teaRow).toHaveCount(0);
    await page.screenshot({ path: info.outputPath('private-chest-after-revocation.png') });
  });
}
