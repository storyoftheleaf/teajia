import { expect, test, type Page } from './fixtures';

test.use({ viewport: { width: 390, height: 735 }, launchOptions: { args: ['--mute-audio'] }, serviceWorkers: 'block' });

const slug = 'paper-moon-fixture';
const curated = '/read/porcelain-and-tea';
const title = 'The Paper Moon';
const subtitle = 'The fictional description usually sent to link cards.';
const opening = 'A thread of light crossed the folding screen.';
const paragraphs = Array.from({ length: 14 }, (_, i) => ({
  type: 'paragraph',
  text: `Section ${i + 1}. ` + 'The empty workbench stood in the square of light. '.repeat(12),
}));

function defer() {
  let resume = () => {};
  const pending = new Promise<void>(resolve => { resume = resolve; });
  return { resume, pending };
}

async function foreground(page: Page, restored = false) {
  await page.evaluate(fromHistory => {
    if (fromHistory) {
      window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
      return;
    }
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' });
    document.dispatchEvent(new Event('visibilitychange'));
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' });
    document.dispatchEvent(new Event('visibilitychange'));
    Reflect.deleteProperty(document, 'visibilityState');
  }, restored);
}

async function mockCuratedArticle(page: Page) {
  await page.route('**/src/pages/read/CraftRenewalPorcelain.tsx*', route => route.fulfill({
    contentType: 'text/javascript',
    body: `import React from '/node_modules/.vite/deps/react.js';
      import { Helmet } from '/node_modules/.vite/deps/react-helmet-async.js';
      export default function SyntheticArticle() {
        return React.createElement('article', { style: { minHeight: '3200px' } },
          React.createElement(Helmet, null, React.createElement('title', null, ${JSON.stringify(title + ' · Teajia')})),
          React.createElement('h1', null, ${JSON.stringify(title)}));
      }`,
  }));
}

