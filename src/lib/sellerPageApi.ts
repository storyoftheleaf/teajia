/** A seller's own private page, read and changed by its link (worker/src/sellers/routes.ts). */
import { API_URL, authedFetch, fetchWithTimeout, handleResponse } from './api';

export interface SellerPageTea {
  id: string;
  given_name: string | null;
  product_name: string;
  type: string;
  year: string | number | null;
  image_url: string | null;
  description: string | null;
  picked: boolean;
  approved: boolean;
  /** "weight": no size of it says what it weighs. "gone": it left their shop. */
  gap: 'weight' | 'gone' | null;
  original_name: string;
  original_words: string;
  /** What Teajia's version leaves out: words about what a tea does to a body. */
  health_words: string[];
  packs: Array<{ label: string; grams: number | null; price_amount: number; price_currency: string; available: number }>;
}

export interface SellerPageData {
  name: string;
  web_address: string | null;
  /** Opens their store as buyers will see it, before it is open. Null until the share is set, and once anyone can. */
  view_link?: string | null;
  stage: 'invited' | 'choosing' | 'agreed' | 'open';
  paused: boolean;
  shop: { address: string; name: string; currency: string; last_read: string | null; trouble: string | null } | null;
  ships_from: string | null;
  ships_to: string[];
  /** Teajia sells their teas to fewer countries than their shop does, for now. */
  ships_limited: boolean;
  /** Photographs still on their way in from their shop. */
  photos_coming: number;
  not_teas: Array<{ id: string; name: string }>;
  teas: SellerPageTea[];
  person: { slug: string; name: string; story: string | null; portrait_url: string | null; voice_clip_url: string | null } | null;
  share: { offered: number | null; agreed: number | null; agreed_at: string | null };
  alerts: { address: string; key_saved: boolean; last_heard: string | null };
  sales: {
    currency: string;
    orders: Array<{ order_number: string; ordered_at: string; month: string; teas: Array<{ name: string; quantity: number }>; tea_total: number; refunded: number; rate_percent: number; share: number }>;
    invoices: Array<{ month: string; owed: number; invoice_number: string; paid: boolean }>;
    not_invoiced: number;
  };
}

export type SellerPageChange = Partial<{
  shop_address: string; pick: string[]; unpick: string[]; whole_grams: Record<string, number>; kinds: Record<string, string>;
  ships_from: string; story: string; agree: number; webhook_secret: string;
}>;

const pageUrl = (token: string) => `${API_URL}/api/public/sellers/${encodeURIComponent(token)}`;

/** Null when the link is not open. */
export async function readSellerPage(token: string): Promise<SellerPageData | null> {
  const answer = await fetchWithTimeout(pageUrl(token), { cache: 'no-store' });
  return answer.status === 404 ? null : handleResponse(answer);
}

/** Bringing a whole shop in reads it page by page, so this one is given longer. */
export async function changeSellerPage(token: string, change: SellerPageChange): Promise<SellerPageData> {
  const answer: SellerPageData | { saved: true } = await handleResponse(await fetchWithTimeout(pageUrl(token), {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(change), timeoutMs: 60_000, reportIncident: false,
  }));
  // Kept, but too much at once to be read back in the same request.
  return 'saved' in answer ? (await readSellerPage(token))! : answer;
}

export async function giveSellerFile(token: string, slot: 'portrait' | 'voice', file: File): Promise<SellerPageData> {
  const body = new FormData();
  body.set('slot', slot);
  body.set('file', file);
  return handleResponse(await fetchWithTimeout(`${pageUrl(token)}/file`, { method: 'POST', body, timeoutMs: 60_000, reportIncident: false }));
}

/** One seller in the owner's list in Manage. */
export interface OwnerSeller {
  seller: string; name: string; stage: SellerPageData['stage']; paused: boolean; shop: string | null;
  share_percent: number | null; share_agreed: number | null; ships_only_to: string[] | null; link: string; last_read: string | null; trouble: string | null;
}
const SELLERS_URL = `${API_URL}/api/admin/sellers`;
export const listOwnerSellers = async (): Promise<OwnerSeller[]> => (await authedFetch(SELLERS_URL)).sellers;
export const inviteOwnerSeller = (invite: { name: string; shop_address: string }): Promise<{ seller: OwnerSeller; trouble: string | null }> =>
  authedFetch(SELLERS_URL, { method: 'POST', body: JSON.stringify(invite), timeoutMs: 60_000 });
export const changeOwnerSeller = (seller: string, change: { ships_only_to: string[] }): Promise<{ seller: OwnerSeller }> =>
  authedFetch(`${SELLERS_URL}/${encodeURIComponent(seller)}`, { method: 'PATCH', body: JSON.stringify(change) });
