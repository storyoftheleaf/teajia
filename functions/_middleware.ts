// Edge SEO meta injection — Cloudflare Pages Function.
//
// The Teajia app is a React SPA: crawlers and link-preview scrapers (WhatsApp,
// iMessage, Facebook, X, Slack, Discord, Google) fetch a URL and get the empty
// index.html shell with only the homepage's meta. This middleware runs at the
// edge BEFORE the shell is returned, looks up per-page meta, and rewrites the
// <head> so shared links and search results carry the right title, description,
// and preview image.
//
// Two sources of truth:
//   - /read/*  -> STATIC_META below (the hand-coded magazine pages).
//   - /article/:slug -> live fetch from the Worker API (DB-backed articles),
//     done only for known crawler user-agents to keep human page loads fast.
//
// Humans still get the normal SPA + client-side Helmet title updates; this only
// changes the first HTML response, which is all a scraper ever reads.
//
// STATIC_META alone used to be enough to decide what a /read/* path shows a
// crawler. It is not, now that the ten drafts among these pages are gated
// from a human visitor by src/pages/read/publishGate.ts (JOBC-2): before this
// import, this file injected every draft's real title, description and og:*
// tags for any crawler or share-card scraper regardless of publish status, so
// a search result or a WhatsApp preview could name and describe an unreleased
// piece even though the SPA itself sent that same visitor to ReadNotFound.
// ARTICLE_LIVE is the single source both sides read now. It lives in
// src/pages/read/articleLive.ts rather than publishGate.ts itself: this
// function runs in the Cloudflare Pages Workers runtime, not a browser, and
// publishGate.ts pulls in React, the Zustand store and the token client
// (a localStorage read) to build its own React hook, none of which belong in
// an edge bundle that only needs one plain object. articleLive.ts carries
// nothing but that object and a pure function, so importing it here adds
// nothing else to the bundle.
import { hasOwnGivenName } from '../shared/catalog/teaIdentity';
import { withAges } from '../shared/teaAge';
import { writtenProse } from '../shared/writtenProse';
import { pageAddress, shopTagAt } from '../shared/shopTagPath';
import { shopTagName, teaTags } from '../shared/teaStyle';
import { teaCardInputs, teaCardKey } from './teaShareCard';
import { reviewedLotProse } from '../src/wisdom/reference/namedTeaLots';
import { GENERATED_ENTRY_OPENERS } from '../src/wisdom/reference/generatedEntryOpeners';
import { isCuratedReadPath, isReadPathPublic, type ReadPublishOverrides } from '../src/pages/read/articleLive';
import { HOME_HEADLINE, INSTAGRAM_URL, SITE_DESCRIPTION, SITE_PREVIEW_IMAGE_PATH, SITE_TITLE, sectionTitle } from '../src/lib/siteMeta';
import { homeDoorsLaunchFour } from '../src/pages/home/homeDoors';
import { searchOpen } from '../src/lib/searchOpen';
import { escapeHtml, SEARCH_FILES, SEARCH_SITE, searchPageBody } from '../src/search/searchPage';
import { ANSWER_CRAWLER_RE, liveSiteMap, searchPageFor, teaEntry, teaPage, type EdgePage, type SearchSource } from './searchEdge';
import { readAssetHeaders, readPathAccessStatus } from './readAssetDelivery';

interface Meta {
  title: string;
  description: string;
  image?: string;
  /** Serialized JSON-LD block to append to <head> (already <-escaped). */
  jsonLd?: string;
  /**
   * Where the canonical link and og:url should point, when that is not the URL
   * being requested: a draft's (see NOT_FOUND_META), and a shelf of the shop's,
   * whose filters are part of what it shows.
   */
  canonicalPath?: string;
  /** The page's own words for a crawler, only while SEARCH_OPEN is on. */
  body?: string;
}

const SITE = SEARCH_SITE;
const DEFAULT_IMAGE = `${SITE}${SITE_PREVIEW_IMAGE_PATH}`;

