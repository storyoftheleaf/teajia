/**
 * Launch 2, slices H10 and H5, on a phone, with mocked routes
 * (https://github.com/storyoftheleaf/teajia/blob/4eb502f99c40509176472e9fede440243d23e3ef/todo/plans/guests-and-tea-masters-launch-2-run.md, "Sol, H10" and hard
 * question 8): a session's page says who it is hosted by and who is pouring,
 * says in one line that photographs may be taken, lets a guest say "please
 * not me", and at a by-link door seats a guest by name and hands them their
 * own link at once.
 */
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';

test.use({ viewport: { width: 390, height: 844 } });

type Session = Record<string, unknown>;

function session(overrides: Session = {}): Session {
  return {
    id: 'ev-ana', slug: 'ana-table', title: 'Saturday at Ana’s table', status: 'active',
    event_date: new Date(Date.now() + 7 * 86400000).toISOString(), timezone: 'UTC',
    location_name: 'At home', area_hint: 'Near the market',
    total_capacity: 6, confirmed_count: 1, offered_count: 0, seats_remaining: 5, confirmed_names: [],
    requires_approval: 1, door: 'request', hosts: [], host: null, pouring: [],
    ...overrides,
  };
}

async function mock(page: Page, answer: Session) {
  const sent: Array<Record<string, unknown>> = [];
  await page.route('**/api/**', route => {
    const url = new URL(route.request().url());
    if (url.pathname === `/api/events/${answer.slug}/public`) return route.fulfill({ json: answer });
    if (url.pathname === `/api/events/${answer.slug}/availability`) {
      return route.fulfill({ json: { total_capacity: 6, confirmed_count: 1, offered_count: 0, seats_remaining: answer.seats_remaining, is_full: answer.seats_remaining === 0 } });
    }
    if (url.pathname === `/api/events/${answer.slug}/rsvp` && route.request().method() === 'POST') {
      const body = route.request().postDataJSON() as Record<string, unknown>;
      sent.push(body);
      const confirmed = answer.door === 'link';
      return route.fulfill({ status: 201, json: {
        magic_token: 'token-mei', status: confirmed ? 'confirmed' : answer.seats_remaining === 0 ? 'waitlist' : 'requested', redirect_url: '/m/token-mei',
        ...(confirmed ? { link: 'https://teajia.test/m/token-mei' } : {}),
      } });
    }
    return route.fulfill({ json: [] });
  });
  return sent;
}

async function noSideScroll(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
}

for (const tasting of [false, true]) {
  test('only a table the host marks as a tasting carries that label, tasting ' + tasting, async ({ page }) => {
    await mock(page, session({ private_host: true, is_tasting: tasting, event_format: 'private_tasting', host: { name: 'Ana', path: null } }));
    await page.goto('/event/ana-table');
    await expect(page.getByTestId('table-guest-card')).toBeVisible();
    await expect(page.getByTestId('session-host')).toContainText('Ana');
    await expect(page.getByText('Tasting', { exact: true })).toHaveCount(tasting ? 1 : 0);
    if (tasting) await expect(page.getByText('Tasting', { exact: true })).toBeVisible();
    await expect(page.getByText(/private tasting/i)).toHaveCount(0);
    await noSideScroll(page);
  });
}

test('joining a full table explains the wait and moves focus to the guest’s own pass', async ({ page }) => {
  await mock(page, session({ private_host: true, seats_remaining: 0, confirmed_count: 6 }));
  await page.goto('/event/ana-table');
  const ask = page.getByTestId('pass-ask');
  await ask.getByLabel('Your name').fill('Mei');
  await ask.getByLabel('WhatsApp number').fill('811222444');
  await ask.getByRole('button', { name: 'Join the waiting list', exact: true }).click();
  const pass = page.getByTestId('your-pass');
  await expect(pass.getByRole('heading', { name: 'On the waiting list' })).toBeFocused();
  await expect(pass).toContainText('If a seat opens, the host will answer you.');
  await expect(pass.getByRole('link', { name: 'Open your pass' })).toHaveAttribute('href', '/m/token-mei');
  await expect(pass).not.toContainText('Your seat is held');
  await noSideScroll(page);
});

