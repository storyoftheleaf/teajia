import { expect, test, type Locator, type Page } from './fixtures';
import { openYourTable } from './helpers/navigation';

test.use({ viewport: { width: 390, height: 844 } });

const name = /^Host a table/;
const line = 'A table of your own, in a space you choose.';
const hostPath = '/account/host';
/** The card itself, past the walk a new host meets first. */
const cardPath = '/account/host?set=1';
const member = { sub: 'bo', email: 'bo@example.test', name: 'Bo', role: 'user', memberships: [], active_account_id: null };

function homeHostLinks(page: Page) {
  // Deepen has the short invitation. The later plate explains it in a sentence.
  return {
    deepen: page.getByRole('navigation', { name: 'Homepage destinations' }).getByRole('link', { name: 'Host a table', exact: true }),
    plate: page.getByRole('link', { name }).filter({ hasText: line }),
  };
}

function memberToken() {
  const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
  return [
    encode({ alg: 'HS256', typ: 'JWT' }),
    encode({ ...member, exp: Math.floor(Date.now() / 1000) + 30 * 24 * 3600 }),
    'signature',
  ].join('.');
}

async function mockSite(
  page: Page,
  { few = true, anyone = true, signedIn = true, stopped = false } = {},
) {
  // The Playwright Vite server can exercise all flag combinations in one run.
  await page.route(/\/src\/lib\/fewHosts\.ts(?:\?|$)/, route => route.fulfill({
    contentType: 'application/javascript',
    body: `export const FEW_HOSTS_OPEN = ${few}; export const fewHostsOpen = () => FEW_HOSTS_OPEN;`,
  }));
  await page.route(/\/src\/lib\/anyoneHosts\.ts(?:\?|$)/, route => route.fulfill({
    contentType: 'application/javascript',
    body: `export const ANYONE_HOSTS_OPEN = ${anyone}; export const anyoneHostsOpen = () => ANYONE_HOSTS_OPEN;`,
  }));
  if (signedIn) {
    await page.addInitScript(token => localStorage.setItem('teajia_token', token), memberToken());
  }

  const hostingRequests: string[] = [];
  await page.route('**/api/**', route => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/auth/me') return route.fulfill({ json: member });
    if (path === '/api/me/hosting') {
      hostingRequests.push(path);
      return route.fulfill({
        json: { approved: false, account_id: null, doors: stopped || !anyone ? null : ['request'], ...(stopped ? { stopped } : {}) },
      });
    }
    return route.fulfill({ json: [] });
  });
  return hostingRequests;
}

async function openLaunchpad(page: Page) {
  await openYourTable(page);
  await expect(page.getByRole('heading', { name: 'Your Table', exact: true })).toBeVisible();
  // The Ledger's Add row is always there, so it stands for the page having loaded
  // (the journal block shows only once something has been tasted).
  await expect(page.getByRole('navigation', { name: 'Add to your table' })).toBeVisible();
  // Your Table opens as the page's own main region now, not a scrolling panel.
  return page.getByRole('main');
}

async function noSidewaysScroll(page: Page, panel?: Locator) {
  const overflow = (node: Element) => node.scrollWidth - node.clientWidth;
  expect(await page.locator('html').evaluate(overflow)).toBeLessThanOrEqual(0);
  if (panel) expect(await panel.evaluate(overflow)).toBeLessThanOrEqual(0);
}

