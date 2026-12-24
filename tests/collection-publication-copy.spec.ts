import { test, expect, type Page } from './fixtures';
import { injectAuth, mockInventoryApi, MOCK_PRODUCTS } from './helpers/inventoryMocks';

const tea = MOCK_PRODUCTS[1];
const collection = { id: 'spring', title: 'Spring tasting', status: 'active' };
const editor = '/admin/collections/' + collection.id;
const active = { id: 'open', slug: 'open-link', target_type: 'person', recipients: [], published_at: '2026-03-14', view_count: 0 };
const personal = { ...active, id: 'personal', slug: 'for-guest', recipients: [{ name: 'Sample guest' }] };

test.beforeEach(async ({ page }) => {
  await page.route(url => !['127.0.0.1', 'localhost'].includes(url.hostname), route => route.abort());
  await page.route('**/api/**', route => route.fulfill({ json: [] }));
  await injectAuth(page);
  await mockInventoryApi(page);
  await page.route('**/api/products', route => route.fulfill({ json: [tea] }));
  await page.route('**/api/admin/sends/collection/*', route => route.fulfill({ json: { kind: 'collection', opens: { times: 0 }, teas: [], orders: [], kept_by: [] } }));
  await page.addInitScript(() => Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined }));
});

async function mockCollection(page: Page, publications: object[]) {
  const requests: unknown[] = [];
  const items = [{ id: 'item', product_id: tea.id, product_name: tea.product_name, product_type: tea.type, stock_grams: tea.stock_grams }];
  await page.route('**/api/collections', route => route.fulfill({ json: route.request().method() === 'POST' ? { id: collection.id } : { collections: [] } }));
  await page.route('**/api/collections/spring', route => route.fulfill({ json: { collection, items, publications } }));
  await page.route('**/api/collections/spring/publications', route => {
    requests.push(route.request().postDataJSON());
    return route.fulfill({ json: { id: 'new', slug: 'new-publication' } });
  });
  return requests;
}

async function manualLink(page: Page, slug: string) {
  const field = page.getByRole('textbox', { name: 'Link to copy' });
  await expect(field).toBeVisible();
  const url = await field.inputValue();
  expect(new URL(url).pathname).toBe('/c/' + slug);
  await field.click();
  expect(await field.evaluate((node: HTMLInputElement) => node.value.slice(node.selectionStart!, node.selectionEnd!))).toBe(url);
  expect(await field.evaluate(node => node.parentElement!.parentElement!.scrollWidth <= node.parentElement!.parentElement!.clientWidth)).toBe(true);
  return url;
}

async function allowClipboard(page: Page) {
  await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', { value: {
    writeText: async (url: string) => { document.body.dataset.copied = url; },
  } }));
}

test('Copy link reuses a new open link on retry while the publication list is stale', async ({ page }, testInfo) => {
  const requests = await mockCollection(page, [personal, { ...active, unpublished_at: '2026-03-15' }]);
  await page.goto(editor);
  const button = page.getByRole('button', { name: 'Copy link' }).filter({ hasText: 'Copy link' });
  await button.click();
  const url = await manualLink(page, 'new-publication');
  await page.screenshot({ path: testInfo.outputPath('open-link.png') });
  await allowClipboard(page);
  await button.click();
  await expect(page.getByRole('button', { name: 'Copied' })).toBeVisible();
  await expect(page.locator('body')).toHaveAttribute('data-copied', url);
  await expect(page.getByRole('textbox', { name: 'Link to copy' })).toHaveCount(0);
  expect(requests).toEqual([{ target_type: 'person', recipients: [] }]);
});

