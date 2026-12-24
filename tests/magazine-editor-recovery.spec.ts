import { expect, tapFloor, test, type Page } from './fixtures';

const api = process.env.TEAJIA_EDITORIAL_PILOT_API;
const site = process.env.PLAYWRIGHT_BASE_URL;
test.use({ launchOptions: { args: ['--mute-audio'] }, serviceWorkers: 'block' });
test.skip(!api || !site, 'Uses the isolated in-memory Magazine Worker and Vite fixture.');

async function prepare(page: Page, request: Page['request']) {
  for (const origin of [api!, site!]) expect(new URL(origin).hostname).toBe('127.0.0.1');
  const login = await request.post(api + '/api/auth/login', { data: { identifier: 'sandbox', password: 'sandbox' } });
  expect(login.status()).toBe(200);
  const { token } = await login.json();
  const origin = new URL(site!).origin;
  await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
  await page.addInitScript(jwt => localStorage.setItem('teajia_token', jwt), token);
  const headers = { Authorization: 'Bearer ' + token, 'X-Teajia-Account': 'acc_teajia_bali' };
  const seed = crypto.randomUUID().slice(0, 8);
  const title = 'Synthetic ' + seed + ' draft';
  const existing = async (text?: string) => {
    const response = await request.post(api + '/api/admin/articles', { headers, data: { title, slug: 'synthetic-' + seed, ...(text ? { blocks: [{ type: 'paragraph', text }] } : {}) } });
    expect(response.status()).toBe(201);
    return '/api/admin/articles/' + (await response.json()).id;
  };
  return { headers, title, existing };
}

test('the existing Refresh action retries a failed deep-linked draft load', async ({ page, request }) => {
  const { title, existing } = await prepare(page, request);
  const endpoint = await existing();
  let attempts = 0;
  await page.route('**' + endpoint, route => {
    attempts += 1;
    if (attempts === 1) return route.fulfill({ status: 503, json: { error: 'A simulated detail interruption' } });
    return route.continue();
  });
  await page.goto(site + '/admin/magazine?article=' + endpoint.split('/').pop());
  await expect(page.getByText('Could not load the full article.')).toBeVisible();
  await expect(page.getByPlaceholder('Article title')).toHaveCount(0);
  await page.getByTitle('Refresh', { exact: true }).click();
  await expect(page.getByPlaceholder('Article title')).toHaveValue(title);
  expect(attempts).toBe(2);
});

test('close waits for the pending private editor save and leaves the draft open on failure', async ({ page, request }) => {
  const { title, headers, existing } = await prepare(page, request);
  const endpoint = await existing();
  let saves = 0;
  await page.route('**' + endpoint, route => {
    if (route.request().method() !== 'PUT') return route.continue();
    saves += 1;
    if (saves === 1) return route.fulfill({ status: 503, json: { error: 'Save temporarily unavailable' } });
    return route.continue();
  });
  await page.goto(site + '/admin/magazine?article=' + endpoint.split('/').pop());
  const field = page.getByPlaceholder('Article title');
  await expect(field).toHaveValue(title);
  const updated = title + ' revised';
  await field.fill(updated);
  await page.getByTitle('Close', { exact: true }).click();
  await expect(page.getByText('Save temporarily unavailable', { exact: true })).toBeVisible();
  await expect(field).toHaveValue(updated);
  expect((await (await request.get(api + endpoint, { headers })).json()).title).toBe(title);

  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect.poll(async () => (await (await request.get(api + endpoint, { headers })).json()).title).toBe(updated);
  expect(saves).toBe(2);
  await page.getByTitle('Close', { exact: true }).click();
  await expect(field).toHaveCount(0);
});

