import type { WaitingSummaryRow } from '../../shared/needsYou/kinds';
import type { BaliOrder } from './baliOrder';

/**
 * One thing waiting on the tea master, from `GET /api/attention`.
 *
 * Four kinds in one list ordered by how long each has waited, so the surface
 * answers "who has waited longest" rather than "what exists". `href` is always
 * an app path, navigated with the router, never an absolute URL.
 */
export interface AttentionItem {
  kind: 'request' | 'unpriced' | 'claim' | 'unsent' | 'refund';
  id: string;
  /** Request only: a note about a tea space or a business, with nothing to price. It is answered, never made an order. */
  note?: boolean;
  /** Plain and human, and it names the person or the order. */
  label: string;
  /** How long it has waited. Lowercase, written to follow a comma. */
  meta: string | null;
  /** The sort key, ISO. A request waits from when it arrived, a claim from when
   *  it was reported, an unsent order from when it was fully paid. */
  waiting_since: string;
  href: string;
  /** What a person says back: the request reference or the order number. */
  reference?: string | null;
  /** Who it is about, as a plain name. */
  person?: string;
  /** The order it is about; for a claim `id` is the payment, so this is the order. */
  invoice_id?: string | null;
  invoice_number?: string | null;
  /** Local orders are settled and handed off on the order in Sales. */
  bali?: BaliOrder;
  /** Claim: the sum reported. Unsent: the sum received. Refund: still to refund. Request: the cart total. */
  amount_usd?: number | null;
  /** Refund only: what has gone back already. */
  refunded_usd?: number;
  /** Claim only: how they say they paid. */
  method?: string | null;
  /** The number to write back to on WhatsApp, as stored. */
  whatsapp?: string | null;
  /** The email to write back to, when they left one with a website order. */
  email?: string | null;
  /** The teas asked for or on the order, by name. */
  teas?: string[];
  /** Unpriced only: a line has no price (else it is a converted request still a draft). */
  no_price?: boolean;
  /** Unpriced only: shipping is quoted before payment, so the order is accepted beside its quote, on the order itself. */
  needs_quote?: boolean;
  /** Unsent only: the order's stock has been taken, so it can be marked sent. */
  stock_taken?: boolean;
  /** Request only: what they wrote with it. */
  message?: string | null;
}

export interface AttentionResponse {
  items: AttentionItem[];
  counts: { requests: number; unpriced: number; claims: number; unsent: number; refunds?: number };
  /** Curate's Waiting, one line a group, for a Curate manager; else null. */
  teas?: WaitingSummaryRow[] | null;
  teas_failed?: true;
}
