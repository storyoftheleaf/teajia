// UX preview only: while /ux-preview/invoices is open, every request to the
// API is answered here from fake data, writes are kept in memory, and anything
// not stubbed is refused. Nothing reaches the live shop, and nothing is sent.
import { PREVIEW_CUSTOMERS, previewEligibleProducts, previewPayAccess, previewPaymentMethods, previewSendRecord, previewSends, PREVIEW_SELLER, PREVIEW_TOKEN } from './fixtures';
import type { SendSummary } from '../../../admin/types';

export const PREVIEW_PATH = /^\/ux-preview\/invoices(?:\/|$)/;

export interface StubbedCall { method: string; path: string; answered: boolean }
const calls: StubbedCall[] = [];
let installed = false;

const state = {
  sends: previewSends() as SendSummary[],
  claims: { 'inv-1': [{ id: 'claim-1', invoice_id: 'inv-1', amount_usd: 64, status: 'claimed', claimed_by: 'customer', claimed_at: new Date().toISOString(), method_label: 'Wise', created_at: new Date().toISOString() }] } as Record<string, Array<Record<string, unknown>>>,
  nextNumber: 42,
  payClaimed: false,
};

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

function markPaid(id: string) {
  state.sends = state.sends.map(send => send.id === id ? { ...send, payment_status: 'paid', payment_reported: false } : send);
  state.claims[id] = (state.claims[id] ?? []).map(row => ({ ...row, status: 'confirmed' }));
}

function answer(method: string, path: string, body: string | null): Response | null {
  const [p] = path.split('?');
  let m: RegExpMatchArray | null;
  if (method === 'GET' && p === '/api/admin/sends') {
    const q = new URLSearchParams(path.split('?')[1] ?? '');
    const kind = q.get('kind');
    return json({ sends: state.sends.filter(send => !kind || send.kind === kind) });
  }
  if (method === 'GET' && (m = p.match(/^\/api\/admin\/sends\/(invoice|collection)\/([^/]+)$/))) return json(previewSendRecord(m[1] as 'invoice', decodeURIComponent(m[2])));
  if (method === 'POST' && (m = p.match(/^\/api\/invoices\/([^/]+)\/pay-link$/))) {
    const id = decodeURIComponent(m[1]);
    const send = state.sends.find(row => row.id === id);
    const customer = PREVIEW_CUSTOMERS.find(row => row.name === send?.to) ?? (id.startsWith('new-') ? PREVIEW_CUSTOMERS[0] : null);
    return json({
      url: `https://teajia.com/i/preview${id.replace(/[^a-z0-9]/gi, '')}`,
      invoice_number: send?.title ?? `TJB-000${state.nextNumber - 1}`,
      customer_name: send?.to ?? customer?.name ?? null,
      customer_whatsapp: customer?.whatsapp ?? null,
      recipient_name: PREVIEW_SELLER.name,
      outstanding_usd: send?.total_usd ?? 64,
      display_currency: 'USD',
    });
  }
  if (method === 'GET' && (m = p.match(/^\/api\/invoices\/([^/]+)\/payments$/))) return json(state.claims[decodeURIComponent(m[1])] ?? []);
  if (method === 'POST' && (m = p.match(/^\/api\/invoices\/([^/]+)\/payments$/))) { markPaid(decodeURIComponent(m[1])); return json({ success: true, payment_id: 'pay-new', payment_status: 'paid' }); }
  if (method === 'POST' && (m = p.match(/^\/api\/invoice-payments\/([^/]+)\/confirm$/))) {
    const claimId = decodeURIComponent(m[1]);
    const invoiceId = Object.keys(state.claims).find(key => state.claims[key].some(row => row.id === claimId));
    if (invoiceId) markPaid(invoiceId);
    return json({ success: true, changed: true, payment_status: 'paid' });
  }
  if (method === 'POST' && p === '/api/invoices') {
    const number = `TJB-000${state.nextNumber++}`;
    let to = 'Sam Ortega';
    try { to = JSON.parse(body ?? '{}')?.invoice?.customer_name || to; } catch { /* keep default */ }
    const id = `new-${state.nextNumber}`;
    state.sends = [{ ...previewSends()[0], id, title: number, to, sent_at: new Date().toISOString(), opened_times: 0, teas_opened: 0, payment_reported: false, status: 'Draft' }, ...state.sends];
    return json({ id, invoice_number: number }, 201);
  }
  if (method === 'GET' && p.startsWith('/api/invoices/create-requests/')) return json({ error: 'not found' }, 404);
  if (method === 'GET' && p === '/api/invoices') return json([]);
  if (method === 'GET' && p === '/api/customers') return json(PREVIEW_CUSTOMERS);
  if (method === 'GET' && p === '/api/sales/eligible-products') return json(previewEligibleProducts());
  if (method === 'GET' && p === '/api/rates') return json([{ currency: 'USD', rate_to_usd: 1, last_updated: new Date().toISOString() }]);
  if (method === 'GET' && p === `/api/public/people/${PREVIEW_SELLER.slug}/pay-access`) return json(previewPayAccess());
  if (method === 'GET' && p === `/api/public/people/${PREVIEW_SELLER.slug}/payment-methods`) return json(previewPaymentMethods());
  if (method === 'POST' && p === `/api/public/people/${PREVIEW_SELLER.slug}/pay-claim`) {
    if (new URLSearchParams(path.split('?')[1] ?? '').get('t') !== PREVIEW_TOKEN) return json({ error: 'not your link' }, 403);
    state.payClaimed = true;
    state.sends = state.sends.map(send => send.id === 'inv-1' ? { ...send, payment_reported: true } : send);
    return json({ success: true });
  }
  if (method === 'POST' && p === '/api/public/link-tea-opened') return json({ success: true });
  return null;
}

function isApiRequest(url: URL): boolean {
  return url.pathname.startsWith('/api/') || /(^|\.)api\.teajia\.com$/.test(url.hostname) || /workers\.dev$/.test(url.hostname);
}

/** Installs the stub once per page load, before the app makes its first call. */
export function installInvoicesPreviewStub(): void {
  if (installed || typeof window === 'undefined' || !PREVIEW_PATH.test(window.location.pathname)) return;
  installed = true;
  const passThrough = window.fetch.bind(window);
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const raw = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    const url = new URL(raw, window.location.href);
    if (!isApiRequest(url)) return passThrough(input, init);
    const method = (init?.method ?? (input instanceof Request ? input.method : 'GET')).toUpperCase();
    const path = url.pathname + url.search;
    const body = typeof init?.body === 'string' ? init.body : null;
    const res = answer(method, path, body);
    calls.push({ method, path, answered: Boolean(res) });
    // A small pause, so loading states show as they would.
    await new Promise(resolve => setTimeout(resolve, 250));
    return res ?? json({ error: 'Not part of the preview' }, 404);
  };
  // Beacons and images to the API would bypass fetch: refuse them too.
  const beacon = navigator.sendBeacon?.bind(navigator);
  if (beacon) navigator.sendBeacon = (target: string | URL, data?: BodyInit | null) => (isApiRequest(new URL(String(target), window.location.href)) ? true : beacon(target, data));
  (window as unknown as { __uxPreviewCalls: StubbedCall[] }).__uxPreviewCalls = calls;
}
