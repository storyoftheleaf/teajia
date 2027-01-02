import { expect, test, type Page } from './fixtures';
import type { ConversationSpec } from '../src/pages/read/conversation/spec';

test.use({ launchOptions: { args: ['--mute-audio'] }, serviceWorkers: 'block', contextOptions: { reducedMotion: 'reduce' } });
const path = '/read/porcelain-and-tea';
const chapter = 'The fictional second part';
const author = 'Fixture writer';
const profile = '/people/fixture-conversation-writer';
const tea = '/shop/product/fixture-conversation-lot?store=fixture';
const words = 'Only these fictional notes describe the workshop. '.repeat(25).trim();
const spec: ConversationSpec = {
  slug: 'synthetic-conversation-history', path, images: '/no-synthetic-photos/', source: '',
  pageTitle: 'A Fictional Conversation · Teajia', title: ['A Fictional', 'Conversation'],
  dek: 'Fictional local history fixture.', speakers: { author, subject: 'Fixture speaker' },
  subject: { name: 'Fixture speaker', role: 'Fixture role' },
  author: { name: author, links: [{ href: profile, label: 'About the fixture writer' }] },
  form: 'conversation', intro: 'The fictional notebook opens.', opening: [],
  parts: [
    { title: 'The fictional first part', blocks: [{ kind: 'a', id: 'a-1', text: words }] },
    { title: chapter, blocks: [{ kind: 'a', id: 'a-2', text: words }] },
  ],
  ending: { blocks: [], saying: { id: 'saying', text: 'The paper stayed dry.' } },
  credit: ['Synthetic credits.'], next: [], shop: [{ label: 'A fictional tea mentioned here', to: tea }],
};

async function openSyntheticConversation(page: Page, baseURL: string) {
  const origin = new URL(baseURL).origin;
  await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
  await page.route('**/src/pages/read/CraftRenewalPorcelain.tsx*', route => route.fulfill({
    contentType: 'text/javascript',
    body: `import React from '/node_modules/.vite/deps/react.js';
      import ConversationArticle from '/src/pages/read/conversation/ConversationArticle.tsx';
      export default function Fixture() {
        return React.createElement(ConversationArticle, { spec: ${JSON.stringify(spec)} });
      }`,
  }));
  await page.route('**/api/**', route => {
    const { pathname } = new URL(route.request().url());
    if (pathname === '/api/public/read/publish-state') return route.fulfill({ json: { states: { [path]: 'live' } } });
    if (pathname === '/api/read/session') return route.fulfill({ json: { editor: false } });
    if (pathname === '/api/people/fixture-conversation-writer') return route.fulfill({ json: {
      id: 'fixture-conversation-writer', display_name: author, role: 'Fictional writer',
      beginnings: 'A synthetic writer.', links: [], articles: [], products: [], pull_quotes: [], featured_in: [],
    } });
    if (pathname === '/api/s/fixture/products/fixture-conversation-lot') return route.fulfill({ json: {
      id: 'fixture-conversation-lot', slug: 'fixture-conversation-lot', product_name: 'Fixture conversation lot',
      account_slug: 'fixture', public_path: tea, status: 'Active', type: 'White', stock_grams: 50, retail_price_per_gram_usd: 1,
    } });
    return route.fulfill({ json: [] });
  });
}

