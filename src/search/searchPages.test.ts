// @vitest-environment node
import { existsSync, mkdtempSync, readFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { SEARCH_OPEN, searchOpen } from '../lib/searchOpen';
import { ARTICLE_LIVE } from '../pages/read/articleLive';
import { PLAIN_PAGES, searchFiles, searchPages, SEARCH_ROUTES } from './searchPages';
import { firstWords, searchPageBody } from './searchPage';
import { writeSearchFiles } from '../../scripts/search-open-plugin.mjs';

const read = (file: string) => readFileSync(file, 'utf8');
const files = () => searchFiles({ llms: read('public/llms.txt'), routes: JSON.parse(read('public/_routes.json')) });

describe('the search switch', () => {
  // Adrian, 2026-12-24: "I'm open to putting all that together as long as it's
  // not switched on." Turning it on is his word: docs/claude/search.md.
  it('is off', () => {
    expect(SEARCH_OPEN).toBe(false);
    expect(searchOpen({})).toBe(false);
    expect(searchOpen({ SEARCH_OPEN: 'true' })).toBe(true);
    expect(searchOpen({ VITE_SEARCH_OPEN: 'yes' })).toBe(false);
  });

  it('writes nothing into the build while off', async () => {
    const dist = mkdtempSync(join(tmpdir(), 'search-off-'));
    expect(await writeSearchFiles(process.cwd(), dist, {})).toBe(0);
    expect(readdirSync(dist)).toEqual([]);
  });

  it('leaves the edge out of the pages it opens', () => {
    const { include } = JSON.parse(read('public/_routes.json')) as { include: string[] };
    expect(include.filter(route => SEARCH_ROUTES.includes(route))).toEqual([]);
  });

  it('writes every page and the open maps when on', async () => {
    const dist = mkdtempSync(join(tmpdir(), 'search-on-'));
    expect(await writeSearchFiles(process.cwd(), dist, { VITE_SEARCH_OPEN: 'true' })).toBeGreaterThan(500);
    expect(existsSync(join(dist, '_search/wisdom/region/alishan.json'))).toBe(true);
    expect(read(join(dist, 'robots.txt'))).toContain('Allow: /api/products/');
  }, 30_000);
});

describe('the pages a crawler reads once it is on', () => {
  const pages = searchPages();

  it.each(PLAIN_PAGES)('$path keeps the title and line of its own file', ({ file, title, description }) => {
    const source = read(file).replace(/\\'/g, "'");
    // A page may build its title from sectionTitle('Name').
    expect(source.includes(title) || source.includes(`sectionTitle('${title.replace(' · Teajia', '')}')`), title).toBe(true);
    expect(source).toContain(description);
  });

  it('gives each page its own title, a line and a heading that never repeats a name', () => {
    for (const [path, page] of pages) {
      expect(page.title, path).toMatch(/ · Teajia$/);
      expect(page.description, path).toBeTruthy();
      const [first, second] = page.heading.split(' ');
      if (second && page.heading.split(' ').length === 2) expect(first, path).not.toBe(second);
    }
  });

  it('holds only stories that are live', () => {
    const stories = [...pages.keys()].filter(path => path.startsWith('/read/'));
    expect(stories).toContain('/read/porcelain-and-tea');
    expect(stories.filter(path => !ARTICLE_LIVE[path])).toEqual([]);
    const map = files().get('/sitemap.xml')!;
    for (const path of Object.keys(ARTICLE_LIVE)) expect(map.includes(`${path}</loc>`), path).toBe(ARTICLE_LIVE[path]);
  });

  it('lists only addresses the site answers at', () => {
    for (const name of ['/sitemap.xml', '/wisdom/sitemap.xml', '/robots.txt', '/llms.txt']) {
      expect(files().get(name), name).not.toMatch(/https:\/\/teajia\.com/);
    }
    expect(files().get('/sitemap.xml')).not.toMatch(/\/(magazine|learn|consult)</);
  });

  it('leaves a hidden Wisdom entry out of the lists', () => {
    const regions = pages.get('/wisdom/regions')!;
    expect(searchPageBody(regions)).toContain('/wisdom/region/alishan"');
    expect(searchPageBody(regions, node => node.id === 'alishan')).not.toContain('/wisdom/region/alishan"');
  });

  it('cuts a line at a word', () => {
    expect(firstWords('One two three four', 10).length).toBeLessThanOrEqual(11);
    expect(firstWords('Short.')).toBe('Short.');
  });
});
