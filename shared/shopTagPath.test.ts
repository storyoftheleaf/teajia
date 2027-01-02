import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SHOP_TAG_IDS as tagIds } from './shopTagIds';
import { SEARCH_ROUTES } from '../src/search/searchPages';
import { isShopPath, pageAddress, shopTagAt } from './shopTagPath';
import { shopTagName } from './teaStyle';

const read = (file: string) => readFileSync(file, 'utf8');

describe('a tag has its own address', () => {
  it('opens at its word alone, and nothing else does', () => {
    expect([shopTagAt('/liu-bao'), shopTagAt('/Liu-Bao/'), shopTagAt('/dark')]).toEqual(['liu-bao', 'liu-bao', 'dark']);
    for (const path of ['/', '/shop', '/read', '/liu-bao/more', '/wisdom/type/liu-bao', '/nothing']) expect(shopTagAt(path), path).toBeNull();
    expect(['/shop', '/shop/product/x', '/liu-bao', '/shopping'].map(isShopPath)).toEqual([true, true, true, false]);
  });

  // A new page or a new tag that took the other's word would hide it.
  it('never takes the address of a page, a folder or a file the site has', () => {
    const pages = [...read('src/App.tsx').matchAll(/path="\/([^"/:*]+)/g)].map(([, word]) => word);
    expect(pages).toContain('shop');
    const files = [...readdirSync('public'), ...readdirSync('functions')].map(name => name.replace(/\..*$/, ''));
    const taken = new Set([...pages, ...files, 'assets', 'offerings', 'account']);
    expect(tagIds.filter(id => taken.has(id) || existsSync(id))).toEqual([]);
  });

  it('names every tag, and gives no two the same name', () => {
    const names = tagIds.map(shopTagName);
    expect(names.filter((name, at) => name === tagIds[at])).toEqual([]);
    expect(new Set(names).size).toBe(names.length);
  });

  // Cloudflare Pages takes a hundred rules in all, so the tags likely to be on the shelf have
  // a link preview of their own and the rest show the site's. Every tag opens and is shared alike.
  it('keeps the edge rules inside what Cloudflare takes, with the tags sold most among them', () => {
    const { include, exclude } = JSON.parse(read('public/_routes.json')) as { include: string[]; exclude: string[] };
    expect(include.length + exclude.length + SEARCH_ROUTES.length).toBeLessThanOrEqual(100);
    expect(new Set(include).size).toBe(include.length);
    for (const tag of ['green', 'white', 'yellow', 'oolong', 'red', 'dark', 'puer', 'sheng', 'shou', 'liu-bao', 'dancong', 'yancha']) expect(include).toContain(`/${tag}`);
  });
});

describe('the address a page is shared by', () => {
  it('keeps what narrows the shop, and a family alone is its tag', () => {
    expect(pageAddress('/shop', '?type=Dark')).toBe('/dark');
    expect(pageAddress('/shop', '?type=Shou+Puer')).toBe('/shou');
    expect(pageAddress('/shop', '?type=Dark&region=wuzhou')).toBe('/shop?type=Dark&region=wuzhou');
    expect(pageAddress('/shop', '?type=Dark,Red')).toBe('/shop?type=Dark%2CRed');
    expect(pageAddress('/shop', '?origin=Cangwu')).toBe('/shop?origin=Cangwu');
    expect(pageAddress('/Liu-Bao/')).toBe('/liu-bao');
  });

  it('leaves out how someone got here and the owner\u2019s own view', () => {
    expect(pageAddress('/liu-bao', '?utm_source=ig&fbclid=1')).toBe('/liu-bao');
    expect(pageAddress('/shop', '?visibility=unpublished&draft=x')).toBe('/shop');
    expect(pageAddress('/')).toBe('/');
    expect(pageAddress('/read/lessons', '?v=course')).toBe('/read/lessons?v=course');
    expect(pageAddress('/wisdom/map', '?view=named')).toBe('/wisdom/map?view=named');
  });

  it('names another Teajia shop when that is the one on the shelf', () => {
    expect(pageAddress('/liu-bao', '', 'teajia-australia')).toBe('/liu-bao?store=teajia-australia');
    expect(pageAddress('/shop/product/x', '?store=a', 'b')).toBe('/shop/product/x?store=a');
    expect(pageAddress('/read', '', 'teajia-australia')).toBe('/read');
  });
});