// Per-page meta for the hand-coded /read/* story pages. Titles/descriptions
// taken verbatim from each story component. Add a line here when a new story
// ships. Keys are the exact path (no trailing slash).
//
// Exported for functions/_middleware.test.ts, which checks this map against
// ARTICLE_LIVE for every /read/ path they share.
export const STATIC_META: Record<string, Meta> = {
  '/read': {
    title: 'The Art of Tea · Read · Teajia',
    description: 'An editorial reading room for the world of tea: interviews, visual stories, and field notes.',
  },
  '/read/porcelain-and-tea': {
    title: 'Porcelain and Tea · Teajia',
    description: 'A porcelain restorer on repair, patience, and how mending what we love mends us in return.',
  },
  '/read/leaf-to-liquor': {
    title: 'From Leaf to Liquor · Teajia',
    description: 'How a single leaf becomes the six colours of tea, and why the craft turns on knowing when to stop.',
  },
  '/read/rock-remembers': {
    title: 'The Rock Remembers · Teajia',
    description: 'A Wuyi rock-tea roaster on fire, patience, and lineage.',
  },
  '/read/earth-water-fire': {
    title: 'Earth, Water, Fire · Teajia',
    description: 'A Jingdezhen potter on the vessels that hold the tea.',
  },
  '/read/before-the-mist': {
    title: 'Before the Mist Burns Away · Teajia',
    description: 'A photo essay from a Yunnan spring harvest, from first grey light to first cup.',
  },
  '/read/atlas': {
    title: 'A Map of Mountains · Teajia',
    description: 'An interactive terroir atlas of the great tea mountains of China.',
  },
  '/read/craft': {
    title: 'The Pot That Remembers · Teajia',
    description: 'A Yixing zisha teapot essay: the clay, the seasoning, and the patina of years.',
  },
  '/read/essay': {
    title: 'Just Leaf and Water · Teajia',
    description: 'Adrian Rasmussen on what tea teaches, from his father’s morning pu’er to a stained tea table.',
  },
  '/read/field-notes': {
    title: 'Two Rooms in Bali · Teajia',
    description: 'Two tea rooms in the hills above Ubud: one dark as a drum, one open to the sky.',
  },
  '/read/field-study': {
    title: 'The Water Before the Leaf · Teajia',
    description: "Lu Yu's forgotten half: water hardness, temperature, and the classical ranking of sources.",
  },
  '/read/history': {
    title: 'Ten Thousand Mornings · Teajia',
    description: 'Five thousand years of tea history, told along a horizontal ink spine.',
  },
  '/read/legend': {
    title: "The Immortals' Cliff · Teajia",
    description: 'The Da Hong Pao mother trees of Wuyi: six bushes, a red robe, and a retirement.',
  },
  '/read/ritual': {
    title: 'Seven Steeps · Teajia',
    description: 'Gongfu cha, told as you scroll: a single handful of leaves brewed again and again.',
  },
  '/read/tasting': {
    title: 'The Vocabulary of Taste · Teajia',
    description: 'A radial flavour wheel and a switchable tasting radar.',
  },
  '/read/tea-house': {
    title: 'Quiet Hours · Teajia',
    description: 'How a homesick cup and reclaimed timber became a tea house at the far end of the world.',
  },
};

/**
 * The public doors a person is most likely to paste: each with the name its
 * own page gives the browser tab and the line the page opens on. Until
 * 2026-12-16 these previewed as the homepage AND named the homepage as their
 * own address (og:url and the canonical link), so a share on a site that
 * follows og:url opened Home instead of the page that was shared. A door with
 * no line of its own keeps the site's. Each path is also in
 * public/_routes.json, or this never runs for it.
 */
export const DOOR_META: Record<string, Meta> = {
  '/read/lessons': {
    title: 'Lessons · Teajia',
    description: 'Everything I wish someone had given me when I started. Take what you need.',
  },
  '/wisdom': {
    title: 'The Tea Wisdom Base · Teajia',
    description: 'What a tea is, held once, true regardless of who stocks it.',
  },
  '/wisdom/yixing-pots': {
    title: 'Old Yixing teapots · Teajia',
    description: 'Where they were found, how far they traveled, who copied them, and what they sell for now.',
  },
  '/tea-table': {
    title: 'The Tea Table · Teajia',
    description: 'What people made here, over tea.',
  },
  '/tea-houses': {
    title: 'Tea spaces · Teajia',
    description: 'Rooms made for sitting with tea, in homes and in tea houses.',
  },
  '/offerings': {
    title: 'Offerings · Teajia',
    description: 'Choose the way in that meets you where you are.',
  },
  '/people': {
    title: 'The People of Tea · Teajia',
    description: 'The people who pour, pick and teach. Each page is theirs, in their own words.',
  },
  '/events': { title: sectionTitle('EVENTS'), description: SITE_DESCRIPTION },
  '/shop': { title: sectionTitle('SHOP'), description: SITE_DESCRIPTION },
};

// What a crawler gets instead of a draft's own meta, for any /read/ path that
// is not public. Same title and description src/pages/read/ReadNotFound.tsx
// renders for a human visitor at that same URL, so a search snippet or a
// share-card preview says the same thing the page itself now says, instead of
// naming and describing an unpublished piece.
//
// `canonicalPath` sends the canonical link and og:url to the Read index rather
// than to the draft's own URL. Swapping the title and description alone left
// both of those still saying "this URL is the real, preferred address of a
// page", which is an invitation to index the draft's address and the thing a
// crawler most reliably obeys: og:url is also what a share card links back to,
// so a pasted draft link kept minting a share of itself. A not-found response
// has no canonical address of its own, and /read is the page that does list
// everything a visitor may actually read.
const NOT_FOUND_META: Meta = {
  title: 'Not found · Teajia',
  description: 'The page you are looking for does not exist or may have been moved.',
  canonicalPath: '/read',
};

/**
 * The static-page half of onRequest's meta lookup, pulled out on its own so
 * it can be unit-tested without HTMLRewriter (a Workers-runtime global with
 * no vitest polyfill; onRequest's own tests never exercised the rewrite path
 * before this file gated /read/ paths, only the earlier proxy/fail-closed
 * branches that return before reaching it).
 *
 * A Read path that is not public is a draft: this swaps its real meta for the
 * same not-found meta a human visitor's browser renders there (see
 * src/pages/read/ReadNotFound.tsx).
 *
 * It FAILS CLOSED, which the first version did not. That version asked whether
 * ARTICLE_LIVE named the path and marked it false, so a path this map carried
 * and ARTICLE_LIVE had never heard of kept its full title, description and og:*
 * tags. Adding `/read/unlisted-draft` to STATIC_META with no entry in the live
 * map left the whole suite green and that path still handing a crawler its real
 * meta, which is exactly the leak this function was written to close, reached
 * through the other door. `isReadPathPublic` inverts the question: a path is
 * shown only if it is marked live or is one of the named exceptions (/read
 * itself and the leaf-to-liquor routes), and anything else is a draft.
 */