test('conversation contents and Back keep the newer position after following a tea or byline', async ({ page, baseURL }, info) => {
  if (info.project.use.hasTouch) await page.setViewportSize({ width: 320, height: 730 });
  await openSyntheticConversation(page, baseURL!);
  await page.goto(path);
  await expect(page).toHaveTitle(spec.pageTitle);
  const title = page.getByRole('heading', { name: chapter });
  const contents = page.getByRole('navigation', { name: 'In this conversation' });
  const entry = await page.evaluate(() => window.history.state);
  const part = contents.getByRole('link', { name: new RegExp(chapter) });
  await part.focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(path + '#part-2');
  await expect(title).toBeInViewport();
  const selected = await page.evaluate(() => ({
    entry: window.history.state,
    chapterFocused: document.activeElement?.id === 'part-2',
  }));
  expect.soft(selected.entry).toEqual(entry);
  expect.soft(selected.chapterFocused).toBe(true);

  for (const [label, destination] of [
    ['A fictional tea mentioned here', tea],
    ['About the fixture writer', profile],
  ]) {
    const link = page.getByRole('link', { name: label, exact: true });
    await link.evaluate(element => element.scrollIntoView({ block: 'center', behavior: 'instant' }));
    await expect(link).toBeInViewport();
    await link.focus();
    await link.evaluate(element => element.scrollIntoView({ block: 'center', behavior: 'instant' }));
    const offset = await page.evaluate(() => window.scrollY);
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(destination);
    await expect(page.getByRole('heading', { name: destination === tea ? 'Fixture conversation lot' : author }).first()).toBeVisible();
    await page.goBack();
    await expect(page).toHaveURL(path + '#part-2');
    await expect(link).toBeInViewport();
    await expect(link).toBeFocused();
    await expect.poll(async () => Math.abs((await page.evaluate(() => window.scrollY)) - offset)).toBeLessThanOrEqual(4);
    await page.screenshot({ path: info.outputPath(destination === tea ? 'returned-to-tea.png' : 'returned-to-byline.png') });
  }
});

test('a new conversation address with a part anchor still opens that chapter', async ({ page, baseURL }) => {
  await openSyntheticConversation(page, baseURL!);
  await page.goto(path + '#part-2');
  await expect(page).toHaveTitle(spec.pageTitle);
  await expect(page.getByRole('heading', { name: chapter })).toBeInViewport();
});

