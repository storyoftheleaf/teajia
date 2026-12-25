import { test, expect } from './fixtures';
import type { Locator } from '@playwright/test';

const profileFixture = {
  id: 'publishing-fixture', account_id: 'acct', display_name: 'Publishing Fixture', role: 'Writer', is_published: 1,
  beginnings: 'Synthetic origin.', inspirations: 'Synthetic inspirations.', links: [], articles: [], featured_in: [], products: [], host_account: null, seasonal_line: null,
  pull_quotes: [
    { pull_quote: 'First synthetic quote.', author_id: 'writer-one', published_at: '2026-01-01', article_slug: 'first-source', article_title: 'First Source' },
    { pull_quote: 'Second synthetic quote.', author_id: 'writer-one', published_at: '2026-01-02', article_slug: 'second-source', article_title: 'Second Source' },
  ], created_at: '2026-01-01', updated_at: '2026-01-01',
};

// The redesigned profile (2026-09-20) opens "In my words" with the first
// pull quote, and lists every article that quotes the person under Words as
// a plain row that links into the article and never repeats the quote.
test('profile leads with the first pull quote and lists every quoting article under Words', async ({ page }) => {
  await page.route('**/api/people/publishing-fixture', route => route.fulfill({ json: profileFixture }));
  await page.goto('/people/publishing-fixture');
  // The pull quote no longer opens In my words (2026-09-29); the quoting articles are still listed under Words.
  await expect(page.getByTestId('profile-quote')).toHaveCount(0);
  const words = page.getByTestId('profile-words');
  await expect(words.getByRole('link', { name: /First Source/ })).toHaveAttribute('href', '/article/first-source');
  await expect(words.getByRole('link', { name: /Second Source/ })).toHaveAttribute('href', '/article/second-source');
  // The smoke fixture carries no quote anchor, so the line says only that the person is in the piece.
  await expect(words).toContainText('I am in it.');
  await expect(words).not.toContainText('Second synthetic quote.');
  await expect(words).not.toContainText('Quoted in');
  // The cover carries the first line of the origin in the person's words; the quote opens the words below it.
  await expect(page.getByTestId('profile-cover')).toContainText('Synthetic origin.');
  // The cover owns that sentence, and who taught them is no longer printed,
  // so this person has nothing more to say under In my words and the section
  // does not appear at all, rather than standing empty (2026-09-29).
  await expect(page.getByTestId('profile-words-of-mine')).toHaveCount(0);
  await expect(page.locator('body')).not.toContainText('Synthetic inspirations.');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 2)).toBe(true);
});

test('article contributor byline links while a legacy byline remains plain text', async ({ page }) => {
  const base = { id: 'article', account_id: 'acct', title: 'Byline Test', status: 'published', category: 'Field Notes', tags: [], blocks: [{ type: 'intro', text: 'Synthetic article.' }], layout_template: 'default', created_at: '2026-01-01', updated_at: '2026-01-01' };
  await page.route('**/api/articles/linked-article', route => route.fulfill({ json: { ...base, slug: 'linked-article', author_id: 'publishing-fixture', author_name: 'Publishing Fixture' } }));
  await page.goto('/article/linked-article');
  await expect(page.getByRole('link', { name: 'Publishing Fixture' }).first()).toHaveAttribute('href', '/people/publishing-fixture');
  await page.route('**/api/articles/legacy-article', route => route.fulfill({ json: { ...base, slug: 'legacy-article', author_id: 'legacy-writer', author_name: null } }));
  await page.goto('/article/legacy-article');
  await expect(page.getByText('Legacy Writer', { exact: true }).first()).toBeVisible();
  await expect(page.getByRole('link', { name: 'Legacy Writer' })).toHaveCount(0);
});

// Verification gate for the contributor profile pages. Ensures the new
// /people routes render without crashing, that the masthead picks up the
// seed data, and that there's no horizontal overflow at mobile width.

test('contributor profile page renders chen', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', msg => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));

  await page.route('**/api/people/chen', route => route.fulfill({ json: { ...profileFixture, id: 'chen', display_name: 'Chen Wei', role: 'Tea Master', pull_quotes: [] } }));

  await page.goto('/people/chen');
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(1500);

  const body = await page.locator('body').innerText();

  expect(body).not.toContain('Something went wrong');
  expect(body).not.toContain('not yet on file');
  expect(body).toContain('Chen Wei');
  expect(body.toLowerCase()).toContain('tea master');

  const filtered = errors.filter(e =>
    !e.includes('net::ERR') &&
    !e.includes('Failed to load resource') &&
    !e.includes('favicon') &&
    !e.includes('401') &&
    !e.includes('403')
  );
  expect(filtered, 'Console errors on /people/chen').toHaveLength(0);

  const overflow = await page.evaluate(() => ({
    s: document.documentElement.scrollWidth,
    w: window.innerWidth,
  }));
  expect(overflow.s, 'horizontal overflow').toBeLessThanOrEqual(overflow.w + 2);

  await page.screenshot({ path: 'test-results/people-chen.png', fullPage: true });
});