/**
 * The picture a chat app shows under a pasted link to a published Read piece:
 * its own share card, the same drawing the Share button sends, made by
 * `npm run share:cards`. functions/shareCards.test.ts fails when a
 * published piece has no card, or its card no longer matches the piece.
 */
export function readShareCardPath(path: string): string {
  return `/read/${path.split('/').pop()}/share.jpg`;
}

export function resolveStaticReadMeta(path: string, states?: ReadPublishOverrides | null): Meta | null {
  const meta = STATIC_META[path] || null;
  if (!meta) return null;
  if (path === '/read' || path.startsWith('/read/')) {
    if (!isReadPathPublic(path, states)) return NOT_FOUND_META;
  }
  // Share cards are drawn at build time for the pieces the MAP calls live
  // (functions/shareCards.test.ts holds that). A piece published from its own
  // page since then has no card yet, so it keeps the site's default picture
  // rather than pointing a chat app at a file that is not there.
  if (path.startsWith('/read/') && !meta.image && isReadPathPublic(path)) return { ...meta, image: `${SITE}${readShareCardPath(path)}` };
  return meta;
}

interface Env { WORKER_ORIGIN?: string; SEARCH_OPEN?: string; ASSETS?: { fetch(url: URL): Promise<Response> } }

const WORKER_PROXY_PATHS = new Set([
  '/.well-known/oauth-protected-resource',
  '/.well-known/oauth-protected-resource/mcp',
  '/.well-known/oauth-authorization-server',
  '/.well-known/oauth-authorization-server/mcp',
  '/.well-known/openid-configuration',
  // Product sitemap is generated by the Worker from D1 (public products);
  // proxying keeps it on the site origin so robots.txt can reference it.
  '/sitemap-products.xml',
]);

/**
 * The MCP page's link preview. teajia.com/mcp is the address people share for
 * "connect your assistant", and it is also a path the worker answers, so until
 * 2026-11-27 a pasted link previewed as the homepage: Functions never ran for
 * /mcp, and the shell carried the home title and picture. The picture is drawn
 * by `npm run share:mcp`.
 */
export const MCP_PAGE_META: Meta = {
  title: 'Connect your assistant to Teajia',
  description: 'Let Claude, ChatGPT or your own agent work a Teajia tea shop: bring teas in, price, invoice and send. Every change is shown first and happens only when you say yes.',
  image: `${SITE}/share/mcp.png`,
};

/**
 * A person or a link-preview scraper opening teajia.com/mcp, as opposed to an
 * MCP client talking to it. A client POSTs, or GETs an event stream, or sends
 * its token; a person's browser asks for HTML and a scraper names itself.
 * Anything else keeps reaching the worker, as before.
 */
export function isMcpPageRequest(request: Request): boolean {
  const { pathname } = new URL(request.url);
  if (pathname !== '/mcp' && pathname !== '/mcp/') return false;
  if (request.method !== 'GET' && request.method !== 'HEAD') return false;
  if (request.headers.has('authorization')) return false;
  const accept = request.headers.get('accept') || '';
  if (accept.includes('text/event-stream')) return false;
  return accept.includes('text/html') || CRAWLER_RE.test(request.headers.get('user-agent') || '');
}

export function isWorkerProxyPath(pathname: string): boolean {
  return pathname === '/mcp' || pathname.startsWith('/mcp/') ||
    pathname.startsWith('/oauth/') || WORKER_PROXY_PATHS.has(pathname);
}

export async function proxyToWorker(request: Request, configuredOrigin?: string): Promise<Response> {
  const workerOrigin = configuredWorkerOrigin(configuredOrigin);
  if (!workerOrigin) {
    return Response.json({ error: 'API upstream is not configured.' }, { status: 503 });
  }
  const incoming = new URL(request.url);
  const target = new URL(incoming.pathname + incoming.search, workerOrigin);
  try {
    const headers = new Headers(request.headers);
    // Never forward a client-supplied value: only Pages establishes the public
    // origin that OAuth discovery metadata is allowed to advertise.
    headers.set('X-Teajia-Public-Origin', incoming.origin);
    const proxied = new Request(new Request(target.toString(), request), { headers });
    return await fetch(proxied, { redirect: 'manual' });
  } catch {
    return Response.json({ error: 'Upstream API unreachable. Please try again.' }, { status: 502 });
  }
}

function configuredWorkerOrigin(value?: string): URL | null {
  try {
    const origin = new URL(value || '');
    return origin.protocol === 'https:' ? origin : null;
  } catch { return null; }
}

// User-agents we always inject for (link-preview scrapers + search crawlers).
const CRAWLER_RE =
  /(facebookexternalhit|twitterbot|slackbot|discordbot|whatsapp|telegrambot|linkedinbot|pinterest|googlebot|bingbot|applebot|google-inspectiontool|redditbot|skypeuripreview|ia_archiver|embedly|quora link preview|vkshare|w3c_validator)/i;

