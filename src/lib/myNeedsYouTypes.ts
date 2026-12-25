// What waits on a person that nothing else tells them about, read by Your
// Table's Needs you (worker/src/myNeedsYou.ts).
import type { RecordQuestion } from './recordQuestionTypes';

export interface MyNeedsYou {
  /** How many things wait on the person, every kind together: it lights the dot on the person icon. */
  waiting: number;
  /** A seat offered from a waiting list, theirs to claim until `until`. */
  seat_offers: Array<{ id: string; title: string; slug: string; event_date: string; timezone: string | null; photo: string | null; until: string }>;
  /** A table they hold a seat at whose day or hour changed, until they look; `id` is their seat, `event_date` the new time. */
  table_moves: Array<{ id: string; title: string; slug: string; event_date: string; timezone: string | null }>;
  /** Photographs guests offered to a table they host, waiting for include or pass. */
  guest_photos: Array<{ table_id: string; title: string; event_date: string; timezone: string | null; count: number }>;
  /** Teas guests asked for at a table they host, unanswered. */
  tea_asks: Array<{ table_id: string; title: string; event_date: string; timezone: string | null; count: number }>;
  /** Guests' photographs the person was tagged in, not yet looked at; `by` is the photograph's credit. */
  tagged: Array<{ id: string; by: string; title: string; slug: string; event_date: string; timezone: string | null }>;
  /** Tables they hosted that have ended with nobody saved as come yet; `count` is the confirmed guests. */
  who_came: Array<{ table_id: string; title: string; event_date: string; timezone: string | null; count: number }>;
  /** Members asking a shop the person owns to bring a tea back, still open; one row per tea. */
  restock: Array<{ product_id: string; name: string; count: number; since: string }>;
  /** Article offers hosts sent to a shop the person owns, waiting to be read. */
  article_offers: Array<{ id: string; title: string; by: string | null; since: string }>;
  /** Someone asking to connect with the person, still unanswered. */
  connect_asks: Array<{ id: string; name: string; since: string }>;
  /** What a buyer wrote about teas on an invoice of a shop the person owns, until they look; one row per invoice. */
  buyer_words: Array<{ invoice_id: string; invoice_number: string | null; name: string | null; count: number; since: string }>;
  /** Small questions about the records of a shop the person owns; they are not counted in `waiting`. */
  questions: RecordQuestion[];
}

export const MY_NEEDS_YOU_KEY = ['me', 'needs-you'] as const;
