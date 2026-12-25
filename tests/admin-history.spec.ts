/**
 * Back and forward in the admin (Adrian, 2026-11-25: "my web browser is not
 * recorded backs and forwards ... once I click on here, I get stuck").
 *
 * Tabs and the Stock record panel are history entries now, so the browser's
 * back and forward step through them, and section pages carry a Back row of
 * their own once there is somewhere in the site to go back to.
 */
import { test, expect } from './fixtures';
import { FAKE_TOKEN, injectAuth, mockInventoryApi, MOCK_PRODUCTS } from './helpers/inventoryMocks';

test.beforeEach(async ({ page }) => {
  await injectAuth(page);
  await mockInventoryApi(page);
});

test('People tabs step back and forward with the browser and the Back row', async ({ page }) => {
  await page.goto('/admin/people?tab=customers');
  const tabs = page.getByRole('group', { name: 'People' });
  // First page of the visit: nothing to go back to, so no Back row.
  await expect(page.getByRole('button', { name: 'Back', exact: true })).toHaveCount(0);

  await tabs.getByRole('button', { name: /Suppliers/i }).click();
  await expect(page).toHaveURL(/tab=sources/);
  await tabs.getByRole('button', { name: /Hosts/i }).click();
  await expect(page).toHaveURL(/tab=hosts/);

  await page.goBack();
  await expect(page).toHaveURL(/tab=sources/);

  // The in-page row does the same, and offers Forward after a Back.
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await expect(page).toHaveURL(/tab=customers/);
  await page.getByRole('button', { name: 'Forward', exact: true }).click();
  await expect(page).toHaveURL(/tab=sources/);
  await page.goForward();
  await expect(page).toHaveURL(/tab=hosts/);
});

test('a Stock record opened from the list closes with browser back and reopens with forward', async ({ page, isMobile }) => {
  // On the phone a tap on the name edits it in place rather than opening the record.
  test.skip(isMobile, 'desktop list opens the record from the name');
  await page.goto('/admin/stock');
  await page.getByRole('button', { name: 'Expand Chen Family', exact: true }).click();
  await page.getByText(/Test Tea 01/).first().click();
  await expect(page).toHaveURL(/panel=test-product-1/);

  await page.goBack();
  await expect(page).not.toHaveURL(/panel=/);
  await page.goForward();
  await expect(page).toHaveURL(/panel=test-product-1/);
});

test('one refused background read cannot keep replacing Stock when the session is valid', async ({ page, isMobile }) => {
  test.skip(isMobile, 'the desktop list opens the record from the name');
  let refreshes = 0;
  let refusals = 0;
  await page.context().route('**/api/**', route => route.fulfill({ json: [] }));
  await page.route('**/api/wisdom-entry-requests', route => {
    refusals++;
    return route.fulfill({ status: 401, json: { error: 'Unavailable for this account' } });
  });
  await page.route('**/api/auth/refresh', route => {
    // Cap a regression so a broken client cannot flood the test runner.
    if (++refreshes > 3) return route.fulfill({ status: 503 });
    return route.fulfill({ json: { token: FAKE_TOKEN + '-new-' + refreshes } });
  });
  await page.goto('/admin/stock');
  await expect.poll(() => refusals).toBeGreaterThanOrEqual(2);
  await page.getByRole('button', { name: 'Expand Chen Family', exact: true }).click();
  await page.getByText(/Test Tea 01/).first().click();
  await expect(page).toHaveURL(/panel=test-product-1/);
  expect(refreshes).toBe(1);
});

test('Collections: All, in the one row of filters, leads back out of Inbound', async ({ page }) => {
  await page.goto('/admin/collections');
  const inbound = page.getByRole('button', { name: /^inbound/i });
  const all = page.getByRole('button', { name: /^all/i });
  // Collections is a tab of Sales; its old address opens there.
  await expect(page).toHaveURL(/\/admin\/activity\?tab=collections$/);
  await inbound.click();
  await expect(inbound).toHaveAttribute('aria-pressed', 'true');
  await all.click();
  await expect(all).toHaveAttribute('aria-pressed', 'true');
  await expect(inbound).toHaveAttribute('aria-pressed', 'false');
  await page.goBack();
  await expect(inbound).toHaveAttribute('aria-pressed', 'true');
});

