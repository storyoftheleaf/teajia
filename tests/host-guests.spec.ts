/**
 * Launch 2, slice H4: the host's page for one table, at phone size, with
 * mocked routes (https://github.com/storyoftheleaf/teajia/blob/4eb502f99c40509176472e9fede440243d23e3ef/todo/plans/guests-and-tea-masters-launch-2-run.md, "Sol, H4").
 *
 * Hosting is open by default. Skip only when the test site explicitly closes it.
 */
import { openLine } from './hostTableLines';
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';

test.skip(process.env.VITE_FEW_HOSTS_OPEN === 'false', 'The test site has hosting turned off.');
test.use({ viewport: { width: 390, height: 844 } });

const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
const token = [encode({ alg: 'HS256', typ: 'JWT' }), encode({
  sub: 'ana', email: 'ana@example.test', name: 'Ana Host', role: 'user', memberships: [],
  active_account_id: null, exp: Math.floor(Date.now() / 1000) + 3600,
}), 'signature'].join('.');

type Guest = {
  id: string; full_name: string; status: string; plus_one: number; attended: number | null; created_at: string;
  note: string | null; phone: string | null; no_photographs: boolean;
};

function tableState() {
  return {
    table: {
      id: 't-ana', slug: 'ana-next', title: 'Ana’s next table', event_date: new Date(Date.now() + 7 * 86400000).toISOString(),
      timezone: 'Asia/Makassar', door: 'request', seats: 4, seats_taken: 1, lifecycle_status: 'published',
      requires_approval: 1, public_visibility: 'unlisted', link: 'https://teajia.test/event/ana-next',
    },
    guests: [
      { id: 'g-mei', full_name: 'Mei Asks', status: 'requested', plus_one: 0, attended: null, created_at: '2026-11-26',
        note: 'First time at a tea table.', phone: '+62 812 0000 0001', no_photographs: true },
      { id: 'g-tao', full_name: 'Tao Asks', status: 'requested', plus_one: 0, attended: null, created_at: '2026-11-26',
        note: null, phone: null, no_photographs: false },
      { id: 'g-rui', full_name: 'Rui Comes', status: 'confirmed', plus_one: 0, attended: null, created_at: '2026-11-25',
        note: null, phone: null, no_photographs: false },
    ] as Guest[],
    teas: [{ id: 'm1', name: 'Spring green from a friend', product_id: null, brew_order: 1 }],
    doors: ['request', 'link'],
  };
}

async function openTable(page: Page, state: ReturnType<typeof tableState>, calls: string[]) {
  await page.addInitScript(jwt => localStorage.setItem('teajia_token', jwt), token);
  await page.route('**/api/**', async route => {
    const request = route.request();
    const { pathname } = new URL(request.url());
    if (pathname === '/api/me/tables/t-ana' && request.method() === 'GET') return route.fulfill({ json: state });
    const answer = pathname.match(/^\/api\/me\/tables\/t-ana\/guests\/([^/]+)\/(yes|no)$/);
    if (answer && request.method() === 'PUT') {
      calls.push(`${answer[2]} ${answer[1]}`);
      const guest = state.guests.find(row => row.id === answer[1])!;
      guest.status = answer[2] === 'yes' ? 'confirmed' : 'denied';
      if (answer[2] === 'yes') state.table.seats_taken += 1;
      return route.fulfill({ json: { ok: true, status: guest.status } });
    }
    if (pathname === '/api/me/tables/t-ana' && request.method() === 'PUT') {
      const body = request.postDataJSON();
      calls.push(`change ${JSON.stringify(body)}`);
      if (body.seats !== undefined) state.table.seats = body.seats;
      return route.fulfill({ json: { ok: true } });
    }
    if (pathname === '/api/me/hosting') return route.fulfill({ json: { approved: true, account_id: 'ana-personal', doors: ['request', 'link'] } });
    return route.fulfill({ json: {} });
  });
  await page.goto('/account/host/t-ana');
  await expect(page.getByRole('heading', { name: 'Ana’s next table' })).toBeVisible();
}

async function noSideScroll(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
}

