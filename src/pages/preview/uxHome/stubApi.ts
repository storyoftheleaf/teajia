// Every API request made after the home UX preview opens is answered here,
// so the preview never reads or writes the live shop. Writes are refused.
// The stub stays on for the rest of the page load, so a door tapped inside
// the preview opens its real page on the same fake, empty shop.
import { PREVIEW_TEAS } from './fixtures';

let installed = false;
const refused: string[] = [];

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
}

function answer(method: string, path: string): Response {
  const bare = path.split('?')[0];
  if (method !== 'GET') {
    refused.push(`${method} ${bare}`);
    return json({ error: 'Nothing is saved or sent from the preview' }, 403);
  }
  if (bare === '/api/products/public') return json(PREVIEW_TEAS);
  if (bare === '/api/tea-table') return json({ held: [], items: [], next: null });
  if (/^\/api\/tea-houses/.test(bare)) return json({ houses: [], spaces: [] });
  if (/^\/api\/s\/[^/]+\/tasting-excerpts$/.test(bare)) return json([]);
  if (/\/events/.test(bare)) return json([]);
  if (/^\/api\/(stories|articles|public)/.test(bare)) return json([]);
  return json({ error: 'Not in the preview' }, 404);
}

function isApi(url: URL): boolean {
  return url.pathname.startsWith('/api/');
}

export function installHomePreviewStub(): void {
  if (installed || typeof window === 'undefined') return;
  installed = true;
  const passThrough = window.fetch.bind(window);
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const raw = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    const url = new URL(raw, window.location.href);
    if (!isApi(url)) return passThrough(input, init);
    const method = (init?.method ?? (input instanceof Request ? input.method : 'GET')).toUpperCase();
    return answer(method, url.pathname + url.search);
  };
}

export function refusedWrites(): readonly string[] {
  return refused;
}
