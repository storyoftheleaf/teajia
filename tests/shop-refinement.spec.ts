import { expect, test, type Page } from './fixtures';
import { injectAuth } from './helpers/inventoryMocks';

const PRODUCTS = [
  {
    id: 'tea-1',
    type: 'White',
    product_name: 'Moonlight White',
    year: '2024',
    origin_country: 'China',
    origin_region: 'Fujian',
    retail_price_per_gram_usd: 0.15,
    stock_grams: 200,
    description: 'Soft florals with a clean finish.',
    status: 'Active',
    is_curated: 1,
    tasting: { flavor: ['floral'] },
    tasting_source: 'owner',
  },
  {
    id: 'tea-2',
    type: 'Shou',
    product_name: 'Grounded Shou',
    year: '2018',
    origin_country: 'China',
    origin_region: 'Yunnan',
    retail_price_per_gram_usd: 0.32,
    stock_grams: 300,
    description: 'Deep and settled.',
    status: 'Active',
    tasting: { feeling: ['grounding'] },
    tasting_source: 'owner',
  },
  {
    id: 'tea-past',
    type: 'Green',
    product_name: 'Spring Green',
    year: '2023',
    origin_country: 'China',
    origin_region: 'Zhejiang',
    retail_price_per_gram_usd: 0.2,
    stock_grams: 0,
    description: 'A finished spring lot.',
    status: 'Active',
  },
  {
    id: 'ware-1',
    type: 'Teaware',
    product_name: 'Field Gaiwan',
    retail_price_per_gram_usd: 0,
    fixed_retail_price_usd: 28,
    stock_grams: 0,
    quantity_units: 3,
    description: 'A quiet porcelain brewing vessel.',
    material: 'Porcelain',
    teaware_category: 'pot',
    status: 'Active',
  },
];

async function mockPublicShop(page: Page, products = PRODUCTS, rates = [
  { currency: 'USD', rate_to_usd: 1, last_updated: new Date().toISOString() },
]) {
  await page.route('**/api/**', async route => {
    const url = route.request().url();
    if (url.includes('/api/media/')) return route.fallback();
    const item = products.find(product => new URL(url).pathname === '/api/products/public/' + product.id);
    if (item) return route.fulfill({ json: item });
    if (url.includes('/api/products/public')) {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(products) });
      return;
    }
    if (url.includes('/api/auth/')) {
      await route.fulfill({ status: 401, contentType: 'application/json', body: JSON.stringify({ error: 'Unauthorized' }) });
      return;
    }
    const body = url.includes('/api/network/stores') ? { stores: [] }
      : url.includes('/api/rates') ? rates
        : [];
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
  });
}