for (const layout of ['default', 'immersive_scroll', 'curated']) {
  test(`${layout} waits for current publication after foregrounding and takes a withdrawn story off screen`, async ({ page, baseURL }) => {
    const origin = new URL(baseURL!).origin;
    const path = layout === 'curated' ? curated : '/article/' + slug;
    const lookup = layout === 'curated' ? '/api/public/read/publish-state' : '/api/articles/' + slug;
    let checks = 0;
    let withdrawn = false;
    let hold: ReturnType<typeof defer> | undefined;
    await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
    if (layout === 'curated') await mockCuratedArticle(page);
    await page.route(origin + path, async route => {
      const shell = await route.fetch();
      const inherited = '<meta property="og:description" data-editorial-head="' + path + '" content="A description supplied by Pages before the browser opened">';
      const markup = (await shell.text()).replace('</head>', inherited + '</head>');
      const body = markup.replace(/<title>[^<]*<\/title>/, `<title>${title} · Teajia</title>`);
      return route.fulfill({ response: shell, body });
    });
    await page.route('**/api/**', async route => {
      const url = new URL(route.request().url());
      if (url.origin !== origin) return route.abort();
      if (url.pathname === lookup) {
        checks += 1;
        await hold?.pending;
      }
      if (url.pathname === '/api/public/read/publish-state') {
        return route.fulfill({ json: { states: { [curated]: withdrawn ? 'draft' : 'live' } } });
      }
      if (url.pathname === '/api/articles/' + slug) {
        if (withdrawn) return route.fulfill({ status: 404, json: { error: 'Article not found' } });
        return route.fulfill({ json: {
          id: slug, slug, title, subtitle, status: 'published', published_at: '2026-12-08', layout_template: layout, tags: [],
          blocks: [{ type: 'cover', title }, { type: 'intro', text: opening }, ...paragraphs],
        } });
      }
      return route.fulfill({ json: [] });
    });
    const initialPublication = defer();
    hold = initialPublication;
    try {
      await page.goto(path);
      await expect.poll(() => checks).toBeGreaterThan(0);
      await expect(page.locator('head meta[data-editorial-head]')).toHaveCount(0);
      await expect(page.getByRole('status', { name: 'Loading' }).first()).toBeVisible();
      await expect(page).not.toHaveTitle(title + ' · Teajia');
    } finally {
      initialPublication.resume();
    }
    const storyTitle = page.getByText(title, { exact: true }).filter({ visible: true }).first();
    await expect(storyTitle).toBeVisible();
    await expect(page).toHaveTitle(title + ' · Teajia');
    const currentDescription = page.locator(`head meta[property="og:description"][content="${subtitle}"]`);
    if (layout === 'default') await expect(currentDescription).toHaveCount(1);
    const inheritedHead = page.locator('head meta[data-editorial-head]');
    await expect(inheritedHead).toHaveCount(layout === 'curated' ? 1 : 0);
    const track = page.getByRole('region', { name: 'Article pages' });
    const position = layout === 'default'
      ? () => track.evaluate(el => el.scrollLeft)
      : () => page.evaluate(() => window.scrollY);
    if (layout === 'default') {
      await track.evaluate(el => el.scrollTo({ left: el.clientWidth, behavior: 'instant' }));
      await expect.poll(async () => Math.round(await position())).toBe(await track.evaluate(el => el.clientWidth));
    } else {
      await page.evaluate(() => window.scrollTo({ top: 1190, behavior: 'instant' }));
      await expect.poll(position).toBe(1190);
    }
    const expectedPosition = await position();

    const publicCheck = defer();
    hold = publicCheck;
    const before = checks;
    try {
      const hidden = await page.evaluate(() => {
        window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true }));
        return { title: document.title, inherited: document.head.querySelectorAll('meta[data-editorial-head]').length };
      });
      expect.soft(hidden.title).not.toContain(title);
      expect.soft(hidden.inherited).toBe(0);
      await foreground(page, layout === 'curated');
      await expect.poll(() => checks).toBe(before + 1);
      await expect(storyTitle).toHaveCount(0);
      expect.soft(await page.title()).not.toContain(title);
      expect.soft(await currentDescription.count()).toBe(0);
      if (layout === 'default') {
        await page.keyboard.press('ArrowRight');
        // A smooth scroll can start on a later compositor frame.
        await page.evaluate(() => new Promise<void>(done => {
          requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(() => done())));
        }));
      }
    } finally {
      publicCheck.resume();
    }
    await expect(storyTitle).toBeVisible();
    await expect(page).toHaveTitle(title + ' · Teajia');
    if (layout === 'default') await expect(currentDescription).toHaveCount(1);
    if (layout === 'curated') await expect(inheritedHead).toHaveCount(1);
    else expect.soft(await inheritedHead.count()).toBe(0);
    await expect.poll(async () => Math.abs((await position()) - expectedPosition)).toBeLessThanOrEqual(4);

    withdrawn = true;
    const withdrawnCheck = defer();
    hold = withdrawnCheck;
    await foreground(page, layout !== 'curated');
    try {
      await expect.poll(() => checks).toBe(before + 2);
      await expect(storyTitle).toHaveCount(0);
      expect.soft(await page.title()).not.toContain(title);
      expect.soft(await currentDescription.count()).toBe(0);
    } finally {
      withdrawnCheck.resume();
    }
    await expect(page.getByText(/^(article|page) not found$/i).first()).toBeVisible();
    await expect(page.getByText(title, { exact: true })).toHaveCount(0);
    await expect(page).not.toHaveTitle(title + ' · Teajia');
    await expect(inheritedHead).toHaveCount(0);
  });
}