test('a new member can start hosting from Home and Your Table without prior host approval', async ({ page }) => {
  await mockSite(page);
  await page.goto('/');

  const { plate, deepen } = homeHostLinks(page);
  await expect(deepen).toHaveAttribute('href', hostPath);
  await expect(plate).toHaveCount(1);
  await expect(page.getByRole('link', { name })).toHaveCount(2);
  await expect(plate.getByText(line, { exact: true })).toBeVisible();
  await expect(plate).toHaveAttribute('href', hostPath);
  await noSidewaysScroll(page);
  await plate.click();
  await expect(page).toHaveURL(/\/account\/host$/);
  await expect(page.getByRole('heading', { name: 'Host a table', exact: true })).toBeVisible();

  await page.goBack();
  await expect(plate).toBeInViewport();
  await deepen.focus();
  await expect(deepen).toBeInViewport();
  await deepen.click();
  await expect(page.getByTestId('make-table')).toBeVisible();
  await page.goBack();
  const panel = await openLaunchpad(page);
  const tile = panel.locator(`a[href="${hostPath}"]`).filter({ hasText: line }).first();
  await expect(tile.getByText(line, { exact: true })).toBeVisible();
  await noSidewaysScroll(page, panel);
  await tile.click();
  await expect(page).toHaveURL(/\/account\/host$/);
  await expect(page.getByRole('heading', { name: 'Host a table', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Your Table', exact: true })).toHaveCount(0);
});

test('an individually paused host cannot start a table from the Home plate or Your Table', async ({ page }) => {
  await mockSite(page, { stopped: true });
  const hosting = page.waitForResponse(response => new URL(response.url()).pathname === '/api/me/hosting');
  await page.goto('/');
  expect(await (await hosting).json()).toMatchObject({ stopped: true, doors: null });
  const { deepen, plate } = homeHostLinks(page);
  await expect(plate).toHaveCount(0);
  await expect(deepen).toHaveAttribute('href', hostPath);
  const panel = await openLaunchpad(page);
  await expect(page.getByRole('link', { name })).toHaveCount(0);
  await expect(panel.getByRole('link', { name })).toHaveCount(0);
  await noSidewaysScroll(page, panel);
  await page.goBack();
  await deepen.focus();
  await deepen.click();
  await expect(page.getByText(/New tables are paused on your account/)).toBeVisible();
  await expect(page.getByTestId('make-table')).toHaveCount(0);
});

for (const [flag, flags] of [['Launch 2', { few: false }], ['Launch 3', { anyone: false }]] as const) {
  test(`Home and Your Table keep their existing content with ${flag} off`, async ({ page }) => {
    const hostingRequests = await mockSite(page, flags);
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1, name: /Tea deepens/ })).toBeVisible();
    // Three plates: the piece, the tea, and tea house design with its two links.
    await expect(page.getByRole('region', { name: 'On the table' }).getByRole('link')).toHaveCount(4);
    // The public information link stays available, while the personal action stays off.
    const { deepen, plate } = homeHostLinks(page);
    await expect(deepen).toHaveAttribute('href', hostPath);
    await expect(plate).toHaveCount(0);
    await expect(page.getByRole('link', { name })).toHaveCount(1);
    const panel = await openLaunchpad(page);
    await expect(panel.getByRole('link', { name })).toHaveCount(0);
    await expect(page.getByText(line, { exact: true })).toHaveCount(0);
    expect(hostingRequests).toEqual([]);
    await noSidewaysScroll(page, panel);
    await page.goBack();
    await deepen.focus();
    await deepen.click();
    await expect(page.getByText('New tables are temporarily unavailable.')).toBeVisible();
    await expect(page.getByText('Page not found', { exact: true })).toHaveCount(0);
    await expect(page.getByTestId('make-table')).toHaveCount(0);
    if ('few' in flags && !flags.few) expect(hostingRequests).toEqual([]);
    await page.getByRole('button', { name: 'Back', exact: true }).first().click();
    await expect(page).toHaveURL('/');
  });
}

test('Home still explains hosting when the service is unavailable during a release', async ({ page }) => {
  await mockSite(page);
  await page.route('**/api/me/hosting', route => route.fulfill({ status: 404, json: { error: 'Not found' } }));
  await page.goto('/');
  const { deepen } = homeHostLinks(page);
  await deepen.focus();
  await deepen.click();
  await expect(page.getByText('New tables are temporarily unavailable.')).toBeVisible();
  await expect(page.getByTestId('make-table')).toHaveCount(0);
  await expect(page.getByText('Page not found', { exact: true })).toHaveCount(0);
});

