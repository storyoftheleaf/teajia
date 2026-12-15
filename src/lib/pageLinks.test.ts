import { describe, expect, it } from 'vitest';
import { inAppAddress } from './pageLinks';

const here = new URL('https://www.teajia.com/read?x=1') as unknown as Location;


// The tests run without a DOM: a link is the few things inAppAddress reads.
function link(href: string, attrs: Record<string, string> = {}): HTMLAnchorElement {
  const all: Record<string, string> = { href, ...attrs };
  return {
    target: all.target ?? '',
    getAttribute: (name: string) => all[name] ?? null,
    hasAttribute: (name: string) => name in all,
  } as unknown as HTMLAnchorElement;
}

describe('inAppAddress', () => {
  it('opens a page of this site inside the app', () => {
    expect(inAppAddress(link('/shop/product/mahei-gushu-red'), here)).toBe('/shop/product/mahei-gushu-red');
    expect(inAppAddress(link('https://www.teajia.com/tea-table?s=1#a'), here)).toBe('/tea-table?s=1#a');
  });

  it('leaves the browser to follow other links', () => {
    expect(inAppAddress(link('https://instagram.com/the.teajia/'), here)).toBeNull();
    expect(inAppAddress(link('mailto:hello@teajia.com'), here)).toBeNull();
    expect(inAppAddress(link('/tea-table', { target: '_blank' }), here)).toBeNull();
    expect(inAppAddress(link('/menu.pdf'), here)).toBeNull();
    expect(inAppAddress(link('/api/auth/google'), here)).toBeNull();
    expect(inAppAddress(link('/shop', { download: '' }), here)).toBeNull();
    expect(inAppAddress(link('/shop', { 'data-reload': '' }), here)).toBeNull();
    expect(inAppAddress(link('/oauth/authorize?x=1'), here)).toBeNull();
    expect(inAppAddress(link('/dev/library-preview'), here)).toBeNull();
    expect(inAppAddress(link('/tasting-v3/'), here)).toBeNull();
    expect(inAppAddress(link('/dev/library-preview/authorize'), here)).toBe('/dev/library-preview/authorize');
    expect(inAppAddress(link('#notes'), here)).toBeNull();
    expect(inAppAddress(link('/read?x=1#notes'), here)).toBeNull();
  });
});