test('leaving for Read after a chapter change restores the later reading position', async ({ page, baseURL }, info) => {
  if (info.project.use.hasTouch) await page.setViewportSize({ width: 320, height: 730 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openSyntheticConversation(page, baseURL!);
  await page.goto(path + '#part-2');
  await expect(page.getByRole('heading', { name: chapter })).toBeInViewport();
  const attachedTea = page.getByRole('link', { name: 'A fictional tea mentioned here' });
  await attachedTea.click();
  await expect(page).toHaveURL(tea);
  await page.goBack();
  await expect(attachedTea).toBeInViewport();
  await expect.poll(() => page.evaluate(() => window.history.state?.magazineReturnLink?.href)).toContain(tea);
  const teaPosition = await page.evaluate(() => window.scrollY);

  await page.getByRole('navigation', { name: 'In this conversation' })
    .getByRole('link', { name: /The fictional first part/ }).click();
  await expect(page).toHaveURL(path + '#part-1');
  const heading = page.getByRole('heading', { name: 'The fictional first part' });
  await expect(heading).toBeInViewport();
  await expect.poll(() => page.evaluate(() => window.history.state?.magazineReturnLink)).toBeUndefined();
  await expect.poll(() => page.locator('#part-1').evaluate(el => Math.abs(
    // The laptop header's height is the window's own scroll padding; a phone has none.
    el.getBoundingClientRect().top - Number.parseFloat(getComputedStyle(el).scrollMarginTop)
      - (Number.parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0)
  ))).toBeLessThanOrEqual(2);
  await page.evaluate(() => window.scrollBy({ top: 140, behavior: 'instant' }));
  const laterPosition = await page.evaluate(() => window.scrollY);
  expect(Math.abs(laterPosition - teaPosition)).toBeGreaterThan(200);

  await page.getByRole('link', { name: 'Back to Read' }).click();
  await expect(page).toHaveURL('/read');
  await page.goBack();
  await expect(page).toHaveURL(path + '#part-1');
  await expect.poll(async () => Math.abs((await page.evaluate(() => window.scrollY)) - laterPosition)).toBeLessThanOrEqual(4);
  // The old chapter timer may fire after the first frame of Back.
  await expect(heading).toBeAttached();
  const settledPosition = await page.evaluate(() => new Promise<number>(resolve => window.setTimeout(() => resolve(window.scrollY), 350)));
  expect(Math.abs(settledPosition - laterPosition)).toBeLessThanOrEqual(4);
});

test('an immediate tea or byline activation records the position before a scroll event can run', async ({ page, baseURL }, info) => {
  await page.setViewportSize({ width: 320, height: 730 });
  await openSyntheticConversation(page, baseURL!);
  await page.goto(path + '#part-2');
  await expect(page).toHaveTitle(spec.pageTitle);
  // Let the initial chapter jump and typesetting finish before measuring.
  await expect(page.getByRole('heading', { name: chapter })).toBeInViewport();
  await page.evaluate(() => document.fonts.ready);
  for (const [label, destination] of [['A fictional tea mentioned here', tea], ['About the fixture writer', profile]]) {
    const link = page.getByRole('link', { name: label, exact: true });
    await expect(link).toBeAttached();
    const earlier = await link.evaluate(el => {
      const y = Math.round(scrollY + el.getBoundingClientRect().top - 610);
      window.scrollTo({ top: y, behavior: 'instant' });
      return y;
    });
    await expect.poll(() => page.evaluate(() => scrollY)).toBe(earlier);
    await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
    const departure = await link.evaluate(el => {
      const y = Math.round(scrollY + el.getBoundingClientRect().top - 230);
      window.scrollTo({ top: y, behavior: 'instant' });
      const now = scrollY;
      (el as HTMLAnchorElement).click();
      return now;
    });
    expect(departure - earlier).toBeGreaterThan(300);
    await expect(page).toHaveURL(destination);
    await expect(page.getByRole('heading', { name: destination === tea ? 'Fixture conversation lot' : author }).first()).toBeVisible();
    await page.goBack();
    await expect(page).toHaveURL(path + '#part-2');
    await expect.poll(() => page.evaluate(() => history.state?.magazineReturnLink?.scrollY)).toBe(departure);
    await expect(link).toBeFocused();
    await expect.poll(() => page.evaluate(() => scrollY)).toBe(departure);
    const settled = await page.evaluate(() => new Promise<number>(resolve => window.setTimeout(() => resolve(scrollY), 400)));
    expect(settled).toBe(departure);
    await page.screenshot({ path: info.outputPath(destination === tea ? 'tea-return.png' : 'byline-return.png') });
  }
});

test('Back returns to the surviving tea link when rotation makes the old offset unreachable', async ({ page, baseURL }) => {
  await page.setViewportSize({ width: 320, height: 730 });
  await openSyntheticConversation(page, baseURL!);
  await page.goto(path + '#part-2');
  await expect(page.getByRole('heading', { name: chapter })).toBeInViewport();
  const attachedTea = page.getByRole('link', { name: 'A fictional tea mentioned here' });
  await attachedTea.evaluate(link => {
    link.scrollIntoView({ block: 'center', behavior: 'instant' });
    link.focus({ preventScroll: true });
  });
  await expect(attachedTea).toBeFocused();
  await expect.poll(() => attachedTea.evaluate(link => {
    // Centred in the part of the screen the bars leave clear, which the page
    // states as its scroll padding.
    const bounds = link.getBoundingClientRect();
    const clear = getComputedStyle(document.documentElement);
    const top = parseFloat(clear.scrollPaddingTop) || 0;
    const bottom = innerHeight - (parseFloat(clear.scrollPaddingBottom) || 0);
    return Math.abs(bounds.top + bounds.height / 2 - (top + bottom) / 2);
  })).toBeLessThanOrEqual(3);
  const departure = await page.evaluate(() => scrollY);
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(tea);
  await page.setViewportSize({ width: 730, height: 320 });

  await page.goBack();
  await expect(page).toHaveURL(path + '#part-2');
  await expect(attachedTea).toBeAttached();
  const maximum = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
  expect(maximum).toBeLessThan(departure);
  await expect(attachedTea).toBeFocused({ timeout: 7000 });
  await expect(attachedTea).toBeInViewport({ ratio: 1 });
  await expect.poll(() => attachedTea.evaluate(link => {
    const box = link.getBoundingClientRect();
    const bar = document.querySelector('[data-testid="bottom-tab-bar"]')?.getBoundingClientRect();
    const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
    return link.contains(hit) && (!bar?.height || box.bottom <= bar.top);
  })).toBe(true);
});