test('all shop shelves are distinct and reachable with a four-letter currency on a phone', async ({ page }) => {
  const last_updated = new Date().toISOString();
  const teas = Array.from({ length: 12 }, (_, i) => ({ ...PRODUCTS[0], id: 'shelf-' + i, product_name: 'Spring white ' + i }));
  await mockPublicShop(page, teas, [{ currency: 'USD', rate_to_usd: 1, last_updated }, { currency: 'Yuan', rate_to_usd: 7, last_updated }]);
  await page.addInitScript(() => localStorage.setItem('teajia-storage', JSON.stringify({
    version: 6, state: { currency: 'Yuan', hasCurrencyPreference: true },
  })));
  await page.goto('/shop');
  const shelves = page.getByRole('tablist', { name: 'Shop shelves' });
  await expect(page.getByRole('button', { name: /Prices in Yuan/ })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  for (const width of [320, 360, 375, 390]) {
    await page.setViewportSize({ width, height: 680 });
    const placement = await shelves.evaluate(list => {
      const bounds = list.getBoundingClientRect();
      const words = [...list.querySelectorAll('button')].map(item => item.getBoundingClientRect());
      return {
        visible: words.every(word => word.left >= bounds.left && word.right <= bounds.right + 1),
        distinct: words.every((word, i) => i === 0 || word.left - words[i - 1].right >= 8),
      };
    });
    expect(placement, String(width)).toEqual({ visible: true, distinct: true });
    const bar = page.getByTestId('shop-bar');
    const heading = page.locator('.tea-ledger-shop .tea-ledger-head').first();
    await expect.poll(async () => {
      const gap = await heading.evaluate(node => parseFloat(getComputedStyle(node).top));
      const bottom = await bar.evaluate(node => node.getBoundingClientRect().bottom);
      return Math.abs(gap - bottom);
    }).toBeLessThanOrEqual(1);
    // The three live shelves fit together. The test preview also exposes Sets.
    if (await shelves.getByRole('tab').count() === 3 || width >= 360) {
      expect((await bar.boundingBox())!.height, `Shop at ${width}px`).toBeLessThanOrEqual(50);
    }
    // Place the heading just inside its sticky region after each resize.
    // Its background needs to appear at the current toolbar edge.
    await page.evaluate(() => {
      const marker = document.querySelector('.tea-ledger-shop .tea-ledger-group')!;
      const title = marker.querySelector('.tea-ledger-head')!;
      const gap = parseFloat(getComputedStyle(title).top);
      const y = marker.getBoundingClientRect().top + parseFloat(getComputedStyle(marker).paddingTop);
      window.scrollBy({ top: y - gap + 4, behavior: 'instant' });
    });
    await expect(heading).toHaveAttribute('data-held', 'true');
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
    await expect(heading).not.toHaveAttribute('data-held');
  }
});

test('keeps only Edit in the owner’s slim top row and the tea actions in the ribbon', async ({ page, isMobile }) => {
  await mockPublicShop(page);
  await injectAuth(page);
  await page.route('**/api/products', route => route.fulfill({ json: PRODUCTS }));
  const ownerName = 'Adrian Rasmussen with a deliberately long display name';
  await page.route('**/api/auth/me', route => route.fulfill({
    json: { id: 'test-admin-uid', name: ownerName, role: 'owner' },
  }));
  if (isMobile) await page.setViewportSize({ width: 320, height: 800 });

  await page.goto('/shop/product/tea-1');
  const actions = page.getByRole('group', { name: 'With this tea' });
  await expect(actions.getByRole('button')).toHaveText(['Taste', 'Keep', 'Share']);
  // A tea's tasting lives in its facts box now (Adrian, 2026-12-15).
  await expect(page.getByTestId('tea-cup').getByRole('button', { name: 'Taste' })).toBeVisible();
  const bar = page.locator('.tea-product-nav-end');
  // The name lives on the bottom bar's person icon; the top row keeps Edit only.
  await expect(bar.getByRole('button', { name: ownerName })).toHaveCount(0);
  await expect(page.locator('.tea-product-plaque').getByRole('button', { name: /edit/i })).toHaveCount(0);
  const layout = await bar.evaluate(end => {
    const nav = end.closest('.tea-product-nav')!;
    return {
      overflow: nav.scrollWidth - nav.clientWidth,
      height: nav.getBoundingClientRect().height,
      ribbonTops: Array.from(document.querySelectorAll('.tea-product-ribbon button')).map(button => button.getBoundingClientRect().top),
    };
  });
  expect(new Set(layout.ribbonTops).size).toBe(1);
  expect(layout.overflow).toBeLessThanOrEqual(1);
  expect(layout.height).toBeLessThanOrEqual(40);
  await bar.getByRole('button', { name: 'Edit', exact: true }).click();
  await expect(page.getByRole('textbox', { name: 'Tea name', exact: true })).toHaveValue('Moonlight White');
});

test('a tap on Save saves and says so in the row; the picker holds Likes, the person’s collections and Share', async ({ page }) => {
  await mockPublicShop(page);
  await injectAuth(page);
  await page.route('**/api/auth/me', route => route.fulfill({ json: { id: 'test-admin-uid', name: 'Mia', role: 'user' } }));
  let held = ['tea-2'];
  const writes: string[] = [];
  await page.route('**/api/me/collections**', route => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (request.method() === 'GET') {
      return route.fulfill({ json: { collections: [
        { id: 'col-made', slug: 'evening', source: 'made', title: 'Evening teas', item_count: held.length, thumbnails: [], product_ids: held },
        { id: 'col-got', slug: 'from-adrian', source: 'received', title: 'From Adrian', item_count: 1, thumbnails: [], product_ids: ['tea-1'] },
      ] } });
    }
    writes.push(`${request.method()} ${path} ${request.postData() ?? ''}`);
    if (path.endsWith('/items')) held = [...held, 'tea-1'];
    return route.fulfill({ status: 201, json: { ok: true, added: true, item_count: held.length } });
  });
  // No share sheet here, so Share copies the link.
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.addInitScript(() => Object.defineProperty(navigator, 'share', { value: undefined, configurable: true }));
  await page.goto('/shop', { waitUntil: 'domcontentloaded' });

  // A tap is only a save.
  const picker = page.getByTestId('save-picker');
  await page.getByRole('button', { name: 'Keep Grounded Shou', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Stop keeping Grounded Shou', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(picker).toHaveCount(0);

  // The tap is answered with one line in the tea's own row, which leads on to the picker.
  const note = page.getByRole('status').filter({ hasText: 'Add to a collection' });
  await expect(note).toHaveCount(1);
  await expect(note).toContainText('Kept');
  await page.locator('[data-tea-ledger-row]').filter({ hasText: 'Grounded Shou' }).getByRole('button', { name: 'Add to a collection', exact: true }).click();
  await expect(page).toHaveURL(/\/shop$/);
  await expect(picker).toBeVisible();
  await expect(note).toHaveCount(0);
  // Likes first, then only the collections the person made.
  const likes = picker.getByRole('menuitemcheckbox', { name: 'Kept' });
  const evening = picker.getByRole('menuitemcheckbox', { name: 'Evening teas' });
  await expect(picker.getByRole('menuitemcheckbox')).toHaveCount(2);
  await expect(likes).toHaveAttribute('aria-checked', 'true');
  await expect(evening).toHaveAttribute('aria-checked', 'true');
  await expect(picker.getByRole('menuitem', { name: 'New collection' })).toBeVisible();
  // Share gives the collection's own link.
  await picker.getByRole('button', { name: 'Share Evening teas', exact: true }).click();
  await expect(picker.getByText('Link copied')).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(/\/c\/evening$/);
  await page.keyboard.press('Escape');
  await expect(picker).toHaveCount(0);

  // Unsaving says nothing, and a second save shows one line, not two.
  await page.getByRole('button', { name: 'Stop keeping Grounded Shou', exact: true }).click();
  await expect(note).toHaveCount(0);
  await page.getByRole('button', { name: 'Keep Grounded Shou', exact: true }).click();
  await page.getByRole('button', { name: 'Keep Moonlight White', exact: true }).click();
  await expect(note).toHaveCount(1);
  await page.getByRole('button', { name: 'Stop keeping Moonlight White', exact: true }).click();
  await expect(note).toHaveCount(0);

  // Holding opens the picker and does not save by itself.
  // By class, not role: while the sheet is open on a phone the page behind it is hidden from the accessibility tree.
  const tile = page.locator('button.tea-save-tile[aria-label$="Moonlight White"]');
  const box = (await tile.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await expect(picker).toBeVisible();
  await page.mouse.up();
  await expect(tile).toHaveAttribute('aria-pressed', 'false');
  await expect(likes).toHaveAttribute('aria-checked', 'false');
  await expect(evening).toHaveAttribute('aria-checked', 'false');

  // Choosing a collection puts the tea in it and saves it too.
  await evening.click();
  await expect(evening).toHaveAttribute('aria-checked', 'true');
  await expect(likes).toHaveAttribute('aria-checked', 'true');
  expect(writes).toEqual(['POST /api/me/collections/col-made/items {"product_id":"tea-1"}']);
  await expect(tile).toHaveAttribute('aria-pressed', 'true');
  // Likes is the save itself: taking the tick off unsaves.
  await likes.click();
  await expect(tile).toHaveAttribute('aria-pressed', 'false');
  await page.keyboard.press('Escape');
  await expect(picker).toHaveCount(0);

  // The same picker by right-click and by Shift+Enter, and from it the way to the collections.
  await tile.click({ button: 'right' });
  await expect(picker).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(picker).toHaveCount(0);
  await tile.focus();
  await page.keyboard.press('Shift+Enter');
  await expect(picker).toBeVisible();
  await picker.getByRole('link', { name: 'Your collections' }).click();
  await expect(page).toHaveURL(/tab=collection/);
  // After the fact: the Likes drawer offers the same Share on each collection.
  await expect(page.getByTestId('shop-bar').getByRole('button', { name: 'Share Evening teas', exact: true })).toBeVisible();
});

test('keeping a tea leaves its confirmation and collection action on one clear line', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await mockPublicShop(page);
  await injectAuth(page);
  await page.route('**/api/auth/me', route => route.fulfill({ json: { id: 'test-admin-uid', name: 'Mia', role: 'user' } }));

  // A list row and the short message on a tea's own page share the same words.
  for (const path of ['/shop', '/shop/product/tea-1']) {
    await page.goto(path);
    const fromRow = path === '/shop';
    const keep = fromRow ? page.getByRole('button', { name: 'Keep Grounded Shou' })
      : page.getByRole('group', { name: 'With this tea' }).getByRole('button', { name: 'Keep' });
    await expect(keep).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    await keep.click();
    const note = page.getByRole('status').filter({ hasText: 'Add to a collection' });
    await expect(note.getByText('Kept for you', { exact: true })).toBeVisible();
    const fit = await note.evaluate(el => {
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      const words = document.createRange();
      const lines: DOMRect[] = [];
      while (walker.nextNode()) {
        if (!walker.currentNode.textContent?.trim()) continue;
        words.selectNodeContents(walker.currentNode);
        lines.push(...Array.from(words.getClientRects()));
      }
      const above = el.closest('[data-save-slot]')?.previousElementSibling;
      return {
        count: lines.length,
        aligned: Math.max(...lines.map(r => r.top)) - Math.min(...lines.map(r => r.top)) <= 2,
        fits: lines.every(r => r.left >= 0 && r.right <= innerWidth),
        separate: !above || el.getBoundingClientRect().top >= above.getBoundingClientRect().bottom,
      };
    });
    expect(fit).toEqual({ count: 2, aligned: true, fits: true, separate: true });
    await note.getByRole('button', { name: 'Add to a collection' }).click();
    await expect(page.getByTestId('save-picker')).toBeVisible();
  }
});

test('a tea page keeps both save controls in reach with doubled text at 320 pixels', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await mockPublicShop(page);
  await injectAuth(page);
  await page.route('**/api/auth/me', route => route.fulfill({ json: { id: 'test-admin-uid', name: 'Mia', role: 'user' } }));
  await page.goto('/shop/product/tea-1');
  const keep = page.getByRole('group', { name: 'With this tea' }).getByRole('button', { name: 'Keep' });
  await expect(keep).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await keep.press('Enter');
  const note = page.getByRole('status').filter({ hasText: 'Kept for you' });
  const action = note.getByRole('button', { name: 'Add to a collection' });
  const dismiss = note.getByRole('button', { name: 'Dismiss notification' });
  // Double just the text. A fixed notification can lose the end of a label
  // without increasing the page's scroll width.
  for (const label of [note.getByText('Kept for you', { exact: true }), action]) {
    await label.evaluate(el => {
      el.style.fontSize = parseFloat(getComputedStyle(el).fontSize) * 2 + 'px';
      el.style.lineHeight = '1.35';
    });
  }
  await expect(dismiss).toBeInViewport({ ratio: 0.99 });
  const fits = await note.evaluate(el => {
    const frame = el.getBoundingClientRect();
    const nodes = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    const range = document.createRange();
    while (nodes.nextNode()) {
      if (!nodes.currentNode.textContent?.trim()) continue;
      range.selectNodeContents(nodes.currentNode);
      for (const r of Array.from(range.getClientRects())) {
        if (r.left < Math.max(0, frame.left) - 1 || r.right > Math.min(innerWidth, frame.right) + 1) return false;
      }
    }
    return true;
  });
  expect(fits).toBe(true);
  await dismiss.click({ trial: true });
  await action.press('Enter');
  await expect(page.getByTestId('save-picker')).toBeVisible();
});

test('a long collection picker shows a failed add and the newly checked collection without searching', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await mockPublicShop(page);
  await injectAuth(page);
  await page.route('**/api/auth/me', route => route.fulfill({ json: { id: 'test-admin-uid', name: 'Mia', role: 'user' } }));
  const title = 'Winter teas to try with friends on an early morning walk';
  const collections = Array.from({ length: 10 }, (_, i) => ({
    id: 'col-' + i, slug: 'spring-' + i, title: 'Spring teas ' + i,
    source: 'made', item_count: 1, product_ids: ['tea-2'], thumbnails: [],
  }));
  await page.route('**/api/me/collections**', route => {
    const req = route.request();
    if (req.method() === 'GET') return route.fulfill({ json: { collections } });
    if (req.url().endsWith('/make')) {
      const { title, product_ids } = req.postDataJSON();
      collections.unshift({ ...collections[0], id: 'col-winter', slug: 'winter', title, product_ids });
      return route.fulfill({ status: 201, json: { id: 'col-winter', slug: 'winter', item_count: 1, left_out: 0 } });
    }
    return route.fulfill({ status: 400, json: { error: 'Make a collection from one shop at a time' } });
  });
  await page.goto('/shop', { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: 'Keep Moonlight White', exact: true }).click();
  await page.getByRole('status').getByRole('button', { name: 'Add to a collection' }).click();
  const picker = page.getByTestId('save-picker');
  const first = picker.getByRole('menuitemcheckbox', { name: 'Spring teas 0' });
  await first.click();
  await expect(picker.getByRole('alert')).toBeInViewport({ ratio: 0.99 });
  await expect(first).toBeInViewport({ ratio: 0.99 });
  await picker.getByRole('menuitem', { name: 'New collection' }).click();
  await picker.getByRole('textbox', { name: 'Collection name' }).fill(title);
  await picker.getByRole('button', { name: 'Make', exact: true }).click();
  const created = picker.getByRole('menuitemcheckbox', { name: title });
  await expect(created).toHaveAttribute('aria-checked', 'true');
  await expect(created).toBeInViewport({ ratio: 0.99 });
  await expect(picker.getByRole('alert')).toHaveCount(0);
});