test('a cold native edition with older Pages metadata never restores it after a denied lookup', async ({ page, baseURL }, info) => {
  if (!info.project.use.hasTouch) await page.setViewportSize({ width: 1280, height: 900 });
  const origin = new URL(baseURL!).origin;
  const path = '/article/cold-withdrawal-fixture';
  const check = defer();
  let started = false;
  await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
  await page.route(origin + path, async route => {
    const shell = await route.fetch();
    const body = (await shell.text())
      .replace(/<title>[^<]*<\/title>/, `<title>${title} · Teajia</title>`)
      .replace('</head>', `<meta name="description" data-editorial-head="${path}" content="${subtitle}"></head>`);
    return route.fulfill({ response: shell, body });
  });
  await page.route('**/api/**', async route => {
    if (new URL(route.request().url()).pathname !== '/api/articles/cold-withdrawal-fixture') return route.fulfill({ json: [] });
    started = true;
    await check.pending;
    return route.fulfill({ status: 404, json: { error: 'withdrawn fixture' } });
  });

  const metadata = page.locator('head meta[data-editorial-head]');
  try {
    await page.goto(path);
    await expect.poll(() => started).toBe(true);
    await expect(page.getByRole('status', { name: 'Loading' }).first()).toBeVisible();
    await expect(metadata).toHaveCount(0);
    await expect(page).not.toHaveTitle(title + ' · Teajia');
  } finally {
    check.resume();
  }
  await expect(page.getByText('Article not found', { exact: true })).toBeVisible();
  await expect(metadata).toHaveCount(0);
  await expect(page).not.toHaveTitle(title + ' · Teajia');
});

test('the Read shelf hides stale issue and curated links while rechecking an open tab', async ({ page, baseURL }) => {
  const origin = new URL(baseURL!).origin;
  const piece = '/read/legend';
  let withdrawn = false;
  let hold: ReturnType<typeof defer> | undefined;
  let checks = 0;
  await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
  await page.route('**/api/**', async route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    if (url.pathname === '/api/public/read/publish-state' || url.pathname === '/api/read/editorial-issue') {
      checks += 1;
      await hold?.pending;
    }
    if (url.pathname === '/api/public/read/publish-state') {
      return route.fulfill({ json: { states: { [piece]: withdrawn ? 'draft' : 'live', [curated]: 'draft' } } });
    }
    if (url.pathname === '/api/read/editorial-issue') {
      return route.fulfill({ json: { story: withdrawn ? null : { slug, title } } });
    }
    return route.fulfill({ json: [] });
  });
  await page.route('**/*.{webp,jpg,jpeg,png}', route => route.abort());
  await page.goto('/read');
  const issue = page.getByRole('link', { name: title });
  const curatedLinks = page.locator(`a[href="${piece}"]`).filter({ visible: true });
  await expect(issue).toBeVisible();
  await expect(curatedLinks.first()).toBeVisible();
  const before = checks;
  const withdrawnCheck = defer();
  hold = withdrawnCheck;
  withdrawn = true;
  try {
    await foreground(page, true);
    await expect.poll(() => checks).toBe(before + 2);
    await expect(issue).toHaveCount(0);
    await expect(curatedLinks).toHaveCount(0);
  } finally {
    withdrawnCheck.resume();
  }
  await expect(page.getByRole('heading', { name: /Art of Tea/ })).toBeVisible();
  await expect(issue).toHaveCount(0);
  await expect(curatedLinks).toHaveCount(0);
});

