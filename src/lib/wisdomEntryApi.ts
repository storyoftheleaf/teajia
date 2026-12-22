import { API_URL, authedFetch } from './api';

// A tea's About this tea (its Tea Wisdom entry) before it goes on the shop
// (worker/src/wisdomEntryRequests.ts; Adrian, 2026-12-16).

const put = (url: string, body: Record<string, unknown>) => authedFetch(url, { method: 'PUT', body: JSON.stringify(body), retryTimeouts: true });

export const wisdomEntryApi = {
  /** "List it anyway": Adrian's own way past the wait. */
  listWithoutEntry: (id: string, gate: 'isPublic' | 'shownInShop' | 'status') => gate === 'isPublic'
    ? put(`${API_URL}/api/products/${encodeURIComponent(id)}/publication`, { is_public: true, without_entry: true })
    : gate === 'status'
    ? put(`${API_URL}/api/products/${encodeURIComponent(id)}/publication`, { status: 'Active', without_entry: true })
    : put(`${API_URL}/api/products/${encodeURIComponent(id)}/shown`, { shown_in_shop: true, without_entry: true }),
  /** "Write it now": ask for the tea's About this tea, and for the tea to go on the shop once it is ready. */
  request: (id: string) => authedFetch(`${API_URL}/api/products/${encodeURIComponent(id)}/wisdom-entry-request`, {
    method: 'POST', body: JSON.stringify({ list_when_ready: true }),
  }),
  /** "Rewrite": onto the same writing list; the tea's place on the shop does not change. */
  rewrite: (id: string) => authedFetch(`${API_URL}/api/products/${encodeURIComponent(id)}/wisdom-entry-request`, {
    method: 'POST', body: JSON.stringify({ rewrite: true }),
  }),
  takeOff: (id: string) => authedFetch(`${API_URL}/api/products/${encodeURIComponent(id)}/wisdom-entry-request`, { method: 'DELETE' }),
  open: (): Promise<{ to_write: Array<{ product_id: string }>; ready_to_list: Array<{ product_id: string }> }> =>
    authedFetch(`${API_URL}/api/wisdom-entry-requests`),
};
