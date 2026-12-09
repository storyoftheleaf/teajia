import { expect, test } from '../fixtures';
import { BALI, REVIEW_API, REVIEW_SITE, call, login, signIn } from './helpers';

test.use({ launchOptions: { args: ['--mute-audio'] }, serviceWorkers: 'block' });

for (const [who, allowedTea, hiddenTea, canSeeRevenue, canSeeEvent] of [
  ['contactgather', 'Fixture event-only white', 'Fixture purchase-only oolong', false, true],
  ['contactsell', 'Fixture purchase-only oolong', 'Fixture event-only white', true, false],
] as const) {
  test('People opens only the matching history for ' + who, async ({ page, context }, info) => {
    expect(new URL(REVIEW_SITE).hostname).toBe('localhost');
    expect(new URL(REVIEW_API).hostname).toBe('127.0.0.1');
    await context.route('**/*', route => [REVIEW_SITE, REVIEW_API].includes(new URL(route.request().url()).origin)
      ? route.continue() : route.abort());
    const staff = await signIn(page, who, { account: BALI });
    const id = 'rv-people-history';
    const teaHistory = page.waitForResponse(response => new URL(response.url()).pathname === `/api/customers/${id}/teas`, { timeout: 35_000 });
    await page.goto(`/admin/people/${id}`, { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: 'Fixture mixed contact', exact: true }).first()).toBeVisible({ timeout: 25_000 });
    expect((await teaHistory).ok()).toBe(true);
    await expect(page.getByText(allowedTea, { exact: true }).first()).toBeVisible();
    await expect.soft(page.getByText(hiddenTea, { exact: true })).toHaveCount(0);
    await expect.soft(page.getByText('Fixture owner memory')).toHaveCount(0);

    const listing = await call(page, staff, '/api/customers');
    expect.soft(listing.body.find((c: { id: string }) => c.id === id)).toMatchObject({
      order_count: canSeeRevenue ? 1 : 0, total_spent_usd: canSeeRevenue ? 30.25 : 0, event_count: canSeeEvent ? 1 : 0,
    });
    const history = await call(page, staff, `/api/admin/customers/${id}/journey`);
    expect.soft(history.body).toMatchObject({ favorites: [allowedTea], sessionsAttended: canSeeEvent ? 1 : 0,
      impressions: canSeeEvent ? [expect.objectContaining({ text: 'Fixture event impression' })] : [] });
    expect.soft((await call(page, staff, `/api/customers/${id}/private-notes`)).status).toBe(403);
    await page.screenshot({ path: info.outputPath('people-history.png'), fullPage: true });
  });
}

test('an open People profile drops purchase history when the same clerk loses Sell', async ({ page, context }, info) => {
  const width = info.project.use.viewport?.width;
  test.skip(width !== 320 && width !== 390, 'The revocation fixture has one clerk per phone width.');
  expect(new URL(REVIEW_SITE).hostname).toBe('localhost');
  expect(new URL(REVIEW_API).hostname).toBe('127.0.0.1');
  await context.route('**/*', route => [REVIEW_SITE, REVIEW_API].includes(new URL(route.request().url()).origin)
    ? route.continue() : route.abort());
  const staff = await signIn(page, `contactdual${width}`, { account: BALI });
  await page.goto('/admin/people/rv-people-history', { waitUntil: 'domcontentloaded' });
  const purchase = page.getByText('Fixture purchase-only oolong', { exact: true }).filter({ visible: true }).first();
  await expect(purchase).toBeVisible({ timeout: 25_000 });
  const owner = await login(page, 'owner');
  const switched = await call(page, owner, '/api/accounts/switch', { method: 'POST', data: { account_id: BALI } });
  expect(switched.status).toBe(200);
  const ownerScope = { token: switched.body.token as string, account: BALI };
  const bundlePath = `/api/accounts/${BALI}/members/rv-contactdual${width}/bundles`;
  const revoked = await call(page, ownerScope, bundlePath, { method: 'PUT', data: { bundles: ['gather'] } });
  expect(revoked.status).toBe(200);
  const anotherTab = await context.newPage();
  try {
    const accepted = anotherTab.waitForResponse(response => new URL(response.url()).pathname === '/api/auth/refresh' && response.ok(), { timeout: 35_000 });
    await anotherTab.goto('/admin/activity?tab=orders', { waitUntil: 'domcontentloaded' });
    await accepted;
    // The original profile stays on its own route and hears the accepted token from the other tab.
    await expect.poll(() => page.evaluate(() => localStorage.getItem('teajia_token'))).not.toBe(staff.token);
    await expect(page).toHaveURL(/\/admin\/people\/rv-people-history$/);
    await expect(page.getByText('Fixture event-only white', { exact: true }).first()).toBeVisible();
    await expect(purchase).toHaveCount(0);
  } finally {
    await anotherTab.close();
    const restored = await call(page, ownerScope, bundlePath, { method: 'PUT', data: { bundles: ['sell', 'gather'] } });
    expect(restored.status).toBe(200);
  }
});
