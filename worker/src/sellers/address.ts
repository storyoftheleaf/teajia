// A seller's own address: their shop's name before teajia.com. It is the shop
// itself, the same pages and the same code, with their teas in it (Adrian,
// 2027-01-01). The pages come from the site as they are; only a line naming the
// store is added, which src/lib/storeHost.ts reads.
//
// The address exists from the day the owner sets a share, so a finished store
// can be shown to its seller. Every web address is listed publicly the moment
// it exists, so until the store opens it lets in only someone who came by its
// view link, and sends everyone else to Teajia as if nothing were there.

import { sellerWords, NOT_A_SELLER, type SellerRow } from './sellers';

const SITE = 'https://www.teajia.com';
const COOKIE = 'teajia_view';
const A_YEAR = 365 * 24 * 60 * 60;

const keyOf = async (linkToken: string) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${linkToken}:view`)))]
  .slice(0, 16).map(byte => byte.toString(16).padStart(2, '0')).join('');

/** What opens a store that is not open yet. Made from the seller's private link and unable to lead back to it, so showing the store never hands over their setup page. */
export async function viewLink(db: D1Database, seller: Pick<SellerRow, 'account_id' | 'link_token'>): Promise<string | null> {
  const [word] = await sellerWords(db, seller.account_id);
  return word ? `https://${word}.teajia.com/?view=${await keyOf(seller.link_token)}` : null;
}

/** Requests let into a store that is not open yet, and whose. Kept beside the request, never on it, so no caller can claim it. */
const letIn = new WeakMap<Request, string>();
export const viewing = (request: Request): string | null => letIn.get(request) ?? null;

const away = () => new Response(null, { status: 302, headers: { Location: `${SITE}/`, 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' } });

/** The answer for a seller's address, or null when the request is not for one or is for its API, which the routes answer. */
export async function atSellerAddress(db: D1Database, request: Request, fetcher: typeof fetch = fetch): Promise<Response | null> {
  const url = new URL(request.url);
  const word = /^([a-z0-9-]+)\.teajia\.com$/.exec(url.hostname.toLowerCase())?.[1];
  if (!word || NOT_A_SELLER.has(word)) return null;
  // The site's own built files are the same for everyone and hold nothing of a seller's.
  if (/^\/(assets|fonts)\//.test(url.pathname)) return fetcher(`${SITE}${url.pathname}`, { headers: { Accept: request.headers.get('Accept') ?? '*/*' } });
  const seller = await db.prepare(`SELECT a.id, a.slug, a.public_enabled, s.link_token FROM seller_addresses w
      JOIN accounts a ON a.id = w.account_id AND a.status = 'active' JOIN sellers s ON s.account_id = a.id WHERE w.word = ?`)
    .bind(word).first<{ id: string; slug: string; public_enabled: number; link_token: string }>();
  if (!seller) return away();
  if (!seller.public_enabled) {
    const key = await keyOf(seller.link_token);
    const shown = url.searchParams.get('view');
    if (shown !== null) {
      if (shown !== key) return away();
      url.searchParams.delete('view');
      return new Response(null, { status: 302, headers: {
        Location: `${url.pathname === '/' ? '/shop' : url.pathname}${url.search}`, 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer',
        'Set-Cookie': `${COOKIE}=${key}; Path=/; Max-Age=${A_YEAR}; HttpOnly; SameSite=Lax${url.protocol === 'https:' ? '; Secure' : ''}`,
      } });
    }
    if (!(request.headers.get('Cookie') ?? '').split(/;\s*/).includes(`${COOKIE}=${key}`)) return away();
    letIn.set(request, seller.id);
  }
  if (url.pathname.startsWith('/api/')) return null;
  // Their shop is the front page here. The logo still leads to Teajia's own.
  if (url.pathname === '/') return new Response(null, { status: 302, headers: { Location: `/shop${url.search}`, 'Cache-Control': 'no-store' } });
  return page(request, url, seller, fetcher);
}

async function page(request: Request, url: URL, seller: { slug: string; public_enabled: number }, fetcher: typeof fetch): Promise<Response> {
  if (request.method !== 'GET' && request.method !== 'HEAD') return new Response(null, { status: 405 });
  const headers = new Headers();
  for (const name of ['Accept', 'Accept-Language', 'Range', 'User-Agent']) { const value = request.headers.get(name); if (value) headers.set(name, value); }
  // Whose shelf a link's preview is drawn from (functions/_middleware.ts, tagMeta).
  headers.set('X-Teajia-Store', seller.slug);
  const answer = await fetcher(`${SITE}${url.pathname}${url.search}`, { method: request.method, headers, redirect: 'manual' });
  const said = new Headers(answer.headers);
  if (!seller.public_enabled) said.set('X-Robots-Tag', 'noindex, nofollow');
  if (!(said.get('Content-Type') ?? '').includes('text/html')) return new Response(answer.body, { status: answer.status, headers: said });
  for (const name of ['Content-Length', 'Content-Encoding', 'ETag', 'Last-Modified']) said.delete(name);
  said.set('Cache-Control', 'no-store');
  // A slug is small letters, numbers and hyphens, so it stands in an attribute as it is.
  // The page says its own address here too, which is the one a phone's Share sends.
  const html = (await answer.text()).replace('<head>', `<head><meta name="teajia-store" content="${seller.slug}">`)
    .replace(/(<link rel="canonical" href="|<meta property="og:url" content=")https:\/\/(?:www\.)?teajia\.com/g, `$1${url.origin}`);
  return new Response(html, { status: answer.status, headers: said });
}