test('entering the first title schedules a private autosave for a new article', async ({ page, request }) => {
  const { title } = await prepare(page, request);
  await page.goto(site + '/admin/magazine');
  await page.getByRole('button', { name: 'New article', exact: true }).first().click();
  const saved = page.waitForResponse(response => response.request().method() === 'POST' &&
    new URL(response.url()).pathname === '/api/admin/articles', { timeout: 5000 });
  await page.getByPlaceholder('Article title').fill(title);
  const response = await saved;
  expect(response.status()).toBe(201);
  expect(await response.json()).toMatchObject({ title, status: 'draft' });
});

test('close waits for the newer edit made while an earlier private save is in flight', async ({ page, request }) => {
  const { title, headers, existing } = await prepare(page, request);
  const endpoint = await existing();
  let completeRequest!: () => void;
  const allowResponse = new Promise<void>(resolve => { completeRequest = resolve; });
  let receivedRequest!: () => void;
  const firstRequest = new Promise<void>(resolve => { receivedRequest = resolve; });
  const submitted: string[] = [];
  await page.route('**' + endpoint, async route => {
    if (route.request().method() !== 'PUT') return route.continue();
    submitted.push(route.request().postDataJSON().title);
    if (submitted.length === 1) {
      receivedRequest();
      await allowResponse;
    }
    return route.continue();
  });

  await page.goto(site + '/admin/magazine?article=' + endpoint.split('/').pop());
  const field = page.getByPlaceholder('Article title');
  await expect(field).toHaveValue(title);
  await field.fill(title + ' first edit');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await firstRequest;
  const latest = title + ' latest edit';
  try {
    await field.fill(latest);
    await page.getByTitle('Close', { exact: true }).click();
    await expect(field).toHaveValue(latest);
  } finally {
    completeRequest();
  }
  await expect(field).toHaveCount(0);
  expect(submitted).toEqual([title + ' first edit', latest]);
  expect((await (await request.get(api + endpoint, { headers })).json()).title).toBe(latest);
});

async function otherMagazineOwner(request: Page['request']) {
  const account = 'acc_fixture_magazine_second';
  const login = await request.post(api + '/api/auth/login', {
    data: { identifier: 'sandbox-magazine-second', password: 'sandbox' },
  });
  expect(login.status()).toBe(200);
  const { token } = await login.json();
  const headers = { Authorization: 'Bearer ' + token, 'X-Teajia-Account': account };
  return { token, headers };
}

async function installMagazineSession(page: Page, replacement?: string) {
  // Reproduce the app's regular signed-session notifications with local claims.
  await page.evaluate(async token => {
    const apiPath = '/src/lib/api.ts';
    const { currentSignInToken, setToken, hydrateAccountStateFromToken } = await import(apiPath);
    setToken(token ?? currentSignInToken());
    hydrateAccountStateFromToken();
  }, replacement);
}

test('switching to a different owner closes the previous private editor and cancels pending edits', async ({ page, request }) => {
  const { title, existing } = await prepare(page, request);
  const endpoint = await existing();
  const { token: otherToken, headers } = await otherMagazineOwner(request);
  const newTitle = 'Synthetic second owner ' + crypto.randomUUID().slice(0, 8);
  const created = await request.post(api + '/api/admin/articles', {
    headers, data: { title: newTitle, slug: 'synthetic-second-owner-' + crypto.randomUUID() },
  });
  expect(created.status()).toBe(201);
  const contributor = 'Synthetic other byline ' + crypto.randomUUID().slice(0, 8);
  const added = await request.post(api + '/api/admin/contributors', {
    headers, data: { display_name: contributor, slug: 'magazine-example-' + crypto.randomUUID() },
  });
  expect(added.status()).toBe(201);
  const staleWrites: string[] = [];
  await page.route('**' + endpoint, route => {
    if (route.request().method() !== 'PUT') return route.fallback();
    staleWrites.push(route.request().postDataJSON().title);
    return route.fallback();
  });

  await page.clock.install();
  await page.goto(site + '/admin/magazine');
  await page.getByRole('button', { name: new RegExp(title) }).click();
  const titleInput = page.getByPlaceholder('Article title');
  await expect(titleInput).toHaveValue(title);
  await titleInput.fill(title + ' unsaved from the first owner');

  await installMagazineSession(page, otherToken);

  await page.clock.runFor(1700);
  await expect.soft(titleInput).toHaveCount(0);
  expect.soft(staleWrites).toEqual([]);
  await expect(page.getByRole('button', { name: new RegExp(newTitle) })).toBeVisible();
  await page.getByRole('button', { name: new RegExp(newTitle) }).click();
  await expect(titleInput).toHaveValue(newTitle);
  const author = page.getByLabel('Author', { exact: true }).filter({ visible: true });
  if (!await author.isVisible()) await page.getByText('Article metadata', { exact: true }).filter({ visible: true }).click();
  await expect(author.locator('option').filter({ hasText: contributor })).toHaveCount(1);
});


