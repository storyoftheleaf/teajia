import { expect, test, type Page } from './fixtures';

test.use({ viewport: { width: 320, height: 690 }, reducedMotion: 'reduce', serviceWorkers: 'block', launchOptions: { args: ['--mute-audio'] } });

const slug = 'fictional-share-paper-clay';
const title = 'A Fictional Edition About IntergenerationalKilnTechnologyAndItsExtraLongUnbrokenTitle';
const artwork = '/__magazine-fictional-cover.png';

async function mockRead(page: Page, baseURL: string, keepNativeShare = false) {
  const origin = new URL(baseURL).origin;
  await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
  await page.addInitScript(allowNativeShare => {
    const fixture = { clipboard: '', count: 0 };
    Object.assign(window, { articleShareFixture: fixture });
    if (!allowNativeShare) Object.defineProperty(navigator, 'share', { value: undefined });
    Object.defineProperty(navigator, 'clipboard', {
      value: { async writeText(text: string) { fixture.clipboard = text; fixture.count += 1; } },
    });
  }, keepNativeShare);
  return origin;
}

for (const layout of ['default', 'immersive_scroll']) {
  test(`${layout} confines and restores Share keyboard focus after a touch browser blurs it`, async ({ page, baseURL }, info) => {
    await mockRead(page, baseURL!);
    await page.route('**/api/**', route => route.fulfill({ json: new URL(route.request().url()).pathname === '/api/articles/' + slug ? {
      slug, id: slug, title: 'Fixture share focus', status: 'published', layout_template: layout,
      blocks: [{ type: 'cover', title: 'Fixture share focus' }, { type: 'back_matter', lines: ['Synthetic colophon.'] }],
    } : [] }));
    await page.goto('/article/' + slug);
    const opener = layout === 'default'
      ? page.getByRole('button', { name: 'Share', exact: true })
      : page.getByTestId('colophon-share');
    await opener.evaluate(button => {
      button.blur();
      button.addEventListener('mousedown', event => event.preventDefault(), { once: true });
    });
    if (info.project.use.hasTouch) await opener.tap();
    else await opener.click();
    const dialog = page.getByRole('dialog', { name: 'Share article' });
    await expect(dialog).toBeVisible();
    const blur = () => page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());

    await blur();
    await page.keyboard.press('Tab');
    await expect(dialog.getByRole('button', { name: 'Close', exact: true })).toBeFocused();
    await blur();
    await page.keyboard.press('Shift+Tab');
    await expect(dialog.getByRole('button', { name: 'Share ↗', exact: true })).toBeFocused();
    await blur();
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(opener).toBeFocused();
  });

  test(`${layout} keeps share controls in the sheet and announces copying on a rotated, enlarged phone`, async ({ page, baseURL }, testInfo) => {
    const origin = await mockRead(page, baseURL!);
    await page.route('**/api/**', route => {
      const path = new URL(route.request().url()).pathname;
      return route.fulfill({ json: path === '/api/articles/' + slug ? {
        slug, id: slug, title, status: 'published', layout_template: layout,
        blocks: [
          { type: 'cover', title },
          { type: 'intro', text: 'The cardboard model stood by the kiln.' },
          { type: 'back_matter', lines: ['Fictional credit for the local proof.'] },
        ],
      } : [] });
    });
    await page.goto('/article/' + slug);
    await expect(page).toHaveTitle(title + ' · Teajia');
    const trigger = layout === 'default'
      ? page.getByRole('button', { name: 'Share', exact: true })
      : page.getByTestId('colophon-share');
    await trigger.evaluate(button => {
      button.blur();
      button.addEventListener('mousedown', event => event.preventDefault(), { once: true });
    });
    if (testInfo.project.use.hasTouch) await trigger.tap();
    else await trigger.click();
    const sheet = page.getByRole('dialog', { name: 'Share article' });
    const articleScope = sheet.getByRole('button', { name: /^The article/ });
    if (layout === 'default') await articleScope.click();
    await expect.soft(articleScope).toHaveAttribute('aria-pressed', 'true');
    await expect(sheet.getByRole('img', { name: 'The image that will be shared' })).toBeVisible();
    const panelFits = () => sheet.evaluate(dialog => {
      const panel = dialog.firstElementChild!;
      return panel.scrollWidth <= panel.clientWidth;
    });
    expect.soft(await panelFits()).toBe(true);
    // Until the site's font loads a phone draws its own, wider letters.
    const fallback = await page.addStyleTag({ content: ':root { --font-sans: "Liberation Sans", Arial, sans-serif !important; }' });
    for (const width of [320, 375]) {
      await page.setViewportSize({ width, height: 690 });
      expect.soft(await panelFits(), `fits at ${width}px in the fallback font`).toBe(true);
    }
    await fallback.evaluate(style => (style as HTMLStyleElement).remove());

    await page.setViewportSize({ width: 568, height: 260 });
    await page.addStyleTag({ content: 'html { font-size: 200% !important; }' });
    const copy = sheet.getByRole('button', { name: 'Copy link', exact: true });
    await expect(copy).toBeInViewport();
    await copy.click();
    await expect.poll(() => page.evaluate(() => Reflect.get(window, 'articleShareFixture'))).toEqual({ clipboard: origin + '/article/' + slug, count: 1 });
    const status = sheet.getByRole('status');
    await expect.soft(status).toHaveText('Link copied');
    expect.soft(await panelFits()).toBe(true);
    const email = sheet.getByRole('button', { name: 'Email', exact: true });
    await email.evaluate(button => button.scrollIntoView({ block: 'end', behavior: 'instant' }));
    await expect.soft(email).toBeInViewport({ ratio: 0.9, timeout: 1200 });
    await status.evaluate(element => element.scrollIntoView({ block: 'end', behavior: 'instant' }));
    await expect.soft(status).toBeInViewport({ ratio: 0.9, timeout: 1200 });
    await page.screenshot({ path: testInfo.outputPath(layout + '-share-landscape.png'), animations: 'disabled' });
    // Touch WebKit can put focus back on the document after a sheet interaction.
    const releaseFocus = () => page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    await releaseFocus();
    await page.keyboard.press('Tab');
    await expect(sheet.getByRole('button', { name: 'Close', exact: true })).toBeFocused();
    await releaseFocus();
    await page.keyboard.press('Shift+Tab');
    await expect(sheet.getByRole('button', { name: 'Share ↗', exact: true })).toBeFocused();
    await releaseFocus();
    await page.keyboard.press('Escape');
    await expect(sheet).toHaveCount(0);
    await expect(trigger).toBeFocused();
  });
}

