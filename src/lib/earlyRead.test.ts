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

  it('is sent by index.html for an invoice link, exactly as the page asks', async () => {
    const html = readFileSync('index.html', 'utf8');
    const script = html.slice(html.indexOf('// An invoice link asks'));
    const run = new Function('location', 'localStorage', 'sessionStorage', 'fetch', 'window', script.slice(0, script.indexOf('</script>')));
    const asked: string[] = [];
    const win: Partial<Window> = {};
    const store = { getItem: () => null };
    run({ hostname: 'www.teajia.com', pathname: '/people/kenji/pay', search: '?account=shop&amount=177.50&t=abc' }, store, store,
      (url: string) => { asked.push(url); return Promise.resolve({ ok: true, json: () => ({ access: 'open' }) }); }, win);
    const search = new URLSearchParams('?account=shop&amount=177.50&t=abc');
    search.set('with', 'payment');
    expect(asked).toEqual([`/api/public/people/kenji/pay-access?${search}`]);
    window.__teajiaEarlyRead = win.__teajiaEarlyRead;
    expect(await takeEarlyRead(asked[0], null)).toEqual({ access: 'open' });
  });
});
