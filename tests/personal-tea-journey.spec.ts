import { expect, test, type Page } from './fixtures';
import { openYourTable } from './helpers/navigation';

function makeFakeJWT(payload: object): string {
  const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
  return `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode(payload)}.signature`;
}

const token = makeFakeJWT({
  sub: 'personal-tea-user',
  email: 'tea@example.com',
  name: 'Tea Keeper',
  role: 'owner',
  platform_role: 'platform_owner',
  exp: Math.floor(Date.now() / 1000) + 86_400,
  active_account_id: 'acct-bali',
  memberships: [{ account_id: 'acct-bali', account_name: 'Teajia Bali', role: 'owner' }],
});

const journalTea = 'Journal-only Sencha';
const favoriteTea = 'Favorite-only Oolong';
const cellarTea = 'Cellar-only Sheng';
const favoriteProduct = {
  id: 'favorite-product', type: 'Oolong', given_name: favoriteTea, product_name: favoriteTea,
  origin_country: 'Taiwan', origin_region: 'Nantou', retail_price_per_gram_usd: 0.5,
  stock_grams: 120, description: 'Favorite fixture', tasting_notes: [], image_url: '', status: 'Active',
  is_public: 1, shown_in_shop: 1, can_reorder: 1,
};

async function prepare(page: Page, { withEvent = false } = {}) {
  await page.addInitScript(value => localStorage.setItem('teajia_token', value), token);
  await page.route('**/api/**', async route => {
    const pathname = new URL(route.request().url()).pathname;
    if (pathname === '/api/tasting-journal') {
      return route.fulfill({ json: { entries: [{
        id: 'journal-1', product_id: 'journal-product', product_name: journalTea,
        product_type: 'Green', tasting: '{}', created_at: '2026-07-12T08:00:00.000Z',
        ...(withEvent ? { event_id: 'sit-1', event_slug: 'summer-sit', event_title: 'Summer sit' } : {}),
      }] } });
    }
    if (pathname === '/api/me/favourites') {
      return route.fulfill({ json: { articles: [], chest_teas: [], shop_teas: [{ id: 'favorite-product', name: favoriteTea, type: 'Oolong', image_url: null, path: '/shop/product/favorite-product' }] } });
    }
    if (pathname === '/api/user/favorites') {
      return route.fulfill({ json: { favorites: ['favorite-product'], favorite_names: [favoriteTea] } });
    }
    if (pathname === '/api/me/cellar') {
      return route.fulfill({ json: { items: [{
        id: 'cellar-1', name: cellarTea, type: 'Puer', origin: 'Yunnan', year: 2018,
        grams: 180, placementStatus: 'private', placementAccountId: null,
        linkedProductId: null, shelfPublished: false,
        createdAt: '2026-07-12T08:00:00.000Z', updatedAt: '2026-07-12T08:00:00.000Z',
      }] } });
    }
    if (pathname === '/api/me/shelf') {
      return route.fulfill({ json: { enabled: false, slug: null, title: null, whatsapp: null } });
    }
    // The owner's Today fold on Your Table reads the shop's customer groups.
    if (pathname === '/api/customers/rfm') return route.fulfill({ json: { lapsed: [], new_this_month: [] } });
    if (pathname === '/api/products/public') return route.fulfill({ json: [favoriteProduct] });
    return route.fulfill({ json: {} });
  });
}

async function expectNoOverflow(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 2)).toBe(true);
}