test('resuming offline hides the previous edition and reconnecting checks the current one', async ({ page, context, baseURL }) => {
  const origin = new URL(baseURL!).origin;
  const lookup = '/api/articles/' + slug;
  let offline = false;
  let withdrawn = false;
  let checks = 0;
  await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
  await page.route('**/api/**', route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    if (url.pathname !== lookup) return route.fulfill({ json: [] });
    checks += 1;
    if (offline) return route.abort('internetdisconnected');
    if (withdrawn) return route.fulfill({ status: 404, json: { error: 'Article not found' } });
    return route.fulfill({ json: {
      id: slug, slug, title, status: 'published', layout_template: 'immersive_scroll', tags: [],
      blocks: [{ type: 'cover', title }],
    } });
  });
  await page.goto('/article/' + slug);
  await expect(page.getByRole('heading', { name: title })).toBeVisible();

  offline = true;
  await context.setOffline(true);
  await foreground(page);
  await expect(page.getByText('Article not found', { exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: title })).toHaveCount(0);
  const before = checks;

  withdrawn = true;
  offline = false;
  await context.setOffline(false);
  await expect.poll(() => checks).toBe(before + 1);
  await expect(page.getByText('Article not found', { exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: title })).toHaveCount(0);
});

test('a delayed answer from before a second tab pause cannot reopen a withdrawn curated article', async ({ page, baseURL }) => {
  const origin = new URL(baseURL!).origin;
  let checks = 0;
  let withdrawn = false;
  const stale = defer();
  const current = defer();
  await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
  await mockCuratedArticle(page);
  await page.route('**/api/**', async route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    if (url.pathname !== '/api/public/read/publish-state') return route.fulfill({ json: [] });
    const state = withdrawn ? 'draft' : 'live';
    checks += 1;
    if (checks === 2) await stale.pending;
    if (checks === 3) await current.pending;
    return route.fulfill({ json: { states: { [curated]: state } } });
  });
  await page.goto(curated);
  const story = page.getByRole('heading', { name: title });
  await expect(story).toBeVisible();
  try {
    await foreground(page);
    await expect.poll(() => checks).toBe(2);
    await expect(story).toHaveCount(0);
    withdrawn = true;
    await foreground(page);
    stale.resume();
    await expect.poll(() => checks).toBe(3);
    await expect(story).toHaveCount(0);
  } finally {
    stale.resume();
    current.resume();
  }
  await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();
  await expect(story).toHaveCount(0);
});

test('a browser history snapshot cannot contain the previous visible edition while authority is unknown', async ({ page, baseURL }) => {
  const origin = new URL(baseURL!).origin;
  let requests = 0;
  await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
  await page.route('**/api/**', route => {
    if (new URL(route.request().url()).pathname !== '/api/articles/' + slug) return route.fulfill({ json: [] });
    requests += 1;
    return route.fulfill({ json: {
      id: slug, slug, title, status: 'published', layout_template: 'immersive_scroll',
      blocks: [{ type: 'cover', title }, { type: 'intro', text: opening }, ...paragraphs],
    } });
  });
  await page.goto('/article/' + slug);
  const reader = page.getByTestId('immersive-article');
  await expect(reader).toBeVisible();
  await page.evaluate(() => window.scrollTo({ top: 1190, behavior: 'instant' }));
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(1190);
  const requestsBeforeRestore = requests;
  const atPageHide = await reader.evaluate(element => {
    window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true }));
    return { visibility: getComputedStyle(element).visibility, inert: Boolean(element.closest('[inert]')), scroll: window.scrollY };
  });
  expect.soft(atPageHide).toEqual({ visibility: 'hidden', inert: true, scroll: 1190 });
  await foreground(page, true);
  await expect.poll(() => requests).toBeGreaterThan(requestsBeforeRestore);
  await expect(reader).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(1190);
});

