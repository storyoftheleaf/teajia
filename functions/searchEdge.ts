// The edge half of being found (SEARCH_OPEN, docs/claude/search.md): what a
// crawler is given for a page beyond its title. Called by _middleware.ts only
// while the switch is on. Words that live in the code come from the files the
// build wrote (src/search/searchPages.ts); teas, tea spaces and stories in the
// shop's own records are read live, with public fields only.
import { hasOwnGivenName } from '../shared/catalog/teaIdentity';
import { withAges } from '../shared/teaAge';
import { buildPublicProductHref } from '../src/lib/publicProductNavigation';
import { publicProductToInventoryItem, normalizeProduct } from '../src/lib/adapters';
import { productOffers } from '../src/lib/productOffers';
import { teawareUnitPrice } from '../src/lib/teawareOrder';
import { isReadPathPublic, type ReadPublishOverrides } from '../src/pages/read/articleLive';
import { breadcrumb, escapeHtml, firstWords, paragraph, SEARCH_FILES, SEARCH_SITE, type SearchPage, type WisdomNode } from '../src/search/searchPage';

/** The assistants and search engines that fetch a page to answer someone, beyond the link-preview list. */
export const ANSWER_CRAWLER_RE =
  /(oai-searchbot|chatgpt-user|claude-user|claude-searchbot|perplexity|duckduckbot|duckassistbot|mistralai-user|googleother|bingpreview|yandexbot|baiduspider)/i;

export interface SearchSource {
  worker: URL;
  /** A file of this deployment, as Pages serves it. */
  asset(path: string): Promise<Response>;
}

export interface PublicRow {
  id: string;
  slug?: string | null;
  type?: string | null;
  status?: string | null;
  form?: string | null;
  given_name?: string | null;
  product_name?: string | null;
  chinese_name?: string | null;
  year?: string | number | null;
  origin_country?: string | null;
  origin_region?: string | null;
  retail_price_per_gram_usd?: number | null;
  fixed_retail_price_usd?: number | null;
  stock_grams?: number | null;
  quantity_units?: number | null;
  description?: string | null;
  piece_weight_g?: number | null;
  sold_in_whole_units?: number | boolean | null;
  exact_pack_price_usd?: number | null;
  orders_paused?: boolean;
  material?: string | null;
}

const WAIT_MS = 4000;

async function readJson<T>(url: URL): Promise<{ status: number; body: T | null }> {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(WAIT_MS) });
    return { status: res.status, body: res.ok ? (await res.json()) as T : null };
  } catch {
    return { status: 0, body: null };
  }
}

async function builtFile<T>(source: SearchSource, name: string): Promise<T | null> {
  try {
    const res = await source.asset(`${SEARCH_FILES}${name}.json`);
    // Pages answers a file it does not have with the app's own page.
    if (!res.ok || !(res.headers.get('content-type') || '').includes('json')) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

/** Which Wisdom entries Adrian has hidden. Null when it cannot be told, and then an entry is withheld, as its page does. */
async function hiddenNodes(source: SearchSource): Promise<((node: WisdomNode) => boolean) | null> {
  const { body } = await readJson<{ states?: { node_type: string; node_id: string; public_state?: string; is_public?: boolean }[] }>(
    new URL('/api/public/wisdom/states', source.worker));
  if (!body || !Array.isArray(body.states)) return null;
  const hidden = new Set(body.states
    .filter(state => state.public_state === 'hidden' || state.is_public === false)
    .map(state => `${state.node_type}/${state.node_id}`));
  return node => hidden.has(`${node.type}/${node.id}`);
}

const nameOf = (p: PublicRow) =>
  (hasOwnGivenName(p.given_name ?? '', p.product_name ?? '') ? p.given_name : p.product_name) || '';

export function teaPage(p: PublicRow, about: string, entryHtml: string | null, image?: string): SearchPage {
  const name = nameOf(p);
  // The item the tea's own page draws from this same row, so what a piece costs
  // and how many are left are worked out once, in the adapter.
  const item = publicProductToInventoryItem(normalizeProduct(p));
  const isWare = item.category === 'ware';
  const path = buildPublicProductHref({ id: p.id, slug: p.slug });
  const url = `${SEARCH_SITE}${path}`;
  const stock = item.stock_g || 0;
  const { offers } = productOffers({
    id: item.id,
    isWare,
    pricePerGram: parseFloat(item.price_per_gram ?? ''),
    unitPrice: isWare ? teawareUnitPrice(item) : null,
    stock,
    form: item.form,
    pieceWeightG: item.pieceWeightG,
    soldInWholeUnits: item.soldInWholeUnits,
    exactPackPriceUsd: item.exactPackPriceUsd,
  });
  const selling = stock > 0 && !p.orders_paused ? offers : [];
  const kind = isWare ? 'Teaware' : `${p.type || ''} Tea`.trim();
  const facts: [string, string | number | null | undefined][] = [
    ['Kind', kind], ['Form', p.form], ['Year', p.year], ['Origin', [p.origin_region, p.origin_country].filter(Boolean).join(', ')], ['Material', isWare ? p.material : null],
  ];
  return {
    title: `${name} · Teajia`,
    description: firstWords(about, 300),
    heading: [name, p.chinese_name].filter(Boolean).join(' '),
    html: [
      paragraph(about),
      `<dl>${facts.filter(([, value]) => value).map(([label, value]) => `<dt>${label}</dt><dd>${escapeHtml(String(value))}</dd>`).join('')}</dl>`,
      selling.length ? `<ul>${selling.map(offer => `<li>${offer.quantity}${isWare ? '' : ' g'}: $${offer.totalUsd.toFixed(2)}</li>`).join('')}</ul>` : '',
      stock > 0 || p.orders_paused ? '' : paragraph('Sold out'),
      entryHtml ?? '',
    ].join(''),
    links: [{ href: '/shop', name: 'Shop' }],
    jsonLd: {
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'Product', '@id': `${url}#product`, name, description: firstWords(about, 300), category: kind, url,
          ...(p.chinese_name && { alternateName: p.chinese_name }),
          ...(image && { image }),
          brand: { '@type': 'Brand', name: 'Teajia' },
          ...(p.origin_country && { countryOfOrigin: { '@type': 'Country', name: p.origin_country } }),
          ...(selling.length > 0 && {
            offers: selling.map(offer => ({
              '@type': 'Offer', '@id': `${url}#offer-${offer.quantity}${isWare ? '-piece' : 'g'}`, url,
              price: offer.totalUsd.toFixed(2), priceCurrency: 'USD', availability: 'https://schema.org/InStock',
              eligibleQuantity: { '@type': 'QuantitativeValue', value: offer.quantity, unitCode: isWare ? 'H87' : 'GRM' },
              seller: { '@type': 'Organization', name: 'Teajia' },
            })),
          }),
        },
        breadcrumb(path, [{ name: 'Shop', path: '/shop' }, { name, path }]),
      ],
    },
  };
}

