/**
 * The home page, as swapped in on 2026-09-22 (src/pages/home/HomePage.tsx).
 *
 * Runs on every configured project (Desktop Chrome and Mobile Chrome), so the
 * four floor checks hold at 390 wide as well as 1280: no horizontal overflow,
 * no error boundary, no 404, no JS console errors. The catalogue and the
 * story-content reads are mocked so the page renders the same with or without
 * the API, and the mocks are what the plates and the frames actually consume.
 */

import { test, expect, type Page } from './fixtures';
import { findScreenEdgeOverruns } from './helpers/screenEdge';

const TEA = {
  id: 'tea-1', slug: 'bamboo-leaf-1990', type: 'Dark', form: 'Loose Leaf',
  given_name: '1990 Bamboo Leaf Old Tea', product_name: '1990 Bamboo Leaf Old Tea',
  year: 1990, origin_country: 'China', origin_region: 'Guangxi, Cangwu (liubao)',
  retail_price_per_gram_usd: 1.65, fixed_retail_price_usd: null, stock_grams: 100,
  description: '', tasting_notes: [], image_url: null, additional_images: [],
  status: 'Active', is_personal: 0, can_reorder: 0, is_featured: 0, is_curated: 0,
  lore: null, show_wisdom: 1, processing_notes: null, terroir: null, mood: null,
  experience: null, material: null, capacity_ml: null, teaware_category: null,
  quantity_units: null, tasting: {}, tasting_source: null, piece_weight_g: null, cultivar: null,
};

async function open(page: Page, consoleErrors: string[], articles: unknown[] = []) {
  page.on('console', msg => { if (msg.type() === 'error') consoleErrors.push(msg.text()); });
  page.on('pageerror', err => consoleErrors.push(err.message));
  await page.route('**/api/products/public**', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([TEA]) }));
  await page.route('**/api/story-content/**', route => route.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
  await page.route(/\/api\/articles\?/, route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(articles) }));
  await page.route('**/api/rates**', route => route.fulfill({ status: 200, contentType: 'application/json', body: '[]' }));
  await page.goto('/');
  await page.waitForLoadState('domcontentloaded');
  await expect(page.getByRole('heading', { name: /Tea deepens with what/ })).toBeVisible();
}

test('the opening and every destination fit above the bar on a short landscape phone', async ({ page }) => {
  await page.setViewportSize({ width: 568, height: 320 });
  await open(page, []);
  const day = page.getByTestId('home-day');
  const words = day.locator('.home-day__words');
  await expect(words).toHaveCount(5);
  await page.evaluate(() => document.fonts.ready);
  for (const width of [568, 667]) {
    await page.setViewportSize({ width, height: 320 });
    for (const frame of await words.all()) {
      await frame.locator('a').first().focus();
      await expect(frame).toHaveCSS('opacity', '1');
      const bar = await page.getByTestId('bottom-tab-bar').boundingBox();
      expect(bar).not.toBeNull();
      const outside = await frame.evaluate((el, bottom) =>
        [...el.querySelectorAll('h1, h2, a, p')].filter(item => {
          const box = item.getBoundingClientRect();
          return box.top < 0 || box.bottom > bottom || box.left < 0 || box.right > innerWidth
            || (item.matches('a') && !item.contains(document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2)));
        }).map(item => item.textContent), bar!.y);
      expect(outside).toEqual([]);
    }
  }
});

test('every hour keeps its buttons well clear of the bar under an iPhone status strip', async ({ page }) => {
  await page.setViewportSize({ width: 393, height: 852 });
  await open(page, []);
  await page.evaluate(() => {
    document.documentElement.style.setProperty('--status-strip-h', '59px');
    return document.fonts.ready;
  });
  const bar = (await page.getByTestId('bottom-tab-bar').boundingBox())!;
  for (const words of await page.getByTestId('home-day').locator('.home-day__words').all()) {
    const foot = await words.locator('.home-day__links').evaluate(el => el.getBoundingClientRect().bottom);
    expect(bar.y - foot, await words.innerText()).toBeGreaterThanOrEqual(32);
  }
});

test('home renders clean: no overflow, no crash, no 404, no console errors', async ({ page }) => {
  const consoleErrors: string[] = [];
  await open(page, consoleErrors);

  const ov = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(ov, `horizontal overflow +${ov}px`).toBeLessThanOrEqual(2);
  const worst = (await findScreenEdgeOverruns(page))[0] ?? null;
  expect(worst, worst ? `<${worst.tag}> reaches ${worst.past}px past the right edge, showing "${worst.text}"` : '').toBeNull();

  const body = await page.locator('body').innerText();
  expect(body).not.toContain('Something went wrong');
  expect(body).not.toMatch(/\b404\b/);
  expect(body.toLowerCase()).not.toContain('page not found');

  const real = consoleErrors.filter(e => !e.includes('net::ERR') && !e.includes('Failed to load resource') && !e.includes('favicon'));
  expect(real, 'JS console errors').toHaveLength(0);
});

