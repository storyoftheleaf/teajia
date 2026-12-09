import { expect, test, type Page } from './fixtures';

test.use({ viewport: { width: 320, height: 690 }, launchOptions: { args: ['--mute-audio'] }, serviceWorkers: 'block' });

const slug = 'synthetic-paging';
const address = '/article/' + slug;
const savedPageKey = 'teajia_article_' + slug;
const title = 'The Paper Lantern';
const teas = Array.from({ length: 13 }, (_, i) => ({
  id: 'reference-' + i, slug: 'fictional-lot-' + (i + 1), product_name: 'Fictional lot ' + (i + 1),
}));

async function openReader(page: Page, baseURL: string, references: () => Promise<unknown[]> = async () => []) {
  const origin = new URL(baseURL).origin;
  await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
  await page.route('**/api/**', async route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    if (url.pathname === '/api/articles/' + slug) {
      return route.fulfill({ json: {
        id: slug, slug, title, layout_template: 'default', status: 'published', tags: [],
        blocks: [
          { type: 'cover', title },
          { type: 'intro', text: 'A rolled paper corner caught the light.' },
          { type: 'paragraph', text: 'The maker turned off the lamp before closing the door.' },
        ],
      } });
    }
    if (url.pathname === '/api/public/xref/articles/' + slug + '/products') {
      return route.fulfill({ json: await references() });
    }
    return route.fulfill({ json: [] });
  });
  await page.goto(address);
  await expect(page).toHaveTitle(title + ' · Teajia');
  return page.getByRole('region', { name: 'Article pages' });
}

test('an older saved index waits for pages delivered by a slow tea reference request', async ({ page, baseURL }) => {
  await page.addInitScript(key => localStorage.setItem(key, '6'), savedPageKey);
  let showReferences: (rows: typeof teas) => void = () => {};
  const delayed = new Promise<typeof teas>(resolve => { showReferences = resolve; });
  const track = await openReader(page, baseURL!, () => delayed);
  await expect(track.locator(':scope > section')).toHaveCount(5);
  await expect(page.getByRole('slider', { name: 'Reading progress' })).toHaveAttribute('aria-valuenow', '1');
  expect(await page.evaluate(key => localStorage.getItem(key), savedPageKey)).toBe('6');
  showReferences(teas);
  await expect(track.locator(':scope > section')).toHaveCount(8);
  await expect.poll(() => track.evaluate(el => Math.round(el.scrollLeft / el.clientWidth))).toBe(6);
  await expect(page.getByRole('link', { name: 'Fictional lot 13' })).toBeInViewport();
  await expect.poll(() => page.evaluate(key => localStorage.getItem(key), savedPageKey)).toBe('6');
});

test('manual paging takes precedence when the saved reference section arrives late', async ({ page, baseURL }) => {
  await page.addInitScript(key => localStorage.setItem(key, '6'), savedPageKey);
  let showReferences: (rows: typeof teas) => void = () => {};
  const delayed = new Promise<typeof teas>(resolve => { showReferences = resolve; });
  const track = await openReader(page, baseURL!, () => delayed);
  await page.keyboard.press('ArrowRight');
  await expect.poll(() => track.evaluate(el => Math.round(el.scrollLeft / el.clientWidth))).toBe(1);
  showReferences(teas);
  await expect(track.locator(':scope > section')).toHaveCount(8);
  await expect(page.getByRole('slider', { name: 'Reading progress' })).toHaveAttribute('aria-valuenow', '2');
});

test('the reader and its keyboard controls work when saved-page storage is blocked', async ({ page, baseURL }) => {
  await page.addInitScript(key => {
    for (const method of ['getItem', 'setItem'] as const) {
      const original = Storage.prototype[method];
      Object.defineProperty(Storage.prototype, method, {
        value(item: string, value?: string) {
          if (item === key) throw new DOMException('Storage unavailable.', 'SecurityError');
          return method === 'getItem'
            ? (original as Storage['getItem']).call(this, item)
            : (original as Storage['setItem']).call(this, item, value!);
        },
      });
    }
  }, savedPageKey);
  const track = await openReader(page, baseURL!);
  await page.keyboard.press('ArrowRight');
  await expect.poll(() => track.evaluate(el => Math.round(el.scrollLeft / el.clientWidth))).toBe(1);
});