test('a collection made during a failed list refresh stays confirmed without a second creation', async ({ page, isMobile }) => {
  if (isMobile) await page.setViewportSize({ width: 320, height: 568 });
  await mockPublicShop(page);
  await injectAuth(page);
  await page.route('**/api/auth/me', route => route.fulfill({ json: { id: 'test-admin-uid', name: 'Mia', role: 'user' } }));
  const title = 'Late spring teas';
  let creates = 0;
  let offline = true;
  await page.route('**/api/me/collections**', route => {
    if (route.request().method() === 'POST') {
      creates++;
      return route.fulfill({ status: 201, json: { id: 'made', slug: 'spring', item_count: 1, left_out: 0 } });
    }
    if (creates && offline) return route.fulfill({ status: 503, json: { error: 'Connection interrupted' } });
    return route.fulfill({ json: { collections: creates ? [{
      id: 'made', title, source: 'made', product_ids: ['tea-1'],
    }] : [] } });
  });
  await page.goto('/shop');
  await page.getByRole('button', { name: 'Keep Moonlight White', exact: true }).click();
  await page.getByRole('button', { name: 'Add to a collection' }).click();
  const picker = page.getByTestId('save-picker');
  await picker.getByRole('menuitem', { name: 'New collection' }).click();
  await picker.getByRole('textbox', { name: 'Collection name' }).fill(title);
  await picker.getByRole('button', { name: 'Make', exact: true }).click();
  const refresh = picker.getByRole('button', { name: 'Refresh list' });
  await expect(refresh).toBeInViewport({ ratio: 0.99 });
  await expect(picker.getByRole('status')).toContainText('“Late spring teas” was created.');
  offline = false;
  await refresh.click();
  await expect(picker.getByRole('menuitemcheckbox', { name: title })).toHaveAttribute('aria-checked', 'true');
  await expect(refresh).toHaveCount(0);
  expect(creates).toBe(1);
});

