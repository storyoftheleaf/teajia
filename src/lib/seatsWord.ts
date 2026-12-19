/** "3 of 8 seats taken": the one wording for a table's seats, on the host's table and in the admin RSVP lists. */
export const seatsTakenWord = (taken: number, seats: number): string =>
  `${taken} of ${seats} ${seats === 1 ? 'seat' : 'seats'} taken`;