test('a token notification for the same editor leaves its pending private edit open and saves it', async ({ page, request }) => {
  const { title, existing } = await prepare(page, request);
  const endpoint = await existing();
  await page.goto(site + '/admin/magazine?article=' + endpoint.split('/').pop());
  const field = page.getByPlaceholder('Article title');
  await expect(field).toHaveValue(title);
  const next = title + ' through a session refresh';
  const save = page.waitForResponse(response => response.request().method() === 'PUT' &&
    new URL(response.url()).pathname === endpoint);
  await field.fill(next);
  await installMagazineSession(page);
  await expect(field).toHaveValue(next);
  expect((await save).status()).toBe(200);
});

test('a disconnected save does not retry under the next signed-in Magazine owner', async ({ page, request }) => {
  const { title, headers, existing } = await prepare(page, request);
  const endpoint = await existing();
  const { token: otherToken } = await otherMagazineOwner(request);
  let release = () => {};
  const interrupted = new Promise<void>(resolve => { release = resolve; });
  let requests = 0;
  await page.route('**' + endpoint, async route => {
    if (route.request().method() !== 'PUT') return route.fallback();
    requests += 1;
    if (requests === 1) {
      await interrupted;
      await route.abort('connectionreset');
      return;
    }
    await route.fallback();
  });

  await page.clock.install();
  await page.goto(site + '/admin/magazine?article=' + endpoint.split('/').pop());
  const field = page.getByPlaceholder('Article title');
  await expect(field).toHaveValue(title);
  await field.fill(title + ' interrupted in transit');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  try {
    await expect.poll(() => requests).toBe(1);
    await installMagazineSession(page, otherToken);
    await expect(field).toHaveCount(0);
    const failed = page.waitForEvent('requestfailed', {
      predicate: input => input.method() === 'PUT' && new URL(input.url()).pathname === endpoint,
    });
    release();
    await failed;
    await page.clock.runFor(2500);
    expect(requests).toBe(1);
    await expect(page.getByText('The signed-in person changed before this request could be sent.')).toHaveCount(0);
    expect((await (await request.get(api + endpoint, { headers })).json()).title).toBe(title);
  } finally {
    release();
  }
});