test('a waiting guest becomes Coming on Yes, a No moves them, and the photograph words show', async ({ page }) => {
  const calls: string[] = [];
  const state = tableState();
  await openTable(page, state, calls);
  const waiting = page.locator('[data-host-group="waiting"]');
  const coming = page.locator('[data-host-group="coming"]');
  const notComing = page.locator('[data-host-group="not-coming"]');

  await expect(page.locator('[data-host-door]')).toHaveText('I say yes to each guest');
  await expect(page.getByText('1 of 4 seats taken')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Copy link' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Send on WhatsApp' })).toHaveAttribute('href', /wa\.me\/\?text=.*ana-next/);

  const mei = waiting.locator('[data-host-guest="g-mei"]');
  await expect(mei.getByText('First time at a tea table.')).toBeVisible();
  await expect(mei.getByText('Please, no photographs of me')).toBeVisible();
  await expect(mei.getByRole('link', { name: 'Message in WhatsApp' })).toHaveAttribute('href', 'https://wa.me/6281200000001');
  await expect(waiting.locator('[data-host-guest="g-tao"]').getByRole('link', { name: 'Message in WhatsApp' })).toHaveCount(0);
  await expect(waiting.locator('[data-host-guest="g-tao"]').getByText('Please, no photographs of me')).toHaveCount(0);
  await noSideScroll(page);

  await mei.getByRole('button', { name: 'Yes to Mei Asks' }).click();
  await expect(waiting.locator('[data-host-guest="g-mei"]')).toHaveCount(0);
  await openLine(page, 'coming');
  // The good news is already written, with the invitation's link; the host sends it.
  await expect(coming.locator('[data-host-guest="g-mei"]').getByRole('link', { name: 'Message in WhatsApp' })).toHaveAttribute('href',
    `https://wa.me/6281200000001?text=${encodeURIComponent('You have a seat. Open the invitation again to see the way in. https://teajia.test/event/ana-next')}`);
  await expect(page.getByText('2 of 4 seats taken')).toBeVisible();

  await openLine(page, 'asked');
  await waiting.getByRole('button', { name: 'No to Tao Asks' }).click();
  // Nobody is left asking, so the line itself goes.
  await expect(page.locator('[data-host-moment="asked"]')).toHaveCount(0);
  // Who is coming opens by itself once everyone is answered.
  await expect(notComing.locator('[data-host-guest="g-tao"]')).toBeVisible();
  expect(calls).toEqual(['yes g-mei', 'no g-tao']);
  await noSideScroll(page);
});

test('back and forward move between the parts, and seats never go below those taken', async ({ page }) => {
  const calls: string[] = [];
  await openTable(page, tableState(), calls);
  const teas = page.locator('[data-host-part="teas"]');
  const way = page.locator('[data-host-part="way"]');

  await openLine(page, 'teas');
  await expect(page).toHaveURL(/part=teas/);
  await expect(teas).toBeVisible();
  await openLine(page, 'way');
  await expect(way).toBeVisible();
  await expect(teas).toHaveCount(0);
  await page.locator('[data-host-moment="way"]').click();
  await expect(way).toHaveCount(0);
  await noSideScroll(page);

  await page.goBack();
  await expect(way).toBeVisible();
  await page.goBack();
  await expect(teas).toBeVisible();
  await page.goBack();
  await expect(page.locator('[data-host-group="waiting"]')).toBeVisible();
  await page.goForward();
  await expect(teas).toBeVisible();

  // The card's own lines open to change; the cups never go below the seats taken.
  await page.locator('[data-host-line="seats"]').click();
  const seats = page.getByLabel('Seats for guests');
  await seats.fill('0');
  await seats.press('Enter');
  await expect(seats).toHaveValue('1');
  await expect(page.getByRole('button', { name: 'One seat fewer, hold for more' })).toBeDisabled();
  await seats.fill('6');
  await seats.press('Enter');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('1 of 6 seats taken')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Save', exact: true })).toHaveCount(0);
  expect(calls).toEqual(['change {"seats":6}']);
  await noSideScroll(page);
});

const earlier = { id: 'earlier', title: 'The first cup', slug: 'the-first-cup' };
const recent = { id: 'recent', title: 'Porcelain and tea', slug: 'porcelain-and-tea' };

test('a reading outside the latest choices stays selected until the host changes it', async ({ page }) => {
  await openTable(page, tableState(), []);
  const writes: (string | null)[] = [];
  let selected: typeof earlier | null = earlier;
  await page.route('**/api/me/tables/t-ana/reading', route => {
    if (route.request().method() === 'PUT') {
      const id = route.request().postDataJSON().article_id;
      writes.push(id);
      selected = id === recent.id ? recent : null;
    }
    return route.fulfill({ json: { reading: selected, pieces: [recent] } });
  });
  await openLine(page, 'teas');
  const choice = (title: string) => page.getByRole('radiogroup', { name: 'To read before coming' }).getByRole('radio', { name: title });
  await expect(choice(earlier.title)).toBeChecked();
  expect(writes).toEqual([]);
  await choice(recent.title).click();
  await expect(choice(recent.title)).toBeChecked();
  await expect(choice(recent.title)).toHaveCount(1);
  // A tap on the one chosen takes it off.
  await choice(recent.title).click();
  await expect(choice(recent.title)).not.toBeChecked();
  expect(writes).toEqual([recent.id, null]);
  await noSideScroll(page);
});

test('an incomplete reading list can be retried without losing the teas or changing the invitation', async ({ page }) => {
  await openTable(page, tableState(), []);
  const requests: string[] = [];
  await page.route('**/api/me/tables/t-ana/reading', route => {
    requests.push(route.request().method());
    return route.fulfill({ json: requests.length === 1 ? {} : { reading: null, pieces: [recent] } });
  });
  await openLine(page, 'teas');
  const retry = page.getByRole('alert').filter({ hasText: 'reading choices' }).getByRole('button', { name: 'Try again' });
  await expect(retry).toBeVisible();
  await expect(page.locator('[data-host-tea]').getByText('1. Spring green from a friend')).toBeVisible();
  await retry.press('Enter');
  await expect(page.getByRole('radiogroup', { name: 'To read before coming' })).toBeVisible();
  await expect(retry).toHaveCount(0);
  expect(requests).toEqual(['GET', 'GET']);
  await noSideScroll(page);
});
