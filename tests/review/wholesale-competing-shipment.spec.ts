import { expect, stubBrowserServices, test } from '../fixtures';
import { BALI, REVIEW_API, REVIEW_SITE, call, login } from './helpers';

const AUSTRALIA = 'acc_teajia_australia';
for (const winner of ['ship', 'cancel']) {
  test('the stale wholesale action reconciles to the ' + winner + ' that was recorded first', async ({ page, context }, testInfo) => {
    test.skip(!testInfo.project.name.startsWith('phone-'), 'exercise the wholesale timeline on a phone');
    expect(new URL(REVIEW_SITE).hostname).toBe('localhost');
    expect(new URL(REVIEW_API).hostname).toBe('127.0.0.1');
    await context.route('**/*', route => [REVIEW_SITE, REVIEW_API].includes(new URL(route.request().url()).origin)
      ? route.continue() : route.abort());
    await stubBrowserServices(context);
    const width = testInfo.project.name.replace('phone-', '');
    const orderId = 'rv-wholesale-' + winner + '-wins-' + width;
    const orderPath = '/api/wholesale/orders/' + orderId;
    const path = orderPath + '/transition';
    const buyer = { ...(await login(page, 'buyerops')), account: AUSTRALIA };
    const owner = await login(page, 'owner');
    const scoped = await call(page, owner, '/api/accounts/switch', { method: 'POST', data: { account_id: BALI } });
    expect(scoped.status).toBe(200);
    const supplier = { token: scoped.body.token as string, account: BALI };
    const viewer = winner === 'ship' ? buyer : supplier;
    await context.addInitScript(({ token, account }) => {
      localStorage.setItem('teajia_token', token);
      localStorage.setItem('teajia_active_account', account);
    }, viewer);
    await page.goto('/admin/network/wholesale/' + orderId + '/timeline');
    const confirmed = page.getByRole('heading', { name: /^WHOLESALE ORDER.*CONFIRMED$/i });
    await expect(confirmed).toBeVisible();
    if (winner === 'ship') {
      await page.getByRole('button', { name: 'Cancel order', exact: true }).click();
      await page.getByRole('textbox', { name: /Reason/ }).fill('Fixture older cancellation');
    } else {
      await page.getByLabel('Carrier', { exact: true }).fill('Fixture older carrier');
      await page.getByLabel('Tracking #', { exact: true }).fill('FIXTURE-OLD-999');
      await page.getByRole('button', { name: 'Mark as shipped', exact: true }).click();
    }
    const lateButton = page.getByRole('button', { name: winner === 'ship' ? 'Confirm cancel' : 'Confirm', exact: true });
    await expect(lateButton).toBeEnabled();

    const moved = await call(page, winner === 'ship' ? supplier : buyer, path, {
      method: 'POST', data: winner === 'ship'
        ? { to: 'shipped', tracking_number: 'FIXTURE-NEW-222', carrier: 'Fixture winning carrier' }
        : { to: 'cancelled', cancel_reason: 'Fixture receiving shop changed plans' },
    });
    expect(moved.status, JSON.stringify(moved.body)).toBe(200);
    const [stale] = await Promise.all([
      page.waitForResponse(response => new URL(response.url()).pathname === path && response.request().method() === 'POST'),
      lateButton.click(),
    ]);
    expect(stale.status()).toBe(400);
    const finalState = winner === 'ship' ? 'shipped' : 'cancelled';
    const heading = page.getByRole('heading', { name: new RegExp('^WHOLESALE ORDER.*' + finalState + '$', 'i') });
    await expect(heading).toBeVisible();
    await expect(lateButton).toHaveCount(0);
    const [buyerView, supplierView] = await Promise.all([call(page, buyer, orderPath), call(page, supplier, orderPath)]);
    for (const result of [buyerView, supplierView]) {
      expect(result.body.order).toMatchObject({
        status: finalState, invoice_id_buyer: null, invoice_id_supplier: null,
        tracking_number: winner === 'ship' ? 'FIXTURE-NEW-222' : null,
        cancel_reason: winner === 'cancel' ? 'Fixture receiving shop changed plans' : null,
      });
    }
  });
}