test('signed-out Home visitors first see what hosting is, then sign in with the host page as their return', async ({ page }) => {
  const hostingRequests = await mockSite(page, { signedIn: false });
  await page.goto('/');
  const { plate, deepen } = homeHostLinks(page);
  await expect(deepen).toHaveAttribute('href', hostPath);
  await expect(plate.getByText(line, { exact: true })).toBeVisible();
  await noSidewaysScroll(page);
  await plate.click();
  await expect(page.getByTestId('hosting-welcome')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Send one link.' })).toBeVisible();
  await noSidewaysScroll(page);
  await page.getByRole('link', { name: 'Set your table' }).first().click();
  await expect(page).toHaveURL(url => url.pathname === '/signin' && url.searchParams.get('returnTo') === cardPath);
  expect(hostingRequests).toEqual([]);
});

test('a visitor can join from Deepen and return directly to a first table with guest requests', async ({ page }) => {
  const hostingRequests = await mockSite(page, { signedIn: false });
  const circles: string[] = [];
  await page.route('**/api/me/circles', route => {
    circles.push(route.request().method());
    return route.fulfill({ status: 404, json: { error: 'Not found' } });
  });
  await page.route('**/api/auth/signup', route => route.fulfill({
    status: 202, json: { verification_required: true, signup_token: 'fixture-signup' },
  }));
  await page.route('**/api/auth/signup/verify', route => route.fulfill({ json: { token: memberToken() } }));
  await page.goto('/');
  const { deepen } = homeHostLinks(page);
  await deepen.focus();
  await deepen.click();
  await expect(page.getByTestId('hosting-welcome')).toBeVisible();
  await page.getByRole('link', { name: 'Set your table' }).first().click();
  await page.getByRole('button', { name: /Create an account/i }).click();
  await expect(page).toHaveURL(url => url.pathname === '/signup' && url.searchParams.get('returnTo') === cardPath);
  await page.locator('#signup-name').fill(member.name);
  await page.locator('#signup-email').fill(member.email);
  await page.locator('#signup-password').fill('Deepen-fixture-57');
  await page.getByRole('button', { name: 'Create account' }).click();
  await page.getByLabel('Verification code').fill('123456');
  expect(hostingRequests).toEqual([]);
  await page.getByRole('button', { name: 'Verify email' }).click();
  await expect(page).toHaveURL(/\/account\/host\?set=1$/);
  await expect(page.getByTestId('make-table')).toBeVisible();
  const choices = page.getByRole('group', { name: 'How guests get a seat' });
  await expect(choices.getByRole('radio')).toHaveCount(1);
  await expect(choices.getByRole('radio', { name: 'I say yes to each guest' })).toBeChecked();
  await expect(choices.getByText(/You can host now and confirm each guest/)).toBeVisible();
  await expect(page.getByTestId('host-foot')).toBeVisible();
  expect(circles).toEqual([]);
  await noSidewaysScroll(page);
});

test('a member with no table yet meets the walk, sets a table from it, and Back returns to it', async ({ page }) => {
  await mockSite(page);
  await page.route('**/api/me/tables', route => route.fulfill({ json: { tables: [] } }));
  await page.goto(hostPath);
  const walk = page.getByTestId('host-walk');
  await expect(walk.getByRole('heading', { name: 'Host a table', level: 1 })).toBeVisible();
  await expect(page.getByTestId('make-table')).toHaveCount(0);
  await expect(walk.getByRole('link')).toHaveText(['Set your table', 'Set your table', 'Set your table']);
  await noSidewaysScroll(page);
  await walk.getByRole('link').first().click();
  await expect(page.getByTestId('make-table')).toBeVisible();
  await expect(walk).toHaveCount(0);
  await page.goBack();
  await expect(walk).toBeVisible();
});

test('a host with a table opens on the card and finds the walk at the foot, each step leading to that table', async ({ page }) => {
  await mockSite(page);
  const table = {
    id: 't-1', slug: 't-1', title: 'Rain tea', event_date: '2099-05-01T08:00:00Z', timezone: 'Asia/Makassar', door: 'request', seats: 6,
    lifecycle_status: 'published', guests: { confirmed: 0, requested: 0, waitlist: 0 }, link: 'https://teajia.test/event/t-1',
  };
  await page.route('**/api/me/tables', route => route.fulfill({ json: { tables: [table] } }));
  await page.goto(hostPath);
  await expect(page.getByTestId('make-table')).toBeVisible();
  await page.getByRole('button', { name: 'What Teajia takes care of' }).click();
  const walk = page.getByTestId('host-walk');
  await expect(walk.getByRole('link', { name: 'Add a tea' })).toHaveAttribute('href', '/account/host/t-1?part=teas');
  await expect(walk.getByRole('link', { name: 'Mark who came' })).toHaveCount(0);
  await noSidewaysScroll(page);
  await page.goBack();
  await expect(page.getByTestId('make-table')).toBeVisible();
});

test('a tables list that fails leaves the card standing, not reading over and over', async ({ page }) => {
  await mockSite(page);
  let asked = 0;
  await page.route('**/api/me/tables', route => { asked += 1; return route.fulfill({ status: 500, json: { error: 'down' } }); });
  await page.goto(hostPath);
  await expect(page.getByText('We could not open your hosted tables just now.')).toBeVisible();
  await expect(page.getByTestId('make-table')).toBeVisible();
  const settled = asked;
  await page.waitForTimeout(1500);
  expect(asked, 'no further reads once the page has settled').toBeLessThanOrEqual(settled + 1);
  await expect(page.getByTestId('make-table')).toBeVisible();
});