test.describe('personal tea journeys', () => {
  test('tasting details, tea and event are independent keyboard and pointer actions', async ({ page }) => {
    await prepare(page, { withEvent: true });
    await page.goto('/account/journal');
    const row = page.locator('[data-journal-entry-id="journal-1"]');
    const details = row.getByRole('button', { name: `Tasting details for ${journalTea}` });
    const photo = row.getByRole('button', { name: `Open ${journalTea}`, exact: true });
    const tea = row.getByRole('button', { name: journalTea, exact: true });
    const event = row.getByRole('button', { name: 'Summer sit', exact: true });
    const edit = row.getByRole('button', { name: 'Edit tasting note', exact: true });
    await expect(details).toHaveAttribute('aria-expanded', 'false');
    await expect(row.locator('button :is(button, a, [tabindex])')).toHaveCount(0);
    await details.press('Enter');
    await expect(details).toHaveAttribute('aria-expanded', 'true');
    await expect(details).toHaveAttribute('aria-controls', 'journal-details-journal-1');
    await expect(row.locator('#journal-details-journal-1')).toContainText('Edit tasting note');
    await expect(edit).toBeVisible();
    await expect(details).toBeFocused();
    await page.keyboard.press('Space');
    await expect(details).toHaveAttribute('aria-expanded', 'false');
    await expect(edit).toBeHidden();
    await expect(page).toHaveURL(/\/account\/journal$/);

    await page.keyboard.press('Tab');
    await expect(photo).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(tea).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(event).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/event\/summer-sit$/);
    await page.goBack();
    await tea.press('Space');
    await expect(page).toHaveURL(/\/shop\/product\/journal-product$/);
    await page.goBack();
    await details.click({ position: { x: 8, y: 8 } });
    await expect(edit).toBeVisible();
    await photo.click();
    await expect(page).toHaveURL(/\/shop\/product\/journal-product$/);
  });

  test('Remember and the three distinct tea models stay correctly connected', async ({ page }) => {
    await prepare(page);

    await page.goto('/');
    await openYourTable(page);
    // Your Table is the Ledger (PR 809): its "Teas you kept" door opens the kept
    // teas, articles and pieces, one page (Launch 4).
    await page.getByTestId('ledger-door-teas-kept').click();
    await expect(page).toHaveURL(/\/account\/favourites$/);
    await expect(page.getByText(favoriteTea, { exact: true })).toBeVisible();
    await expect(page.getByText(cellarTea)).toHaveCount(0);
    await expectNoOverflow(page);

    await page.goto('/account/journal');
    await expect(page.getByText(journalTea)).toBeVisible();
    await expect(page.getByText(cellarTea)).toHaveCount(0);
    await expect(page.getByRole('link', { name: /^Kept teas/ })).toHaveAttribute('href', '/account/favourites');
    await expect(page.getByRole('link', { name: /Tea Chest/ })).toHaveAttribute('href', '/account/cellar');
    await expectNoOverflow(page);

    await page.getByRole('link', { name: /Tea Chest/ }).click();
    await expect(page).toHaveURL(/\/account\/cellar$/);
    await expect(page.getByText(cellarTea)).toBeVisible();
    await expect(page.getByText(favoriteTea)).toHaveCount(0);
    await expectNoOverflow(page);

    const links = page.getByRole('navigation', { name: 'Your tea' });
    await links.scrollIntoViewIfNeeded();
    if ((await page.viewportSize())?.width === 390) {
      const linksBox = await links.boundingBox();
      const bottomNavBox = await page.getByRole('navigation', { name: 'Main navigation' }).boundingBox();
      expect(linksBox && bottomNavBox && linksBox.y + linksBox.height <= bottomNavBox.y).toBe(true);
    }
  });
});

test('a new Tea Chest opens the existing Stock and Sales for its own account', async ({ page }, testInfo) => {
  await prepare(page);
  const chest = { id: 'acct-chest', slug: 'keeper-tea-chest', public_enabled: 0 };
  let account: typeof chest | null = null;
  let selected: string | null = null;
  await page.route('**/api/me/cellar', route => route.fulfill({ json: { items: [] } }));
  await page.route('**/api/me/tea-chest/account', route => {
    if (route.request().method() === 'POST') account = chest;
    return route.fulfill({ json: { account } });
  });
  await page.route('**/api/accounts/switch', route => {
    selected = route.request().postDataJSON().account_id;
    const claims = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString());
    const switched = makeFakeJWT({
      ...claims, active_account_id: chest.id,
      memberships: [{ account_id: chest.id, account_name: 'Tea Keeper’s Tea Chest', role: 'owner',
        slug: chest.slug, account_kind: 'master', bundles: ['catalog', 'stock', 'sell'] }],
    });
    return route.fulfill({ json: { token: switched } });
  });
  await page.goto('/account/cellar');
  await expect(page.getByRole('heading', { name: 'Tea Chest' })).toBeVisible();
  const stock = page.getByRole('button', { name: 'Open Stock' });
  await expect(stock).toBeEnabled();
  await expect(page.getByRole('link', { name: 'View your shop' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Add tea you own' })).toHaveCount(0);
  await page.screenshot({ path: testInfo.outputPath('tea-chest.png'), scale: 'css' });
  await stock.click();
  await expect(page).toHaveURL(/\/admin\/stock$/);
  expect(selected).toEqual(chest.id);
  await page.goto('/account/cellar');
  await page.getByRole('button', { name: 'Open Sales' }).click();
  await expect(page).toHaveURL(/\/admin\/(orders|activity)/);
  expect(selected).toEqual(chest.id);
});

test('a buyer who owns no shop is not shown Open Stock or Open Sales on the Tea Chest', async ({ page }) => {
  const buyer = makeFakeJWT({
    sub: 'a-buyer', email: 'buyer@example.com', name: 'A Buyer', role: 'user',
    exp: Math.floor(Date.now() / 1000) + 86_400, active_account_id: null, memberships: [],
  });
  await page.addInitScript(value => localStorage.setItem('teajia_token', value), buyer);
  await page.route('**/api/me/cellar', route => route.fulfill({ json: { items: [] } }));
  await page.route('**/api/me/tea-chest/account', route => route.fulfill({ json: { account: null } }));
  await page.route('**/api/me/shelf', route => route.fulfill({ json: { enabled: false, slug: null, title: null, whatsapp: null } }));
  await page.goto('/account/cellar');
  await expect(page.getByRole('heading', { name: 'Tea Chest' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Keep stock of your own' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Open Stock' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Open Sales' })).toHaveCount(0);
});