test('native Magazine can withdraw the public edition while retaining its private replacement', async ({ page, request }, testInfo) => {
  const { title, headers, existing } = await prepare(page, request);
  const proseA = 'Synthetic approved prose.';
  const proseB = 'Synthetic private replacement prose.';
  const endpoint = await existing(proseA);
  await page.goto(site + '/admin/magazine?article=' + endpoint.split('/').pop());
  const field = page.getByPlaceholder('Article title');
  await expect(field).toHaveValue(title);
  await page.getByTitle('Publish', { exact: true }).click();
  await expect(page.getByTitle('Unpublish', { exact: true })).toBeVisible();
  const publicAddress = '/api/articles/' + (await (await request.get(api + endpoint, { headers })).json()).slug;
  const publicA = await (await request.get(api + publicAddress)).text();
  expect(JSON.parse(publicA).title).toBe(title);

  // A second editor holds the old public review as the first prepares B.
  const oldReview = await page.context().newPage();
  try {
    const origin = new URL(site!).origin;
    await oldReview.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
    await oldReview.goto(site + '/admin/magazine?article=' + endpoint.split('/').pop());
    await expect(oldReview.getByPlaceholder('Article title')).toHaveValue(title);
    const draftB = title + ' private replacement';
    await field.fill(draftB);
    await page.getByPlaceholder('Paragraph text…').fill(proseB);
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect.poll(async () => (await (await request.get(api + endpoint, { headers })).json()).title).toBe(draftB);
    expect(await (await request.get(api + publicAddress)).text()).toBe(publicA);

    const stale = oldReview.waitForResponse(response =>
      new URL(response.url()).pathname === endpoint + '/unpublish' && response.request().method() === 'POST');
    await oldReview.getByTitle('Unpublish', { exact: true }).click();
    expect((await stale).status()).toBe(409);
    expect(await (await request.get(api + publicAddress)).text()).toBe(publicA);

    await page.setViewportSize({ width: 320, height: 690 });
    await expect(page.getByTitle('Publish changes', { exact: true })).toBeVisible();
    const withdraw = page.getByTitle('Unpublish', { exact: true });
    await expect(withdraw).toBeInViewport();
    const bounds = await withdraw.boundingBox();
    expect(bounds?.width).toBeGreaterThanOrEqual(tapFloor());
    expect(bounds?.height).toBeGreaterThanOrEqual(tapFloor());
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
    await page.screenshot({ path: testInfo.outputPath('pending-native-withdrawal-320.png') });
    await withdraw.click({ timeout: 3500 });
    await expect.poll(async () => (await request.get(api + publicAddress)).status()).toBe(404);
    const saved = await (await request.get(api + endpoint, { headers })).json();
    expect(saved).toMatchObject({ title: draftB, status: 'draft', blocks: [{ type: 'paragraph', text: proseB }] });
    const list = await (await request.get(api + '/api/articles')).json();
    expect(list.some((entry: { slug: string }) => '/api/articles/' + entry.slug === publicAddress)).toBe(false);
    await page.reload();
    await expect(field).toHaveValue(draftB);
    await expect(page.getByPlaceholder('Paragraph text…')).toHaveValue(proseB);
    await expect(page.getByTitle('Publish', { exact: true })).toBeVisible();
  } finally {
    await oldReview.close();
  }
});

test('the native publication click keeps a newer edit private while a prior save is in flight', async ({ page, request }) => {
  const { title, headers, existing } = await prepare(page, request);
  const endpoint = await existing();
  const detail = site + '/admin/magazine?article=' + endpoint.split('/').pop();
  await page.goto(detail);
  const field = page.getByPlaceholder('Article title');
  await expect(field).toHaveValue(title);
  await page.getByTitle('Publish', { exact: true }).click();
  await expect(page.getByTitle('Unpublish', { exact: true })).toBeVisible();
  const stored = await (await request.get(api + endpoint, { headers })).json();
  const publicAddress = '/api/articles/' + stored.slug;
  const read = async (path: string) => (await request.get(api + path, { headers })).json();

  const editionB = title + ' reviewed middle edition';
  const draftC = title + ' newer private edition';
  let enter!: () => void;
  const saving = new Promise<void>(resolve => { enter = resolve; });
  let resume!: () => void;
  const held = new Promise<void>(resolve => { resume = resolve; });
  let intercepted = false;
  await page.route('**' + endpoint, async route => {
    if (route.request().method() === 'PUT' && !intercepted) {
      intercepted = true;
      enter();
      await held;
    }
    await route.continue();
  });

  try {
    await field.fill(editionB);
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await saving;
    expect((await read(publicAddress)).title).toBe(title);
    await page.getByTitle('Publish changes', { exact: true }).click();
    await field.fill(draftC);
    expect((await read(publicAddress)).title).toBe(title);
    resume();

    await expect.poll(async () => (await read(publicAddress)).title).toBe(editionB);
    await expect.poll(async () => (await read(endpoint)).title).toBe(draftC);
    expect((await read(publicAddress)).title).toBe(editionB);
    await expect(page.getByTitle('Publish changes', { exact: true })).toBeVisible();
    await page.reload();
    await expect(field).toHaveValue(draftC);
    expect((await read(publicAddress)).title).toBe(editionB);
  } finally {
    resume();
  }
});