test('Each active link copies its own URL and unpublishing removes the fallback', async ({ page }, testInfo) => {
  const guest = { ...personal, unpublished_at: null as string | null };
  const publications = [guest, active, { ...active, id: 'shop', slug: 'shop', target_type: 'store' }];
  const requests = await mockCollection(page, publications);
  await page.route('**/api/collections/spring/publications/personal', route => {
    guest.unpublished_at = '2026-03-15';
    return route.fulfill({ json: { ok: true } });
  });
  await page.goto(editor);
  await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', { configurable: true, value: {
    writeText: async () => { throw new DOMException('Denied', 'NotAllowedError'); },
  } }));
  const row = page.getByRole('listitem').filter({ hasText: 'Sample guest' });
  await row.getByRole('button', { name: 'Copy link' }).click();
  await manualLink(page, personal.slug);
  await page.screenshot({ path: testInfo.outputPath('recipient-link.png') });
  const primary = page.getByRole('button', { name: 'Copy link' }).filter({ hasText: 'Copy link' });
  await primary.click();
  await manualLink(page, active.slug);
  await row.getByRole('button', { name: 'Copy link' }).click();
  await manualLink(page, personal.slug);
  await row.getByRole('button', { name: 'Unpublish' }).click();
  await expect(row).toContainText('unpublished');
  await expect(page.getByRole('textbox', { name: 'Link to copy' })).toHaveCount(0);
  await expect(page.getByTitle('Copy link', { exact: true })).toHaveCount(1);
  expect(requests).toEqual([]);
});

test('A delayed open link cannot overwrite a newer recipient copy', async ({ page }) => {
  const requests = await mockCollection(page, [personal]);
  let release!: () => void;
  const pending = new Promise<void>(resolve => { release = resolve; });
  await page.route('**/api/collections/spring/publications', async route => {
    await pending;
    await route.fallback();
  });
  await page.goto(editor);
  await allowClipboard(page);
  const primary = page.getByRole('button', { name: 'Copy link' }).filter({ hasText: 'Copy link' });
  await primary.click();
  try {
    await page.getByRole('listitem').filter({ hasText: 'Sample guest' }).getByRole('button', { name: 'Copy link' }).click();
    await expect(page.locator('body')).toHaveAttribute('data-copied', /\/c\/for-guest$/);
  } finally {
    release();
  }
  await expect(primary).toBeEnabled();
  await expect(page.locator('body')).toHaveAttribute('data-copied', /\/c\/for-guest$/);
  await primary.click();
  await expect(page.locator('body')).toHaveAttribute('data-copied', /\/c\/new-publication$/);
  expect(requests).toHaveLength(1);
});

for (const entry of ['Stock', 'Editor']) {
  test(entry + ' success card retries the issued link without republishing', async ({ page, isMobile }, testInfo) => {
    const requests = await mockCollection(page, []);
    if (entry === 'Stock') {
      await page.goto('/admin/stock?panel=' + tea.id);
      if (isMobile) {
        await page.getByRole('button', { name: 'Share this tea', exact: true }).click();
      } else {
        await page.getByRole('button', { name: 'Close product panel' }).click();
        await page.getByTestId('stock-tea-rail').getByRole('button', { name: 'Share', exact: true }).click();
      }
      await page.getByPlaceholder('e.g. Spring 2026 for Saskia').fill(collection.title);
    } else {
      await page.goto(editor);
      await page.getByRole('button', { name: /Or send to a specific person/ }).click();
    }
    const recipient = page.getByPlaceholder('Type a name, or add someone new');
    await recipient.fill('Sample guest');
    await recipient.press('Enter');
    await page.getByRole('button', { name: entry === 'Stock' ? 'Create & share' : 'Send link' }).click();
    const copy = page.getByRole('button', { name: 'Copy', exact: true });
    await copy.click();
    const url = await manualLink(page, 'new-publication');
    const field = page.getByRole('textbox', { name: 'Link to copy' });
    expect(await field.evaluate(node => node.clientWidth >= node.parentElement!.parentElement!.clientWidth - 2)).toBe(true);
    await page.screenshot({ path: testInfo.outputPath(entry + '-publication.png') });
    await allowClipboard(page);
    await copy.click();
    await expect(page.getByRole('button', { name: 'Copied', exact: true })).toBeVisible();
    await expect(page.locator('body')).toHaveAttribute('data-copied', url);
    await expect(page.getByRole('textbox', { name: 'Link to copy' })).toHaveCount(0);
    expect(requests).toEqual([{ target_type: 'person', recipients: personal.recipients }]);
  });
}
