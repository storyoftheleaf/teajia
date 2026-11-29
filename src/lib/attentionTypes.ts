import type { WaitingSummaryRow } from '../../shared/needsYou/kinds';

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
}

export interface AttentionResponse {
  items: AttentionItem[];
  counts: { requests: number; unpriced: number; claims: number; unsent: number; refunds?: number };
  /** Curate's Waiting, one line a group, for a Curate manager; else null. */
  teas?: WaitingSummaryRow[] | null;
  teas_failed?: true;
}