test('native Magazine keyboard editing stays in the modal and Escape safely returns to its row', async ({ page, request }, testInfo) => {
  const { title, headers, existing } = await prepare(page, request);
  const endpoint = await existing();
  await page.goto(site + '/admin/magazine');
  const opener = page.getByRole('button', { name: new RegExp(title) });
  await opener.focus();
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Edit article' });
  await expect(dialog).toBeVisible();
  const close = dialog.getByTitle('Close', { exact: true });
  const titleField = dialog.getByPlaceholder('Article title');
  await expect(close).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(titleField).toBeFocused();
  await close.focus();
  await page.keyboard.press('Shift+Tab');
  expect(await dialog.evaluate(element => element.contains(document.activeElement))).toBe(true);
  await page.keyboard.press('Tab');
  await expect(close).toBeFocused();

  const addBlock = dialog.getByRole('button', { name: 'Add block', exact: true });
  await addBlock.focus();
  await page.keyboard.press('Enter');
  const paragraph = dialog.getByRole('button', { name: 'Paragraph', exact: true });
  await expect(paragraph).toBeVisible();
  await paragraph.focus();
  await page.keyboard.press('Escape');
  await expect(addBlock).toBeFocused();
  await expect(dialog).toBeVisible();

  let release!: () => void;
  const pending = new Promise<void>(resolve => { release = resolve; });
  let saves = 0;
  await page.route('**' + endpoint, async route => {
    if (route.request().method() !== 'PUT') return route.continue();
    saves += 1;
    await pending;
    return route.continue();
  });
  const updated = title + ' keyboard revision';
  await titleField.fill(updated);
  const waitForSave = page.waitForResponse(response =>
    new URL(response.url()).pathname === endpoint && response.request().method() === 'PUT');
  try {
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    await expect.poll(() => saves).toBe(1);
    await expect(dialog).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath('editor-saving-before-keyboard-close.png') });
  } finally {
    release();
  }
  expect((await waitForSave).ok()).toBe(true);
  expect(saves).toBe(1);
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole('button', { name: new RegExp(updated) })).toBeFocused();
  const saved = await (await request.get(api + endpoint, { headers })).json();
  expect(saved).toMatchObject({ title: updated, status: 'draft' });
});

test('native Magazine Reader preview links remain reachable at the dialog boundary', async ({ page, request, browserName }) => {
  const tab = browserName === 'webkit' ? 'Alt+Tab' : 'Tab';
  const { title, headers } = await prepare(page, request);
  const seeded = await request.post(api + '/api/admin/articles', { headers, data: {
    title, blocks: [
      { type: 'product_link', title: 'Synthetic preview tea', href: '/shop/product/synthetic-preview-tea?store=fixture' },
    ],
  } });
  expect(seeded.status()).toBe(201);
  const { id } = await seeded.json();
  await page.setViewportSize({ width: 1100, height: 770 });
  await page.goto(site + '/admin/magazine?article=' + id);
  const dialog = page.getByRole('dialog', { name: 'Edit article' });
  await dialog.getByRole('button', { name: 'Reader', exact: true }).click();
  const desktop = dialog.getByRole('button', { name: 'Desktop', exact: true });
  const close = dialog.getByTitle('Close', { exact: true });
  const tea = dialog.frameLocator('iframe[title="Immersive reader preview"]').getByRole('link', { name: /Synthetic preview tea/ });
  await expect(tea).toBeVisible();
  await desktop.focus();
  await page.keyboard.press(tab);
  await expect(tea).toBeFocused({ timeout: 2500 });
  await page.keyboard.press(tab);
  await expect(close).toBeFocused({ timeout: 2500 });
  await page.keyboard.press('Shift+' + tab);
  await expect(tea).toBeFocused({ timeout: 2500 });
  if (browserName === 'webkit') {
    await page.keyboard.press(tab);
    await expect(close).toBeFocused();
  }
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
});

