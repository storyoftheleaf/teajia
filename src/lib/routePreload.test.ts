import { afterEach, describe, expect, it, vi } from 'vitest';
import { preloadRoute, registerRoutePreloads } from './routePreload';

describe('routePreload', () => {
  const offs: Array<() => void> = [];
  afterEach(() => { offs.splice(0).forEach(off => off()); vi.unstubAllGlobals(); });

  it('loads only the page the address opens, the longest path winning', () => {
    vi.stubGlobal('window', { location: { href: 'https://teajia.com/', origin: 'https://teajia.com' } });
    const loaded: string[] = [];
    const page = (name: string) => ({ preload: async () => { loaded.push(name); } });
    offs.push(registerRoutePreloads([['/read', page('read')], ['/read/lessons', page('lessons')], ['/shop', page('shop')]]));
    offs.push(registerRoutePreloads([['/account', page('account'), true]]));
    preloadRoute('/account/journal');
    preloadRoute('/account/');
    preloadRoute('/read/lessons');
    preloadRoute('/shop/product/7');
    preloadRoute('/reading');
    preloadRoute('https://elsewhere.example/shop');
    expect(loaded).toEqual(['account', 'lessons', 'shop']);
  });
});