test('a stalled approved illustration leaves Copy link usable and lets the curated share make a text card', async ({ page, baseURL }, testInfo) => {
  const origin = await mockRead(page, baseURL!);
  const curated = '/read/porcelain-and-tea';
  await page.route('**/api/**', route => route.fulfill({ json: new URL(route.request().url()).pathname === '/api/public/read/publish-state'
    ? { states: { [curated]: 'live' } } : [] }));
  await page.route('**/src/pages/read/CraftRenewalPorcelain.tsx*', route => route.fulfill({
    contentType: 'text/javascript',
    body: `import React from '/node_modules/.vite/deps/react.js';
      import { ReadShareContext, ShareButton } from '/src/pages/read/immersive.tsx';
      export default function Fixture() {
        return React.createElement(ReadShareContext.Provider, {
          value: { title: 'The Fictional Kiln', image: ${JSON.stringify(artwork)} },
        }, React.createElement(ShareButton, { variant: 'end' }));
      }`,
  }));
  let release = () => {};
  const pending = new Promise<void>(resolve => { release = resolve; });
  let requested = false;
  await page.route('**' + artwork, async route => {
    requested = true;
    await pending;
    await route.abort();
  });
  await page.clock.install();
  try {
    await page.goto(curated);
    await page.getByTestId('read-share-end').click();
    const sheet = page.getByRole('dialog', { name: 'Share article' });
    await expect.poll(() => requested).toBe(true);
    const save = sheet.getByRole('button', { name: 'Save image', exact: true });
    await expect.soft(save).toBeDisabled({ timeout: 2000 });
    await sheet.getByRole('button', { name: 'Copy link', exact: true }).click();
    await expect.poll(() => page.evaluate(() => Reflect.get(window, 'articleShareFixture'))).toEqual({ clipboard: origin + curated, count: 1 });
    await page.clock.runFor(5500);
    await expect(sheet.getByRole('img', { name: 'The image that will be shared' })).toBeVisible();
    await expect(save).toBeEnabled();
    await page.screenshot({ path: testInfo.outputPath('text-card-after-stalled-art.png'), animations: 'disabled' });
  } finally {
    release();
  }
});

