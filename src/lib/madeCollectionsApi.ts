import { API_URL, authedFetch } from './api';

/** Make a collection from shop teas and get its link to send (anyone signed in). */
export function makeCollection(payload: { title: string; note?: string; product_ids: string[] }): Promise<{ id: string; slug: string; item_count: number; left_out: number }> {
  return authedFetch(`${API_URL}/api/me/collections/make`, { method: 'POST', body: JSON.stringify(payload) });
}

/** Put one shop tea in a collection you made. Adding one already there changes nothing. */
export function addToMadeCollection(collectionId: string, productId: string): Promise<{ ok: true; added: boolean; item_count: number }> {
  return authedFetch(`${API_URL}/api/me/collections/${encodeURIComponent(collectionId)}/items`, { method: 'POST', body: JSON.stringify({ product_id: productId }) });
}

/** Take a tea out of a collection you made. */
export function removeFromMadeCollection(collectionId: string, productId: string): Promise<{ ok: true }> {
  return authedFetch(`${API_URL}/api/me/collections/${encodeURIComponent(collectionId)}/items/${encodeURIComponent(productId)}`, { method: 'DELETE' });
}
