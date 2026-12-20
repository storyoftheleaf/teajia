import { expect, test, type Page } from './fixtures';

test.use({ launchOptions: { args: ['--mute-audio'] }, serviceWorkers: 'block', reducedMotion: 'reduce' });
const slug = 'fictional-kept-edition';
const title = 'A fictional edition readers can keep';
const article = { id: slug, slug, title, path: '/article/' + slug, is_public: false };
type Reader = 'reader-a' | 'reader-b';

function token(reader: Reader) {
  const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url');
  return [encode({ alg: 'HS256', typ: 'JWT' }), encode({
    sub: reader, username: reader, role: 'user', active_account_id: null,
    exp: Math.floor(Date.now() / 1000) + 30 * 24 * 60 * 60,
  }), 'synthetic'].join('.');
}

function gate() {
  let open = () => {};
  const wait = new Promise<void>(resolve => { open = resolve; });
  return { open, wait };
}

async function chooseReader(page: Page, reader: Reader) {
  await page.evaluate(value => {
    localStorage.setItem('teajia_token', value);
    window.dispatchEvent(new Event('teajia:auth-token-changed'));
  }, token(reader));
}

async function setup(page: Page, origin: string, layout: string) {
  const readsA = gate();
  const readsB = gate();
  const firstWrite = gate();
  const observed = { a: 0, b: 0, refreshes: [] as string[], writes: [] as { reader: string; method: string }[] };
  const kept = { 'reader-a': true, 'reader-b': false };
  let holdFirstWrite = false;
  await page.addInitScript(value => localStorage.setItem('teajia_token', value), token('reader-a'));
  await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
  await page.route('**/api/**', async route => {
    const request = route.request();
    const { pathname } = new URL(request.url());
    const payload = request.headers().authorization?.split('.')[1];
    const reader = payload ? JSON.parse(Buffer.from(payload, 'base64url').toString()).sub : '';
    if (pathname === '/api/articles/' + slug) return route.fulfill({ json: {
      ...article, layout_template: layout, status: 'published', tags: [],
      blocks: [{ type: 'cover', title }, { type: 'paragraph', text: 'Fictional words to read later.' }],
    } });
    if (pathname === '/api/auth/me') return route.fulfill(reader ? { json: { id: reader, username: reader } } : { status: 401, json: {} });
    if (pathname === '/api/auth/refresh') {
      observed.refreshes.push(reader);
      return route.fulfill({ json: { token: token(reader) } });
    }
    if (pathname === '/api/me/favourites' || pathname === '/api/me/favourites/articles/' + slug) {
      if (reader !== 'reader-a' && reader !== 'reader-b') return route.fulfill({ status: 401, json: {} });
      if (request.method() === 'GET') {
        const list = { articles: kept[reader] ? [article] : [], shop_teas: [], chest_teas: [] };
        if (reader === 'reader-a') {
          observed.a++;
          await readsA.wait;
        } else {
          observed.b++;
          await readsB.wait;
        }
        return route.fulfill({ json: list });
      }
      observed.writes.push({ reader, method: request.method() });
      if (holdFirstWrite && observed.writes.length === 1) {
        await firstWrite.wait;
        return route.fulfill({ status: 401, json: { code: 'token_expired' } });
      }
      kept[reader] = request.method() === 'PUT';
      return route.fulfill({ json: { kept: kept[reader] } });
    }
    return route.fulfill({ json: [] });
  });
  return { readsA, readsB, firstWrite, observed, heldWrite: () => { holdFirstWrite = true; } };
}

for (const layout of ['default', 'immersive_scroll']) {
  test(`${layout} waits for the kept state before allowing an article change`, async ({ page, baseURL }) => {
    const setupReader = await setup(page, new URL(baseURL!).origin, layout);
    try {
      await page.goto(article.path);
      const control = page.getByTestId('keep-article');
      await expect.poll(() => setupReader.observed.a).toBeGreaterThan(0);
      await expect(control).toBeDisabled();
      await expect(control).not.toHaveAttribute('aria-pressed');
      expect(setupReader.observed.writes).toEqual([]);

      setupReader.readsA.open();
      await expect(control).toHaveAccessibleName('Kept');
      await expect(control).toHaveAttribute('aria-pressed', 'true');
      await control.click();
      await expect(control).toHaveAccessibleName('Keep');
      await expect(control).toHaveAttribute('aria-pressed', 'false');
      expect(setupReader.observed.writes).toEqual([{ reader: 'reader-a', method: 'DELETE' }]);
    } finally {
      setupReader.readsA.open();
      setupReader.readsB.open();
      setupReader.firstWrite.open();
    }
  });

  test(`${layout} clears another reader's kept state and never retries their write under the new session`, async ({ page, baseURL }) => {
    const setupReader = await setup(page, new URL(baseURL!).origin, layout);
    setupReader.readsA.open();
    setupReader.heldWrite();
    try {
      await page.goto(article.path);
      const control = page.getByTestId('keep-article');
      await expect(control).toHaveAccessibleName('Kept');
      await control.click();
      await expect.poll(() => setupReader.observed.writes.length).toBe(1);

      await chooseReader(page, 'reader-b');
      await expect(control).toHaveAccessibleName('Keep');
      await expect.poll(() => setupReader.observed.b).toBeGreaterThan(0);
      expect.soft(await control.getAttribute('aria-pressed')).toBeNull();

      const expired = page.waitForResponse(response => response.url().includes('/api/me/favourites/articles/') && response.status() === 401);
      setupReader.firstWrite.open();
      await expired;
      setupReader.readsB.open();
      await expect(control).toHaveAttribute('aria-pressed', 'false');
      await control.click();
      await expect(control).toHaveAccessibleName('Kept');
      expect(setupReader.observed.refreshes).toEqual([]);
      expect(setupReader.observed.writes).toEqual([{ reader: 'reader-a', method: 'DELETE' }, { reader: 'reader-b', method: 'PUT' }]);
    } finally {
      setupReader.readsA.open();
      setupReader.readsB.open();
      setupReader.firstWrite.open();
    }
  });
}

test('a second tab changes which reader can see the kept mark', async ({ page, baseURL }) => {
  const origin = new URL(baseURL!).origin;
  const reader = await setup(page, origin, 'immersive_scroll');
  const otherTab = await page.context().newPage();
  await otherTab.route('**/*', route => route.fulfill({ contentType: 'text/html', body: '<title>Local reader fixture</title>' }));
  try {
    reader.readsA.open();
    await page.goto(article.path);
    const control = page.getByTestId('keep-article');
    await expect(control).toHaveAccessibleName('Kept');
    await otherTab.goto(origin + '/synthetic-reader-switch');
    await otherTab.evaluate(value => localStorage.setItem('teajia_token', value), token('reader-b'));
    await expect.poll(() => reader.observed.b).toBeGreaterThan(0);
    await expect(control).toHaveAccessibleName('Keep');
    await expect(control).not.toHaveAttribute('aria-pressed');
    reader.readsB.open();
    await expect(control).toHaveAttribute('aria-pressed', 'false');
    await expect(control).toBeEnabled();
    expect(reader.observed.writes).toEqual([]);
  } finally {
    reader.readsB.open();
    reader.firstWrite.open();
    await otherTab.close();
  }
});