test.describe('Manage search history', () => {
  test.use({ serviceWorkers: 'block' });
  test.beforeEach(async ({ page, baseURL }) => {
    const origin = new URL(baseURL!).origin;
    await page.route(url => url.origin !== origin, route => route.abort());
    await page.context().route('**/api/**', route => route.fulfill({ json: [] }));
    const teas = ['Moonlight White', 'Silver Needle'].map((name, i) => ({
      ...MOCK_PRODUCTS[i], name, product_name: name, given_name: name, type: 'White',
      is_personal: 0, recheck_stock: 0, stock_grams: 100, stock_verified_at: '2026-12-01',
    }));
    await page.route('**/api/products', route => route.fulfill({ json: teas }));
    await page.route('**/api/admin/pour/teas', route => route.fulfill({ json: { teas } }));
    await page.route('**/api/admin/pour/sits?*', route => route.fulfill({ json: { sits: [] } }));
    await page.route('**/api/admin/pour/places', route => route.fulfill({ json: { places: [] } }));
    const notes = teas.map(({ id, name }, i) => ({
      id, name, productId: id,
      pieces: [{ id: 'note-' + id, how: 'typed', practical: false, marks: [],
        text: i === 0 ? 'Orange blossom and honey' : 'A trace of pine' }],
    }));
    await page.route('**/api/your-words', route => route.fulfill({ json: { teas: notes } }));
  });

  test('word filters keep the selected tea and explain an empty result on a phone', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto('/admin/stock/words');
    await page.getByRole('button', { name: /^Moonlight White/ }).click();
    await expect(page.getByRole('heading', { name: 'Moonlight White' })).toBeVisible();
    const filters = page.getByRole('group', { name: 'Which words' });
    await page.evaluate(() => document.fonts.ready);
    const rows = () => filters.getByRole('button').evaluateAll(items =>
      items.map(button => Math.round(button.getBoundingClientRect().top)));
    expect(new Set(await rows()).size).toBe(1);
    await filters.evaluate(group => { group.style.fontFamily = 'Verdana, system-ui, sans-serif'; });
    const fallbackRows = await rows();
    expect(fallbackRows).toHaveLength(3);
    expect(new Set(fallbackRows).size).toBe(1);
    await expect(filters).toBeInViewport({ ratio: 1 });
    await filters.evaluate(group => { group.style.removeProperty('font-family'); });
    await filters.getByRole('button', { name: 'Highlighted' }).click();
    await expect(page.getByRole('heading', { name: 'Moonlight White' })).toBeVisible();
    await expect(page.getByText('No highlights for this tea yet.')).toBeVisible();
    await page.goBack();
    await expect(page.getByText('Orange blossom and honey')).toBeVisible();

    // Only the other tea has a practical note. Opening that filter must not
    // change which tea the writing tools will act on.
    const longName = 'Moonlight'.repeat(10);
    await page.route('**/api/your-words', route => route.fulfill({ json: { teas: [
      { id: 'first', name: longName, pieces: [{ id: 'a', how: 'typed', text: 'First note', practical: false, marks: [] }] },
      { id: 'other', name: 'Silver Needle', pieces: [{ id: 'b', how: 'typed', text: 'Different tea', practical: true, marks: [] }] },
    ] } }));
    await page.goto('/admin/stock/words?tea=first');
    await expect(filters.getByRole('button', { name: 'Practical' })).toBeVisible();
    const [a, b, c, d] = await rows();
    expect(a).toBe(b);
    expect(c).toBe(d);
    expect(c).toBeGreaterThan(a);
    await filters.getByRole('button', { name: 'Practical' }).click();
    await expect(page.getByRole('heading', { name: longName })).toBeVisible();
    await expect(page.getByText('No practical notes for this tea.')).toBeVisible();
    await expect(page.getByText('Different tea')).not.toBeVisible();
    await expect(page).toHaveURL(url => url.searchParams.get('tea') === 'first');
    expect(await page.locator('.your-words__read').evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);

    for (const width of [412, 768, 1180]) {
      await page.setViewportSize({ width, height: 840 });
      await filters.evaluate(group => { group.style.fontFamily = 'Verdana, system-ui, sans-serif'; });
      await expect.poll(async () => new Set(await rows()).size).toBe(1);
      await expect(filters.getByRole('button', { name: 'Practical' })).toBeInViewport({ ratio: 1 });
    }

    await page.setViewportSize({ width: 320, height: 640 });
    const buttons = filters.getByRole('button');
    await buttons.evaluateAll(items => {
      for (const button of items) button.style.fontSize = `${parseFloat(getComputedStyle(button).fontSize) * 2}px`;
    });
    await expect.poll(() => buttons.evaluateAll(items => items.every(button =>
      button.scrollWidth <= button.clientWidth && button.getBoundingClientRect().right <= innerWidth))).toBe(true);
  });

  test('AI sorting waits for a tap and stays on the tea being read', async ({ page }) => {
    const note = (id: string, text: string, practical: boolean | null = null) =>
      ({ id: 'note:' + id, noteId: id, text, how: 'typed', practical, marks: [] });
    const first = note('a', 'Check the label');
    const teas = [
      { id: 'moon', productId: 'moon', name: 'Moonlight White', pieces: [first, note('b', 'Honey', false)] },
      { id: 'silver', productId: 'silver', name: 'Silver Needle', pieces: [note('c', 'A trace of pine')] },
    ];
    const sent: unknown[] = [];
    await page.route('**/api/your-words', route => route.fulfill({ json: { teas } }));
    await page.route('**/api/your-words/*', route => {
      const request = route.request();
      sent.push([new URL(request.url()).pathname, request.postDataJSON()]);
      if (sent.length === 1) return route.fulfill({ status: 502, json: { error: 'Unavailable' } });
      first.practical = true;
      return route.fulfill({ json: { sorted: ['a'], practical: ['a'] } });
    });
    await page.goto('/admin/stock/words');
    await page.getByRole('button', { name: /^Moonlight White/ }).click();
    await expect(page.getByText('Check the label')).toBeVisible();
    expect(sent).toEqual([]);
    const sort = page.getByRole('button', { name: 'Sort notes with AI' });
    await expect(sort).toHaveAccessibleDescription('Sends 1 note excerpt from this tea to Anthropic.');
    await sort.click();
    const failure = page.getByText('Could not sort these notes. Try again.');
    await expect(failure).toBeVisible();
    const ask = page.getByRole('button', { name: 'Ask your words', exact: true });
    if (await ask.isVisible()) {
      await expect.poll(() => failure.evaluate(el => {
        const bar = document.querySelector('.your-words__askbar')!;
        return bar.getBoundingClientRect().top - el.parentElement!.getBoundingClientRect().bottom;
      })).toBeGreaterThanOrEqual(8);
    }
    const wanted = ['/api/your-words/sort-tea', { tea: 'moon', note_ids: ['a'] }];
    expect(sent).toEqual([wanted]);
    await sort.click();
    await expect(sort).toHaveCount(0);
    await expect(page.getByText('Honey', { exact: true })).toBeVisible();
    await page.getByRole('group', { name: 'Which words' }).getByRole('button', { name: 'Practical' }).click();
    await expect(page.getByText('Check the label')).toBeVisible();
    await page.goto('/admin/stock/words?tea=silver');
    await expect(page.getByText('A trace of pine')).toBeVisible();
    await expect(sort).toBeVisible();
    expect(sent).toEqual([wanted, wanted]);
  });

  test('moving the only note to Practical keeps the open tea and shows where it went', async ({ page }) => {
    const first = { id: 'note:a', noteId: 'a', text: 'Check the label', how: 'typed', practical: null as boolean | null, marks: [] };
    const teas = [
      { id: 'moon', productId: 'moon', name: 'Moonlight White', pieces: [first] },
      { id: 'silver', productId: 'silver', name: 'Silver Needle', pieces: [{ ...first, id: 'note:b', noteId: 'b', text: 'A trace of pine' }] },
    ];
    await page.route('**/api/your-words', route => route.fulfill({ json: { teas } }));
    await page.route('**/api/your-words/sort-tea', route => {
      first.practical = true;
      return route.fulfill({ json: { sorted: ['a'], practical: ['a'] } });
    });
    await page.goto('/admin/stock/words');
    if (page.viewportSize()!.width < 768) await page.getByRole('button', { name: /^Moonlight White/ }).click();
    const heading = page.getByRole('heading', { name: 'Moonlight White' });
    await expect(heading).toBeVisible();
    const history = await page.evaluate(() => window.history.length);
    await page.getByRole('button', { name: 'Sort notes with AI' }).click();
    await expect(page.getByText('1 note in Practical.')).toBeVisible();
    await expect(heading).toBeVisible();
    await expect(page).toHaveURL(url => url.searchParams.get('tea') === 'moon');
    expect(await page.evaluate(() => window.history.length)).toBe(history);
    await page.getByRole('group', { name: 'Which words' }).getByRole('button', { name: 'Practical' }).click();
    await expect(page.getByText('Check the label')).toBeVisible();
    await page.goBack();
    await expect(heading).toBeVisible();
    await expect(page.getByText('1 note in Practical.')).toBeVisible();
  });

  test('sorting a sample sends one displayed batch, with no automatic follow-up', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    const pieces = Array.from({ length: 101 }, (_, i) => ({
      id: 'note:' + i, noteId: String(i), text: 'Tea note ' + i, how: 'voice', practical: null as boolean | null, marks: [],
    }));
    const tea = { id: 'sample:white', sampleId: 'white', name: 'White sample', pieces };
    const sent: unknown[] = [];
    await page.route('**/api/your-words', route => route.fulfill({ json: { teas: [tea] } }));
    await page.route('**/api/your-words/*', route => {
      sent.push(route.request().postDataJSON());
      const batch = pieces.slice(0, 100);
      batch.forEach(piece => { piece.practical = false; });
      return route.fulfill({ json: { sorted: batch.map(piece => piece.noteId), practical: [] } });
    });
    await page.goto('/admin/stock/words?tea=sample%3Awhite');
    const sort = page.getByRole('button', { name: 'Sort notes with AI' });
    await expect(sort).toHaveAccessibleDescription('Sends 100 note excerpts from this tea to Anthropic.');
    await expect(sort).toBeInViewport({ ratio: 1 });
    await page.setViewportSize({ width: 568, height: 320 });
    await page.evaluate(() => document.fonts.ready);
    const info = page.getByText('Sends 100 note excerpts from this tea to Anthropic.');
    await expect(info).toBeInViewport({ ratio: 1 });
    await expect(sort).toBeInViewport({ ratio: 1 });
    const ask = await page.getByRole('button', { name: 'Ask your words', exact: true }).boundingBox();
    for (const control of [info, sort]) {
      const box = await control.boundingBox();
      expect(box!.y + box!.height).toBeLessThan(ask!.y);
    }
    await sort.press('Enter');
    await expect(sort).toHaveAccessibleDescription('Sends 1 note excerpt from this tea to Anthropic.');
    expect(sent).toEqual([{ tea: tea.id, note_ids: pieces.slice(0, 100).map(piece => piece.noteId) }]);
  });

  test('a missing or interrupted words link can never open the first tea instead', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    let interrupted = true;
    await page.route('**/api/your-words', route => interrupted
      ? route.fulfill({ status: 503, json: { error: 'Synthetic read interruption' } })
      : route.fallback());
    await page.goto('/admin/stock/words?tea=gone');
    const retry = page.getByRole('button', { name: 'Try again' });
    await expect(retry).toBeVisible({ timeout: 15_000 });
    interrupted = false;
    await retry.click();
    await expect(page.getByText('No notes are available for this tea.')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Moonlight White' })).toHaveCount(0);
    await expect(retry).toHaveCount(0);
  });

  for (const [path, label, query] of [
    ['/admin/pour?kind=White', 'Find a tea', 'Moonlight White'],
    ['/admin/stock/walk?part=photos', 'Find the tea in your hand', 'Moonlight White'],
    ['/admin/stock/words?show=unused', 'Search your words', 'orange blossom'],
  ]) {
    test(label + ' keeps every keystroke and clears only the search', async ({ page }) => {
      await page.goto(path);
      const search = page.getByRole('searchbox', { name: label, exact: true });
      // "Silver Needle · 1" is Pour's word for the kind of tea; the row carries on with the tea.
      const match = page.getByRole('button', { name: /^Moonlight White(?! ·)/ });
      const other = page.getByRole('button', { name: /^Silver Needle(?! ·)/ });
      await expect(other).toBeVisible();
      const history = await page.evaluate(() => window.history.length);
      await search.pressSequentially(query);
      await expect(search).toHaveValue(query);
      await expect(page).toHaveURL(url => url.searchParams.get('q') === query);
      await expect(match).toBeVisible();
      await expect(other).toHaveCount(0);
      await page.reload();
      await expect(search).toHaveValue(query);
      await search.clear();
      await expect(search).toHaveValue('');
      await expect(page).toHaveURL(path);
      await expect(other).toBeVisible();
      expect(await page.evaluate(() => window.history.length)).toBe(history);
    });
  }
});
