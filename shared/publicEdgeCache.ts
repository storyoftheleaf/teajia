/**
 * Public reads answered from the nearest Cloudflare edge (2026-12-15, docs/claude/speed.md).
 *
 * Each public read below went to D1 on every visit: half a second to two
 * seconds from the edge, before a visitor saw the spaces, the stores or a
 * price. These answers are the same for every visitor, so the edge keeps a copy.
 *
 * - Fresh: answered from the copy straight away.
 * - Older than fresh, younger than stale: answered from the copy straight away,
 *   and a new copy is read behind it for the next visitor.
 * - Older than stale, or none: read now, as before.
 *
 * Any signed-in write bumps this edge location's generation, so whoever just
 * changed something (and anyone near them) reads the new answer at once. Other
 * locations catch up within the stale window, never longer than the handler's
 * own max-age.
 */

type Cache = { match(key: Request): Promise<Response | undefined>; put(key: Request, response: Response): Promise<void> };
type Waiter = { waitUntil(promise: Promise<unknown>): void } | undefined;

export type PublicEdgeRule = {
  pattern: RegExp;
  /** Seconds a copy is served without reading again. */
  fresh: number;
  /** Seconds a copy may still be served while a new one is read behind it. */
  stale: number;
  /** Only requests carrying no sign-in: the answer can depend on who asks (a story its owner may preview). */
  anonymousOnly?: boolean;
  /** Query strings that make the request personal or a preview are never kept. */
  skipSearch?: (search: URLSearchParams) => boolean;
};

const MINUTE = 60;
const HOUR = 60 * MINUTE;

// A copy is never served older than the handler already lets any cache keep
// it (its own public max-age), so a place, a person or a store taken off is
// gone as fast as before. Reads a person can take back and the handler marks
// no-store (the Tea Table, tastings, Teajia's work: A4 review, findings 4 and
// 13) are not listed: keepable() would refuse them anyway.
export const PUBLIC_EDGE_RULES: readonly PublicEdgeRule[] = [
  // Rates refresh once a day; the handler lets a cache keep them an hour.
  { pattern: /^\/api\/rates$/, fresh: 10 * MINUTE, stale: HOUR },
  // Shown tea spaces: an owner can take one off at any moment (max-age 120).
  { pattern: /^\/api\/tea-spaces$/, fresh: 30, stale: 2 * MINUTE },
  // The shop's teas, and one tea by its address: stock and prices move, so a
  // copy is never more than a minute old (max-age 60).
  { pattern: /^\/api\/products\/public(\/[^/]+)?$/, fresh: 20, stale: MINUTE },
  // The stores and a store's page with its people (max-age 300).
  { pattern: /^\/api\/network\/stores$/, fresh: MINUTE, stale: 5 * MINUTE },
  { pattern: /^\/api\/s\/[^/]+$/, fresh: MINUTE, stale: 5 * MINUTE },
  // A published story's words and photographs. A draft, or a reader the
  // story's publication state lets in by sign-in, always reads fresh.
  { pattern: /^\/api\/story-content\/[^/]+$/, fresh: MINUTE, stale: HOUR, anonymousOnly: true, skipSearch: search => search.has('state') },
];

const STORED_AT = 'x-teajia-edge-stored';
const CLIENT_CACHE_CONTROL = 'x-teajia-edge-cache-control';
const GENERATION_PATH = '/__teajia-edge-generation';

function edgeCache(): Cache | undefined {
  return (globalThis as { caches?: { default?: Cache } }).caches?.default;
}

export function publicEdgeRule(method: string, url: URL, request: Request): PublicEdgeRule | null {
  if (method !== 'GET') return null;
  const rule = PUBLIC_EDGE_RULES.find(candidate => candidate.pattern.test(url.pathname));
  if (!rule) return null;
  if (rule.anonymousOnly && request.headers.has('Authorization')) return null;
  if (rule.skipSearch?.(url.searchParams)) return null;
  return rule;
}

async function generation(cache: Cache, origin: string): Promise<string> {
  const hit = await cache.match(new Request(`${origin}${GENERATION_PATH}`)).catch(() => undefined);
  return hit ? await hit.text() : '0';
}

/** A signed-in write: whatever it changed is read fresh at this location from now on. */
export async function bumpPublicEdgeGeneration(origin: string): Promise<void> {
  const cache = edgeCache();
  if (!cache) return;
  const body = `${Date.now()}`;
  await cache.put(
    new Request(`${origin}${GENERATION_PATH}`),
    new Response(body, { headers: { 'Cache-Control': `public, max-age=${7 * 24 * HOUR}` } }),
  ).catch(() => undefined);
}

/** The copy kept at the edge: lives until stale, remembers when it was read and what the browser was told. */
function forStorage(response: Response, rule: PublicEdgeRule, now: number): Response {
  const headers = new Headers(response.headers);
  headers.set(CLIENT_CACHE_CONTROL, response.headers.get('Cache-Control') ?? '');
  headers.set('Cache-Control', `public, max-age=${rule.stale}`);
  headers.set(STORED_AT, `${now}`);
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

/** What the visitor receives from a kept copy: the browser's own caching as the handler set it. */
function forVisitor(stored: Response): Response {
  const headers = new Headers(stored.headers);
  const clientCacheControl = headers.get(CLIENT_CACHE_CONTROL);
  if (clientCacheControl) headers.set('Cache-Control', clientCacheControl);
  else headers.delete('Cache-Control');
  headers.delete(CLIENT_CACHE_CONTROL);
  headers.delete(STORED_AT);
  return new Response(stored.body, { status: stored.status, statusText: stored.statusText, headers });
}

function keepable(response: Response): boolean {
  return response.status === 200 && !response.headers.has('Set-Cookie') && !/no-store|private/i.test(response.headers.get('Cache-Control') ?? '');
}

export async function servePublicEdge(
  request: Request,
  rule: PublicEdgeRule,
  ctx: Waiter,
  read: () => Promise<Response>,
  now: () => number = Date.now,
): Promise<Response> {
  const cache = edgeCache();
  if (!cache) return read();
  const url = new URL(request.url);
  const key = new Request(`${url.origin}/__teajia-edge/${await generation(cache, url.origin)}${url.pathname}${url.search}`);
  const keep = async (): Promise<Response> => {
    const response = await read();
    if (!keepable(response)) return response;
    await cache.put(key, forStorage(response.clone(), rule, now())).catch(() => undefined);
    return response;
  };
  const hit = await cache.match(key).catch(() => undefined);
  if (!hit) return keep();
  const age = (now() - Number(hit.headers.get(STORED_AT) ?? 0)) / 1000;
  if (age <= rule.fresh) return forVisitor(hit);
  if (age <= rule.stale && ctx) {
    ctx.waitUntil(keep().catch(error => console.error('Edge copy refresh failed', error)));
    return forVisitor(hit);
  }
  return keep();
}