test('the curated share sheet is suspended while the reader rechecks withdrawal', async ({ page, baseURL }) => {
  await mockRead(page, baseURL!);
  const curated = '/read/porcelain-and-tea';
  let currentDecision = Promise.resolve();
  let release = () => {};
  let state = 'live';
  let publicationRequests = 0;
  await page.route('**/api/**', async route => {
    if (new URL(route.request().url()).pathname !== '/api/public/read/publish-state') return route.fulfill({ json: [] });
    publicationRequests += 1;
    await currentDecision;
    return route.fulfill({ json: { states: { [curated]: state } } });
  });
  await page.route('**/src/pages/read/CraftRenewalPorcelain.tsx*', route => route.fulfill({
    contentType: 'text/javascript',
    body: `import React from '/node_modules/.vite/deps/react.js';
      import { ReadShareContext, ShareButton } from '/src/pages/read/immersive.tsx';
      export default function Fixture() {
        return React.createElement(ReadShareContext.Provider, { value: { title: 'The Fictional Kiln' } },
          React.createElement(ShareButton, { variant: 'end' }));
      }`,
  }));
  await page.goto(curated);
  await page.getByTestId('read-share-end').click();
  const sheet = page.getByRole('dialog', { name: 'Share article' });
  await expect(sheet).toBeVisible();
  await expect(sheet.getByRole('img', { name: 'The image that will be shared' })).toBeVisible();
  const checkPublication = async (next: 'live' | 'draft') => {
    const previousChecks = publicationRequests;
    currentDecision = new Promise<void>(resolve => { release = resolve; });
    state = next;
    try {
      await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })));
      await expect.poll(() => publicationRequests).toBe(previousChecks + 1);
      await expect.soft(sheet).not.toBeVisible({ timeout: 1000 });
    } finally {
      release();
    }
  };
  await checkPublication('live');
  await expect(sheet).toBeVisible();
  await checkPublication('draft');
  await expect(page.getByText(/^(page|article) not found$/i).first()).toBeVisible();
  await expect(sheet).toHaveCount(0);
});

test('the Magazine poster fits a long approved cover word in the rendered card', async ({ page, baseURL }, testInfo) => {
  await mockRead(page, baseURL!);
  const heading = 'IntergenerationalCeramicsRestorationDocumentation';
  await page.addInitScript(() => {
    const copy: Array<{ text: string; left: number; right: number; width: number; canvasId: number }> = [];
    const canvases = new WeakMap<HTMLCanvasElement, number>();
    let nextCanvasId = 0;
    const draw = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function (text, x, y, maxWidth?) {
      if (this.canvas.width === 800 || this.canvas.width === 1200) {
        const size = this.measureText(text);
        if (!canvases.has(this.canvas)) canvases.set(this.canvas, ++nextCanvasId);
        copy.push({
          text, left: x - size.actualBoundingBoxLeft, right: x + size.actualBoundingBoxRight,
          width: this.canvas.width, canvasId: canvases.get(this.canvas)!,
        });
      }
      if (maxWidth === undefined) draw.call(this, text, x, y);
      else draw.call(this, text, x, y, maxWidth);
    };
    Object.assign(window, { posterDrawFixture: copy });
  });
  await page.route('**/api/**', route => route.fulfill({ json: new URL(route.request().url()).pathname === '/api/articles/' + slug ? {
    id: slug, slug, title: heading, status: 'published', layout_template: 'default',
    blocks: [{ type: 'cover', title: heading }],
  } : [] }));
  await page.goto('/article/' + slug);
  await page.getByRole('button', { name: 'Share', exact: true }).click();
  const card = page.getByRole('img', { name: 'The image that will be shared' });
  await expect(card).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('long-cover-word.png'), animations: 'disabled' });

  // The same drawing function produces the wide link card.
  await page.evaluate(async title => {
    const modulePath = '/src/components/article/SharePanel.tsx';
    const { renderShareCard } = await import(modulePath);
    await renderShareCard({ id: 'fixture', slug: 'fixture', title }, 'landscape');
  }, heading);

  for (const width of [800, 1200]) {
    const ink = await page.evaluate(({ title, width }) => {
      const painted = Reflect.get(window, 'posterDrawFixture') as Array<{ text: string; left: number; right: number; width: number; canvasId: number }>;
      const titleInk = painted.filter(line => line.width === width && title.includes(line.text));
      const lastCanvas = titleInk.at(-1)?.canvasId;
      return titleInk.filter(line => line.canvasId === lastCanvas);
    }, { title: heading, width });
    expect(ink.map(line => line.text).join('')).toBe(heading);
    expect.soft(Math.min(...ink.map(line => line.left))).toBeGreaterThanOrEqual(50);
    expect.soft(Math.max(...ink.map(line => line.right))).toBeLessThanOrEqual(width - 50);
  }
});