test('replacing a long Carousel while reading never exposes invalid paging controls', async ({ page, baseURL }) => {
  const origin = new URL(baseURL!).origin;
  let replacement = false;
  const newer = 'Synthetic Shorter Edition';
  await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
  await page.route('**/api/**', route => {
    if (new URL(route.request().url()).pathname !== '/api/articles/' + slug) return route.fulfill({ json: [] });
    const heading = replacement ? newer : title;
    return route.fulfill({ json: {
      id: slug, slug, title: heading, status: 'published', layout_template: 'default', tags: [],
      blocks: [
        { type: 'cover', title: heading }, { type: 'intro', text: opening },
        ...(!replacement ? paragraphs : []),
      ],
    } });
  });

  await page.goto('/article/' + slug);
  const slider = page.getByRole('slider', { name: 'Reading progress' });
  await slider.focus();
  await page.keyboard.press('End');
  await expect(slider).toHaveAttribute('aria-valuenow', await slider.getAttribute('aria-valuemax') ?? '');
  await page.evaluate(() => {
    const invalidPaging: string[] = [];
    Reflect.set(window, 'syntheticInvalidPaging', invalidPaging);
    const trackProgress = () => {
      const control = document.querySelector('[role="slider"][aria-label="Reading progress"]');
      if (!control || control.closest('[inert]')) return;
      const min = Number(control.getAttribute('aria-valuemin'));
      const max = Number(control.getAttribute('aria-valuemax'));
      const pageIndex = Number(control.getAttribute('aria-valuenow'));
      if (pageIndex < min || pageIndex > max) invalidPaging.push(`${pageIndex}/${max}`);
    };
    new MutationObserver(trackProgress).observe(document.body, { subtree: true, childList: true, attributes: true,
      attributeFilter: ['aria-valuenow', 'aria-valuemax', 'inert'],
    });
  });
  replacement = true;
  await foreground(page, true);
  await expect(page).toHaveTitle(newer + ' · Teajia');
  await expect(slider).toHaveAttribute('aria-valuemax', '4');
  await expect(slider).toHaveAttribute('aria-valuenow', '4');
  await expect(page.getByRole('button', { name: 'Next page', exact: true })).toBeDisabled();
  expect(await page.evaluate(() => Reflect.get(window, 'syntheticInvalidPaging'))).toEqual([]);
  await page.getByRole('button', { name: 'Previous page', exact: true }).click();
  await expect(slider).toHaveAttribute('aria-valuenow', '3');
});

test('the Read shelf keeps its scroll place while the same public entries are checked', async ({ page, baseURL }, testInfo) => {
  const origin = new URL(baseURL!).origin;
  const states = Object.fromEntries([
    '/read/porcelain-and-tea', '/read/rock-remembers', '/read/earth-water-fire', '/read/tea-house',
    '/read/ritual', '/read/atlas', '/read/history', '/read/tasting', '/read/before-the-mist',
    '/read/essay', '/read/field-notes', '/read/field-study', '/read/legend', '/read/craft',
  ].map(path => [path, 'live']));
  let hold: ReturnType<typeof defer> | undefined;
  await page.setViewportSize({ width: 320, height: 690 });
  await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
  await page.route('**/api/**', async route => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/public/read/publish-state' || path === '/api/read/editorial-issue') await hold?.pending;
    if (path === '/api/public/read/publish-state') return route.fulfill({ json: { states } });
    if (path === '/api/read/editorial-issue') return route.fulfill({ json: { story: null } });
    return route.fulfill({ json: {} });
  });
  await page.goto('/read');
  const lowerEntry = page.getByRole('link', { name: /The Pot That Remembers/ });
  await lowerEntry.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
  await expect(lowerEntry).toBeInViewport();
  const position = () => page.evaluate(() => window.scrollY);
  const before = await position();
  expect(before).toBeGreaterThan(600);

  hold = defer();
  try {
    await foreground(page);
    await expect(lowerEntry).toHaveCount(0);
    await expect(page.getByRole('status', { name: 'Loading' })).toBeVisible();
    await expect(page.getByText(/fourteen pieces/i)).toHaveCount(0);
    await expect.poll(async () => Math.abs(await position() - before)).toBeLessThanOrEqual(4);
    await page.screenshot({ path: testInfo.outputPath('read-shelf-keeps-offset-while-checking.png') });
  } finally {
    hold.resume();
  }
  await expect(lowerEntry).toBeInViewport();
  await expect.poll(async () => Math.abs(await position() - before)).toBeLessThanOrEqual(4);
});