// Media URLs are stored canonically as https://media.teajia.co/<key>, but that
// hostname no longer resolves — serve through the site's /api/media proxy
// (mirrors src/lib/mediaUrl.ts).
export function absoluteMediaUrl(url?: string): string | undefined {
  if (!url) return undefined;
  const MEDIA_HOST_PREFIX = 'https://media.teajia.co/';
  if (url.startsWith(MEDIA_HOST_PREFIX)) {
    return `${SITE}/api/media/${url.slice(MEDIA_HOST_PREFIX.length)}`;
  }
  // A picture kept on the site itself is stored as a path ("/photos/…"), and
  // a chat app cannot fetch a path: it needs the whole address.
  if (url.startsWith('/') && !url.startsWith('//')) return `${SITE}${url}`;
  return url;
}

// Public product shape (PUBLIC_FIELDS whitelist from the Worker — no cost,
// margin, or vendor data ever reaches this function).
interface PublicProduct {
  id?: string;
  slug?: string | null;
  type?: string;
  given_name?: string;
  product_name?: string;
  year?: string | number;
  origin_country?: string;
  origin_region?: string;
  description?: string;
  lore?: string;
  image_url?: string;
  chinese_name?: string | null;
  additional_images?: string[] | null;
  stock_grams?: number | null;
  retail_price_per_gram_usd?: number | null;
  fixed_retail_price_usd?: number | null;
  orders_paused?: boolean;
  exact_pack_price_usd?: number;
  /** Set on a tea someone else sells here (worker/src/sellers/). */
  seller?: { name: string };
}

/**
 * The tea's own share card, when one has been drawn for what the tea says now
 * (functions/teaShareCard.ts, drawn by scripts/tea-share-cards.mjs). Asked
 * for crawlers only, with a short wait: no card, or a slow answer, leaves the
 * tea's photo as the preview.
 */
export async function teaCardUrl(p: PublicProduct, id: string, workerOrigin: URL): Promise<string | null> {
  const inputs = teaCardInputs(p);
  const productId = p.id || id;
  if (!inputs || !productId) return null;
  const key = teaCardKey(productId, inputs);
  try {
    const res = await fetch(new URL(`/api/media/${key}`, workerOrigin), { method: 'HEAD', signal: AbortSignal.timeout(800) });
    return res.ok ? `${SITE}/api/media/${key}` : null;
  } catch {
    return null;
  }
}

/** A tea that is gone, while the switch is on: not found, instead of the home page again under its address. */
const NOT_FOUND_TEA: Meta = { ...NOT_FOUND_META, canonicalPath: '/shop' };

/** A search page as the head and words the rewriter writes. */
function openMeta({ page, hidden }: EdgePage): Meta {
  return {
    title: page.title,
    description: page.description,
    body: searchPageBody(page, hidden),
    ...(page.jsonLd && { jsonLd: JSON.stringify(page.jsonLd).replace(/</g, '\\u003c') }),
  };
}

async function productMeta(id: string, workerOrigin: URL, path: string, source?: SearchSource): Promise<Meta | null> {
  try {
    const res = await fetch(new URL(`/api/products/public/${encodeURIComponent(id)}`, workerOrigin), {
      signal: AbortSignal.timeout(2500),
    });
    if (source && res.status === 404) return NOT_FOUND_TEA;
    if (!res.ok) return null;
    const p = (await res.json()) as PublicProduct;
    // Mirror the storefront title; a distinct public name can have pinyin beneath it.
    const givenName = p.given_name ?? '';
    const productName = p.product_name ?? '';
    const name = hasOwnGivenName(givenName, productName) ? givenName : productName;
    if (!name) return null;

    const isTeaware = p.type === 'Teaware';
    const origin = [p.origin_region, p.origin_country].filter(Boolean).join(', ');
    // What the tea's own page opens on, in the page's order: its composed
    // entry speaks first there (AlcoveCard), then the shop's own words. Only
    // a tea with neither gets the plain line. None of these can name where
    // the shop bought a tea: the public record carries no such field and the
    // entry is the text already printed on the public page.
    const description = (
      withAges(GENERATED_ENTRY_OPENERS[p.id || id] ?? '') || p.description || writtenProse(reviewedLotProse(p.id || id, 'lore', p.lore)) ||
      (isTeaware ? `${name}, teaware from Teajia.` : `${name}, ${[p.type, 'tea'].filter(Boolean).join(' ')}${origin ? ` from ${origin}` : ''}.`)
    ).slice(0, 300);
    const photo = absoluteMediaUrl(p.image_url);
    const image = (await teaCardUrl(p, id, workerOrigin)) ?? photo;
    if (source && p.id) {
      const page = teaPage({ ...p, id: p.id }, description, await teaEntry(source, p.id), photo);
      return { ...openMeta({ page, hidden: () => false }), image, canonicalPath: `/shop/product/${encodeURIComponent(p.slug || p.id)}` };
    }
    const soldOut = (p.stock_grams ?? 0) <= 0;
    // Tea is priced per gram (50 g reference serving); teaware per unit.
    const price = p.fixed_retail_price_usd != null && p.fixed_retail_price_usd > 0
      ? p.fixed_retail_price_usd
      // A tea someone else sells comes in their own sizes, never 50 g of it.
      : p.exact_pack_price_usd ?? (p.retail_price_per_gram_usd || 0) * 50;

    const jsonLd = {
      '@context': 'https://schema.org',
      '@type': 'Product',
      name,
      description,
      ...(photo && { image: photo }),
      ...(!p.seller && { brand: { '@type': 'Brand', name: 'Teajia' } }),
      category: isTeaware ? 'Teaware' : `${p.type || ''} Tea`.trim(),
      ...(p.origin_country && { countryOfOrigin: { '@type': 'Country', name: p.origin_country } }),
      ...(!p.orders_paused && {
        offers: {
          '@type': 'Offer',
          price: price.toFixed(2),
          priceCurrency: 'USD',
          availability: soldOut ? 'https://schema.org/OutOfStock' : 'https://schema.org/InStock',
          seller: { '@type': 'Organization', name: p.seller?.name ?? 'Teajia' },
          url: `${SITE}${path}`,
        },
      }),
    };

    return {
      title: `${name} · Teajia`,
      description,
      image,
      // Escape every "<" (unicode-escaped) so content can never close the
      // script element early.
      jsonLd: JSON.stringify(jsonLd).replace(/</g, '\\u003c'),
    };
  } catch {
    return null;
  }
}