test('names a host with a page as a link, and one person pouring without a page in plain words', async ({ page }) => {
  await mock(page, session({
    host: { name: 'Ana Lestari', path: '/people/ana-lestari' },
    pouring: [{ name: 'Bo', path: null }],
  }));
  await page.goto('/event/ana-table');
  const host = page.getByTestId('session-host');
  await expect(host).toHaveText('Ana Lestari');
  await expect(host.getByRole('link', { name: 'Ana Lestari' })).toHaveAttribute('href', '/people/ana-lestari');
  const pouring = page.getByTestId('session-pouring');
  await expect(pouring).toHaveText('Pouring: Bo');
  await expect(pouring.getByRole('link')).toHaveCount(0);
  await expect(page.getByText('master', { exact: false })).toHaveCount(0);
  await expect(page.getByText('curated', { exact: false })).toHaveCount(0);
  await noSideScroll(page);
});

test('names a host only, as plain words, with no pouring line', async ({ page }) => {
  await mock(page, session({ host: { name: 'Ana', path: null }, account_name: 'Ana' }));
  await page.goto('/event/ana-table');
  await expect(page.getByTestId('session-host')).toHaveText('Ana');
  await expect(page.getByTestId('session-host').getByRole('link')).toHaveCount(0);
  await expect(page.getByTestId('session-pouring')).toHaveCount(0);
  await noSideScroll(page);
});

test('Copy link offers the public invitation by hand if copying fails and clears it on retry', async ({ page }) => {
  await mock(page, session());
  await page.setViewportSize({ width: 320, height: 640 });
  await page.addInitScript(() => Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined }));
  await page.goto('/event/ana-table');
  const row = page.getByTestId('share-link-row').first();
  const copy = row.getByRole('button', { name: 'Copy link' });
  const field = row.getByLabel('Link to copy');
  const invitation = new URL('/event/ana-table', page.url()).href;
  await copy.click();
  await expect(row.getByRole('status')).toContainText('copy it manually');
  await expect(field).toHaveValue(invitation);
  await field.click();
  expect(await field.evaluate((input: HTMLInputElement) =>
    input.value.slice(input.selectionStart!, input.selectionEnd!))).toBe(invitation);
  await noSideScroll(page);
  await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value: { writeText: async (text: string) => { document.body.dataset.copied = text; } },
  }));
  await copy.click();
  await expect(row.getByRole('button', { name: 'Copied' })).toBeVisible();
  await expect(page.locator('body')).toHaveAttribute('data-copied', invitation);
  await expect(field).toHaveCount(0);
});

test('asks nothing about photographs and lets the guest send the invitation on', async ({ page }) => {
  const sent = await mock(page, session());
  await page.goto('/event/ana-table');
  // Photographs are said in person (Adrian, 2026-12-02): the page and the sheet are silent on them.
  await expect(page.getByText(/photographs/i)).toHaveCount(0);
  await expect(page.getByTestId('share-link-row').first()).toContainText('Send on WhatsApp');

  // The ask sits on the pass itself, under its tear line (Adrian, 2026-12-02).
  const sheet = page.getByTestId('pass-ask');
  await expect(sheet.getByText(/photographs/i)).toHaveCount(0);
  await sheet.getByLabel('Your name').fill('Mei');
  await sheet.getByLabel('WhatsApp number').fill('811222333');
  await noSideScroll(page);
  await sheet.getByRole('button', { name: 'Request my seat', exact: true }).click();
  await expect.poll(() => sent.length).toBe(1);
  // Once asked, a +1 is sent the invitation to claim their own seat.
  const bring = page.getByTestId('bring-someone');
  await bring.getByLabel('Bringing someone?').fill('Lin Wu');
  await expect(bring).toContainText('Seats are limited, so Lin claims their own seat here. Their seat is not held until they claim it.');
  await noSideScroll(page);
  // A new seat starts off the first-name list; the guest turns it on, on their pass.
  expect(sent[0].show_in_guest_list).toBeUndefined();
  // A by-request door asks for no browser key; contact tells guests apart there.
  expect(sent[0]).not.toHaveProperty('seat_key');
});