/** The shop's contents: every public tea and piece, by name. */
async function shopPage(source: SearchSource): Promise<SearchPage | null> {
  const { body } = await readJson<PublicRow[] | { products?: PublicRow[] }>(new URL('/api/products/public', source.worker));
  const rows = Array.isArray(body) ? body : body?.products;
  if (!rows) return null;
  const line = 'Teas and teaware, found by hand and shared from the shelf.';
  return {
    title: 'Shop · Teajia', description: line, heading: 'Shop', html: paragraph(line),
    links: rows.filter(nameOf).map(p => ({
      href: buildPublicProductHref({ id: p.id, slug: p.slug }),
      name: [nameOf(p), p.chinese_name].filter(Boolean).join(' '),
    })),
  };
}

interface Space { id: string; name: string; area?: string | null; line?: string | null; room?: string | null; table?: string | null }

/** A tea space's own words. Its area is public; an address never reaches here. */
async function spacePage(source: SearchSource, id: string): Promise<SearchPage | null> {
  const { body } = await readJson<{ spaces?: Space[] }>(new URL('/api/tea-spaces', source.worker));
  const space = body?.spaces?.find(candidate => candidate.id === id);
  if (!space) return null;
  return {
    title: `${space.name} · Tea spaces · Teajia`,
    description: firstWords(space.line || space.room || `${space.name}, a tea space.`),
    heading: space.name,
    html: [space.area, space.line, space.room, space.table].map(paragraph).join(''),
    links: [{ href: '/tea-houses', name: 'Tea spaces' }],
  };
}

interface Story { slug: string; title?: string; subtitle?: string | null }
const storyList = async (source: SearchSource) => {
  const { body } = await readJson<Story[]>(new URL('/api/articles', source.worker));
  return Array.isArray(body) ? body : [];
};

export interface EdgePage { page: SearchPage; hidden: (node: WisdomNode) => boolean }

/**
 * The page for an address that is not a tea (a tea is read by the middleware
 * already). `null` leaves the response as it would be without the switch;
 * 'hidden' is an entry Adrian has taken off.
 */
export async function searchPageFor(path: string, source: SearchSource): Promise<EdgePage | 'hidden' | null> {
  const none = () => false;
  if (path === '/shop') {
    const page = await shopPage(source);
    return page && { page, hidden: none };
  }
  const space = path.match(/^\/tea-houses\/space\/([^/]+)$/)?.[1];
  if (space) {
    let id: string;
    // A half-written %-escape names no space; decoding it would throw.
    try { id = decodeURIComponent(space); } catch { return null; }
    const page = await spacePage(source, id);
    return page && { page, hidden: none };
  }
  const page = await builtFile<SearchPage>(source, path);
  if (!page) return null;
  if (!page.node && !page.links?.some(link => link.node)) return { page, hidden: none };
  const hidden = await hiddenNodes(source);
  if (!hidden) return null;
  return page.node && hidden(page.node) ? 'hidden' : { page, hidden };
}

export async function teaEntry(source: SearchSource, productId: string): Promise<string | null> {
  const html = (await builtFile<{ html: string }>(source, `/tea/${encodeURIComponent(productId)}`))?.html;
  return html ? withAges(html) : null;
}

/**
 * The build's site map, brought up to now: a story Adrian published or took
 * down from its page since the build, the stories kept in the shop's records,
 * and the tea spaces their owners show.
 */
export async function liveSiteMap(built: string, source: SearchSource): Promise<string> {
  const [states, stories, spaces] = await Promise.all([
    readJson<{ states?: ReadPublishOverrides }>(new URL('/api/public/read/publish-state', source.worker)),
    storyList(source),
    readJson<{ spaces?: Space[] }>(new URL('/api/tea-spaces', source.worker)),
  ]);
  const overrides = states.body?.states ?? {};
  const line = (path: string) => `  <url><loc>${SEARCH_SITE}${escapeHtml(path)}</loc></url>`;
  let map = built;
  for (const path of Object.keys(overrides)) {
    map = map.replace(`${line(path)}\n`, '');
    if (isReadPathPublic(path, overrides)) map = map.replace('</urlset>', `${line(path)}\n</urlset>`);
  }
  const more = [
    ...stories.filter(story => story.slug).map(story => line(`/article/${encodeURIComponent(story.slug)}`)),
    ...(spaces.body?.spaces ?? []).map(space => line(`/tea-houses/space/${encodeURIComponent(space.id)}`)),
  ];
  return more.length ? map.replace('</urlset>', `${more.join('\n')}\n</urlset>`) : map;
}
