import { expect, test, type Locator } from './fixtures';
import { readFileSync } from 'node:fs';
import type { ArticleBlock } from '../src/types';

const api = process.env.TEAJIA_EDITORIAL_PILOT_API;
const site = process.env.PLAYWRIGHT_BASE_URL;
test.use({ launchOptions: { args: ['--mute-audio'] }, serviceWorkers: 'block', reducedMotion: 'reduce' });
test.skip(!api || !site, 'Uses the isolated in-memory Magazine Worker and Vite fixture.');

const readCover = (heading: Locator) => heading.evaluate(element => {
  const { fontSize, lineHeight } = getComputedStyle(element);
  return { fontSize, lineHeight };
});

test('Magazine previews use the same cover typography and photo arrangement as each public viewport', async ({ page, browser, request }, testInfo) => {
  for (const origin of [api!, site!]) expect(new URL(origin).hostname).toBe('127.0.0.1');
  const login = await request.post(api + '/api/auth/login', { data: { identifier: 'sandbox', password: 'sandbox' } });
  expect(login.status()).toBe(200);
  const { token } = await login.json();
  const siteOrigin = new URL(site!).origin;
  const headers = { Authorization: 'Bearer ' + token, 'X-Teajia-Account': 'acc_teajia_bali' };
  const slug = 'fixture-preview-' + crypto.randomUUID();
  const title = 'An Extraordinary Studio at the Edge of a Small Hill';
  const picture = '/favicon.svg';
  const blocks: ArticleBlock[] = [
    { type: 'cover', title, subtitle: 'An invented edition for the Magazine proof.' },
    { type: 'paragraph', text: 'This was the first afternoon at the studio.', textEffect: 'scroll-highlight' },
    { type: 'image', variant: 'split_vertical', images: [picture, picture], caption: 'A fictional pair of photographs' },
  ];
  const seed = await request.post(api + '/api/admin/articles', { headers, data: {
    title, slug, blocks, layout_template: 'immersive_scroll',
  } });
  expect(seed.status()).toBe(201);
  const article = await seed.json();
  await page.setViewportSize({ width: 1450, height: 900 });
  await page.route('**/*', route => new URL(route.request().url()).origin === siteOrigin ? route.continue() : route.abort());
  const headersFile = readFileSync('public/_headers', 'utf8');
  const contentSecurityPolicy = headersFile.match(/Content-Security-Policy: ([^\n]+)/)?.[1];
  expect(contentSecurityPolicy).toBeTruthy();
  await page.route(url => url.origin === siteOrigin && url.pathname === '/admin/magazine', async route => {
    const response = await route.fetch();
    await route.fulfill({ response, headers: {
      ...response.headers(), 'Content-Security-Policy': contentSecurityPolicy!,
      'X-Frame-Options': 'DENY',
    } });
  });
  await page.addInitScript(jwt => localStorage.setItem('teajia_token', jwt), token);
  await page.goto(site + '/admin/magazine?article=' + article.id);
  await expect(page.getByPlaceholder('Article title')).toHaveValue(title);
  await page.getByRole('button', { name: 'Reader', exact: true }).click();

  const preview = page.frameLocator('iframe[title="Immersive reader preview"]').getByTestId('immersive-preview-article');
  const guest = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce', serviceWorkers: 'block' });
  try {
    await guest.route('**/*', route => new URL(route.request().url()).origin === siteOrigin ? route.continue() : route.abort());
    await guest.route('**/api/articles/' + slug, route => route.fulfill({ json: { ...article, status: 'published' } }));
    await guest.goto(site + '/article/' + slug);
    let comparison = 0;
    const compare = async (mode: 'Phone' | 'Desktop') => {
      const toggle = page.getByRole('button', { name: mode, exact: true });
      await toggle.click();
      await expect(toggle).toHaveAttribute('aria-pressed', 'true');
      const heading = preview.getByRole('heading', { name: title });
      const readerTitle = guest.getByRole('heading', { name: title });
      await expect(heading).toBeVisible();
      await expect(readerTitle).toBeVisible();
      await heading.evaluate(element => element.ownerDocument.defaultView!.scrollTo({ top: 0, behavior: 'instant' }));
      await expect(heading).toBeInViewport();
      comparison += 1;
      await page.screenshot({ path: testInfo.outputPath(comparison + '-' + mode.toLowerCase() + '-preview.png'), animations: 'disabled' });
      expect(await readCover(heading)).toEqual(await readCover(readerTitle));
      const countColumns = (figure: Locator) => figure.locator('img').first().evaluate(image =>
        getComputedStyle(image.parentElement!).gridTemplateColumns.split(' ').length);
      const photoCaption = 'A fictional pair of photographs';
      expect(await heading.evaluate(element => element.ownerDocument.defaultView!.innerWidth)).toBe(mode === 'Phone' ? 390 : 1024);
      const columns = mode === 'Phone' ? 1 : 2;
      expect(await countColumns(preview.getByRole('figure', { name: photoCaption }))).toBe(columns);
      expect(await countColumns(guest.getByRole('figure', { name: photoCaption }))).toBe(columns);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(1450);
    };
    await compare('Phone');
    const firstWord = preview.locator('[data-w]').first();
    await firstWord.evaluate(element => element.scrollIntoView({ block: 'start' }));
    await expect(firstWord).toHaveClass(/shl-on/);
    await expect(page.getByPlaceholder('Article title')).toHaveValue(title);
    await guest.setViewportSize({ width: 1024, height: 768 });
    await compare('Desktop');
    await guest.setViewportSize({ width: 390, height: 844 });
    await compare('Phone');
  } finally {
    await guest.close();
  }
});
