export type ReadAsset = { paths: string[]; code: string };

// Both compiled modules and curated files use the Worker's current decision.
// A lookup without a request is public-only, even for an editor's HTML visit.
export async function readPathAccessStatus(
  path: string,
  configuredOrigin: string | undefined,
  request: Request | null,
  fetcher: typeof fetch = fetch,
): Promise<204 | 404 | 503> {
  let origin: URL;
  try {
    origin = new URL(configuredOrigin || '');
    if (origin.protocol !== 'https:') return 503;
  } catch { return 503; }

  const headers = new Headers();
  for (const key of ['Cookie', 'Authorization']) {
    const value = request?.headers.get(key);
    if (value) headers.set(key, value);
  }
  const url = new URL('/api/read/access', origin);
  url.searchParams.set('path', path);
  try {
    const decision = await fetcher(url.toString(), {
      headers, redirect: 'manual', cache: 'no-store', signal: AbortSignal.timeout(4000),
    });
    return decision.status === 204 ? 204 : decision.status >= 500 ? 503 : 404;
  } catch { return 503; }
}

export function readAssetHeaders(headers?: Headers): Headers {
  const result = new Headers(headers);
  result.set('Cache-Control', 'private, no-store');
  result.append('Vary', 'Cookie, Authorization');
  result.set('X-Content-Type-Options', 'nosniff');
  result.set('X-Robots-Tag', 'noindex, noarchive');
  return result;
}

// These modules are embedded in the Pages Function, never in its static asset store.
export async function serveReadAsset(
  request: Request,
  configuredOrigin: string | undefined,
  asset: ReadAsset | undefined,
  fetcher: typeof fetch = fetch,
): Promise<Response> {
  const headers = readAssetHeaders();
  const refuse = (status: number) => new Response(null, { status, headers });
  if (!asset || !asset.paths.length || !['GET', 'HEAD'].includes(request.method)) return refuse(404);
  for (const path of asset.paths) {
    const decision = await readPathAccessStatus(path, configuredOrigin, request, fetcher);
    if (decision !== 204) return refuse(decision);
  }
  headers.set('Content-Type', 'text/javascript; charset=utf-8');
  return new Response(request.method === 'HEAD' ? null : asset.code, { headers });
}