/**
 * Links people send one another: a pay link, a tea sit. Until 2026-11-28 each
 * previewed as the homepage. These say what the link is and nothing more: no
 * names, amounts or teas, because the edge cannot tell who is looking, and an
 * invoice may be any seller's, so none of them says Teajia sold it.
 */
export function sharedLinkMeta(path: string): Meta | null {
  if (/^\/people\/[^/]+\/pay$/.test(path)) {
    // The same address is an invoice's pay page and a contributor's "Pay" page.
    return { title: 'Pay by link', description: 'What this is for, and how to pay.' };
  }
  if (/^\/sit\/[^/]+$/.test(path) || /^\/sits\/casual\/[^/]+$/.test(path)) {
    return { title: 'A tea sit · Teajia', description: 'The teas poured at this sit, shared by its host.' };
  }
  if (/^\/thanks\/[^/]+$/.test(path)) {
    return { title: 'Thank you for coming to tea', description: 'The evening, the teas and the photographs, from your host.' };
  }
  return null;
}

export function isLinkGatedPath(path: string): boolean {
  return sharedLinkMeta(path) !== null || /^\/c\/[^/]+$/.test(path);
}

/**
 * Home's own words for a crawler that runs no script, which otherwise reads
 * only "Loading Teajia…" (Adrian's homepage brief, item 10). The headline, the
 * line under it and the four doors, from the same parts the page draws them
 * from; the app replaces it as it starts.
 */
export function homeShellBody(): string {
  const doors = homeDoorsLaunchFour()
    .map(door => `<li><a href="${escapeHtml(door.to)}">${escapeHtml(door.accent)}</a> ${escapeHtml(door.words)}</li>`)
    .join('');
  return `<main><h1>${escapeHtml(HOME_HEADLINE)}</h1><p>${escapeHtml(SITE_DESCRIPTION)}</p><nav aria-label="Homepage destinations"><ul>${doors}</ul></nav></main>`;
}

/** Teajia, joined to its Instagram; the same @id as the block in index.html. */
const HOME_ORGANIZATION = JSON.stringify({ '@context': 'https://schema.org', '@type': 'Organization', '@id': 'https://teajia.com/#org', url: SITE, sameAs: [INSTAGRAM_URL] });

/** A collection sent to someone: its own title, note and picture. */
/**
 * A collection's public read takes about three seconds (2026-11-28, measured
 * live), so the 2.5 s the product lookup uses let every collection preview
 * fall back to the homepage. Only crawlers wait for this, and chat apps give
 * a preview longer than that.
 */
const SHARED_LINK_LOOKUP_MS = 6000;

export async function collectionMeta(slug: string, workerOrigin: URL): Promise<Meta | null> {
  try {
    const res = await fetch(new URL(`/api/public/c/${encodeURIComponent(slug)}`, workerOrigin), {
      signal: AbortSignal.timeout(SHARED_LINK_LOOKUP_MS),
    });
    if (!res.ok) return null;
    const body = (await res.json()) as {
      collection?: { title?: string; note?: string | null; hero_image_url?: string | null; curator_display_name?: string | null };
      items?: { image_url?: string | null }[];
      account?: { name?: string } | null;
    };
    const c = body?.collection;
    if (!c?.title) return null;
    const from = c.curator_display_name || body.account?.name;
    const count = body.items?.length ?? 0;
    const fallback = `${count > 0 ? `${count} ${count === 1 ? 'tea' : 'teas'}` : 'Teas'} chosen${from ? ` by ${from}` : ''}.`;
    const image = absoluteMediaUrl(c.hero_image_url || body.items?.find((item) => item.image_url)?.image_url || undefined);
    return { title: c.title, description: (c.note?.trim() || fallback).slice(0, 300), image };
  } catch {
    return null;
  }
}

/**
 * A tag's shelf (/liu-bao): its name, the teas on it and a picture of one. The
 * teas are read for crawlers only; anyone else gets the name at once. At a
 * seller's own address the worker says whose shelf it is, so their link never
 * shows the main shop's teas (worker/src/sellers/address.ts).
 */
