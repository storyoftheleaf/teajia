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
}

export const MY_SEATS_KEY = ['my-seats'] as const;