test('a rejected platform handoff cannot open a stale share fallback after the edition changes', async ({ page, baseURL }) => {
  await mockRead(page, baseURL!, true);
  await page.addInitScript(() => {
    const offered: string[] = [];
    const destinations: string[] = [];
    const pending: (() => void)[] = [];
    Object.assign(window, {
      articleShareRace: { offered, destinations, reject: (index: number) => pending.splice(index, 1)[0]?.() },
    });
    Object.defineProperty(navigator, 'share', {
      configurable: true,
      value: (data: ShareData) => new Promise<void>((_, reject) => {
        offered.push(data.title!);
        pending.push(() => reject(new DOMException('A mocked platform refusal', 'NotAllowedError')));
      }),
    });
    window.open = (url?: string | URL) => {
      destinations.push(String(url));
      return null;
    };
  });
  let current = 'Synthetic share edition A';
  let withdrawn = false;
  await page.route('**/api/**', route => {
    const path = new URL(route.request().url()).pathname;
    if (path !== '/api/articles/' + slug) return route.fulfill({ json: [] });
    if (withdrawn) return route.fulfill({ status: 404, json: { error: 'Synthetic edition withdrawn' } });
    return route.fulfill({ json: {
      id: slug, slug, title: current, status: 'published', layout_template: 'immersive_scroll', tags: [],
      blocks: [{ type: 'cover', title: current }, { type: 'back_matter', lines: ['Synthetic local credits.'] }],
    } });
  });
  await page.goto('/article/' + slug);
  const share = page.getByTestId('colophon-share');
  await share.click();
  const messages = page.getByRole('button', { name: 'Messages', exact: true });
  const offers = () => page.evaluate(() => Reflect.get(window, 'articleShareRace').offered as string[]);
  const destinations = () => page.evaluate(() => Reflect.get(window, 'articleShareRace').destinations as string[]);
  const reject = (index = 0) => page.evaluate(pendingIndex => {
    Reflect.get(window, 'articleShareRace').reject(pendingIndex);
    return new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
  }, index);
  await messages.click();
  await expect.poll(offers).toEqual([current]);
  current = 'Synthetic share edition B';
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })));
  await expect(page).toHaveTitle(current + ' · Teajia');
  await expect(messages).toBeVisible();
  await reject();

  await messages.click();
  await expect.poll(offers).toEqual(['Synthetic share edition A', current]);
  await reject();
  await expect.poll(destinations).toHaveLength(1);
  expect(decodeURIComponent((await destinations())[0])).toContain(current);

  await messages.click();
  await expect.poll(offers).toHaveLength(3);
  await page.getByRole('button', { name: 'More…', exact: true }).click();
  await expect.poll(offers).toHaveLength(4);
  await reject(1);
  await expect.poll(() => page.evaluate(() => Reflect.get(window, 'articleShareFixture').count)).toBe(1);
  await reject();
  expect(await destinations()).toHaveLength(1);

  await messages.click();
  await expect.poll(offers).toHaveLength(5);
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: 'Share article' })).toHaveCount(0);
  await reject();
  expect(await destinations()).toHaveLength(1);

  await page.evaluate(() => {
    navigator.clipboard.write = () => new Promise<void>(resolve => {
      Reflect.set(window, 'completeMockImageCopy', resolve);
    });
  });
  await share.click();
  await expect(page.getByRole('img', { name: 'The image that will be shared' })).toBeVisible();
  await page.getByRole('button', { name: 'X', exact: true }).click();
  await expect.poll(offers).toHaveLength(6);
  await reject();
  await expect.poll(() => page.evaluate(() => typeof Reflect.get(window, 'completeMockImageCopy'))).toBe('function');
  withdrawn = true;
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })));
  await expect(page.getByText('Article not found', { exact: true })).toBeVisible();
  await page.evaluate(() => {
    Reflect.get(window, 'completeMockImageCopy')();
    return new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
  });
  expect(await destinations()).toHaveLength(1);
});
