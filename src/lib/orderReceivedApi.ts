import { API_URL, authedFetch } from './api';

/** "It arrived" on a sent order: the buyer's own word that it reached them. Same answer on a repeat. */
export function markOrderReceived(id: string): Promise<{ received_at: string }> {
  return authedFetch(`${API_URL}/api/me/orders/${encodeURIComponent(id)}/received`, { method: 'POST' });
}
