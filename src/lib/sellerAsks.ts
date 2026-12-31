// What is asked of the server about a seller's teas (src/lib/sellerShop.ts), kept
// apart so the shop's first load does not carry it.

import type { InventoryItem, SellerCartLine } from '../types';
import { publicProductToInventoryItem, normalizeProduct } from './adapters';
import { API_URL, authedFetch, fetchWithTimeout, handleResponse, hasToken } from './api';

/** The same tea from someone else here. */
export async function fetchAlsoFrom(productId: string): Promise<InventoryItem[]> {
  const rows: unknown[] = await handleResponse(await fetchWithTimeout(`${API_URL}/api/products/${encodeURIComponent(productId)}/also-from`, { reportIncident: false }));
  return rows.map(row => publicProductToInventoryItem(normalizeProduct(row)));
}

export interface SellerQuote {
  amount: number;
  currency: string;
  /** The least the shop says it charges to send this there. Null when it only says at checkout. */
  shipping_from: { amount: number; currency: string } | null;
  price_changed: boolean;
}

/** Ask the seller's shop what these cost today, or (`go`) for its checkout with them in it. */
export async function askSellerShop(slug: string, lines: readonly SellerCartLine[], country: string | null, go?: { keepInChest: boolean }): Promise<{ quote: SellerQuote; checkout_url?: string }> {
  const url = `${API_URL}/api/sellers/${encodeURIComponent(slug)}/checkout`;
  const init = {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, reportIncident: false,
    body: JSON.stringify({
      lines: lines.map(line => ({ pack_id: line.packId, quantity: line.quantity })), ...(country ? { country } : {}),
      ...(go ? { keep_in_chest: go.keepInChest } : { quote_only: true }),
    }),
  };
  // Signed in, the order can land in their Tea Chest. Signed out, nothing says who asked.
  return hasToken() ? authedFetch(url, init) : handleResponse(await fetchWithTimeout(url, init));
}
