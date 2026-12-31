/** A seller's own private page, read and changed by its link (worker/src/sellers/routes.ts). */
import { API_URL, fetchWithTimeout, handleResponse } from './api';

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
export const changeSellerPage = async (token: string, change: SellerPageChange): Promise<SellerPageData> =>
  handleResponse(await fetchWithTimeout(pageUrl(token), {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(change), timeoutMs: 60_000, reportIncident: false,
  }));

export async function giveSellerFile(token: string, slot: 'portrait' | 'voice', file: File): Promise<SellerPageData> {
  const body = new FormData();
  body.set('slot', slot);
  body.set('file', file);
  return handleResponse(await fetchWithTimeout(`${pageUrl(token)}/file`, { method: 'POST', body, timeoutMs: 60_000, reportIncident: false }));
}
