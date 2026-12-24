// What GET /api/me/seats answers (worker/src/mySeats.ts): the person's own
// seats, the public face of each sit only.
export interface MySeat {
  id: string;
  status: 'confirmed' | 'requested' | 'waitlist';
  attended: boolean;
  title: string;
  slug: string;
  event_date: string;
  timezone: string | null;
  area: string | null;
  photo: string | null;
  host: string | null;
  /** The person's own seat link at a finished sit they came to: it opens the after page. Absent otherwise. */
  after?: string;
  /** The code of the table's thank-you link, for a table kept from that link rather than by a seat. */
  thanks?: string;
}

export const MY_SEATS_KEY = ['my-seats'] as const;

/**
 * Where a past table opens: the after page (its teas, words and photographs)
 * for a guest who sat there, by their own seat link; the invitation otherwise.
 */
export function pastSeatPath(seat: Pick<MySeat, 'slug' | 'after' | 'thanks'>): string {
  if (seat.thanks) return `/thanks/${encodeURIComponent(seat.thanks)}`;
  return seat.after ? `/m/${encodeURIComponent(seat.after)}` : `/event/${encodeURIComponent(seat.slug)}`;
}
