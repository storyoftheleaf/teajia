import { isTeajiaWork, useTeaSpaces } from '../../lib/teaHousesApi';

// Its own file so the home page can read the spaces without the room bands'
// drawing and photo code in the first download (2026-12-15).
/** What the shown spaces split into: rooms to sit in, and Teajia's work at houses of their own. */
export function useTeaSpaceRooms(wanted = true) {
  const spaces = useTeaSpaces(wanted);
  const shown = spaces.data?.spaces ?? [];
  return {
    /** Rooms where tables happen. Teajia's own work is not a place to ask for a seat. */
    rooms: shown.filter(space => !isTeajiaWork(space)),
    /** Teajia's work at houses of their own (Intaaya first). */
    work: shown.filter(isTeajiaWork),
    settled: spaces.isFetched,
    /** The first read is on its way; false once a try has failed, or when it is off or not wanted. */
    loading: spaces.isLoading && !spaces.isFetched && spaces.failureCount === 0,
  };
}
