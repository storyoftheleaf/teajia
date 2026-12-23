import { expect, test } from '../fixtures';
import { BALI, REVIEW_API, REVIEW_SITE, noSideScroll, signIn } from './helpers';

test.use({ serviceWorkers: 'block', contextOptions: { reducedMotion: 'reduce' } });
test.beforeEach(async ({ context, page }) => {
  expect(new URL(REVIEW_SITE).hostname).toBe('localhost');
  expect(new URL(REVIEW_API).hostname).toBe('127.0.0.1');
  await context.route('**/*', route => [REVIEW_SITE, REVIEW_API].includes(new URL(route.request().url()).origin)
    ? route.continue() : route.abort());
  await signIn(page, 'owner', { account: BALI });
});

test('a long profile name shares its line with the initials', async ({ page }) => {
  const name = 'Adelaide Spring Morning Chen of the Quiet Mountain Tea House';
  await page.route('**/api/customers/rv-people-history', async route => {
    const response = await route.fetch();
    const customer = await response.json();
    await route.fulfill({ response, json: { ...customer, name } });
  });
  await page.goto('/admin/people/rv-people-history');
  const heading = page.getByRole('heading', { level: 1, name, exact: true });
  await expect(heading).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  const layout = await heading.evaluate(el => {
    const label = el.getBoundingClientRect();
    const icon = el.previousElementSibling!.getBoundingClientRect();
    return {
      center: Math.abs((label.y + label.height / 2) - (icon.y + icon.height / 2)),
      leading: icon.right <= label.left && label.width > 0,
      singleLine: getComputedStyle(el).whiteSpace === 'nowrap',
    };
  });
  expect(layout.leading && layout.singleLine).toBe(true);
  expect(layout.center).toBeLessThan(1);
  await noSideScroll(page, 'profile name');
});

test('the event menu and the arrow-key tabs work independently', async ({ page }) => {
  await page.goto('/admin/events/ft-event');
  const tabs = page.getByRole('tablist', { name: 'Event sections' });
  const requests = tabs.getByRole('tab', { name: /^Requests/ });
  const attendees = tabs.getByRole('tab', { name: 'Attendees' });
  await expect(requests).toBeVisible();
  await expect(tabs.getByRole('button')).toHaveCount(0);
  await requests.press('ArrowRight');
  await expect(attendees).toBeFocused();
  await expect(attendees).toHaveAttribute('aria-selected', 'true');
  await page.getByRole('button', { name: 'More tabs' }).click();
  await page.getByRole('menuitem', { name: 'Venue' }).click();
  await expect(page.getByRole('tabpanel', { name: 'Venue' })).toBeVisible();
  await expect(requests).toHaveAttribute('tabindex', '0');
  await requests.press('End');
  await expect(tabs.getByRole('tab', { name: /^Tasting notes/ })).toBeFocused();
  await noSideScroll(page, 'event sections');
});

test('tasting events distinguish an interrupted request from an empty list', async ({ page }) => {
  let reads = 0;
  await page.route('**/api/sessions?**', route => ++reads === 1
    ? route.fulfill({ status: 503, json: { error: 'Interrupted' } })
    : route.fulfill({ json: { sessions: [] } }));
  await page.goto('/admin/tasting-events');
  await expect(page.getByText('Couldn’t load tasting events.')).toBeVisible();
  await expect(page.getByText('No tasting events yet')).toHaveCount(0);
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByText('No tasting events yet')).toBeVisible();
  expect(reads).toBe(2);
});

test('the shop settings inputs are linked to their visible labels', async ({ page }) => {
  await page.goto('/admin/account-settings');
  for (const label of ['Name', 'Tagline', 'Description', 'Logo URL', 'Cover Image URL', 'City', 'Country', 'Default Currency', 'Timezone']) {
    await expect(page.getByLabel(label, { exact: true })).toBeVisible();
  }
  await noSideScroll(page, 'shop settings');
});

test('Wisdom separates row movement from following a related region', async ({ page }) => {
  await page.goto('/admin/wisdom');
  const list = page.getByTestId('wisdom-rows');
  const names = list.locator('button[data-wisdom-id]');
  const first = names.first();
  await expect(first).toBeVisible();
  const search = page.getByRole('textbox', { name: /Search/ }).first();
  expect((await search.boundingBox())!.width).toBeGreaterThan(100);
  await expect(list.locator('button button, [role="button"] button')).toHaveCount(0);
  await first.press('ArrowDown');
  await expect(names.nth(1)).toBeFocused();
  await names.nth(1).press('Home');
  await expect(first).toBeFocused();
  await first.press('Enter');
  await expect(page.getByRole('button', { name: 'Next entry' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(first).toBeFocused();
  if ((page.viewportSize()?.width ?? 0) >= 1024) {
    await list.getByRole('button', { name: 'Wuyi Mountains (Fujian)', exact: true }).first().press('Enter');
    await expect.poll(() => new URL(page.url()).searchParams.get('tab')).toBe('regions');
    await expect.poll(() => new URL(page.url()).searchParams.get('entry')).toBe('wuyi-mountains-fujian');
  }
  await noSideScroll(page, 'Wisdom');
});