export async function tagMeta(tag: string, workerOrigin: URL | null, store?: string | null): Promise<Meta> {
  const named: Meta = { title: `${shopTagName(tag)} · Teajia`, description: SITE_DESCRIPTION };
  if (!workerOrigin) return named;
  try {
    const list = store ? `/api/s/${encodeURIComponent(store)}/products` : '/api/products/public';
    const res = await fetch(new URL(list, workerOrigin), { signal: AbortSignal.timeout(SHARED_LINK_LOOKUP_MS) });
    if (!res.ok) return named;
    const body = (await res.json()) as PublicProduct[] | { products?: PublicProduct[] };
    const rows = (Array.isArray(body) ? body : body.products ?? [])
      .filter(p => teaTags({ id: p.id, type: p.type, name: p.given_name, variant: p.product_name, chineseName: p.chinese_name }).includes(tag));
    if (rows.length === 0) return named;
    const names = rows.slice(0, 3).map(p => p.given_name || p.product_name).filter(Boolean).join(', ');
    return {
      ...named,
      description: `${rows.length} ${rows.length === 1 ? 'tea' : 'teas'} in the shop: ${names}${rows.length > 3 ? ' and more' : ''}.`,
      image: absoluteMediaUrl(rows.find(p => p.image_url)?.image_url),
    };
  } catch {
    return named;
  }
}

/** A session's own page: its title, its first lines and its flyer. Never the place. */
export async function eventMeta(slug: string, workerOrigin: URL): Promise<Meta | null> {
  try {
    const res = await fetch(new URL(`/api/events/${encodeURIComponent(slug)}/public`, workerOrigin), {
      signal: AbortSignal.timeout(SHARED_LINK_LOOKUP_MS),
    });
    if (!res.ok) return null;
    const e = (await res.json()) as { title?: string; subtitle?: string | null; description?: string | null; flyer_image_url?: string | null };
    if (!e?.title) return null;
    const description = (e.subtitle || e.description || 'A tea session on Teajia.').slice(0, 200);
    return { title: `${e.title} · Teajia`, description, image: absoluteMediaUrl(e.flyer_image_url || undefined) };
  } catch {
    return null;
  }
}

export async function resolveArticleMeta(slug: string, workerOrigin: URL): Promise<Meta | null> {
  try {
    const res = await fetch(new URL(`/api/articles/${encodeURIComponent(slug)}`, workerOrigin), {
      headers: { 'X-Teajia-Account': 'acc_teajia_bali' },
      cache: 'no-store',
      // short timeout via AbortSignal so a slow API never blocks the page
      signal: AbortSignal.timeout(2500),
    });
    if (!res.ok) return null;
    const a = (await res.json()) as { title?: string; subtitle?: string; cover_image_url?: string };
    if (!a?.title) return null;
    return {
      title: `${a.title} · Teajia`,
      description: a.subtitle || 'An editorial story from Teajia.',
      image: a.cover_image_url || undefined,
    };
  } catch {
    return null;
  }
}

/**
 * The address this response should claim as its own, which is the requested
 * path for every real page and `canonicalPath` for a draft that is being served
 * not-found meta instead of its own. Exported so the middleware test can assert
 * the draft case without HTMLRewriter.
 */
export function canonicalUrlFor(meta: Meta, path: string): string {
  const target = meta.canonicalPath ?? path;
  return `${SITE}${target === '/' ? '' : target}`;
}

class HeadRewriter {
  constructor(private meta: Meta, private path: string, private editorialAddress?: string) {}
  // Overwrite the existing tags in place rather than appending duplicates.
  element(el: Element) {
    const tag = el.tagName;
    const m = this.meta;
    const img = m.image || DEFAULT_IMAGE;
    const canonical = canonicalUrlFor(m, this.path);
    if (tag === 'title') {
      el.setInnerContent(m.title);
    } else if (tag === 'link') {
      // index.html ships one canonical pointing at the homepage; repoint it.
      if (el.getAttribute('rel') === 'canonical') {
        el.setAttribute('href', canonical);
      }
    } else if (tag === 'meta') {
      const prop = el.getAttribute('property');
      const name = el.getAttribute('name');
      if (prop === 'og:url') {
        el.setAttribute('content', canonical);
        return;
      }
      let content: string;
      if (prop === 'og:title' || name === 'twitter:title') content = m.title;
      else if (prop === 'og:description' || name === 'description' || name === 'twitter:description') content = m.description;
      else if (prop === 'og:image' || name === 'twitter:image') content = img;
      else return;
      el.setAttribute('content', content);
      if (this.editorialAddress) el.setAttribute('data-editorial-head', this.editorialAddress);
    }
  }
}

export function isTeaAtlasPath(path: string): boolean {
  // /atlas is the address; /tea-atlas is where it lived until 2026-10-04 and still forwards.
  return ['/atlas', '/tea-atlas'].some((root) => path === root || path.startsWith(root + '/'));
}

/**
 * A built script or style, or a plain "not found" that nobody may keep.
 *
 * Pages answers a file this deployment does not have with the SPA shell, a
 * 200 of HTML. Under /assets/ that answer used to inherit the year-long
 * `immutable` caching meant for real hashed files, so a script asked for in
 * the seconds a deploy was landing was stored at Cloudflare's edge AS HTML,
 * and every browser then refused it as a script: the whole site sat on
 * "Loading Teajia…" (twice on 2026-10-08). Cloudflare serves its stored copy
 * before this code runs, so this runs only when a file is not stored yet,
 * which is the one moment the shell could slip in.
 */
