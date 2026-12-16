import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { CORS } from './shared/media-stub';
import { openTeaHouses } from './helpers/launch4Switches';

// Tea houses as Adrian's portfolio (Launch 4, K5 part two), with mocked
// routes, on a phone. Closed until Adrian ships Launch 4. Closed, no Tea
// Houses address is registered, Visit included (A4 review, finding 12), so
// each one answers as an address nobody made. The open walk serves the switch
// open (tests/helpers/launch4Switches.ts) unless the site was started with
// VITE_TEA_HOUSES_OPEN=true, in which case the closed test is skipped.
test.use({ viewport: { width: 390, height: 844 } });

const open = process.env.VITE_TEA_HOUSES_OPEN !== 'false';

const UBUD = { slug: 'ubud-house', name: 'Ubud House', place: 'Ubud, Indonesia' };
const CANGGU = { slug: 'canggu-house', name: 'Canggu House', place: 'Canggu, Indonesia' };
const PAGE = {
  house: UBUD,
  parts: [
    { part: 'room', words: 'I drew the room around one long table, with the kettle where every guest can see it.', photographs: ['https://media.teajia.co/uploads/room-1.jpg', 'https://media.teajia.co/uploads/room-2.jpg'] },
    { part: 'sourcing', words: 'I still send the oolong each spring.', photographs: [] },
  ],
};
const WORK = {
  houses: [
    { ...CANGGU, photograph: null },
    { ...UBUD, photograph: 'https://media.teajia.co/uploads/room-1.jpg' },
  ],
};

async function prepare(page: Page) {
  await page.route(/\/api\/tea-houses\/work$/, route => route.fulfill({ headers: CORS, json: WORK }));
  await page.route(/\/api\/tea-houses\/work\/ubud-house$/, route => route.fulfill({ headers: CORS, json: PAGE }));
  await page.route(/\/api\/tea-houses\/work\/[^/]+$/, route => route.request().url().endsWith('/ubud-house')
    ? route.fallback()
    : route.fulfill({ status: 404, headers: CORS, json: { error: 'Not found', code: 'not_found' } }));
  await page.route(/\/api\/network\/stores$/, route => route.fulfill({ headers: CORS, json: [] }));
}

async function noHorizontalOverflow(page: Page) {
  const widths = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, client: document.documentElement.clientWidth }));
  expect(widths.scroll).toBeLessThanOrEqual(widths.client);
}

const NOTHING_COUNTED = /\b\d+\s+(houses?|parts?|likes?|views?)\b|curated|master|rank|score/i;

test.describe('the tea house portfolio, closed', () => {
  test.skip(open, 'The portfolio is open on this site');

  test('its addresses, Visit included, answer as addresses nobody made', async ({ page }) => {
    await prepare(page);
    for (const path of ['/tea-houses', '/tea-houses/work', '/tea-houses/work/ubud-house', '/tea-houses/build', '/tea-houses/visit']) {
      await page.goto(path);
      await expect(page).toHaveURL(new RegExp(`${path}$`));
      await expect(page.getByText('Page not found')).toBeVisible();
      await expect(page.getByTestId('tea-house-page')).toHaveCount(0);
      await expect(page.getByTestId('tea-houses-work')).toHaveCount(0);
      await expect(page.getByTestId('tea-houses-visit')).toHaveCount(0);
    }
  });
});

