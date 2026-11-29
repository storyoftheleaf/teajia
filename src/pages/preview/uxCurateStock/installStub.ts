// The UX preview answers every API call itself (/ux-preview/*). Imported first
// from src/index.tsx, so it is in place before any other module can fetch, and
// again at the top of the preview page. Nothing reaches the live API: a call
// the preview knows is answered in memory, anything else is refused here.
// No WhatsApp, email, upload or payment leaves the page either.

export interface PreviewCall { method: string; url: string; answered: boolean }

const PREVIEW_PATH = /^\/ux-preview(?:\/|$)/;
const calls: PreviewCall[] = [];
let installed = false;

const apiOrigin = (() => {
  try { return import.meta.env.VITE_API_URL ? new URL(import.meta.env.VITE_API_URL).origin : null; } catch { return null; }
})();

function isBlocked(url: URL): boolean {
  if (url.protocol === 'data:' || url.protocol === 'blob:') return false;
  if (url.pathname.startsWith('/api/') || url.pathname === '/api') return true;
  if (apiOrigin && url.origin === apiOrigin) return true;
  if (/teajia-api|api\.teajia\.com|workers\.dev/i.test(url.hostname)) return true;
  // Anything off this site (Google, WhatsApp, payment providers) stays off too.
  return url.origin !== window.location.origin;
}

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { 'content-type': 'application/json' },
});

function readBody(init?: RequestInit): Record<string, unknown> {
  try { return typeof init?.body === 'string' ? JSON.parse(init.body) as Record<string, unknown> : {}; } catch { return {}; }
}

/** The few calls a shared part makes on its own; the preview keeps its data in previewStore. */
function answer(method: string, url: URL, init?: RequestInit): Response | null {
  const path = url.pathname;
  const movement = /^\/api\/products\/([^/]+)\/movements$/.exec(path);
  if (movement && method === 'POST') {
    const body = readBody(init);
    const before = Number(body.expected_balance) || 0;
    const qty = Number(body.quantity) || 0;
    const type = String(body.movement_type ?? '');
    const after = type === 'recount' ? Number(body.balance) || 0 : type === 'receipt' ? before + qty : before - qty;
    return json({ after_balance: after, movement_type: type });
  }
  if (method === 'GET' && /^\/api\/(public\/)?(exchange-rates|rates|platform\/exchange-rates)/.test(path)) return json([]);
  if (method === 'GET' && path === '/api/products/public') return json([]);
  if (method === 'GET' && /^\/api\/(events|stories|articles)/.test(path)) return json([]);
  return null;
}

export function installPreviewStub(): readonly PreviewCall[] {
  if (installed || typeof window === 'undefined' || !PREVIEW_PATH.test(window.location.pathname)) return calls;
  installed = true;
  // What the page answered or refused, readable from the browser for the preview's checks.
  (window as unknown as { __uxPreviewCalls?: readonly PreviewCall[] }).__uxPreviewCalls = calls;

  const realFetch = window.fetch.bind(window);
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const raw = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    const url = new URL(raw, window.location.href);
    if (!isBlocked(url)) return realFetch(input, init);
    const method = (init?.method ?? (input instanceof Request ? input.method : 'GET')).toUpperCase();
    const reply = url.origin === window.location.origin || url.pathname.startsWith('/api/') ? answer(method, url, init) : null;
    calls.push({ method, url: url.pathname + url.search, answered: !!reply });
    return reply ?? json({ error: 'This preview uses made-up data and does not reach the shop.' }, 404);
  };

  const open = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function patchedOpen(this: XMLHttpRequest, method: string, target: string | URL, ...rest: unknown[]) {
    const url = new URL(String(target), window.location.href);
    if (isBlocked(url)) {
      calls.push({ method: method.toUpperCase(), url: url.pathname + url.search, answered: false });
      return (open as (...args: unknown[]) => void).call(this, method, 'data:application/json,%7B%22error%22%3A%22preview%22%7D', ...rest);
    }
    return (open as (...args: unknown[]) => void).call(this, method, target, ...rest);
  } as typeof XMLHttpRequest.prototype.open;

  if (navigator.sendBeacon) {
    const beacon = navigator.sendBeacon.bind(navigator);
    navigator.sendBeacon = (target: string | URL, data?: BodyInit | null) => {
      const url = new URL(String(target), window.location.href);
      if (isBlocked(url)) { calls.push({ method: 'BEACON', url: url.pathname, answered: false }); return true; }
      return beacon(target, data);
    };
  }

  // WhatsApp, mail and any other site open nothing from here.
  const windowOpen = window.open.bind(window);
  window.open = (target?: string | URL, ...rest: unknown[]) => {
    if (target != null) {
      const url = new URL(String(target), window.location.href);
      if (url.origin !== window.location.origin) { calls.push({ method: 'OPEN', url: url.href, answered: false }); return null; }
    }
    return (windowOpen as (...args: unknown[]) => Window | null)(target, ...rest);
  };
  return calls;
}

export function previewCalls(): readonly PreviewCall[] {
  return calls;
}

installPreviewStub();