for (const startsPublished of [false, true]) {
  test(`the same native ${startsPublished ? 'replacement' : 'draft'} stays editable after a committed save loses its response`, async ({ page, request }) => {
    const { title, headers, existing } = await prepare(page, request);
    const endpoint = await existing();
    await page.goto(site + '/admin/magazine?article=' + endpoint.split('/').pop());
    const field = page.getByPlaceholder('Article title');
    await expect(field).toHaveValue(title);
    let publicAddress: string | undefined;
    let approvedBytes: string | undefined;
    if (startsPublished) {
      await page.getByTitle('Publish', { exact: true }).click();
      await expect(page.getByTitle('Unpublish', { exact: true })).toBeVisible();
      const saved = await (await request.get(api + endpoint, { headers })).json();
      publicAddress = '/api/articles/' + saved.slug;
      approvedBytes = await (await request.get(api + publicAddress)).text();
    }
    const written = title + ' committed before reset';
    const next = title + ' following private edit';
    const responses: number[] = [];

    await page.route('**' + endpoint, async route => {
      if (route.request().method() !== 'PUT') return route.continue();
      const response = await route.fetch();
      responses.push(response.status());
      if (responses.length === 1) return route.abort('connectionreset');
      return route.fulfill({ response });
    });

    await field.fill(written);
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect.poll(() => responses).toEqual([200, 409]);
    await expect.poll(async () => (await (await request.get(api + endpoint, { headers })).json()).title).toBe(written);
    await expect(field).toHaveValue(written);

    await field.fill(next);
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect.poll(async () => (await (await request.get(api + endpoint, { headers })).json()).title).toBe(next);
    expect(responses).toEqual([200, 409, 200]);
    if (publicAddress) expect(await (await request.get(api + publicAddress)).text()).toBe(approvedBytes);
  });
}

test('a stale native editor cannot adopt a competing save with the same title and different prose', async ({ page, request }) => {
  const prose = 'Synthetic original passage.';
  const next = 'Synthetic competing passage.';
  const { title, headers, existing } = await prepare(page, request);
  const endpoint = await existing(prose);
  const target = site + '/admin/magazine?article=' + endpoint.split('/').pop();
  await page.goto(target);
  const older = await page.context().newPage();
  try {
    const origin = new URL(site!).origin;
    await older.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
    await older.goto(target);
    await expect(older.getByPlaceholder('Paragraph text…')).toHaveValue(prose);
    await page.getByPlaceholder('Paragraph text…').fill(next);
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect.poll(async () => (await (await request.get(api + endpoint, { headers })).json()).blocks[0].text).toBe(next);

    const rejected = older.waitForResponse(response =>
      new URL(response.url()).pathname === endpoint && response.request().method() === 'PUT');
    await older.getByRole('button', { name: 'Save', exact: true }).click();
    expect((await rejected).status()).toBe(409);
    await expect(older.getByText(/This article changed/)).toBeVisible();
    await expect(older.getByPlaceholder('Paragraph text…')).toHaveValue(prose);
    const saved = await (await request.get(api + endpoint, { headers })).json();
    expect(saved).toMatchObject({ title, blocks: [{ type: 'paragraph', text: next }] });
  } finally {
    await older.close();
  }
});