test.describe('the tea house portfolio, open', () => {
  test.beforeEach(async ({ page }) => { if (!open) await openTeaHouses(page); });

  test('a house page leads with his parts in his words, with photographs, only the parts he named', async ({ page }) => {
    await prepare(page);
    await page.goto('/tea-houses/work/ubud-house');
    await expect(page.getByRole('heading', { level: 1, name: 'Ubud House' })).toBeVisible();
    await expect(page.getByText('Ubud, Indonesia')).toBeVisible();
    const parts = page.getByTestId('house-part');
    await expect(parts).toHaveCount(2);
    await expect(parts.nth(0).getByRole('heading', { name: 'The room and its layout' })).toBeVisible();
    await expect(parts.nth(0)).toContainText('one long table');
    await expect(parts.nth(0).locator('img')).toHaveCount(2);
    await expect(parts.nth(1).getByRole('heading', { name: 'The sourcing since' })).toBeVisible();
    await expect(parts.nth(1).locator('img')).toHaveCount(0);
    // The parts he did not name are not there at all.
    for (const missing of ['The teaware', 'The tea menu', 'Training those who pour', 'The opening sessions']) {
      await expect(page.getByRole('heading', { name: missing })).toHaveCount(0);
    }
    await expect(page.getByRole('link', { name: 'Visit Ubud House' })).toHaveAttribute('href', '/store/ubud-house');
    await expect(page.getByTestId('tea-house-page')).not.toContainText(NOTHING_COUNTED);
    await noHorizontalOverflow(page);
  });

  test('a house with no shown page says so plainly and points to Visit', async ({ page }) => {
    await prepare(page);
    await page.goto('/tea-houses/work/somewhere-else');
    await expect(page.getByText('This house has no page here.')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Visit a tea space' })).toHaveAttribute('href', '/tea-houses/visit');
  });

  test('Work lists the houses in his order, each opening its page, with nothing counted', async ({ page }) => {
    await prepare(page);
    await page.goto('/tea-houses/work');
    const houses = page.getByTestId('work-house');
    await expect(houses).toHaveCount(2);
    await expect(houses.nth(0)).toContainText('Canggu House');
    await expect(houses.nth(1)).toContainText('Ubud House');
    await expect(houses.nth(0)).toHaveAttribute('href', '/tea-houses/work/canggu-house');
    await expect(houses.nth(0).locator('img')).toHaveCount(0);
    await expect(houses.nth(1).locator('img')).toHaveCount(1);
    await expect(page.getByTestId('tea-houses-work')).not.toContainText(NOTHING_COUNTED);
    await noHorizontalOverflow(page);

    await houses.nth(1).click();
    await expect(page).toHaveURL(/\/tea-houses\/work\/ubud-house$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Ubud House' })).toBeVisible();
    await page.goBack();
    await expect(page).toHaveURL(/\/tea-houses\/work$/);
  });

  test('Work with no house page says nothing about it and points to Visit', async ({ page }) => {
    await prepare(page);
    await page.route(/\/api\/tea-houses\/work$/, route => route.fulfill({ headers: CORS, json: { houses: [] } }));
    await page.goto('/tea-houses/work');
    await expect(page.getByText('Nothing is shown here yet.')).toHaveCount(0);
    await expect(page.getByTestId('work-empty').getByRole('link', { name: 'Visit a tea space' })).toHaveAttribute('href', '/tea-houses/visit');
    await expect(page.getByTestId('work-house')).toHaveCount(0);
  });

  test('Visit links a house to its portfolio page only when it has one', async ({ page }) => {
    await prepare(page);
    await page.route(/\/api\/network\/stores$/, route => route.fulfill({ headers: CORS, json: [
      { id: 'a', slug: 'ubud-house', name: 'Ubud House', tagline: null, location_city: 'Ubud', location_country: 'Indonesia', cover_image_url: null, logo_url: null, next_session: null },
      { id: 'b', slug: 'cedar-room', name: 'Cedar Room', tagline: null, location_city: 'Taipei', location_country: 'Taiwan', cover_image_url: null, logo_url: null, next_session: null },
    ] }));
    await page.goto('/tea-houses/visit');
    const links = page.getByTestId('house-portfolio-link');
    await expect(links).toHaveCount(1);
    await expect(links.first()).toHaveAttribute('href', '/tea-houses/work/ubud-house');
    // The place itself opens its house page where it has one, and the host's page otherwise.
    await expect(page.getByRole('link', { name: /^Ubud House/ })).toHaveAttribute('href', '/tea-houses/work/ubud-house');
    await expect(page.getByRole('link', { name: /^Cedar Room/ })).toHaveAttribute('href', '/store/cedar-room');
    await noHorizontalOverflow(page);
  });
});

// Tea spaces, step 3: the bar word's page is one page of spaces.
test.describe('the tea spaces page', () => {
  test.beforeEach(async ({ page }) => { if (!open) await openTeaHouses(page); });
  test.skip(!open, 'Tea houses are closed on this site');

  test('with no space shown, there is no placeholder: the way to make your own, and the rows', async ({ page }) => {
    await prepare(page);
    await page.route(/\/api\/tea-spaces$/, route => route.fulfill({ headers: CORS, json: { houses: [], spaces: [] } }));
    await page.goto('/tea-houses');
    await expect(page.getByRole('heading', { level: 1, name: 'Tea spaces' })).toBeVisible();
    await expect(page.getByTestId('tea-houses-overview')).not.toContainText(/placeholder/i);
    await expect(page.getByTestId('tea-spaces-space')).toHaveCount(0);
    await expect(page.getByTestId('tea-spaces-make-own')).toHaveAttribute('href', '/advise');
    await expect(page.getByRole('link', { name: 'Visit a tea space' })).toHaveAttribute('href', '/tea-houses/visit');
    await noHorizontalOverflow(page);
  });

  test('each shown space is a room: its photograph, name, line and whose it is, its area but never the point, opening its own page', async ({ page }) => {
    await prepare(page);
    const garden = {
      id: 's1', name: 'The garden room', area: 'Penestanan', line: 'A low table by a window onto the garden.', room: 'Plaster walls and one scroll.',
      table: 'Old elm, oiled.', pour: null, before: 'Shoes off at the door.', photos: ['/photos/tea-spaces/hall-arch.webp', '/photos/tea-spaces/hall-table.webp'],
      served_by: { name: 'Mei Lin', slug: 'mei-lin' },
    };
    await page.route(/\/api\/tea-spaces$/, route => route.fulfill({ headers: CORS, json: {
      houses: [{ name: 'Ubud House', slug: 'ubud-house', spaces: ['The long table', 'The quiet room'] }],
      spaces: [garden],
    } }));
    await page.route(/\/api\/tea-spaces\/s1$/, route => route.fulfill({ headers: CORS, json: { space: garden } }));
    // The sits held here that are on the Tea table, so the page grows from use.
    await page.route(/\/api\/tea-spaces\/s1\/sits$/, route => route.fulfill({ headers: CORS, json: { sits: [{
      kind: 'recap', id: 'event-1', at: '2026-11-24 18:00:00', slug: 'autumn-sit', title: 'Autumn sit',
      session_date: '2026-11-20T18:00:00Z', host: 'Mei Lin', writing: 'We poured three oolongs by the window.', teas: ['Dancong'], tea_type: 'Oolong',
    }] } }));
    await page.route(/\/api\/public\/sit-recaps\/autumn-sit$/, route => route.fulfill({ status: 404, headers: CORS, json: { error: 'Not found' } }));
    await page.goto('/tea-houses');
    const house = page.getByTestId('tea-spaces-house');
    await expect(house.getByRole('link', { name: 'Ubud House' })).toHaveAttribute('href', '/tea-houses/work/ubud-house');
    await expect(house).toContainText('The quiet room');
    const space = page.getByTestId('tea-spaces-space');
    await expect(space).toContainText('A low table by a window onto the garden.');
    await expect(page.getByTestId('tea-houses-overview')).toContainText('Penestanan');
    await expect(space.getByRole('link', { name: 'Mei Lin' })).toHaveAttribute('href', '/people/mei-lin');
    expect(await page.getByTestId('tea-houses-overview').innerText()).not.toMatch(NOTHING_COUNTED);
    await noHorizontalOverflow(page);

    await page.getByRole('link', { name: 'The garden room' }).click();
    await expect(page).toHaveURL(/\/tea-houses\/space\/s1$/);
    const own = page.getByTestId('tea-space-page');
    await expect(own.getByRole('heading', { level: 1, name: 'The garden room' })).toBeVisible();
    await expect(own.getByRole('heading', { name: 'The room' })).toBeVisible();
    await expect(own.getByRole('heading', { name: 'The table' })).toBeVisible();
    await expect(own.getByRole('heading', { name: 'How tea is poured here' })).toHaveCount(0);
    await expect(own.getByTestId('tea-space-before')).toContainText('Shoes off at the door.');
    await expect(own.getByTestId('tea-space-sits').getByRole('link', { name: 'Autumn sit' })).toHaveAttribute('href', '/event/autumn-sit/recap');
    await expect(own.getByTestId('tea-space-owner').getByRole('link')).toHaveAttribute('href', '/people/mei-lin');
    await expect(own.getByTestId('tea-space-host-here')).toHaveAttribute('href', '/account/host?space=s1');
    await noHorizontalOverflow(page);
    await page.goBack();
    await expect(page).toHaveURL(/\/tea-houses$/);
  });

  test('every door in the three rows opens its page', async ({ page }) => {
    await prepare(page);
    await page.route(/\/api\/tea-spaces$/, route => route.fulfill({ headers: CORS, json: { houses: [], spaces: [] } }));
    await page.goto('/tea-houses');
    const rows = page.getByTestId('tea-spaces-row');
    await expect(rows).toHaveCount(3);
    await expect(rows.nth(1).getByRole('link', { name: 'Ideas for your own space' })).toHaveAttribute('href', '/tea-houses/ideas');
    // The third row is Offerings: the section's front, then its pages (2026-12-07).
    await expect(rows.nth(2).getByRole('heading', { name: 'Offerings' })).toBeVisible();
    await expect(rows.nth(2).getByRole('link', { name: 'All ways in' })).toHaveAttribute('href', '/offerings');
    await expect(rows.nth(2).getByRole('link', { name: 'Open a tea space' })).toHaveAttribute('href', '/advise');
    await expect(page.getByTestId('tea-spaces-cover')).toBeVisible();
  });

  test('ideas for your own space: five first things, what to leave out, and a way on to Open a tea space', async ({ page }) => {
    await prepare(page);
    await page.goto('/tea-houses/ideas');
    await expect(page.getByRole('heading', { level: 1, name: 'Ideas for your own space' })).toBeVisible();
    await expect(page.getByTestId('tea-space-ideas').getByRole('heading', { level: 3 })).toHaveCount(5);
    await expect(page.getByRole('heading', { level: 2, name: 'What to leave out' })).toBeVisible();
    await expect(page.getByTestId('ideas-open-a-tea-space')).toHaveAttribute('href', '/advise');
    await noHorizontalOverflow(page);
  });
});
