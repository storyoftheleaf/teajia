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

function readDay(value: string | number | Date | null | undefined): Date | null {
  if (typeof value === 'string') {
    // A day with no hour is that same day everywhere, so it is read as local noon.
    return serverStampDate(value) && (/^\d{4}-\d{2}-\d{2}$/.test(value.trim()) ? new Date(`${value.trim()}T12:00:00`) : serverStampDate(value));
  }
  const date = value == null ? null : new Date(value);
  return date && !Number.isNaN(date.getTime()) ? date : null;
}

/** How the site writes a day: "Dec 23, 2026". Empty when there is none. */
export function stampDay(value: string | number | Date | null | undefined): string {
  return readDay(value)?.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) ?? '';
}

/** How the site writes a day with its hour: "Dec 23, 2026, 10:16 AM". */
export function stampMoment(value: string | number | Date | null | undefined): string {
  return readDay(value)?.toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }) ?? '';
}
