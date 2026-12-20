import { expect, test } from './fixtures';

test.use({ timezoneId: 'Asia/Macau' });

for (const storage of ['ISO', 'legacy UTC'] as const) {
  for (const width of [320, 390]) {
    test(`an open guest page clears its ${storage} seat offer at ${width}px before the next server poll`, async ({ page, context, baseURL }) => {
      const origin = new URL(baseURL!).origin;
      await context.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
      await page.setViewportSize({ width, height: 670 });
      const now = new Date('2026-12-08T01:00:00Z');
      const deadline = new Date(now.getTime() + 14_000);
      const iso = deadline.toISOString();
      const storedDeadline = storage === 'ISO' ? iso : iso.slice(0, 19).replace('T', ' ');
      await page.clock.install({ time: now });
      let reads = 0;
      let claims = 0;
      await page.route('**/api/**', async route => {
        const path = new URL(route.request().url()).pathname;
        if (path === '/api/rsvp/fixture-waitlist/claim') claims++;
        if (path !== '/api/rsvp/fixture-waitlist') return route.fulfill({ json: [] });
        reads++;
        return route.fulfill({ json: {
          event: {
            id: 'fixture-waitlist-event', title: 'Synthetic waiting list', slug: 'fixture-waitlist-event',
            event_date: '2026-12-08T02:00:00Z', event_end_date: '2026-12-08T03:00:00Z', timezone: 'Asia/Macau',
            lifecycle_status: 'published', status: 'active', total_capacity: 1,
          },
          attendee: { id: 'fixture-waitlist-guest', event_id: 'fixture-waitlist-event', full_name: 'Fixture guest',
            status: 'waitlist', waitlist_position: 1, claim_expires_at: storedDeadline },
          tea_menu: [],
        } });
      });

      const initialSeat = page.waitForResponse(response => new URL(response.url()).pathname === '/api/rsvp/fixture-waitlist');
      await page.goto('/m/fixture-waitlist');
      expect((await initialSeat).ok()).toBe(true);
      const claim = page.getByRole('button', { name: 'Claim my seat', exact: true });
      await expect(claim).toBeEnabled();
      expect(reads).toBe(1);
      await page.clock.pauseAt(new Date(now.getTime() + 9_000));
      const remaining = deadline.getTime() - await page.evaluate(() => Date.now());
      await page.clock.runFor(remaining - 1);
      await expect(claim).toBeEnabled();
      await page.clock.runFor(1);
      await expect(claim).toHaveCount(0);
      await expect(page.getByRole('heading', { name: "You're on the list.", exact: true })).toBeVisible();
      expect(reads).toBe(1);
      expect(claims).toBe(0);
    });
  }
}
