import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { onRequest } from './_middleware';
import { ANSWER_CRAWLER_RE, liveSiteMap, searchPageFor, teaPage, type PublicRow, type SearchSource } from './searchEdge';

const WORKER = 'https://worker.example';
const tea: PublicRow = {
  id: 'p1', slug: 'spring-oolong', type: 'Oolong', given_name: 'Spring Oolong', product_name: 'Spring Oolong', chinese_name: '春茶',
  retail_price_per_gram_usd: 1, stock_grams: 60, origin_country: 'China',
};
const region = { title: 'Alishan · Growing Regions · Teajia', description: 'A mountain.', heading: 'Alishan', html: '<p>A mountain.</p>', node: { type: 'region', id: 'alishan' } };

let answers: Record<string, unknown>;
const asset = async (path: string) => path === '/_search/wisdom/region/alishan.json'
  ? Response.json(region)
  : new Response('<html>app</html>', { headers: { 'content-type': 'text/html' } });
const source: SearchSource = { worker: new URL(WORKER), asset };

beforeEach(() => {
  answers = { '/api/public/wisdom/states': { states: [] } };
  vi.stubGlobal('fetch', vi.fn(async (input: URL | string) => {
    const { pathname } = new URL(String(input));
    return pathname in answers ? Response.json(answers[pathname]) : Response.json({ error: 'none' }, { status: 404 });
  }));
});
afterEach(() => vi.unstubAllGlobals());

describe('a tea for a crawler', () => {
  it('states the total for each amount, never the per-gram price as a price', () => {
    const page = teaPage(tea, 'A spring tea.', null);
    const [product] = (page.jsonLd as { '@graph': { offers: { price: string; eligibleQuantity: { value: number } }[] }[] })['@graph'];
    expect(product.offers.map(offer => offer.eligibleQuantity.value)).toEqual([25, 50]);
    expect(product.offers.every(offer => Number(offer.price) >= 25)).toBe(true);
    expect(page.heading).toBe('Spring Oolong 春茶');
  });

  it('charges a piece what the page charges: the whole dollar', () => {
    for (const type of ['Teaware', 'Misc']) {
      const page = teaPage({ ...tea, type, fixed_retail_price_usd: 12.4, quantity_units: 1, stock_grams: 1 }, 'A cup.', null);
      expect(page.html).toContain('<li>1: $13.00</li>');
    }
  });

  it('offers nothing when it is sold out or paused', () => {
    for (const row of [{ ...tea, stock_grams: 0 }, { ...tea, status: 'Sold Out' }, { ...tea, orders_paused: true }]) {
      expect(JSON.stringify(teaPage(row, 'A spring tea.', null))).not.toContain('"offers"');
    }
  });

  it('never carries where the tea came from', () => {
    const row = { ...tea, vendor_name: 'Secret Seller', supplier: 'Secret Seller', short_code: 'V9T9' };
    expect(JSON.stringify(teaPage(row, 'A spring tea.', null))).not.toMatch(/Secret Seller|V9T9/);
  });
});

describe('the pages beyond the teas', () => {
  it('reads a built page, and withholds one that is hidden or cannot be checked', async () => {
    expect(await searchPageFor('/wisdom/region/alishan', source)).toMatchObject({ page: { heading: 'Alishan' } });
    answers['/api/public/wisdom/states'] = { states: [{ node_type: 'region', node_id: 'alishan', public_state: 'hidden' }] };
    expect(await searchPageFor('/wisdom/region/alishan', source)).toBe('hidden');
    delete answers['/api/public/wisdom/states'];
    expect(await searchPageFor('/wisdom/region/alishan', source)).toBeNull();
  });

  it('takes the app shell for a missing file as no page', async () => {
    expect(await searchPageFor('/wisdom/region/nowhere', source)).toBeNull();
  });

  it('takes a broken address as no page', async () => {
    expect(await searchPageFor('/tea-houses/space/%E0%A4', source)).toBeNull();
  });

  it('shows a tea space by its area, never an address', async () => {
    answers['/api/tea-spaces'] = { spaces: [{ id: 's1', name: 'The Room', area: 'Bali', line: 'Quiet.', address: '1 Hidden Lane' }] };
    const found = await searchPageFor('/tea-houses/space/s1', source);
    expect(JSON.stringify(found)).toContain('Bali');
    expect(JSON.stringify(found)).not.toContain('Hidden Lane');
  });

  it('brings the site map up to now', async () => {
    const line = '  <url><loc>https://www.teajia.com/read/porcelain-and-tea</loc></url>\n';
    answers['/api/public/read/publish-state'] = { states: { '/read/porcelain-and-tea': 'draft' } };
    answers['/api/articles'] = [{ slug: 'a-story' }];
    answers['/api/tea-spaces'] = { spaces: [{ id: 's1', name: 'The Room' }] };
    const map = await liveSiteMap(`<urlset>\n${line}</urlset>\n`, source);
    expect(map).not.toContain('porcelain-and-tea');
    expect(map).toContain('https://www.teajia.com/article/a-story<');
    expect(map).toContain('https://www.teajia.com/tea-houses/space/s1<');
  });
});

describe('while the switch is off', () => {
  const visit = (path: string, env: Record<string, unknown> = {}) => {
    const shell = new Response('<html>app</html>', { headers: { 'content-type': 'text/html' } });
    const next = vi.fn(async () => shell);
    const answer = onRequest({
      request: new Request(`https://www.teajia.com${path}`, { headers: { 'user-agent': 'OAI-SearchBot/1.0' } }),
      env: { WORKER_ORIGIN: WORKER, ASSETS: { fetch: vi.fn() }, ...env }, next,
    } as never);
    return { answer, shell };
  };

  // Each of these is one of the things the switch opens, so handing back the
  // very response Pages made is the proof that nothing was added.
  it.each(['/', '/shop/product/spring-oolong', '/wisdom/region/alishan', '/about', '/sitemap.xml', '/_search/about.json'])(
    '%s is served to an answering crawler untouched', async path => {
      const { answer, shell } = visit(path);
      expect(await answer).toBe(shell);
      expect(fetch).not.toHaveBeenCalled();
    });

  it('and the built files stay private once it is on', async () => {
    expect((await visit('/_search/about.json', { SEARCH_OPEN: 'true' }).answer).status).toBe(404);
  });

  it('knows the assistants that answer people, and not the ones that train', () => {
    for (const agent of ['OAI-SearchBot/1.0', 'ChatGPT-User/1.0', 'Claude-User/1.0', 'Claude-SearchBot/1.0', 'PerplexityBot/1.0']) expect(agent).toMatch(ANSWER_CRAWLER_RE);
    for (const agent of ['GPTBot/1.1', 'ClaudeBot/1.0', 'CCBot/2.0', 'Mozilla/5.0 Safari']) expect(agent).not.toMatch(ANSWER_CRAWLER_RE);
  });
});
