/** "Nov 26, 2026" from the worker's UTC stamp or a plain day; nothing when there is none. `short` leaves the year out. */
export function invoiceDay(stamp: string | null | undefined, short = false): string | null {
  if (!stamp) return null;
  // A plain day is that day everywhere; a stamp with no zone is UTC.
  const day = new Date(/^\d{4}-\d\d-\d\d$/.test(stamp) ? `${stamp}T00:00:00`
    : /[zZ]|[+-]\d\d:?\d\d$/.test(stamp) ? stamp : `${stamp.replace(' ', 'T')}Z`);
  return Number.isNaN(day.getTime()) ? null
    : day.toLocaleDateString(undefined, { month: 'short', day: 'numeric', ...(short ? {} : { year: 'numeric' }) });
}
