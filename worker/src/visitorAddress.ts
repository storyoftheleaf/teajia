// The site calls the API through its own address (functions/api/[[path]].ts),
// and Cloudflare then reports the proxy's address as CF-Connecting-IP for every
// visitor (checked on the live logs, 2026-12-16: 2a06:98c0:3600::103). Every
// per-visitor limit keyed on it was one bucket for the whole site. The proxy
// now passes the visitor's own address beside a shared secret, and only a
// request carrying that secret may say who the visitor is. Anything else keeps
// Cloudflare's own value, so a caller cannot pick its own address.
export const VISITOR_ADDRESS_HEADER = 'X-Teajia-Visitor-IP';
export const PROXY_KEY_HEADER = 'X-Teajia-Proxy-Key';

const ADDRESS = /^[0-9A-Fa-f:.]{2,45}$/;

function sameSecret(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** The request every route sees: CF-Connecting-IP is the visitor's, whichever door they came in by. */
export function withVisitorAddress(request: Request, proxyKey: string | undefined): Request {
  const given = request.headers.get(PROXY_KEY_HEADER);
  const visitor = request.headers.get(VISITOR_ADDRESS_HEADER);
  if (given === null && visitor === null) return request;
  const headers = new Headers(request.headers);
  headers.delete(PROXY_KEY_HEADER);
  headers.delete(VISITOR_ADDRESS_HEADER);
  if (proxyKey && proxyKey.length >= 32 && given && sameSecret(given, proxyKey) && visitor && ADDRESS.test(visitor)) {
    headers.set('CF-Connecting-IP', visitor);
  }
  return new Request(request, { headers });
}
