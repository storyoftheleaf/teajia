import { expect, stubBrowserServices, test } from '../fixtures';
import { BALI, REVIEW_API, REVIEW_SITE, call, login } from './helpers';

for (const scenario of ['cancelled', 'begun']) {
  test('a delayed Add +1 cannot change a table that has ' + scenario, async ({ page, context }, testInfo) => {
    test.skip(!testInfo.project.name.startsWith('phone-'), 'exercise a stale reservation on a phone');
    expect(new URL(REVIEW_SITE).hostname).toBe('localhost');
    expect(new URL(REVIEW_API).hostname).toBe('127.0.0.1');
    await context.route('**/*', route => [REVIEW_SITE, REVIEW_API].includes(new URL(route.request().url()).origin)
      ? route.continue() : route.abort());
    await stubBrowserServices(context);
    const width = testInfo.project.name.replace('phone-', '');
    const table = 'rv-capacity-' + scenario + '-' + width;
    const token = table + '-1';
    const peer = table + '-2';
    const path = '/api/rsvp/' + token;
    const owner = { ...(await login(page, 'owner')), account: BALI };
    const peerBefore = await call(page, null, '/api/rsvp/' + peer);
    expect(peerBefore.status).toBe(200);
    expect(peerBefore.body.attendee).toMatchObject({ status: 'confirmed', plus_one: 0 });
    await page.goto('/m/' + token);

    let release!: () => void;
    const held = new Promise<void>(resolve => { release = resolve; });
    let waiting = false;
    await page.route('**' + path, async route => {
      if (route.request().method() !== 'PUT') return route.continue();
      waiting = true;
      await held;
      await route.continue();
    });
    const plus = page.getByRole('button', { name: 'Add +1', exact: true });
    const reply = page.waitForResponse(response => new URL(response.url()).pathname === path && response.request().method() === 'PUT');
    try {
      await plus.click();
      await expect.poll(() => waiting).toBe(true);
      const changed = await call(page, owner, '/api/admin/events/' + table, {
        method: 'PUT',
        data: scenario === 'cancelled' ? { lifecycle_status: 'cancelled' }
          : { event_date: new Date(Date.now() - 10 * 60_000).toISOString() },
      });
      expect(changed.status, JSON.stringify(changed.body)).toBe(200);
    } finally {
      release();
    }
    const response = await reply;
    expect.soft(response.status()).toBe(409);
    const saved = await call(page, null, path);
    expect.soft(saved.body.attendee).toMatchObject({ status: 'confirmed', plus_one: 0 });
    if (scenario === 'cancelled') {
      await expect(page.getByRole('heading', { name: 'This table is cancelled' })).toBeVisible();
    }
    await expect(plus).toHaveCount(0);
    await expect(page.getByRole('button', { name: '1 guest added', exact: true })).toHaveCount(0);
    const peerAfter = await call(page, null, '/api/rsvp/' + peer);
    expect(peerAfter.body.attendee).toMatchObject({ status: 'confirmed', plus_one: 0 });
  });
}