test('home carries its three movements and the tea on the table', async ({ page }) => {
  await open(page, []);
  // The opening day's four doors are links (src/pages/home/homeDoors.ts), and Get started goes to the Start Here page.
  const doors = page.getByTestId('home-four-doors');
  for (const [accent, href] of [['Discover', '/read'], ['Source', '/shop'], ['Deepen', null], ['Create', null]] as const) {
    const door = doors.getByRole('link', { name: accent, exact: true });
    await expect(door).toBeVisible();
    if (href) await expect(door).toHaveAttribute('href', href);
  }
  await expect(page.getByRole('link', { name: 'Get started', exact: true })).toHaveAttribute('href', '/offerings');
  // The plates: the piece, the tea from the mocked catalogue with its price for 50 g, the consult.
  await expect(page.getByRole('heading', { name: 'Porcelain and Tea' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Bamboo Leaf Old Tea', exact: true })).toBeVisible();
  // The year sits in the tea's own year slot, never in its name (splitNameYear).
  await expect(page.getByText('50 g ·')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Twenty years in tea culture.' })).toBeVisible();
  // The house, the hanging scroll: it loads only as it comes near, so go to the page's end first.
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  const house = page.getByRole('region', { name: 'The house' });
  await expect(house.getByText('one sound, three pillars')).toBeVisible();
  // The name split into tea and jiā, three characters, three meanings, the motto, the way to stay and the ways on.
  for (const zi of ['佳', '家', '嘉']) await expect(house.getByText(zi, { exact: true })).toHaveCount(1);
  for (const title of ['Excellence', 'Home', 'Celebration']) await expect(house.getByText(title, { exact: true })).toHaveCount(1);
  await expect(house.getByText('Live in the present.')).toBeAttached();
  await expect(house.getByLabel('Email address')).toBeVisible();
  const more = house.getByRole('navigation', { name: 'More from Teajia' });
  for (const [name, href] of [['tables', '/events'], ['people', '/people'], ['tea spaces', '/tea-houses'], ['about', '/about'], ['contact', 'mailto:hello@teajia.com']]) {
    await expect(more.getByRole('link', { name, exact: true })).toHaveAttribute('href', href);
  }
});

test('the house email field subscribes and says so', async ({ page }) => {
  let sent: unknown = null;
  await page.route('**/api/newsletter**', async route => { sent = route.request().postDataJSON(); await route.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' }); });
  await open(page, []);
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  const house = page.getByRole('region', { name: 'The house' });
  const field = house.getByLabel('Email address');
  await field.fill('not an email');
  await house.getByRole('button', { name: 'Subscribe' }).click();
  await expect(house.getByText('please enter a valid email.')).toBeVisible();
  await field.fill('reader@example.com');
  await house.getByRole('button', { name: 'Subscribe' }).click();
  await expect(house.getByText("you're on the list.")).toBeVisible();
  expect(JSON.stringify(sent)).toContain('reader@example.com');
});

test('the magazine plate shows Porcelain and Tea, the featured piece, even when newer stories are published', async ({ page }) => {
  // Adrian, 2026-12-04 (PR 843): Porcelain and Tea is the featured article site-wide.
  await open(page, [], [
    { slug: 'older-story', title: 'An Older Story', subtitle: 'From last spring.', status: 'published', cover_image_url: null, published_at: '2026-10-01T00:00:00Z' },
    { slug: 'first-flush', title: 'The First Flush', subtitle: 'A spring picking in Wuyi.', status: 'published', cover_image_url: null, published_at: '2026-11-30T00:00:00Z' },
  ]);
  await expect(page.getByRole('heading', { name: 'Porcelain and Tea' })).toBeVisible();
  await expect(page.getByRole('link', { name: /The First Flush/ })).toHaveCount(0);
});

test('home does not hijack a manual scroll', async ({ page }) => {
  await open(page, []);
  await page.mouse.move(400, 400);
  await page.mouse.wheel(0, 240);
  await page.waitForFunction(() => window.scrollY > 0, null, { timeout: 2000 });
  await page.waitForTimeout(600);
  const scrollY = await page.evaluate(() => window.scrollY);
  expect(scrollY).toBeGreaterThan(100);
  expect(scrollY).toBeLessThan(700);
});

/**
 * Several teas are featured at once, because Featured is the shop's own strip.
 * The one on the table is whichever Adrian put FIRST in the shop-published
 * collection, not whichever the catalogue happens to return first. This feeds
 * two featured teas in the wrong catalogue order and expects the lower
 * position to win; with the old "first featured" rule it would show the other.
 */
test('the tea on the table is the first in the collection, not the first in the catalogue', async ({ page }) => {
  const other = { ...TEA, id: 'tea-0', slug: 'not-this-one', given_name: 'Not This One', product_name: 'Not This One', is_featured: 1, featured_position: 7 };
  const chosen = { ...TEA, is_featured: 1, featured_position: 1 };
  await page.route('**/api/products/public**', route => route.fulfill({
    status: 200, contentType: 'application/json',
    // "Not This One" comes first in the catalogue, and must still lose.
    body: JSON.stringify([other, chosen]),
  }));
  await page.route('**/api/story-content/**', route => route.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
  await page.route('**/api/rates**', route => route.fulfill({ status: 200, contentType: 'application/json', body: '[]' }));
  await page.goto('/');
  await page.waitForLoadState('domcontentloaded');
  await expect(page.getByRole('heading', { name: 'Bamboo Leaf Old Tea', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Not This One' })).toHaveCount(0);
});