test('leaves photo_consent out when the guest does not tick the choice', async ({ page }) => {
  const sent = await mock(page, session());
  await page.goto('/event/ana-table');
  const sheet = page.getByTestId('pass-ask');
  await sheet.getByLabel('Your name').fill('Tao');
  await sheet.getByLabel('WhatsApp number').fill('811222444');
  await sheet.getByRole('button', { name: 'Request my seat', exact: true }).click();
  await expect.poll(() => sent.length).toBe(1);
  expect(sent[0]).not.toHaveProperty('photo_consent');
});

test('at a by-link door, a name is a seat, and the guest is handed their own link to keep', async ({ page }) => {
  const sent = await mock(page, session({ door: 'link', requires_approval: 0 }));
  await page.goto('/event/ana-table');
  const sheet = page.getByTestId('pass-ask');
  await expect(sheet.getByText('(optional)').first()).toBeVisible();
  await sheet.getByLabel('Your name').fill('Mei');
  await sheet.getByRole('button', { name: 'Reserve my seat', exact: true }).click();
  await expect.poll(() => sent.length).toBe(1);
  expect(sent[0]).not.toHaveProperty('phone_number');
  expect(sent[0]).not.toHaveProperty('email');
  expect(String(sent[0].seat_key)).toMatch(/^[A-Za-z0-9_-]{22,128}$/);
  await expect(page.getByTestId('my-seat')).toHaveText('Your seat is held');
  const done = page.getByTestId('seat-by-link-done');
  await expect(done.getByText('https://teajia.test/m/token-mei')).toBeVisible();
  await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', {
    configurable: true, value: { writeText: async () => { throw new Error('Copy refused'); } },
  }));
  await done.getByRole('button', { name: 'Copy my link' }).click();
  await expect(done.getByRole('status')).toContainText('private link');
  await expect(done.getByLabel('Private link to copy')).toHaveValue('https://teajia.test/m/token-mei');
  await expect(done.getByRole('button', { name: 'Copied' })).toHaveCount(0);
  const invite = page.getByTestId('your-pass').getByTestId('share-link-row');
  await invite.getByRole('button', { name: 'Copy link' }).click();
  await expect(invite.getByLabel('Link to copy')).toHaveValue(new URL('/event/ana-table', page.url()).href);
  await expect(invite).not.toContainText('token-mei');
  await noSideScroll(page);
});

test('at a full by-link table, says so and offers no waiting list', async ({ page }) => {
  await mock(page, session({ door: 'link', requires_approval: 0, seats_remaining: 0, confirmed_count: 6 }));
  await page.goto('/event/ana-table');
  await expect(page.getByTestId('table-full')).toHaveText('This table is full.');
  await expect(page.getByRole('button', { name: 'Join the waiting list' })).toHaveCount(0);
  await noSideScroll(page);
});

test('shows the sit’s teas before the guest asks for a seat', async ({ page }) => {
  await mock(page, session());
  await page.route('**/api/events/ana-table/tea-menu', route => route.fulfill({ json: [
    { id: 'm1', custom_name: 'Phoenix Mountain', product_type: 'Oolong', brew_order: 1 },
  ] }));
  await page.goto('/event/ana-table');
  await expect(page.getByTestId('pass-ask')).toBeVisible();
  await expect(page.getByTestId('pass-teas')).toContainText('Phoenix Mountain');
  await noSideScroll(page);
});

test('a guest picks their country for the WhatsApp number, from anywhere', async ({ page }) => {
  const sent = await mock(page, session());
  await page.goto('/event/ana-table');
  const ask = page.getByTestId('pass-ask');
  await ask.getByLabel('Your name').fill('Mei');
  await ask.getByLabel('Country', { exact: true }).selectOption('ID');
  await ask.getByLabel('WhatsApp number').fill('811222333');
  await ask.getByRole('button', { name: 'Request my seat', exact: true }).click();
  await expect.poll(() => sent.length).toBe(1);
  expect(sent[0].phone_number).toBe('+62811222333');
  await noSideScroll(page);
});
