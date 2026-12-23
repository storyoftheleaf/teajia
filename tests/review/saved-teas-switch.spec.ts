import { expect, stubBrowserServices, test, type BrowserContext } from '../fixtures';
import { openYourTable } from '../helpers/navigation';
import { BALI, call, REVIEW_API, REVIEW_SITE, signIn, SITE_SET, WORKER_SET } from './helpers';
import { openSwitches } from './switch-sets';

const invoice = '/people/rv-invoice-seller/pay?account=bali&t=' + 'b'.repeat(32);
const favorites = '/api/user/favorites';
const red = 'ft-tea-red';

async function useLocalRig(context: BrowserContext) {
  expect(new URL(REVIEW_SITE).hostname).toBe('localhost');
  expect(new URL(REVIEW_API).hostname).toBe('127.0.0.1');
  await context.route('**/*', route => [REVIEW_SITE, REVIEW_API].includes(new URL(route.request().url()).origin)
    ? route.continue() : route.abort());
  await stubBrowserServices(context);
}

test('table switching hydrates the destination and ignores a late saved-tea reply from the old table', async ({ page, context }) => {
  await useLocalRig(context);
  const buyer = await signIn(page, 'guestbuyer');
  const australia = 'acc_teajia_australia';
  const destination = buyer.account === australia ? 'rv-guest-table' : australia;
  const targetName = destination === australia ? 'Sandbox Australia' : 'Fixture guest table';
  expect((await call(page, buyer, favorites, { method: 'PUT', data: { favorites: [red] } })).status).toBe(200);
  expect((await call(page, buyer, favorites, { method: 'PUT', account: destination, data: { favorites: ['fixture-other-table-tea'] } })).status).toBe(200);

  let release!: () => void;
  const held = new Promise<void>(resolve => { release = resolve; });
  let captured = false;
  const requests: { account: string; method: string }[] = [];
  await page.route('**' + favorites, async route => {
    const request = route.request();
    const account = request.headers()['x-teajia-account'];
    const method = request.method();
    requests.push({ account, method });
    if (account === buyer.account && method === 'GET' && !captured) {
      const response = await route.fetch();
      captured = true;
      await held;
      await route.fulfill({ response }).catch(() => {});
      return;
    }
    await route.continue();
  });

  try {
    await page.goto(invoice);
    await expect.poll(() => captured).toBe(true);
    await openYourTable(page);
    await page.getByRole('button', { name: /Switch table\. Current table:/ }).click();
    const switchResponse = page.waitForResponse(response => new URL(response.url()).pathname === '/api/accounts/switch');
    await page.getByRole('option', { name: new RegExp(targetName) }).click();
    expect((await switchResponse).ok()).toBe(true);
    await expect.poll(() => requests.some(req => req.account === destination && req.method === 'GET'), { timeout: 3500 }).toBe(true);
  } finally {
    release();
  }
  await page.getByRole('button', { name: 'Back', exact: true }).first().click();
  await expect(page.getByRole('button', { name: 'Keep Mountain red, test', exact: true })).toBeVisible();
  expect(requests.filter(req => req.method !== 'GET')).toEqual([]);
  expect((await call(page, buyer, favorites, { account: destination })).body.favorites).toEqual(['fixture-other-table-tea']);
});

test('different tabs keep different teas, and retrying a committed save across a reload leaves one favorite', async ({ page, context }) => {
  await useLocalRig(context);
  const buyer = await signIn(page, 'guestbuyer');
  expect((await call(page, buyer, favorites, { method: 'PUT', data: { favorites: [] } })).status).toBe(200);

  await page.addInitScript(() => {
    localStorage.setItem('teajia-offline-sync-queue', JSON.stringify([
      { type: 'favorites', payload: ['unscoped-legacy-tea'], id: 'favorites-1', timestamp: 1, retries: 0 },
    ]));
  });
  const shop = await context.newPage();
  const readInvoice = page.waitForResponse(response => new URL(response.url()).pathname === favorites);
  const readShop = shop.waitForResponse(response => new URL(response.url()).pathname === favorites);
  await Promise.all([page.goto(invoice), shop.goto('/shop/product/ft-old-tree-white?store=bali')]);
  expect((await readInvoice).ok()).toBe(true);
  expect((await readShop).ok()).toBe(true);

  let firstSaveCommitted = false;
  let reloading = false;
  let retriedAfterReload = false;
  await page.route('**' + favorites + '/' + red, async route => {
    if (reloading) {
      retriedAfterReload = true;
      return route.continue();
    }
    if (!firstSaveCommitted) {
      const response = await route.fetch();
      firstSaveCommitted = response.ok();
    }
    await route.abort('failed');
  });
  await page.getByRole('button', { name: 'Keep Mountain red, test', exact: true }).click();
  await expect.poll(() => firstSaveCommitted).toBe(true);
  const reload = page.reload();
  reloading = true;
  await reload;
  await expect(page.getByRole('button', { name: 'Stop keeping Mountain red, test', exact: true })).toBeVisible();
  await expect.poll(() => retriedAfterReload).toBe(true);

  const addWhite = shop.getByRole('button', { name: 'Keep', exact: true }).first();
  await addWhite.click();
  await expect.poll(async () => (await call(page, buyer, favorites)).body.favorites.slice().sort())
    .toEqual(['ft-tea-red', 'ft-tea-white']);
});