test('metadata-only structured paste keeps the stored private article body', async ({ page, request }, info) => {
  if (info.project.use.hasTouch) await page.setViewportSize({ width: 320, height: 780 });
  const { title, headers, existing } = await prepare(page, request);
  const words = 'The fictional manuscript stays intact after a title correction.';
  const endpoint = await existing(words);
  await page.goto(site + '/admin/magazine?article=' + endpoint.split('/').pop());
  const field = page.getByPlaceholder('Article title');
  await expect(field).toHaveValue(title);
  const paste = page.getByPlaceholder(/Paste structured content here|TITLE: My Article/).filter({ visible: true });
  const visibleDisclosure = page.getByText('Paste from Claude', { exact: true }).filter({ visible: true });
  const applyPaste = async (value: string) => {
    if (!await paste.isVisible()) await visibleDisclosure.click();
    await paste.fill(value);
    const saved = page.waitForResponse(response => response.request().method() === 'PUT' &&
      new URL(response.url()).pathname === endpoint);
    await page.getByRole('button', { name: 'Parse into blocks', exact: true }).filter({ visible: true }).click();
    expect((await saved).status()).toBe(200);
  };

  const corrected = title + ' with a corrected title';
  const subtitle = 'A fictional corrected subtitle';
  await applyPaste(`TITLE: ${corrected}\n---\nSUBTITLE: ${subtitle}`);
  const readPrivate = async () => (await request.get(api + endpoint, { headers })).json();
  expect(await readPrivate()).toMatchObject({ title: corrected, subtitle, status: 'draft', blocks: [{ type: 'paragraph', text: words }] });
  await expect(field).toHaveValue(corrected);

  const replacement = 'A fully supplied new fictional opening deliberately replaces the draft body.';
  await applyPaste('INTRO\n' + replacement);
  expect(await readPrivate()).toMatchObject({ title: corrected, subtitle, status: 'draft', blocks: [{ type: 'intro', text: replacement }] });
});

for (const withdrawing of [false, true]) {
  test(`native Magazine confirms a committed ${withdrawing ? 'withdrawal' : 'publication'} whose response was lost`, async ({ page, request }) => {
    const { title, headers, existing } = await prepare(page, request);
    const passage = 'A fictional edition with a distinct approved passage.';
    const endpoint = await existing(passage);
    const readPrivate = async () => (await request.get(api + endpoint, { headers })).json();
    await page.goto(site + '/admin/magazine?article=' + endpoint.split('/').pop());
    const dialog = page.getByRole('dialog', { name: 'Edit article' });
    const publish = dialog.getByTitle('Publish', { exact: true });
    const withdraw = dialog.getByTitle('Unpublish', { exact: true });
    await expect(dialog.getByPlaceholder('Article title')).toHaveValue(title);
    if (withdrawing) {
      await publish.click();
      await expect(withdraw).toBeVisible();
    }
    const responses: number[] = [];
    const actionPath = endpoint + (withdrawing ? '/unpublish' : '/publish');
    await page.route('**' + actionPath, async route => {
      const response = await route.fetch();
      responses.push(response.status());
      if (responses.length === 1) return route.abort('connectionreset');
      return route.fulfill({ response });
    });
    await (withdrawing ? withdraw : publish).click();
    await expect.poll(() => responses).toEqual([200, 409]);
    const applied = await readPrivate();
    expect(applied).toMatchObject({ title, status: withdrawing ? 'draft' : 'published', blocks: [{ type: 'paragraph', text: passage }] });
    const address = '/api/articles/' + applied.slug;
    const after = await request.get(api + address);
    expect(after.status()).toBe(withdrawing ? 404 : 200);
    const bytes = await after.text();
    if (!withdrawing) expect(bytes).toContain(passage);
    await expect(withdrawing ? publish : withdraw).toBeVisible();

    await dialog.getByPlaceholder('Paragraph text…').fill('Another fictional sentence saved privately after recovery.');
    await dialog.getByRole('button', { name: 'Save', exact: true }).click();
    await expect.poll(async () => (await readPrivate()).blocks[0].text).toBe('Another fictional sentence saved privately after recovery.');
    const publicAfterEdit = await request.get(api + address);
    if (withdrawing) expect(publicAfterEdit.status()).toBe(404);
    else expect(await publicAfterEdit.text()).toBe(bytes);
    expect(responses).toEqual([200, 409]);
  });
}

