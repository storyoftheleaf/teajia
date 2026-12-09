import { expect, test, type Page } from './fixtures';

const api = process.env.TEAJIA_BESPOKE_FIXTURE_API;
const site = process.env.PLAYWRIGHT_BASE_URL;
test.use({ launchOptions: { args: ['--mute-audio'] }, serviceWorkers: 'block' });
test.skip(!api || !site, 'Uses the isolated offline Worker and Vite fixture.');

async function seedPublicAndPrivate(request: Page['request']) {
  for (const origin of [api!, site!]) expect(new URL(origin).hostname).toBe('127.0.0.1');
  const login = await request.post(api + '/api/auth/login', { data: { identifier: 'sandbox', password: 'sandbox' } });
  expect(login.status()).toBe(200);
  const { token } = await login.json();
  const headers = { Authorization: 'Bearer ' + token };
  const story = '/api/story-content/porcelain-and-tea';
  const label = 'Synthetic ' + crypto.randomUUID().slice(0, 8);
  const put = (title: string) => request.put(api + story + '/draft', { headers, data: { content: { text: { 'title-1': title } } } });
  const published = await put(label + ' public A');
  expect(published.status()).toBe(200);
  expect((await request.post(api + story + '/publish', {
    headers, data: { review_digest: (await published.json()).review_digest },
  })).status()).toBe(200);
  expect((await put(label + ' private B')).status()).toBe(200);

  return { token, story, label };
}

async function prepareEditor(page: Page, token: string) {
  const origin = new URL(site!).origin;
  await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
  await page.addInitScript(jwt => localStorage.setItem('teajia_token', jwt), token);
}

test('a cold editor waits for its saved private draft before enabling changes', async ({ page, request }) => {
  const { token, story, label } = await seedPublicAndPrivate(request);
  await prepareEditor(page, token);
  let releaseDraft = () => {};
  const pending = new Promise<void>(resolve => { releaseDraft = resolve; });
  let count = 0;
  await page.route(`**${story}?state=draft&review=1`, async route => {
    count += 1;
    await pending;
    await route.continue();
  });
  await page.goto(site + '/tests/bespoke-story-review.harness.html');
  const title = page.locator('h1');
  await expect(title).toHaveText(label + ' public A');
  const edit = page.getByTitle('Owner editing');
  await expect(edit).toBeVisible();
  try {
    await expect.poll(() => count).toBe(1);
    await expect(edit).toBeDisabled();
    await expect(page.locator('h1[contenteditable="true"]')).toHaveCount(0);
    expect(await (await request.get(api + story)).json()).toEqual({ text: { 'title-1': label + ' public A' } });
  } finally {
    releaseDraft();
  }
  await expect(edit).toBeEnabled();
  await edit.click();
  await expect(page.locator('h1[contenteditable="true"]')).toHaveText(label + ' private B');
  await expect(page.getByRole('button', { name: 'publish', exact: true })).toBeEnabled();
});

test('a failed initial private draft lookup can be retried without showing the public copy as the draft', async ({ page, request }) => {
  const { token, story, label } = await seedPublicAndPrivate(request);
  await prepareEditor(page, token);
  let attempts = 0;
  await page.route(`**${story}?state=draft&review=1`, async route => {
    attempts += 1;
    if (attempts === 1) return route.fulfill({ status: 503, json: { error: 'A simulated interruption' } });
    await route.continue();
  });
  await page.goto(site + '/tests/bespoke-story-review.harness.html');
  await expect(page.locator('h1')).toHaveText(label + ' public A');
  await expect(page.locator('h1[contenteditable="true"]')).toHaveCount(0);
  await page.getByRole('button', { name: 'Retry loading the draft' }).click();
  await expect.poll(() => attempts).toBe(2);
  await page.getByTitle('Owner editing').click();
  await expect(page.locator('h1[contenteditable="true"]')).toHaveText(label + ' private B');
});

test('an editor who loses access cannot continue displaying the loaded draft', async ({ page, request }) => {
  const { token, label } = await seedPublicAndPrivate(request);
  await prepareEditor(page, token);
  await page.goto(site + '/tests/bespoke-story-review.harness.html?audienceFixture=1');
  await expect(page.locator('h1')).toHaveText(label + ' public A');
  await page.getByTitle('Owner editing').click();
  await expect(page.locator('h1[contenteditable="true"]')).toHaveText(label + ' private B');
  await page.getByRole('button', { name: 'Switch fixture to visitor' }).click();
  await expect(page.locator('h1')).toHaveText(label + ' public A');
  await expect(page.getByText(label + ' private B')).toHaveCount(0);
});

