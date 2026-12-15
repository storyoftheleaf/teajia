// What waits on a person that nothing else tells them about, read by Your
// Table's Needs you (worker/src/myNeedsYou.ts).
export interface MyNeedsYou {
  /** How many things wait on the person, every kind together: it lights the dot on the person icon. */
  waiting: number;
  /** A seat offered from a waiting list, theirs to claim until `until`. */
  seat_offers: Array<{ id: string; title: string; slug: string; event_date: string; timezone: string | null; photo: string | null; until: string }>;
  /** Photographs guests offered to a table they host, waiting for include or pass. */
  guest_photos: Array<{ table_id: string; title: string; event_date: string; timezone: string | null; count: number }>;
  /** Teas guests asked for at a table they host, unanswered. */
  tea_asks: Array<{ table_id: string; title: string; event_date: string; timezone: string | null; count: number }>;
  /** Guests' photographs the person was tagged in, not yet looked at; `by` is the photograph's credit. */
  tagged: Array<{ id: string; by: string; title: string; slug: string; event_date: string; timezone: string | null }>;
  /** Tables they hosted that have ended with nobody saved as come yet; `count` is the confirmed guests. */
  who_came: Array<{ table_id: string; title: string; event_date: string; timezone: string | null; count: number }>;
}

export const MY_NEEDS_YOU_KEY = ['me', 'needs-you'] as const;