test('the desktop collection menu stays in reach when a long list loads after it opens', async ({ page, browserName }) => {
  await page.setViewportSize({ width: 1280, height: 768 });
  const teas = Array.from({ length: 15 }, (_, i) => ({ ...PRODUCTS[0], id: 'tea-' + i, product_name: 'Moonlight White ' + i }));
  await mockPublicShop(page, teas);
  await injectAuth(page);
  await page.route('**/api/auth/me', route => route.fulfill({ json: { id: 'test-admin-uid', name: 'Mia', role: 'user' } }));
  const collections = Array.from({ length: 12 }, (_, i) => ({
    id: 'col-' + i, slug: 'spring-' + i, title: 'Spring teas ' + i,
    source: 'made', item_count: 1, product_ids: ['tea-2'], thumbnails: [],
  }));
  let release!: () => void;
  const ready = new Promise<void>(resolve => { release = resolve; });
  await page.route('**/api/me/collections**', async route => {
    await ready;
    await route.fulfill({ json: { collections } });
  });
  await page.goto('/shop', { waitUntil: 'domcontentloaded' });
  const tile = page.getByRole('button', { name: 'Keep Moonlight White 7', exact: true });
  await tile.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
  await tile.press('Shift+Enter');
  const picker = page.getByTestId('save-picker');
  const menu = page.getByRole('menu').filter({ has: picker });
  // Let the short menu settle before returning the collection rows.
  const create = picker.getByRole('menuitem', { name: 'New collection' });
  await create.click({ trial: true });
  release();
  await expect(picker.getByRole('menuitemcheckbox')).toHaveCount(collections.length + 1);
  await expect(menu).toBeInViewport({ ratio: 0.99 });
  const title = menu.getByText('Moonlight White 7', { exact: true });
  expect(await title.evaluate(el => el.scrollHeight <= el.clientHeight)).toBe(true);
  await expect(picker.getByRole('menuitemcheckbox', { name: 'Kept' })).toBeFocused();
  const tab = browserName === 'webkit' ? 'Alt+Tab' : 'Tab';
  await page.keyboard.press(tab);
  await expect(picker.getByRole('menuitemcheckbox', { name: 'Spring teas 0' })).toBeFocused();
  await create.press(tab);
  const last = picker.getByRole('link', { name: 'Your collections' });
  await expect(last).toBeFocused();
  await expect(last).toBeInViewport({ ratio: 0.99 });
  await page.setViewportSize({ width: 1280, height: 640 });
  await expect(last).toBeInViewport({ ratio: 0.99 });
  await page.keyboard.press('Escape');
  await expect(tile).toBeFocused();
});

