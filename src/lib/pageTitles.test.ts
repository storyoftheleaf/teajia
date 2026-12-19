import { beforeEach, describe, expect, it } from 'vitest';

// The tests run without a DOM: the device's storage is a plain map.
const store = new Map<string, string>();
(globalThis as unknown as { window: unknown }).window = {
  location: { origin: 'https://www.teajia.com', pathname: '/', href: 'https://www.teajia.com/' },
  localStorage: {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => { store.set(k, v); },
  },
};

const { pageTitleFor, rememberLinkTitle, rememberShownTitle, routeTitle, sectionWord } = await import('./pageTitles');

describe('pageTitleFor', () => {
  beforeEach(() => store.clear());

  it('names the sections and Manage rooms in the words the bar and rail carry', () => {
    expect(routeTitle('/shop')).toBe('Shop');
    expect(routeTitle('/read/lessons')).toBe('Lessons');
    expect(routeTitle('/admin/compass')).toBe('Curate');
    expect(routeTitle('/admin/stock')).toBe('Stock');
    expect(pageTitleFor('/account/')).toBe('Your Table');
  });

  it('puts a page in its section', () => {
    expect(sectionWord('/read/porcelain-and-tea')).toBe('Read');
    expect(sectionWord('/wisdom/glossary/term')).toBe('Glossary');
    expect(sectionWord('/shop/product/42')).toBe('Shop');
    expect(sectionWord('/')).toBeNull();
  });

  it('takes the tapped link\'s name for a page the site has no word for', () => {
    expect(pageTitleFor('/shop/product/mahei')).toBeNull();
    rememberLinkTitle('/shop/product/mahei?from=home#top', '  Mahei   Gushu Red ');
    expect(pageTitleFor('/shop/product/mahei')).toBe('Mahei Gushu Red');
  });

  it('prefers the title the page itself drew last time', () => {
    rememberLinkTitle('/read/porcelain-and-tea', 'Read the story');
    rememberShownTitle('/read/porcelain-and-tea', 'Porcelain and Tea');
    expect(pageTitleFor('/read/porcelain-and-tea')).toBe('Porcelain and Tea');
  });

  it('ignores a long block of words that is not a name', () => {
    rememberLinkTitle('/c/abc', 'x'.repeat(200));
    expect(pageTitleFor('/c/abc')).toBeNull();
  });
});
