import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { takeEarlyRead } from './earlyRead';

const URL_PATH = '/api/public/people/kenji/pay-access?t=abc&with=payment';
const early = (over = {}) => { window.__teajiaEarlyRead = { url: URL_PATH, token: null, at: 1_000, body: Promise.resolve({ access: 'open' }), ...over }; };

beforeAll(() => vi.stubGlobal('window', { location: { origin: 'https://www.teajia.com' } }));
afterAll(() => vi.unstubAllGlobals());

describe('a read sent before the scripts arrive', () => {
  it('answers the same request once', async () => {
    early();
    expect(await takeEarlyRead(`${window.location.origin}${URL_PATH}`, null, 2_000)).toEqual({ access: 'open' });
    expect(await takeEarlyRead(URL_PATH, null, 2_000)).toBeNull();
  });

  it('is not used for another person, another address, or once it is old', async () => {
    early({ token: 'someone' });
    expect(await takeEarlyRead(URL_PATH, null, 2_000)).toBeNull();
    early();
    expect(await takeEarlyRead('/api/public/people/kenji/pay-access?t=other&with=payment', null, 2_000)).toBeNull();
    early();
    expect(await takeEarlyRead(URL_PATH, null, 60_000)).toBeNull();
  });

  it('leaves a failed one to the page, which asks again itself', async () => {
    early({ body: Promise.reject(new Error('dropped')) });
    expect(await takeEarlyRead(URL_PATH, null, 2_000)).toBeNull();
  });

  it('gives up a stalled one, so the page asks again itself', async () => {
    early({ body: new Promise(() => undefined) });
    expect(await takeEarlyRead(URL_PATH, null, 15_990)).toBeNull();
  });

  it('waits for its own page when another address asks first', async () => {
    early();
    expect(await takeEarlyRead('/api/rates', null, 2_000)).toBeNull();
    expect(await takeEarlyRead(URL_PATH, null, 2_000)).toEqual({ access: 'open' });
  });

  it('is sent by index.html exactly as each page asks', async () => {
    const html = readFileSync('index.html', 'utf8');
    const script = html.slice(html.indexOf('// An invoice link, the shop'));
    const run = new Function('location', 'localStorage', 'sessionStorage', 'fetch', 'window', script.slice(0, script.indexOf('</script>')));
    const store = { getItem: () => 'session' };
    const visit = (pathname: string, search = '') => {
      const asked: Array<[string, unknown]> = [];
      const win: Partial<Window> = {};
      run({ hostname: 'www.teajia.com', pathname, search }, store, store, (url: string, init: RequestInit) => {
        asked.push([url, init.headers]);
        return Promise.resolve({ ok: true, json: () => ({ access: 'open' }) });
      }, win);
      window.__teajiaEarlyRead = win.__teajiaEarlyRead;
      return asked;
    };
    const search = new URLSearchParams('?account=shop&amount=177.50&t=abc');
    search.set('with', 'payment');
    const pay = `/api/public/people/kenji/pay-access?${search}`;
    expect(visit('/people/kenji/pay', '?account=shop&amount=177.50&t=abc')).toEqual([[pay, { Authorization: 'Bearer session' }]]);
    expect(await takeEarlyRead(pay, 'session')).toEqual({ access: 'open' });
    // The shop's teas are the same for everyone: asked for as nobody.
    expect(visit('/shop')).toEqual([['/api/products/public', {}]]);
    expect(await takeEarlyRead('/api/products/public', null)).toEqual({ access: 'open' });
    expect(visit('/shop/product/wild-bulang-1990')).toEqual([['/api/products/public/wild-bulang-1990', {}]]);
    expect(visit('/')).toEqual([['/api/products/public', {}]]);
    expect(visit('/wisdom')).toEqual([]);
  });
});
