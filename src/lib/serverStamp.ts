/**
 * The worker stamps rows in UTC, and the database writes some of them without
 * saying so ("2026-12-16 06:18:46"). Read bare, a browser takes that for local
 * time and the day slips: an order placed in the evening shows as placed the
 * day after it was paid. This reads every stamp as the UTC moment it is.
 */
export function serverStampDate(stamp: string | null | undefined): Date | null {
  if (!stamp) return null;
  const text = stamp.trim();
  const zoned = /[zZ]$|[+-]\d\d:?\d\d$/.test(text);
  const bare = /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}/.test(text);
  const date = new Date(!zoned && bare ? `${text.replace(' ', 'T')}Z` : text);
  return Number.isNaN(date.getTime()) ? null : date;
}