test('contributors directory page renders the list', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', msg => {
    if (msg.type() === 'error') errors.push(msg.text());
  });

  await page.route('**/api/people', route => route.fulfill({ json: { contributors: [{ id: 'chen', display_name: 'Chen Wei', role: 'Tea Master' }] } }));

  await page.goto('/people');
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(1500);

  const body = await page.locator('body').innerText();
  expect(body).not.toContain('Something went wrong');
  expect(body).toContain('People');
  expect(body).toContain('Chen Wei');

  const filtered = errors.filter(e =>
    !e.includes('net::ERR') &&
    !e.includes('Failed to load resource') &&
    !e.includes('favicon') &&
    !e.includes('401') &&
    !e.includes('403')
  );
  expect(filtered, 'Console errors on /people').toHaveLength(0);

  await page.screenshot({ path: 'test-results/people-index.png', fullPage: true });
});

test('the profile footer and final directory card stay reachable at the end in landscape', async ({ page }) => {
  await page.setViewportSize({ width: 568, height: 320 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const person = { ...profileFixture, pull_quotes: [] };
  await page.route('**/api/people/publishing-fixture', route => route.fulfill({ json: person }));
  await page.route('**/api/people', route => route.fulfill({ json: { contributors: [person] } }));
  // The page's own end is no longer the document's: the site footer follows it.
  const settleOn = (target: Locator) => target.evaluate(async el => {
    await document.fonts.ready;
    el.scrollIntoView({ block: 'center', behavior: 'instant' });
  });

  await page.goto('/people/publishing-fixture');
  const footer = page.getByTestId('creator-profile').locator('footer');
  const allPeople = footer.getByRole('link', { name: 'All people', exact: true });
  await expect(allPeople).toHaveAttribute('href', '/people');
  await settleOn(footer);
  // Check every rendered action before a click can scroll it clear of the sticky header.
  await expect.poll(() => footer.evaluate(el => Array.from(el.querySelectorAll('a, button')).every(action => {
    const { left, width, top, bottom } = action.getBoundingClientRect();
    return [top + 2, bottom - 2].every(y => action.contains(document.elementFromPoint(left + width / 2, y)));
  }))).toBe(true);

  await allPeople.click();
  const card = page.getByTestId('people-card');
  await expect(card).toHaveAttribute('href', '/people/publishing-fixture');
  await settleOn(card);
  await expect(card).toBeInViewport({ ratio: 0.5 });
  const directoryFoot = page.getByTestId('people-directory').locator('footer');
  await settleOn(directoryFoot);
  await expect(directoryFoot).toBeInViewport({ ratio: 1 });
});

// A Read story features whoever it links on /people, with no tagging by hand
// (scripts/read-story-people.mjs), and Contact sits beside Pay at the top so
// nobody scrolls to reach them (Adrian, 2026-09-29). It opens at his OLD address,
// which must land on the new one (src/pages/renamedPeople.tsx).
test('a person linked in a Read story finds the story under Words, and Contact is at the top', async ({ page }) => {
  await page.route('**/api/people/yan-jinwen', route => route.fulfill({ json: {
    ...profileFixture, id: 'yan-jinwen', display_name: 'Yan Jinwen', role: 'Porcelain restorer', pull_quotes: [],
    links: [{ platform: 'wechat', value: 'yan_jinwen', qr_image_url: null }],
  } }));
  await page.goto('/people/shangyin-qiwu?t=keep#words');
  await expect(page).toHaveURL(/\/people\/yan-jinwen\?t=keep#words$/);
  const words = page.getByTestId('profile-words');
  await expect(words.getByRole('link', { name: /Porcelain and Tea/ })).toHaveAttribute('href', '/read/porcelain-and-tea');
  const hub = page.getByTestId('profile-hub');
  await expect(hub.getByRole('link', { name: 'Words' })).toHaveAttribute('href', '#words');
  await expect(hub.getByRole('link', { name: 'Contact' })).toHaveAttribute('href', '#reach');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 2)).toBe(true);
});
