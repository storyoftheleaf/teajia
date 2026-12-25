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
  let input = value;
  if (typeof value === 'string') {
    // A day with no hour is that same day everywhere, so it is read as local noon.
    // "2026-12-23T19:00" is what a date field saves (a session's start): the clock
    // on the wall, not UTC. Every other stamp is read by serverStampDate.
    const text = value.trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(text)) input = `${text}T12:00:00`;
    else if (!/^\d{4}-\d{2}-\d{2}T[\d:.]+$/.test(text)) input = serverStampDate(text);
  }
  const date = input == null ? null : new Date(input);
  return date && !Number.isNaN(date.getTime()) ? date : null;
}

/** How the site writes a day: "Dec 23, 2026", or "Dec 23" with `year: false`. Empty when there is none. */
export function stampDay(value: string | number | Date | null | undefined, { year = true }: { year?: boolean } = {}): string {
  return readDay(value)?.toLocaleDateString('en-US', { month: 'short', day: 'numeric', ...(year ? { year: 'numeric' as const } : {}) }) ?? '';
}

/** How the site writes a day with its hour: "Dec 23, 2026, 10:16 AM". */
export function stampMoment(value: string | number | Date | null | undefined): string {
  return readDay(value)?.toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }) ?? '';
}

/** A day in this year's lists, in the reader's own language: "December 23". Empty when there is none. */
export function stampDayMonth(value: string | number | Date | null | undefined): string {
  return readDay(value)?.toLocaleDateString(undefined, { day: 'numeric', month: 'long' }) ?? '';
}