test('a guest who holds Save gets what a tap gives: the tea is saved and no picker opens', async ({ page }) => {
  await mockPublicShop(page);
  await page.goto('/shop', { waitUntil: 'domcontentloaded' });
  const tile = page.getByRole('button', { name: 'Keep Moonlight White', exact: true });
  const box = (await tile.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(700);
  await page.mouse.up();
  await expect(page.getByRole('button', { name: 'Stop keeping Moonlight White', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('save-picker')).toHaveCount(0);
  // A tap by a guest saves and says nothing more.
  await page.getByRole('button', { name: 'Keep Grounded Shou', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Stop keeping Grounded Shou', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Add to a collection' })).toHaveCount(0);
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('loads stored product photos in the gallery and enlarged viewer', async ({ page }) => {
  const galleryImages: Record<string, { image_url: string; additional_images?: string[] }> = {
    'tea-1': {
      image_url: 'https://media.teajia.co/gallery/moonlight.jpg',
      additional_images: ['https://media.teajia.co/gallery/moonlight-side.jpg?v=2'],
    },
    'ware-1': { image_url: 'https://media.teajia.co/gallery/gaiwan.jpg' },
  };
  await mockPublicShop(page, PRODUCTS.map(product => ({ ...product, ...galleryImages[product.id] })));
  await page.route('https://media.teajia.co/gallery/**', route => route.fulfill({ status: 404 }));

  const photos = [
    // A tea page puts one photo in the large place; a small one tapped shows there and the row stays put (AlcoveGallery, look 2).
    { id: 'tea-1', name: 'Moonlight White', label: 'View Moonlight White larger', path: '/api/media/gallery/moonlight.jpg' },
    { id: 'tea-1', name: 'Moonlight White', label: 'View Moonlight White larger', path: '/api/media/gallery/moonlight-side.jpg?v=2', swapIn: 'Show photo 2 of 2 in the large place' },
    { id: 'ware-1', name: 'Field Gaiwan', label: 'Enlarge photo 1 of Field Gaiwan', path: '/api/media/gallery/gaiwan.jpg' },
  ];
  for (const photo of photos) {
    await page.goto(`/shop/product/${photo.id}`);
    const thumbnail = page.getByRole('button', { name: photo.label });
    if ('swapIn' in photo) await page.getByRole('button', { name: photo.swapIn, exact: true }).click();
    const source = new URL(photo.path, page.url()).href;
    const image = thumbnail.getByRole('img');
    await thumbnail.scrollIntoViewIfNeeded();
    await expect(image).toHaveJSProperty('currentSrc', source);
    await expect.poll(() => image.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);
    await thumbnail.click();
    const enlarged = page.getByRole('dialog', { name: `Image of ${photo.name}` }).getByRole('img');
    await expect(enlarged).toHaveJSProperty('src', source);
    await expect.poll(() => enlarged.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);
  }
});

test('a missing saved rate leaves every amount labelled in the actual quote currency', async ({ page }) => {
  await mockPublicShop(page);
  await page.addInitScript(() => {
    localStorage.setItem('teajia-storage', JSON.stringify({ version: 6, state: { currency: 'IDR', hasCurrencyPreference: true } }));
  });
  await page.setViewportSize({ width: 320, height: 690 });
  await page.goto('/shop');
  await expect(page.getByRole('button', { name: /^Prices in USD/ })).toBeVisible();
  await page.getByRole('button', { name: 'View Moonlight White' }).click();
  await expect(page.locator('.alcove-dock-add-total')).toContainText('$10');
  await page.getByRole('button', { name: /Change amount, currently/ }).click();
  const picker = page.getByRole('combobox', { name: 'Currency for every price on this page' });
  await expect(picker).toHaveValue('USD');
  await expect(picker.locator('..').locator('span').first()).toHaveText('USD');
  await expect(picker.locator('option[value="IDR"]')).toHaveCount(0);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('teajia-storage')!).state.currency)).toBe('IDR');
});

test('shows the product price with lining figures in IDR', async ({ page }) => {
  const updatedAt = new Date().toISOString();
  await mockPublicShop(page, PRODUCTS, [
    { currency: 'USD', rate_to_usd: 1, last_updated: updatedAt },
    { currency: 'IDR', rate_to_usd: 16000, last_updated: updatedAt },
  ]);
  await page.addInitScript(() => {
    localStorage.setItem('teajia-storage', JSON.stringify({ version: 6, state: { currency: 'IDR', hasCurrencyPreference: true } }));
  });

  // The bar's walk: under 1024px the order is the bar, above it the ledger beside the reading.
  const vp = page.viewportSize()!;
  if (vp.width >= 1024) await page.setViewportSize({ width: 1000, height: vp.height });
  await page.goto('/shop/product/tea-1');
  const dockTotal = page.locator('.alcove-dock-cta-total').first();
  await expect(dockTotal).toHaveText(/(IDR\s+|Rp\s?)\d+k/);
  await page.getByRole('button', { name: /Change amount, currently/ }).click();
  for (const total of [dockTotal, page.getByTestId('amount-total-50')]) {
    await expect(total).toHaveCSS('font-variant-numeric', /lining-nums/);
  }
  // The phone list uses the small display scale in Lora. The dock keeps its display face.
  if ((page.viewportSize()?.width ?? 1280) < 1024) {
    const amount = page.getByTestId('amount-total-50');
    await expect(amount).toHaveCSS('font-family', /^Lora,/);
    const expectedSize = await amount.evaluate(el => {
      const css = getComputedStyle(el);
      return parseFloat(css.getPropertyValue('--fs-ui-18')) * parseFloat(css.getPropertyValue('--display-small-scale'));
    });
    expect(await amount.evaluate(el => parseFloat(getComputedStyle(el).fontSize))).toBeCloseTo(expectedSize, 2);
    await expect(dockTotal).toHaveCSS('font-family', /Cormorant Garamond/);
  } else {
    await expect(page.getByTestId('amount-total-50')).toHaveCSS('font-family', /Plus Jakarta Sans/);
    await expect(page.getByTestId('amount-total-50')).toHaveCSS('font-size', '13px');
    await expect(dockTotal).toHaveCSS('font-family', /Plus Jakarta Sans/);
  }
});

test.describe('refined public shop', () => {
  test.beforeEach(async ({ page }) => {
    await mockPublicShop(page);
    await page.goto('/shop', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('button', { name: 'Search teas' })).toBeVisible();
  });

  test('keeps one bar row and a compact search trigger without horizontal overflow', async ({ page }) => {
    await expect(page.getByRole('group', { name: 'Tea shop views' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Find a tea', exact: true })).toHaveCount(0);
    await expect(page.getByTestId('shop-bar')).toHaveCount(1);
    const controls = [
      page.getByRole('tab', { name: 'Tea', exact: true }),
      page.getByRole('tab', { name: 'Teaware', exact: true }),
      page.getByRole('tab', { name: 'Kept', exact: true }),
      page.getByRole('button', { name: 'Search teas', exact: true }),
      page.getByRole('button', { name: 'Filters', exact: true }),
      page.getByRole('button', { name: /^Prices in / }),
    ];
    for (const control of controls) {
      await expect(control).toBeVisible();
      const box = await control.boundingBox();
      expect(box).not.toBeNull();
      expect(box!.x).toBeGreaterThanOrEqual(0);
      expect(box!.x + box!.width).toBeLessThanOrEqual(await page.evaluate(() => innerWidth));
    }
    await expect(page.getByRole('searchbox', { name: 'Search teas' })).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
  });

  test('opens the search drawer ready to type and filters the existing menu', async ({ page }) => {
    const status = page.locator('p[role="status"][aria-live="polite"]');
    await status.evaluate(element => element.setAttribute('data-regression-probe', 'same-node'));
    await page.getByRole('button', { name: 'Search teas', exact: true }).click();
    const input = page.getByTestId('tea-shop-search').getByRole('searchbox', { name: 'Search teas' });
    await expect(input).toBeFocused();
    await input.fill('Moonlight');
    await expect(page.getByRole('button', { name: 'View Grounded Shou' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'View Moonlight White' })).toBeVisible();
    await expect(status).toHaveAttribute('data-regression-probe', 'same-node');
    await expect(status).toHaveText('1 tea shown');

    await page.getByRole('button', { name: 'Close tea search' }).click();
    await expect(page.getByRole('searchbox', { name: 'Search teas' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Search teas', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'View Grounded Shou' })).toBeVisible();
  });

  test('the Saved shelf opens its drawer on All kept, and a guest is offered no collections', async ({ page }) => {
    await page.getByRole('tab', { name: 'Kept', exact: true }).click();
    const bar = page.getByTestId('shop-bar');
    await expect(bar).toHaveCount(1);
    const collections = bar.getByRole('group', { name: 'Collections' });
    await expect(collections.getByRole('button')).toHaveCount(1);
    await expect(collections.getByRole('button', { name: 'All kept', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await expect(bar.getByRole('button', { name: 'New collection' })).toHaveCount(0);
  });

  test('opens a tea into the product page, with one rendering per address', async ({ page }) => {
    // Tapping a tea used to push the same address with a background location,
    // which rendered a swipeable card over the grid; only a cold load got the
    // real page. One address now has one rendering and one purchase row.
    // Choosing a weight and adding that weight to the order are separate.
    await page.getByRole('button', { name: 'View Moonlight White' }).click();
    await expect(page).toHaveURL(/\/shop\/product\/tea-1$/);
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.locator('.label-plate')).toBeVisible();
    // Signed out: the way in is the bottom bar's person icon, not the top row; the family's door into a tasting stays (plan decision 15).
    await expect(page.locator('.tea-product-nav-end').getByRole('button', { name: 'Log in', exact: true })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Add picture' })).toBeVisible();
    await expect(page.getByRole('group', { name: 'With this tea' }).getByRole('button')).toHaveText(['Taste', 'Keep', 'Share']);
    await expect(page.getByTestId('tea-cup').getByRole('button', { name: 'Taste' })).toBeVisible();
    // A wide screen orders from the ledger beside the reading, every amount open (Adrian, 2026-12-17);
    // the bar below takes over under 64rem, so the rest of this walk runs there.
    const viewport = page.viewportSize()!;
    if (viewport.width >= 1024) {
      const ledger = page.getByRole('complementary', { name: 'Order' });
      await expect(ledger.getByText('Moonlight White', { exact: true })).toBeVisible();
      await expect(ledger.getByRole('button', { name: 'Add to order', exact: true })).toBeVisible();
      await expect(ledger.getByRole('group', { name: 'Amount' }).getByRole('button').first()).toBeVisible();
      // The ledger starts below the photos, so the bar stands until the ledger comes into view (Adrian, 2026-12-30).
      await expect(page.locator('.commerce-dock')).toBeVisible();
      await ledger.evaluate(el => el.scrollIntoView({ block: 'start' }));
      await expect(page.locator('.commerce-dock')).toHaveCount(0);
      await page.setViewportSize({ width: 1000, height: viewport.height });
    }
    const purchase = page.getByRole('group', { name: 'Choose and add a tea amount' });
    await expect(purchase.getByRole('button', { name: 'Add to order', exact: true })).toBeVisible();
    await expect(page.locator('.tea-product-nav-end').getByRole('button', { name: /Open order/ })).toHaveCount(0);

    const amount = page.locator('.alcove-dock-strip button.alcove-dock-amount');
    const selectionTotal = page.locator('.alcove-dock-strip .alcove-dock-cta-total').first();
    await expect(amount).toBeVisible();
    // Grams stay in the amount control; the dollar total lives beside it so the
    // two never concatenate into something like "50g0.19/g".
    await expect(amount).toContainText('50g');
    await expect(amount).not.toContainText('/g');
    // The figure comes off the pricing curve, which folds handling into the
    // total: 50 g of a $0.15/g tea is $7.50 of leaf plus $2, so $9.50 shown as
    // $10.
    await expect(selectionTotal).toContainText('$10');
    expect(await amount.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
    // The outer field can fit while its price unit is silently ellipsized.
    const barSize = page.viewportSize()!;
    await page.setViewportSize({ width: 320, height: 640 });
    if (await page.evaluate(() => matchMedia('(pointer: coarse)').matches)) {
      for (const choice of [amount, purchase.getByRole('button', { name: 'Add to order', exact: true })]) {
        // The box is drawn smaller than a fingertip needs; the tap reaches past it (Adrian, 2026-12-25).
        await expect.poll(() => choice.evaluate(el => parseFloat(getComputedStyle(el, '::after').height))).toBeGreaterThanOrEqual(44);
      }
    }
    const rate = amount.locator('.alcove-dock-rate');
    await expect(rate).toContainText('per gram');
    await page.evaluate(() => document.fonts.ready);
    expect(await rate.evaluate(el => {
      const box = el.getBoundingClientRect();
      const field = el.closest('button')!.getBoundingClientRect();
      return el.scrollWidth <= el.clientWidth + 1 && box.top >= field.top && box.bottom <= field.bottom;
    })).toBe(true);
    await expect(page.locator('.alcove-dock-add-total')).toBeInViewport({ ratio: 1 });
    await page.setViewportSize(barSize);

    // Choosing an amount chooses it; Add commits it. Both controls are in the
    // bar at every width. Nothing is in the order yet, so there is nothing to
    // open and the order block is correctly absent.
    await expect(page.locator('.alcove-dock-add')).toBeVisible();
    await expect(page.locator('.alcove-dock-cta')).toHaveCount(0);

    // Changing the amount must not buy anything. This bought a bag every time.
    await amount.click();
    await page.locator('[id="alcove-amounts-tea-1"] button').nth(1).click();
    await expect(page.locator('.alcove-dock-cta')).toHaveCount(0);

    // Add commits once, and the order then carries exactly what the bar showed.
    const shownTotal = ((await selectionTotal.textContent()) ?? '').match(/\$[\d,]+/)?.[0] ?? '';
    await page.locator('.alcove-dock-add').click();
    // The bar keeps no order button (Adrian, 2026-11-27): the page's top row carries the bag and count.
    await expect(page.getByRole('button', { name: /^Added Moonlight White, 50 g\. Open order with 1 item/ })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Open order with 1 item', exact: true })).toBeVisible();
    await expect(page.locator('.alcove-dock-cta')).toHaveCount(0);
    expect(shownTotal).toMatch(/^\$\d/);
    if ((await page.viewportSize())!.width < 1024) {
      const [barBox, navBox] = await Promise.all([
        page.locator('.alcove-dock-strip').boundingBox(),
        page.getByTestId('bottom-tab-bar').boundingBox(),
      ]);
      expect(barBox).not.toBeNull();
      expect(navBox).not.toBeNull();
      expect(barBox!.y + barBox!.height).toBeLessThanOrEqual(navBox!.y + 1);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
  });

  test('opens teaware into the product page and returns with browser Back', async ({ page }) => {
    await page.getByRole('tab', { name: 'Teaware', exact: true }).click();
    await page.getByRole('heading', { name: 'Field Gaiwan', exact: true }).click();

    await expect(page).toHaveURL(/\/shop\/product\/ware-1$/);
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.locator('.label-plate')).toBeVisible();
    await expect(page.locator('.tea-product-nav-end').getByRole('button', { name: 'Log in', exact: true })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Add picture' })).toBeVisible();
    // Below 1024px the order bar is the tea page's own, and its heart is Keep (Adrian, 2026-12-25).
    const ribbon = page.getByRole('group', { name: 'Your teaware actions' }).getByRole('button');
    if (page.viewportSize()!.width < 1024) {
      await expect(ribbon).toHaveCount(0);
      const bar = page.locator('.commerce-dock');
      await expect(bar.getByRole('button', { name: 'Collect' })).toBeVisible();
      const [dock, add, nav] = await Promise.all([bar.boundingBox(), bar.getByRole('button', { name: 'Add to order' }).boundingBox(), page.getByTestId('bottom-tab-bar').boundingBox()]);
      // As much room above the boxes as below them.
      expect(Math.abs((add!.y - dock!.y) - (nav!.y - add!.y - add!.height))).toBeLessThanOrEqual(1.5);
    } else await expect(ribbon).toHaveText(['Keep']);

    // Back is a real history step now rather than a modal dismissal, and it
    // still has to land on the shop with the right tab showing. The tab is in
    // the address for exactly this: the shop no longer stays mounted under a
    // modal, so without it Back would drop a teaware browser onto Tea.
    await page.goBack();
    await expect(page).toHaveURL(/\/shop\?tab=teaware$/);
    await expect(page.getByRole('heading', { name: 'Field Gaiwan', exact: true })).toBeVisible();
  });

  test('quotes the same total on the grid and the product page', async ({ page }) => {
    // The grid used to multiply price per gram by weight directly, leaving
    // out the $2 handling fee the product page's own ladder, the cart and
    // the order total all charge through quoteGrams. A reader saw one price
    // in the grid and a higher one two taps later. The grid's default
    // weight is 50 g (the store's own default), so that is the weight
    // compared on both sides: Moonlight White at $0.15/g comes to
    // 0.15 * 50 + 2 = $9.50, shown as $10, whichever surface names it.
    const row = page.getByRole('button', { name: 'View Moonlight White' });
    // Each row leads its price with the currency's short symbol, touching,
    // not the code: "$10", not "USD 10" or "10 $".
    const gridPrice = (await page.locator('[data-tea-ledger-row]').filter({ has: row }).getByTestId('grid-price').textContent())?.trim();
    expect(gridPrice).toBe('$10');

    await row.click();
    await expect(page).toHaveURL(/\/shop\/product\/tea-1$/);
    // The bar's walk: under 1024px the order is the bar, above it the ledger beside the reading.
    const vp = page.viewportSize()!;
    if (vp.width >= 1024) await page.setViewportSize({ width: 1000, height: vp.height });

    const amountButton = page.locator('.alcove-dock-strip button.alcove-dock-amount');
    await amountButton.click();
    const pageTotal = (await page.getByTestId('amount-total-50').textContent())?.trim();

    expect(gridPrice).toBe(`$${pageTotal}`);
  });
});