test('Favourites removes the exact shop tea even when another table is selected', async ({ page, context }) => {
  test.skip(![SITE_SET, WORKER_SET].every(set => openSwitches(set).includes('FAVOURITES_OPEN')), 'requires Favourites open');
  await useLocalRig(context);
  const buyer = await signIn(page, 'guestbuyer');
  expect(buyer.account).not.toBe(BALI);
  expect((await call(page, buyer, favorites, { method: 'PUT', account: BALI, data: { favorites: ['ft-tea-white'] } })).status).toBe(200);
  await page.goto('/account/favourites');
  const remove = page.getByRole('button', { name: 'Take Old tree white, test off', exact: true });
  await expect(remove).toBeVisible();
  await remove.click();
  await expect(remove).toHaveCount(0);
  await page.reload();
  await expect(page.getByTestId('favourites-page')).toBeVisible();
  await expect(page.getByText('Opening your favourites.')).toHaveCount(0);
  await expect(remove).toHaveCount(0);
  expect((await call(page, buyer, favorites, { account: BALI })).body.favorites).toEqual([]);
});

test('an old save from another tab cannot return a removed Favourites entry after reload', async ({ page, context }) => {
  test.skip(![SITE_SET, WORKER_SET].every(set => openSwitches(set).includes('FAVOURITES_OPEN')), 'requires Favourites open');
  await useLocalRig(context);
  const owner = await signIn(page, 'sandbox');
  expect(owner.account).toBe(BALI);
  const white = 'ft-tea-white';
  expect((await call(page, owner, favorites, { method: 'PUT', data: { favorites: [] } })).status).toBe(200);

  const shop = await context.newPage();
  let committed = false;
  let retryAfterReload = false;
  let retryValue: boolean | undefined;
  await shop.route('**' + favorites + '/' + white, async route => {
    if (retryAfterReload) {
      retryValue = route.request().postDataJSON().saved;
      return route.continue();
    }
    if (!committed) committed = (await route.fetch()).ok();
    await route.abort('failed');
  });
  await shop.goto('/shop/product/ft-old-tree-white?store=bali');
  await shop.getByRole('button', { name: 'Keep', exact: true }).first().click();
  await expect.poll(() => committed).toBe(true);

  await page.goto('/account/favourites');
  const remove = page.getByRole('button', { name: 'Take Old tree white, test off', exact: true });
  await expect(remove).toBeVisible();
  await remove.click();
  await expect(remove).toHaveCount(0);
  expect((await call(page, owner, favorites)).body.favorites).toEqual([]);

  const reloaded = shop.reload();
  retryAfterReload = true;
  await reloaded;
  await expect.poll(() => retryValue).toBe(false);
  await expect(shop.getByRole('button', { name: 'Keep', exact: true }).first()).toBeVisible();
  expect((await call(page, owner, favorites)).body.favorites).toEqual([]);
});

test('Your Table shows a newly kept public tea from another shop on the next visit', async ({ page, context }) => {
  test.skip(![SITE_SET, WORKER_SET].every(set => openSwitches(set).includes('FAVOURITES_OPEN')), 'requires Favourites open');
  await useLocalRig(context);
  const buyer = await signIn(page, 'guestbuyer');
  expect(buyer.account).not.toBe(BALI);
  const white = 'ft-tea-white';
  const list = '/api/me/favourites';
  expect((await call(page, buyer, list + '/shop-teas/' + white, { method: 'DELETE' })).status).toBe(200);

  await page.goto('/shop/product/ft-old-tree-white?store=bali');
  const keep = page.getByRole('button', { name: 'Keep', exact: true }).first();
  await expect(keep).toBeVisible();
  const initial = page.waitForResponse(response => new URL(response.url()).pathname === list);
  await openYourTable(page);
  expect((await (await initial).json()).shop_teas).not.toContainEqual(expect.objectContaining({ id: white }));
  await page.getByRole('button', { name: 'Back', exact: true }).first().click();

  const save = page.waitForResponse(response =>
    new URL(response.url()).pathname === favorites + '/' + white && response.request().method() === 'PUT');
  await keep.click();
  expect((await save).ok()).toBe(true);
  expect((await call(page, buyer, favorites)).body.favorites).toContain(white);
  expect((await call(page, buyer, favorites, { account: BALI })).body.favorites).not.toContain(white);

  await openYourTable(page);
  const section = page.getByRole('region', { name: 'Teas you kept' });
  await expect(section.getByRole('link', { name: /Old tree white, test/ })).toHaveAttribute('href', '/shop/product/ft-old-tree-white?store=bali');
  await section.getByRole('link', { name: 'Teas you kept' }).click();
  const remove = page.getByRole('button', { name: 'Take Old tree white, test off', exact: true });
  await remove.click();
  await expect(remove).toHaveCount(0);
  expect((await call(page, buyer, favorites)).body.favorites).not.toContain(white);
});