test('Space activates the focused Share button and paging stays put behind the sheet', async ({ page, baseURL }, info) => {
  const track = await openReader(page, baseURL!);
  const share = page.getByRole('button', { name: 'Share', exact: true });
  await share.focus();
  await page.keyboard.press('Space');
  const dialog = page.getByTestId('share-panel');
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Close' })).toBeFocused();
  await expect(dialog.getByRole('img', { name: 'The image that will be shared' })).toBeVisible();
  await page.screenshot({ path: info.outputPath('keyboard-share.png') });
  await page.keyboard.press('Shift+Tab');
  expect(await dialog.evaluate(el => el.contains(document.activeElement))).toBe(true);
  await page.keyboard.press('ArrowRight');
  await expect.poll(() => track.evaluate(el => el.scrollLeft)).toBe(0);
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(share).toBeFocused();
});

test('a page number from a longer old edition keeps valid controls on the cover', async ({ page, baseURL }) => {
  await page.addInitScript(key => localStorage.setItem(key, '9999'), savedPageKey);
  const track = await openReader(page, baseURL!);
  await expect(page.getByRole('slider', { name: 'Reading progress' })).toHaveAttribute('aria-valuenow', '1');
  await expect.poll(() => track.evaluate(el => el.scrollLeft)).toBe(0);
  await page.keyboard.press('ArrowRight');
  await expect.poll(() => track.evaluate(el => Math.round(el.scrollLeft / el.clientWidth))).toBe(1);
});

test('the reading progress slider handles Home, End, and vertical arrow keys', async ({ page, baseURL }) => {
  const track = await openReader(page, baseURL!);
  const slider = page.getByRole('slider', { name: 'Reading progress' });
  await slider.focus();
  for (const [key, expected] of [['End', 4], ['ArrowDown', 3], ['Home', 0], ['ArrowUp', 1]] as const) {
    await page.keyboard.press(key);
    await expect.poll(() => track.evaluate(el => Math.round(el.scrollLeft / el.clientWidth))).toBe(expected);
    await expect(slider).toHaveAttribute('aria-valuenow', String(expected + 1));
  }
});

test('rapid keyboard turns count each page before a smooth scroll settles', async ({ page, baseURL }) => {
  const track = await openReader(page, baseURL!);
  const slider = page.getByRole('slider', { name: 'Reading progress' });
  await expect(slider).toHaveAttribute('aria-valuenow', '1');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await expect(slider).toHaveAttribute('aria-valuenow', '4');
  await expect.poll(() => track.evaluate(el => Math.round(el.scrollLeft / el.clientWidth))).toBe(3);
});

test('rotating the narrow reader preserves the selected page and its stored index', async ({ page, baseURL }) => {
  const track = await openReader(page, baseURL!, async () => teas);
  const slider = page.getByRole('slider', { name: 'Reading progress' });
  await expect(slider).toHaveAttribute('aria-valuemax', '8');
  await slider.focus();
  await page.keyboard.press('End');
  const index = () => track.evaluate(el => Math.round(el.scrollLeft / el.clientWidth));
  await expect.poll(index).toBe(7);
  await page.setViewportSize({ width: 690, height: 320 });
  await expect.poll(index).toBe(7);
  await expect(slider).toHaveAttribute('aria-valuenow', '8');
  await page.setViewportSize({ width: 320, height: 690 });
  await expect.poll(index).toBe(7);
  await expect.poll(() => page.evaluate(key => localStorage.getItem(key), savedPageKey)).toBe('7');
  await expect(slider).toHaveAttribute('aria-valuenow', '8');
});


test('rotating during a smooth page turn keeps the requested page', async ({ page, baseURL }) => {
  const track = await openReader(page, baseURL!, async () => teas);
  const slider = page.getByRole('slider', { name: 'Reading progress' });
  await expect(slider).toHaveAttribute('aria-valuemax', '8');
  await slider.focus();
  await page.keyboard.press('End');
  await page.setViewportSize({ width: 690, height: 320 });
  await expect.poll(() => track.evaluate(el => Math.round(el.scrollLeft / el.clientWidth))).toBe(7);
  await expect(slider).toHaveAttribute('aria-valuenow', '8');
});
