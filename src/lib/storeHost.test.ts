import { describe, expect, it } from 'vitest';
import { storeSlugForHost, teajiaPageFor } from './storeHost';

const at = (pathname: string, search = '') => ({ pathname, search, hash: '' });

describe('a store\u2019s own address', () => {
  it('knows Teajia\u2019s own second shop by its host', () => {
    expect([storeSlugForHost('AU.teajia.com:443'), storeSlugForHost('www.teajia.com')]).toEqual(['teajia-australia', null]);
  });

  it('holds a seller\u2019s shop and teas, and opens everything else at Teajia', () => {
    for (const path of ['/shop', '/shop/product/night-rain', '/store/leafroom', '/liu-bao']) expect(teajiaPageFor(at(path), 'leafroom')).toBeNull();
    expect(teajiaPageFor(at('/'), 'leafroom')).toBe('https://www.teajia.com/');
    expect(teajiaPageFor(at('/signin', '?next=/shop'), 'leafroom')).toBe('https://www.teajia.com/signin?next=/shop');
    expect(teajiaPageFor(at('/shopping'), 'leafroom')).toBe('https://www.teajia.com/shopping');
  });

  it('never sends anyone anywhere on Teajia\u2019s own site', () => {
    expect(teajiaPageFor(at('/read'), null)).toBeNull();
  });
});