test('restoring a private version blocks overlapping edits until its exact saved text is on screen', async ({ page, request }) => {
  const { token, story, label } = await seedPublicAndPrivate(request);
  await prepareEditor(page, token);
  const headers = { Authorization: 'Bearer ' + token };
  const versions = await request.get(api + story + '/versions', { headers });
  expect(versions.status()).toBe(200);
  expect((await versions.json()).length).toBeGreaterThan(0);

  let allowResponse = () => {};
  const held = new Promise<void>(resolve => { allowResponse = resolve; });
  let saved = '';
  let restoreAttempts = 0;
  await page.route(`**${story}/restore/*`, async route => {
    restoreAttempts += 1;
    if (restoreAttempts === 1) return route.fulfill({ status: 503, json: { error: 'A simulated interruption' } });
    const response = await route.fetch();
    expect(response.status()).toBe(200);
    saved = (await response.json()).content.text['title-1'];
    await held;
    await route.fulfill({ response });
  });
  await page.goto(site + '/tests/bespoke-story-review.harness.html');
  await page.getByTitle('Owner editing').click();
  const edit = page.locator('h1[contenteditable="true"]');
  await expect(edit).toHaveText(label + ' private B');
  await page.getByRole('button', { name: 'undo', exact: true }).click();
  const restore = page.getByRole('button', { name: /restore$/ }).first();
  await restore.click();
  await expect(page.getByText('Restore failed. Try again.')).toBeVisible();
  await expect(edit).toHaveText(label + ' private B');
  expect(await (await request.get(api + story + '?state=draft', { headers })).json()).toEqual({
    text: { 'title-1': label + ' private B' },
  });
  await restore.click();
  try {
    await expect.poll(() => saved).not.toBe('');
    await expect(edit).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'publish', exact: true })).toBeDisabled();
  } finally {
    allowResponse();
  }
  await expect(edit).toHaveText(saved);
  await expect(page.getByRole('button', { name: 'publish', exact: true })).toBeEnabled();
  const restored = await request.get(api + story + '?state=draft', { headers });
  expect((await restored.json()).text['title-1']).toBe(saved);
  expect((await (await request.get(api + story)).json()).text['title-1']).toBe(label + ' public A');
});

test('an interrupted private autosave retries the current change on reconnect', async ({ page, request }) => {
  const { token, story, label } = await seedPublicAndPrivate(request);
  await prepareEditor(page, token);
  const headers = { Authorization: 'Bearer ' + token };
  let attempts = 0;
  await page.route(`**${story}/draft`, async route => {
    attempts += 1;
    if (attempts === 1) return route.fulfill({ status: 503, json: { error: 'A simulated interruption' } });
    await route.continue();
  });
  await page.goto(site + '/tests/bespoke-story-review.harness.html');
  await page.getByTitle('Owner editing').click();
  const title = page.locator('h1[contenteditable="true"]');
  await expect(title).toHaveText(label + ' private B');
  await title.fill(label + ' recovered C');
  await title.press('Enter');
  await expect.poll(() => attempts).toBe(1);
  await expect(page.getByText('unsaved draft', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'publish', exact: true })).toBeDisabled();
  expect(await (await request.get(api + story + '?state=draft', { headers })).json()).toEqual({
    text: { 'title-1': label + ' private B' },
  });
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await expect.poll(() => attempts).toBe(2);
  await expect(page.getByText('draft saved', { exact: true })).toBeVisible();
  expect(await (await request.get(api + story + '?state=draft', { headers })).json()).toEqual({
    text: { 'title-1': label + ' recovered C' },
  });
  expect(await (await request.get(api + story)).json()).toEqual({
    text: { 'title-1': label + ' public A' },
  });
});

