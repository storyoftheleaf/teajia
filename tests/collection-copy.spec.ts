import { expect, test, type Page } from './fixtures';

const tea = { id: 'tea-1', product_name: 'Moonlight White', type: 'White', stock_grams: 150, status: 'Active', retail_price_per_gram_usd: 0.15, is_curated: 1 };
const member = { sub: 'leaf', email: 'leaf@example.test', name: 'Leaf', role: 'member', exp: Math.floor(Date.now() / 1000) + 86400 };
const collection = { id: 'private-id', slug: 'evening-teas', title: 'Evening teas for the first very long weekend of summer with the family', source: 'made', item_count: 1, product_ids: [tea.id], thumbnails: [] };

async function prepare(page: Page, signedIn: boolean) {
  await page.addInitScript(({ token, teaId }) => {
    if (token) localStorage.setItem('teajia_token', token);
    localStorage.setItem('teajia-storage', JSON.stringify({ version: 6, state: { favoriteTeas: [teaId] } }));
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined });
  }, {
    token: signedIn ? `eyJhbGciOiJIUzI1NiJ9.${Buffer.from(JSON.stringify(member)).toString('base64url')}.fake` : null,
    teaId: tea.id,
  });
  await page.route(url => !['localhost', '127.0.0.1'].includes(url.hostname), route => route.abort());
  await page.route('**/api/**', route => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/products/public') return route.fulfill({ json: [tea] });
    if (path === '/api/auth/me') return route.fulfill({ status: signedIn ? 200 : 401, json: signedIn ? member : {} });
    if (path === '/api/user/favorites') return route.fulfill({ json: { favorites: [tea.id] } });
    if (path === '/api/me/collections') return route.fulfill({ json: { collections: [collection, { ...collection, id: 'unpublished', title: 'No publication', slug: null }] } });
    if (path === '/api/me/collections/make') {
      expect(route.request().headers().authorization).toMatch(/^Bearer /);
      return route.fulfill({ json: { ...collection, left_out: 0 } });
    }
    return route.fulfill({ json: [] });
  });
}

test('a guest without clipboard access can select the kept teas link and open the same teas', async ({ page }, testInfo) => {
  await prepare(page, false);
  await page.goto('/account/collection');
  await page.getByRole('button', { name: 'Copy shareable link' }).click();
  const field = page.getByRole('textbox', { name: 'Link to copy' });
  await expect(field).toBeVisible();
  await expect(page.getByText('Link copied to clipboard')).toHaveCount(0);
  const url = await field.inputValue();
  expect(new URL(url).pathname).toBe('/collection');
  await field.click();
  expect(await field.evaluate((input: HTMLInputElement) => input.value.slice(input.selectionStart!, input.selectionEnd!))).toBe(url);
  await page.screenshot({ path: testInfo.outputPath('guest.png') });
  expect(new URL(url).origin).toBe(new URL(page.url()).origin);
  await page.goto(url);
  await expect(page.getByRole('heading', { name: tea.product_name })).toBeVisible();
});

test('a refused clipboard write offers the made collection link and a successful retry clears the fallback', async ({ page }, testInfo) => {
  await prepare(page, true);
  await page.goto('/account/collection');
  await page.getByRole('button', { name: 'Send as a collection' }).click();
  await page.getByRole('button', { name: 'Make the link for 1 tea', exact: true }).click();
  const card = page.getByTestId('send-as-collection');
  const copy = card.getByRole('button', { name: 'Copy link' });
  await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', { configurable: true, value: {
    writeText: async () => { throw new DOMException('Denied', 'NotAllowedError'); },
  } }));
  await copy.click();
  const field = card.getByRole('textbox', { name: 'Link to copy' });
  const url = new URL('/c/evening-teas', page.url()).href;
  await expect(field).toHaveValue(url);
  await expect(copy).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('member.png') });
  await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', { value: {
    writeText: async (value: string) => { document.body.dataset.copied = value; },
  } }));
  await copy.click();
  await expect(card.getByRole('button', { name: 'Copied' })).toBeVisible();
  await expect(page.locator('body')).toHaveAttribute('data-copied', url);
  await expect(field).toHaveCount(0);
});

test('the Kept drawer keeps a long collection name and its copy fallback within reach', async ({ page, isMobile }, testInfo) => {
  await prepare(page, true);
  if (isMobile) await page.setViewportSize({ width: 320, height: 740 });
  await page.addInitScript(() => {
    let attempt = 0;
    Object.defineProperty(navigator, 'share', { value: async (data: ShareData) => {
      attempt++;
      document.body.dataset.shared = JSON.stringify(data);
      if (attempt === 1) throw new DOMException('Cancelled', 'AbortError');
      if (attempt === 2) throw new DOMException('Unavailable', 'NotAllowedError');
    } });
  });
  await page.goto('/shop?tab=collection');
  const drawer = page.getByTestId('shop-bar-drawer');
  const share = drawer.getByRole('button', { name: 'Share ' + collection.title });
  const field = drawer.getByRole('textbox', { name: 'Link to copy' });
  const url = new URL('/c/evening-teas', page.url()).href;
  if (isMobile) {
    await share.click();
    await expect(page.locator('body')).toHaveAttribute('data-shared', JSON.stringify({ title: collection.title, url }));
    await expect(field).toHaveCount(0);
    await expect(drawer.getByText('Link copied')).toHaveCount(0);
  }
  await share.click();
  await expect(field).toHaveValue(url);
  await expect(field).toBeInViewport({ ratio: 0.99 });
  if (!isMobile) {
    const first = await drawer.getByRole('button', { name: 'All kept' }).boundingBox();
    const selected = await drawer.getByRole('button', { name: collection.title, exact: true }).boundingBox();
    expect(Math.abs(first!.y - selected!.y)).toBeLessThan(2);
  }
  await field.click();
  await expect(field).toBeFocused();
  await expect(share).toBeInViewport();
  expect(await drawer.getByRole('group', { name: 'Collections' }).evaluate(group => group.scrollWidth <= group.clientWidth)).toBe(true);
  await page.screenshot({ path: testInfo.outputPath('drawer.png') });
  if (isMobile) {
    await share.click();
    await expect(field).toHaveCount(0);
    await expect(drawer.getByText('Link copied')).toHaveCount(0);
  }
});

test('the picker offers only the selected collection link and keeps the tea saved', async ({ page }, testInfo) => {
  await prepare(page, true);
  await page.addInitScript(() => Object.defineProperty(navigator, 'share', { value: undefined }));
  await page.goto('/shop');
  await page.getByRole('button', { name: 'Stop keeping Moonlight White' }).press('Shift+Enter');
  const picker = page.getByTestId('save-picker');
  await expect(picker.getByRole('menuitemcheckbox', { name: 'No publication' })).toBeVisible();
  await expect(picker.getByRole('button', { name: 'Share No publication' })).toHaveCount(0);
  await picker.getByRole('button', { name: 'Share ' + collection.title }).click();
  const field = picker.getByRole('textbox', { name: 'Link to copy' });
  await expect(field).toHaveValue(new URL('/c/evening-teas', page.url()).href);
  await field.click();
  await expect(field).toBeFocused();
  await expect(picker.getByRole('menuitemcheckbox', { name: collection.title })).toHaveAttribute('aria-checked', 'true');
  expect(await picker.evaluate(group => group.scrollWidth <= group.clientWidth)).toBe(true);
  await page.screenshot({ path: testInfo.outputPath('picker.png') });
});
