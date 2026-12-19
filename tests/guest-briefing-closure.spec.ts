import { expect, stubBrowserServices, test } from './fixtures';

const token = 'fixture-briefing-closure';
const start = new Date('2026-12-08T02:00:00Z');

for (const phase of ['cancelled', 'started']) {
  for (const width of [320, 390]) {
    test('a briefing gives way when the table has ' + phase + ' at ' + width + ' px', async ({ page, context, baseURL }) => {
      test.skip(!baseURL || new URL(baseURL).hostname !== 'localhost', 'requires the loopback frontend');
      await stubBrowserServices(context);
      await page.setViewportSize({ width, height: width === 320 ? 640 : 844 });
      const path = '/api/rsvp/' + token;
      let tableChanged = false;
      let readChangedTable = false;
      let writes = 0;
      await context.route('**/*', route => {
        const url = new URL(route.request().url());
        if (url.origin !== new URL(baseURL!).origin) return route.abort();
        if (url.pathname === path && route.request().method() === 'PUT') {
          writes++;
          return route.fulfill({ json: { success: true } });
        }
        if (url.pathname === path) {
          if (tableChanged) readChangedTable = true;
          const cancelled = tableChanged && phase === 'cancelled';
          const begun = tableChanged && phase === 'started';
          return route.fulfill({ json: {
            event: {
              id: 'fixture-briefing-event', slug: 'fixture-briefing-event', title: 'Fixture studio table',
              event_date: new Date(start.getTime() + (begun ? -60_000 : 3_600_000)).toISOString(),
              event_end_date: new Date(start.getTime() + 5_400_000).toISOString(),
              status: cancelled ? 'closed' : 'active',
              lifecycle_status: cancelled ? 'cancelled' : 'published',
              address_text: cancelled ? null : 'Private fixture studio address',
              timezone: 'UTC', total_capacity: 3, briefing_cards: [{ text: 'Fixture first step', order: 0 }],
            },
            attendee: {
              id: 'fixture-briefing-guest', event_id: 'fixture-briefing-event', full_name: 'Fixture seated guest',
              status: 'confirmed', magic_token: token, first_visit_briefed: 0,
            },
            tea_menu: [],
          } });
        }
        if (url.pathname.startsWith('/api/')) return route.fulfill({ status: 404, json: { error: 'Fixture only' } });
        return route.continue();
      });

      await page.clock.install({ time: start });
      await page.goto('/m/' + token, { waitUntil: 'domcontentloaded' });
      const briefing = page.getByRole('dialog', { name: 'Event briefing' });
      await expect(briefing).toBeVisible();
      tableChanged = true;
      await page.clock.fastForward(16_000);
      await expect.poll(() => readChangedTable).toBe(true);
      await expect(briefing).toHaveCount(0);
      await expect(page.getByRole('button', { name: 'Add +1', exact: true })).toHaveCount(0);
      if (phase === 'cancelled') {
        await expect(page.getByRole('heading', { name: 'This table is cancelled' })).toBeVisible();
        await expect(page.getByText('Private fixture studio address')).toHaveCount(0);
      }
      expect(writes).toBe(0);
    });
  }
}