test('a restore reply from before access loss does not replace the newly loaded draft', async ({ page, request }) => {
  const { token, story, label } = await seedPublicAndPrivate(request);
  await prepareEditor(page, token);
  const headers = { Authorization: 'Bearer ' + token };
  let release = () => {};
  const held = new Promise<void>(resolve => { release = resolve; });
  let sent = false;
  await page.route(`**${story}/restore/*`, async route => {
    const response = await route.fetch();
    expect(response.status()).toBe(200);
    sent = true;
    await held;
    await route.fulfill({ response });
  });
  await page.goto(site + '/tests/bespoke-story-review.harness.html?audienceFixture=1');
  await page.getByTitle('Owner editing').click();
  await expect(page.locator('h1[contenteditable="true"]')).toHaveText(label + ' private B');
  await page.getByRole('button', { name: 'undo', exact: true }).click();
  await page.getByRole('button', { name: /restore$/ }).first().click();
  try {
    await expect.poll(() => sent).toBe(true);
    await page.getByRole('button', { name: 'Switch fixture to visitor' }).click();
    await expect(page.locator('h1')).toHaveText(label + ' public A');
    const newer = await request.put(api + story + '/draft', {
      headers, data: { content: { text: { 'title-1': label + ' private C' } } },
    });
    expect(newer.status()).toBe(200);
    const previousReply = page.waitForResponse(response => new URL(response.url()).pathname.startsWith(story + '/restore/'));
    release();
    await previousReply;
    await expect(page.locator('h1')).toHaveText(label + ' public A');
  } finally {
    release();
  }
  await page.getByRole('button', { name: 'Switch fixture to editor' }).click();
  await page.getByTitle('Owner editing').click();
  await expect(page.locator('h1[contenteditable="true"]')).toHaveText(label + ' private C');
  await expect(page.getByRole('button', { name: 'publish', exact: true })).toBeEnabled();
});

test('reconnect while an autosave request is still pending retries once if that request fails', async ({ page, request }) => {
  const { token, story, label } = await seedPublicAndPrivate(request);
  await prepareEditor(page, token);
  const headers = { Authorization: 'Bearer ' + token };
  let resume = () => {};
  const held = new Promise<void>(resolve => { resume = resolve; });
  let attempts = 0;
  await page.route(`**${story}/draft`, async route => {
    attempts += 1;
    if (attempts === 1) {
      await held;
      return route.fulfill({ status: 503, json: { error: 'The request began while the connection was unavailable.' } });
    }
    await route.continue();
  });
  await page.goto(site + '/tests/bespoke-story-review.harness.html');
  await page.getByTitle('Owner editing').click();
  const title = page.locator('h1[contenteditable="true"]');
  await expect(title).toHaveText(label + ' private B');
  await title.fill(label + ' recovered C');
  await title.press('Enter');
  try {
    await expect.poll(() => attempts).toBe(1);
    await page.evaluate(() => {
      // More than one network notification should not submit multiple copies.
      for (let index = 0; index < 3; index += 1) window.dispatchEvent(new Event('online'));
    });
    expect(attempts).toBe(1);
  } finally {
    resume();
  }
  await expect.poll(() => attempts).toBe(2);
  await expect(page.getByText('draft saved', { exact: true })).toBeVisible();
  expect(await (await request.get(api + story + '?state=draft', { headers })).json()).toEqual({
    text: { 'title-1': label + ' recovered C' },
  });
  expect(await (await request.get(api + story)).json()).toEqual({
    text: { 'title-1': label + ' public A' },
  });
  expect(attempts).toBe(2);
});

test('touch editor keeps keyboard focus in the draft sheet and saves only after Done', async ({ page, request, hasTouch }, info) => {
  test.skip(!hasTouch, 'Exercises the touch draft sheet.');
  const { token, story, label } = await seedPublicAndPrivate(request);
  await prepareEditor(page, token);
  const headers = { Authorization: 'Bearer ' + token };
  await page.goto(site + '/tests/bespoke-story-review.harness.html?styled=1');
  await page.getByTitle('Owner editing').tap();
  const title = page.getByText(label + ' private B', { exact: true });
  await expect(title).toBeVisible();
  await title.tap();
  const field = page.getByRole('textbox');
  await expect(field).toBeFocused();
  await field.fill(label + ' private C');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'cancel', exact: true })).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(field).toBeFocused();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.screenshot({ path: info.outputPath('touch-draft-sheet.png') });

  expect(await (await request.get(api + story + '?state=draft', { headers })).json()).toEqual({
    text: { 'title-1': label + ' private B' },
  });
  await page.keyboard.press('Escape');
  await expect(field).toHaveCount(0);
  await expect(title).toBeVisible();
  await expect(title).toBeFocused();

  await title.press('Enter');
  await field.fill(label + ' private C');
  await page.getByRole('button', { name: 'done', exact: true }).tap();
  await expect(field).toHaveCount(0);
  await expect(page.getByRole('heading', { level: 1 })).toContainText(label + ' private C');
  await expect(page.getByText('draft saved', { exact: true })).toBeVisible();
  expect(await (await request.get(api + story + '?state=draft', { headers })).json()).toEqual({
    text: { 'title-1': label + ' private C' },
  });
  expect(await (await request.get(api + story)).json()).toEqual({
    text: { 'title-1': label + ' public A' },
  });
});