export function guardBuiltAsset(response: Response, kind: 'hashed' | 'cleanup' = 'hashed'): Response {
  // The cleanup worker has a fixed name, so a 304 must also refresh its cache policy.
  if (response.status === 304 && kind === 'hashed') return response;
  const type = response.headers.get('content-type') || '';
  if (response.status === 304 || (response.ok && !type.includes('text/html'))) {
    const headers = new Headers(response.headers);
    // Pages Functions own these headers. Keep immutable caching on hashed files
    // only. Existing installs need the current cleanup script at its fixed URL.
    headers.set('Cache-Control', kind === 'cleanup' ? 'no-store' : 'public, max-age=31536000, immutable');
    headers.set('X-Content-Type-Options', 'nosniff');
    return new Response(response.body, { status: response.status, headers });
  }
  return new Response('Not found', {
    status: 404,
    headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}

function editorialAddress(path: string): string {
  if (!path.includes('%')) return path;
  const unescaped = path.replace(/%([0-9a-f]{2})/gi, (escape, hex: string) => {
    const char = String.fromCharCode(Number.parseInt(hex, 16));
    return /^[a-z0-9._~-]$/i.test(char) ? char : escape;
  });
  // Match equivalent spellings of known editorial routes. Reserved delimiters
  // still belong to their original segments.
  return /^\/(article|read)\//.test(unescaped) ? unescaped : path;
}

export const onRequest: PagesFunction<Env> = async (context) => {
  const { request, next } = context;
  const url = new URL(request.url);
  if (url.pathname.startsWith('/assets/')) return guardBuiltAsset(await next());
  if (url.pathname === '/sw.js') return guardBuiltAsset(await next(), 'cleanup');
  // These protocol endpoints must reach the Worker before the SPA fallback.
  const mcpPage = isMcpPageRequest(request);
  if (isWorkerProxyPath(url.pathname) && !mcpPage) return proxyToWorker(request, context.env.WORKER_ORIGIN);
  // Normalize trailing slashes but keep "/" as the homepage (not "/read").
  const path = editorialAddress(url.pathname === '/' ? '/' : url.pathname.replace(/\/+$/, ''));

  // Page and curated file reads use the current publication decision.
  if (request.method !== 'GET' && request.method !== 'HEAD') return next();

  // Everything under `open` is Adrian's to turn on (src/lib/searchOpen.ts).
  // Off, a crawler is answered exactly as before the switch existed.
  const open = searchOpen(context.env);
  const agent = request.headers.get('user-agent') || '';
  const crawler = CRAWLER_RE.test(agent) || (open && ANSWER_CRAWLER_RE.test(agent));
  const worker = configuredWorkerOrigin(context.env.WORKER_ORIGIN);
  const assets = context.env.ASSETS;
  const source: SearchSource | undefined = open && worker && assets
    ? { worker, asset: file => assets.fetch(new URL(file, url)) }
    : undefined;
  if (open && path.startsWith(`${SEARCH_FILES}/`)) return new Response('Not found', { status: 404 });
  if (source && path === '/sitemap.xml') {
    const built = await next();
    if (!built.ok) return built;
    return new Response(await liveSiteMap(await built.text(), source), {
      headers: { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=3600' },
    });
  }

  // Home for a crawler: its words in place of the loading line.
  if (path === '/') {
    if (!crawler) return next();
    const shell = await next();
    if (!(shell.headers.get('content-type') || '').includes('text/html')) return shell;
    const body = homeShellBody();
    const home = new HTMLRewriter().on('#app-loading', { element(el) { el.setInnerContent(body, { html: true }); } });
    if (open) {
      const head = new HeadRewriter({ title: SITE_TITLE, description: SITE_DESCRIPTION }, path);
      home.on('title', head).on('meta', head).on('link', head).on('head', {
        element(el) { el.append(`<script type="application/ld+json">${HOME_ORGANIZATION}</script>`, { html: true }); },
      });
    }
    return home.transform(shell);
  }

  // Tea Atlas (docs/TEA_ATLAS.md): a private library the edge cannot tell
  // readers apart for, since the session lives in the browser. So every
  // visitor gets the same shell with a 404 status: nothing indexes it,
  // nothing previews it, and a stranger sees an ordinary "page not found".
  // A reader's browser then asks the API, which is where access is decided.
  if (isTeaAtlasPath(path)) {
    const shell = await next();
    const headers = new Headers(shell.headers);
    headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
    headers.set('Cache-Control', 'no-store');
    return new Response(shell.body, { status: 404, headers });
  }

  const curated = isCuratedReadPath(path);
  let readFile: string | undefined;
  if (path.startsWith('/read/')) {
    try { readFile = decodeURIComponent(path).match(/^(\/read\/[^/]+)\//)?.[1]; }
    catch { return new Response(null, { status: 404, headers: readAssetHeaders() }); }
  }
  if (readFile && isCuratedReadPath(readFile)) {
    const status = await readPathAccessStatus(readFile, context.env.WORKER_ORIGIN, request);
    if (status !== 204) return new Response(null, { status, headers: readAssetHeaders() });
    const file = await next();
    const body = request.method === 'HEAD' ? null : file.body;
    return new Response(body, { status: file.status, headers: readAssetHeaders(file.headers) });
  }

  // The shop keeps what narrows it: a shelf shared from a phone is sent by this address.
  const address = path === '/shop' || shopTagAt(path) ? pageAddress(path, url.search) : null;
  const tag = address && shopTagAt(address.split('?')[0]);

  const editionPath = /^\/article\/[^/]+$/.test(path);
  let withdrawn = false;
  let meta: Meta | null = mcpPage ? MCP_PAGE_META : DOOR_META[path] ?? resolveStaticReadMeta(path);
  if (curated) {
    const decision = await readPathAccessStatus(path, context.env.WORKER_ORIGIN, null);
    withdrawn = decision !== 204;
    meta = withdrawn ? NOT_FOUND_META : resolveStaticReadMeta(path, { [path]: 'live' });
  }

  if (address) {
    const shelf = tag ? await tagMeta(tag, crawler ? worker : null, request.headers.get('X-Teajia-Store') ?? url.searchParams.get('store')) : DOOR_META['/shop'];
    meta = { ...shelf, canonicalPath: address };
  }

  // Dynamic DB-backed article — only pay the API call for crawlers.
  if (!meta && editionPath) {
    if (crawler) {
      const workerOrigin = configuredWorkerOrigin(context.env.WORKER_ORIGIN);
      if (!workerOrigin) return Response.json({ error: 'API upstream is not configured.' }, { status: 503 });
      const slug = path.slice('/article/'.length);
      meta = await resolveArticleMeta(slug, workerOrigin);
      withdrawn = !meta;
      if (withdrawn) meta = NOT_FOUND_META;
    }
  }

  // Product pages — same crawler-only pattern as articles, plus a
  // Product+Offer JSON-LD block. Public-safe fields only (the Worker endpoint
  // whitelists them). Humans get the SPA; ProductPage renders the same meta
  // client-side via Helmet.
  if (!meta && path.startsWith('/shop/product/')) {
    if (crawler) {
      const workerOrigin = configuredWorkerOrigin(context.env.WORKER_ORIGIN);
      if (!workerOrigin) return Response.json({ error: 'API upstream is not configured.' }, { status: 503 });
      const id = decodeURIComponent(path.slice('/shop/product/'.length));
      meta = await productMeta(id, workerOrigin, path, source);
      if (meta === NOT_FOUND_TEA) withdrawn = true;
    }
  }

  if (!meta) meta = sharedLinkMeta(path);

  // A collection or a session, fetched for crawlers only, like products.
  const collectionSlug = path.match(/^\/c\/([^/]+)$/)?.[1];
  const eventSlug = path.match(/^\/event\/([^/]+)$/)?.[1];
  if (!meta && (collectionSlug || eventSlug) && crawler) {
    const workerOrigin = configuredWorkerOrigin(context.env.WORKER_ORIGIN);
    if (workerOrigin) {
      meta = collectionSlug
        ? await collectionMeta(decodeURIComponent(collectionSlug), workerOrigin)
        : await eventMeta(decodeURIComponent(eventSlug as string), workerOrigin);
    }
  }

  // The page's own words, and a title for the pages that have none above. A
  // door keeps its title and line; a draft or withdrawn story gets nothing.
  if (source && crawler && !withdrawn && !path.startsWith('/shop/product/') && !isLinkGatedPath(path)) {
    const found = await searchPageFor(path, source);
    if (found === 'hidden') {
      withdrawn = true;
      meta = { ...NOT_FOUND_META, canonicalPath: '/wisdom' };
    } else if (found) {
      meta = { ...openMeta(found), ...meta };
    }
  }

  // Nothing to inject — serve the SPA shell unchanged.
  if (!meta && !editionPath) return next();

  const shell = await next();
  const response = curated || editionPath || withdrawn
    ? new Response(request.method === 'HEAD' ? null : shell.body, { status: withdrawn ? 404 : shell.status, headers: shell.headers })
    : shell;
  if (curated || editionPath) response.headers.set('Cache-Control', 'no-store');
  if (withdrawn) response.headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
  if (!meta) return response;
  const ct = response.headers.get('content-type') || '';
  if (!ct.includes('text/html') || request.method === 'HEAD') return response;

  const rw = new HeadRewriter(meta, path, !withdrawn && (curated || editionPath) ? url.pathname : undefined);
  const jsonLd = meta.jsonLd;
  let rewriter = new HTMLRewriter()
    .on('title', rw)
    .on('meta', rw)
    .on('link', rw);
  const { body: words } = meta;
  if (words) rewriter = rewriter.on('#app-loading', { element(el) { el.setInnerContent(words, { html: true }); } });
  if (jsonLd) {
    rewriter = rewriter.on('head', {
      element(el) {
        el.append(`<script type="application/ld+json">${jsonLd}</script>`, { html: true });
      },
    });
  }
  const rewritten = rewriter.transform(response);
  // Link-gated pages (an invoice, a sit, a collection sent to someone) are
  // previewed for whoever holds the link and kept out of search indexes, as
  // their own pages already say once the app loads.
  if (isLinkGatedPath(path)) {
    const headers = new Headers(rewritten.headers);
    headers.set('X-Robots-Tag', 'noindex, nofollow');
    return new Response(rewritten.body, { status: rewritten.status, headers });
  }
  return rewritten;
};
