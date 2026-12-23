// Cloudflare Pages Function — same-origin API proxy (mainland-China reachability).
//
// The Great Firewall blocks/resets the `api.teajia.com` hostname while
// `teajia.com` itself stays reachable: the SPA shell loads but every API call
// dies with "Couldn't reach the server". It's the subdomain/SNI that's filtered,
// NOT Cloudflare's edge IPs (if those were blocked the page wouldn't load at
// all). So we let the app call the API on its OWN origin (`teajia.com/api/*`)
// and forward each request to the Worker from the edge — where the firewall
// never sits between Cloudflare Pages and the Worker. Customers in China get a
// working API over the one hostname that already works.
//
// The frontend points its API base at `window.location.origin` (see
// `src/lib/api.ts` / `src/lib/storefrontApi.ts`); this catch-all handles every
// `/api/*` request that results.
//
// `redirect: 'manual'` is essential: handleGoogleAuth answers with a 302 to
// accounts.google.com, and we must hand that 302 back to the browser rather
// than follow it edge-side (which would return Google's HTML under /api/...).

import { bumpPublicEdgeGeneration, publicEdgeRule, servePublicEdge } from '../../shared/publicEdgeCache';

interface Env { WORKER_ORIGIN?: string; TEAJIA_PROXY_KEY?: string }

// Past this proxy Cloudflare reports one shared address for every visitor, so
// the visitor's own goes along with the shared secret (worker/src/visitorAddress.ts).
// Whatever the caller sent under these names is dropped first.
const VISITOR_ADDRESS_HEADER = 'X-Teajia-Visitor-IP';
const PROXY_KEY_HEADER = 'X-Teajia-Proxy-Key';

const READ_UPSTREAM_TIMEOUT_MS = 12_000;
const WRITE_UPSTREAM_TIMEOUT_MS = 25_000;
const IMPORT_ANALYSIS_TIMEOUT_MS = 120_000;
// A film of the way in is tens of megabytes sent from a phone.
const FILM_UPLOAD_TIMEOUT_MS = 120_000;
const FILM_UPLOAD_PATH = /^\/api\/me\/tables\/[^/]+\/way\/films$/;

function isTimeoutError(error: unknown): boolean {
  const name = error instanceof Error ? error.name : '';
  return name === 'TimeoutError' || name === 'AbortError';
}

function configuredWorkerOrigin(value?: string): URL | null {
  try {
    const origin = new URL(value || '');
    return origin.protocol === 'https:' ? origin : null;
  } catch { return null; }
}

// The worker runs beside the database (worker/wrangler.toml [placement]), so
// the copies of the reads that are the same for everyone are kept here, at the
// edge nearest the visitor.
export const onRequest: PagesFunction<Env> = async ({ request, env, waitUntil }) => {
  const rule = publicEdgeRule(request.method, new URL(request.url), request);
  // A copy is handed to everyone, so it is always read as nobody: a signed-in
  // visitor's answer (which the worker's source lock would leave whole for an
  // owner) is never the one kept.
  if (rule) return servePublicEdge(request, rule, { waitUntil }, () => forwardToWorker(asNobody(request), env));
  const response = await forwardToWorker(request, env);
  if (response.ok && request.method !== 'GET' && request.headers.has('Authorization')) await bumpPublicEdgeGeneration(new URL(request.url).origin);
  return response;
};

function asNobody(request: Request): Request {
  const anonymous = new Request(request);
  for (const name of ['Authorization', 'Cookie', 'X-Teajia-Account']) anonymous.headers.delete(name);
  return anonymous;
}

async function forwardToWorker(request: Request, env: Env): Promise<Response> {
  const workerOrigin = configuredWorkerOrigin(env.WORKER_ORIGIN);
  if (!workerOrigin) {
    return Response.json({ error: 'API upstream is not configured.' }, { status: 503 });
  }
  const incoming = new URL(request.url);
  const target = new URL(incoming.pathname + incoming.search, workerOrigin);
  const method = request.method.toUpperCase();
  const timeoutMs = method === 'POST' && (/^\/api\/curate\/imports\/[^/]+\/analyze$/.test(incoming.pathname) || incoming.pathname === '/api/curate/working-material')
    ? IMPORT_ANALYSIS_TIMEOUT_MS
    : method === 'POST' && FILM_UPLOAD_PATH.test(incoming.pathname)
      ? FILM_UPLOAD_TIMEOUT_MS
    : method === 'GET' || method === 'HEAD'
      ? READ_UPSTREAM_TIMEOUT_MS
      : WRITE_UPSTREAM_TIMEOUT_MS;
  try {
    // Passing the original Request as init copies method, headers, and body
    // (including streamed upload bodies) faithfully; only the destination host
    // changes. The fetch init then forces manual redirect handling.
    const forwarded = new Request(target.toString(), request);
    forwarded.headers.delete(VISITOR_ADDRESS_HEADER);
    forwarded.headers.delete(PROXY_KEY_HEADER);
    const visitor = request.headers.get('CF-Connecting-IP');
    if (env.TEAJIA_PROXY_KEY && visitor) {
      forwarded.headers.set(VISITOR_ADDRESS_HEADER, visitor);
      forwarded.headers.set(PROXY_KEY_HEADER, env.TEAJIA_PROXY_KEY);
    }
    return await fetch(forwarded, {
      redirect: 'manual',
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (error) {
    if (isTimeoutError(error)) {
      return Response.json(
        { error: 'The server took too long to respond. Please try again.' },
        { status: 504 },
      );
    }
    return new Response(
      JSON.stringify({ error: 'Upstream API unreachable. Please try again.' }),
      { status: 502, headers: { 'Content-Type': 'application/json' } },
    );
  }
}