test('native publication recovery never absorbs a simultaneous private replacement', async ({ page, request }) => {
  const { title, headers, existing } = await prepare(page, request);
  const selected = 'Fictional prose selected for publication.';
  const competing = 'Different fictional prose from a simultaneous editor.';
  const endpoint = await existing(selected);
  const readPrivate = async () => (await request.get(api + endpoint, { headers })).json();
  await page.goto(site + '/admin/magazine?article=' + endpoint.split('/').pop());
  await expect(page.getByPlaceholder('Article title')).toHaveValue(title);
  const responses: number[] = [];
  await page.route('**' + endpoint + '/publish', async route => {
    const response = await route.fetch();
    responses.push(response.status());
    if (responses.length === 1) {
      expect(response.status()).toBe(200);
      const applied = await readPrivate();
      const newer = await request.put(api + endpoint, { headers, data: {
        review_digest: applied.review_digest, title, blocks: [{ type: 'paragraph', text: competing }],
      } });
      expect(newer.status()).toBe(200);
      return route.abort('connectionreset');
    }
    return route.fulfill({ response });
  });
  await page.getByTitle('Publish', { exact: true }).click();
  await expect.poll(() => responses).toEqual([200, 409]);
  await expect(page.getByText(/This article changed/)).toBeVisible();
  await expect(page.getByPlaceholder('Paragraph text…')).toHaveValue(selected);
  const current = await readPrivate();
  expect(current).toMatchObject({ title, has_pending_revision: true, blocks: [{ type: 'paragraph', text: competing }] });
  const visible = await (await request.get(api + '/api/articles/' + current.slug)).json();
  expect(visible.blocks).toMatchObject([{ type: 'paragraph', text: selected }]);
});

for (const legacyShape of ['metadata only', 'mixed list']) {
  test(`the native editor can correct the title of an older ${legacyShape} edition`, async ({ page, request }) => {
    const { title, headers } = await prepare(page, request);
    const text = 'The fictional stored passage must remain exactly as it was.';
    const covered = legacyShape === 'mixed list';
    const old = await request.post(api + '/api/admin/articles', { headers, data: {
      title, subtitle: 'A saved synthetic subtitle',
      blocks: covered ? JSON.stringify([null, { type: 'paragraph', text }]) : '{}',
      tags: covered ? JSON.stringify([null, 'fictional']) : '{}',
    } });
    expect(old.status()).toBe(201);
    const { id } = await old.json();
    const endpoint = '/api/admin/articles/' + id;
    await page.goto(site + '/admin/magazine?article=' + id);
    const articleTitle = page.getByPlaceholder('Article title');
    await expect(articleTitle).toHaveValue(title);
    if (covered) await expect(page.getByPlaceholder('Paragraph text…')).toHaveValue(text);

    const corrected = title + ' corrected';
    await articleTitle.fill(corrected);
    const writing = page.waitForResponse(response => response.request().method() === 'PUT' &&
      new URL(response.url()).pathname === endpoint);
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    expect((await writing).status()).toBe(200);
    const saved = await (await request.get(api + endpoint, { headers })).json();
    expect(saved).toMatchObject({
      title: corrected, subtitle: 'A saved synthetic subtitle', status: 'draft',
      blocks: covered ? [{ type: 'paragraph', text }] : [], tags: covered ? ['fictional'] : [],
    });
  });
}
