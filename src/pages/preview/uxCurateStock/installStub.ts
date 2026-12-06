// The UX preview answers every API call itself (/ux-preview/*). Imported first
// from src/index.tsx, so it is in place before any other module can fetch or
// read the device's storage, and again at the top of the preview page.
// Nothing reaches the live API: a call the preview knows is answered in
// memory, anything else is refused here. No WhatsApp, email, upload or
// payment leaves the page either. This file imports nothing, so it runs
// before every store is made.
//
// The page also keeps its own storage: localStorage and sessionStorage are
// in memory, and IndexedDB opens preview-only databases, so the made-up
// Library never touches the real one kept on this device.

export interface PreviewCall { method: string; url: string; answered: boolean }
/** An answer the preview page registers once its data is loaded. */
export type PreviewAnswer = (method: string, url: URL, body: Record<string, unknown>) => unknown | undefined;

// The invoice grid preview (/preview/invoice-grid) is answered here too.
const PREVIEW_PATH = /^\/(?:ux-preview|preview\/invoice-grid)(?:\/|$)/;
const calls: PreviewCall[] = [];
const answers: PreviewAnswer[] = [];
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

/** The calls a shared part makes on its own that need no data of the page's. */
function plainAnswer(method: string, url: URL, body: Record<string, unknown>): unknown | undefined {
  const path = url.pathname;
  const movement = /^\/api\/products\/([^/]+)\/movements$/.exec(path);
  if (movement && method === 'POST') {
    const before = Number(body.expected_balance) || 0;
    const qty = Number(body.quantity) || 0;
    const type = String(body.movement_type ?? '');
    const after = type === 'recount' ? Number(body.balance) || 0 : type === 'receipt' ? before + qty : before - qty;
    return { after_balance: after, movement_type: type };
  }
  if (method === 'GET' && path === '/api/products/public') return [];
  if (method === 'GET' && /^\/api\/(events|stories|articles)/.test(path)) return [];
  return undefined;
}

function answerFor(method: string, url: URL, init?: RequestInit): Response | null {
  if (url.origin !== window.location.origin && !url.pathname.startsWith('/api/')) return null;
  const body = readBody(init);
  for (const answer of [...answers, plainAnswer]) {
    const reply = answer(method, url, body);
    if (reply !== undefined) return json(reply);
  }
  return null;
}

class MemoryStorage implements Storage {
  private items = new Map<string, string>();
  get length() { return this.items.size; }
  clear() { this.items.clear(); }
  getItem(key: string) { return this.items.has(key) ? this.items.get(key)! : null; }
  key(index: number) { return [...this.items.keys()][index] ?? null; }
  removeItem(key: string) { this.items.delete(key); }
  setItem(key: string, value: string) { this.items.set(key, String(value)); }
}

function keepStorageInPage() {
  for (const name of ['localStorage', 'sessionStorage'] as const) {
    const memory = new MemoryStorage();
    try { Object.defineProperty(window, name, { configurable: true, get: () => memory }); } catch { /* left as it is */ }
  }
  try {
    const open = IDBFactory.prototype.open;
    IDBFactory.prototype.open = function previewOpen(this: IDBFactory, name: string, version?: number) {
      return open.call(this, `ux-preview:${name}`, version);
    };
  } catch { /* no IndexedDB */ }
}

export function installPreviewStub(): readonly PreviewCall[] {
  // The preview is reachable only while developing (App.tsx); on the live site this does nothing.
  if (!import.meta.env.DEV || installed || typeof window === 'undefined' || !PREVIEW_PATH.test(window.location.pathname)) return calls;
  installed = true;
  keepStorageInPage();
  // What the page answered or refused, readable from the browser for the preview's checks.
  (window as unknown as { __uxPreviewCalls?: readonly PreviewCall[] }).__uxPreviewCalls = calls;

  const realFetch = window.fetch.bind(window);
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const raw = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    const url = new URL(raw, window.location.href);
    if (!isBlocked(url)) return realFetch(input, init);
    const method = (init?.method ?? (input instanceof Request ? input.method : 'GET')).toUpperCase();
    const reply = answerFor(method, url, init);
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

  if (typeof window.EventSource === 'function') {
    const RealEventSource = window.EventSource;
    window.EventSource = class PreviewEventSource extends RealEventSource {
      constructor(target: string | URL, init?: EventSourceInit) {
        const url = new URL(String(target), window.location.href);
        if (isBlocked(url)) calls.push({ method: 'EVENTSOURCE', url: url.pathname, answered: false });
        super(isBlocked(url) ? 'data:text/event-stream,' : target, init);
      }
    } as typeof EventSource;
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

/** The preview page's own answers (its teas, cards and suppliers), asked before the plain ones. */
export function registerPreviewAnswer(answer: PreviewAnswer): void {
  if (!answers.includes(answer)) answers.unshift(answer);
}

export function previewCalls(): readonly PreviewCall[] {
  return calls;
}

installPreviewStub();

// True only when the page was opened on /ux-preview, so the storage was
// swapped before any store read it. Arriving from another page of the site,
// the stores already hold the device's real storage: the preview reloads.
const storageKeptAtStart = installed;
export function previewKeepsStorage(): boolean {
  return storageKeptAtStart;
}
