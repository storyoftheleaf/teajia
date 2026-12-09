import { expect, stubBrowserServices, test } from '../fixtures';
import { openYourTable } from '../helpers/navigation';
import { BALI, REVIEW_API, REVIEW_SITE, call, login } from './helpers';

const AUSTRALIA = 'acc_teajia_australia';
const YUAN_BUYER = 'rv-quote-buyer';
test.use({ launchOptions: { args: ['--mute-audio'] } });

for (const view of ['timeline', 'order'] as const) for (const late of [false, true]) {
  test('switching to an unrelated shop clears ' + (late ? 'a late reply' : 'an open order') + ' from the ' + view, async ({ page, context }, testInfo) => {
    test.skip(!testInfo.project.name.startsWith('phone-'), 'exercise shop switching on a phone');
    expect(new URL(REVIEW_SITE).hostname).toBe('localhost');
    expect(new URL(REVIEW_API).hostname).toBe('127.0.0.1');
    await context.route('**/*', route => [REVIEW_SITE, REVIEW_API].includes(new URL(route.request().url()).origin)
      ? route.continue() : route.abort());
    await stubBrowserServices(context);
    const buyer = { ...await login(page, 'buyerquote'), account: YUAN_BUYER };
    const owner = await login(page, 'owner');
    const switched = await call(page, owner, '/api/accounts/switch', { method: 'POST', data: { account_id: BALI } });
    expect(switched.status).toBe(200);
    await context.addInitScript(token => {
      if (!localStorage.getItem('teajia_token')) localStorage.setItem('teajia_token', token);
    }, switched.body.token as string);

    const privateAddress = 'Fixture private dispatch ' + crypto.randomUUID().slice(0, 8);
    const created = await call(page, buyer, '/api/wholesale/orders', {
      method: 'POST', data: {
        supplier_account_id: BALI, currency: 'USD', shipping_address: privateAddress,
        items: [{ supplier_listing_id: 'rv-wholesale-listing', grams: 5, unit_price_amount: 0.25, unit_price_currency: 'USD' }],
      },
    });
    expect(created.status, JSON.stringify(created.body)).toBe(201);
    const orderId = created.body.order_id as string;
    const path = '/api/wholesale/orders/' + orderId;
    expect((await call(page, buyer, path + '/transition', { method: 'POST', data: { to: 'submitted' } })).status).toBe(200);

    const switchTab = await context.newPage();
    await switchTab.goto('/shop', { waitUntil: 'domcontentloaded' });
    await openYourTable(switchTab);
    let held!: () => void;
    const wasRead = new Promise<void>(resolve => { held = resolve; });
    let release!: () => void;
    const gate = new Promise<void>(resolve => { release = resolve; });
    let caught = false;
    if (late) {
      await page.route('**' + path, async route => {
        if (caught || route.request().method() !== 'GET') return route.continue();
        caught = true;
        const response = await route.fetch();
        expect(response.status()).toBe(200);
        expect(await response.json()).toMatchObject({ order: { shipping_address: privateAddress } });
        held();
        await gate;
        await route.fulfill({ response }).catch(() => undefined);
      });
    }

    try {
      const address = '/admin/network/wholesale/' + orderId + (view === 'timeline' ? '/timeline' : '');
      await page.goto(address, { waitUntil: 'domcontentloaded' });
      if (late) await wasRead;
      else await expect(page.getByText(privateAddress, { exact: true })).toBeVisible();
      async function switchTo(shop: string, account: string) {
        await switchTab.getByRole('button', { name: /Switch table\. Current table:/ }).click();
        const [result] = await Promise.all([
          switchTab.waitForResponse(res => new URL(res.url()).pathname === '/api/accounts/switch'),
          switchTab.getByRole('option', { name: shop, exact: true }).click(),
        ]);
        expect(result.status()).toBe(200);
        const newShop = await result.json();
        expect(newShop.active_account_id).toBe(account);
        await expect.poll(() => page.evaluate(() => {
          const token = localStorage.getItem('teajia_token');
          if (!token) return '';
          const payload = token.split('.')[1].replaceAll('-', '+').replaceAll('_', '/');
          return JSON.parse(atob(payload)).active_account_id;
        })).toBe(account);
        return newShop;
      }

      const newShop = await switchTo('Sandbox Australia', AUSTRALIA);
      const refused = await call(page, { token: newShop.token, account: AUSTRALIA }, path);
      expect(refused.status).toBe(403);
      release();
      const inaccessible = view === 'timeline' ? /This order doesn't exist or you don't have access/ : /Order not found or not yours/;
      await expect(page.getByText(inaccessible)).toBeVisible();
      await expect(page.getByText(privateAddress, { exact: true })).toHaveCount(0);
      await expect(page.getByRole('button', { name: 'Confirm this order' })).toHaveCount(0);
      await switchTo('Sandbox Bali', BALI);
      await expect(page.getByText(privateAddress, { exact: true })).toBeVisible();
    } finally {
      release();
      await switchTab.close();
    }
  });
}
