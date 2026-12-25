// How Your Table says a day or a deadline: on the table's own clock, short enough for a row.
import { dayWords as tableDayWords, tableClock } from '../../../lib/tableWords';
import { dayWords } from './ledgerParts';

/** "Sunday" within the week, else "6 December". */
export function whenWord(iso: string, timeZone?: string | null): string {
  const date = new Date(iso.length === 10 ? `${iso}T12:00:00Z` : iso);
  const days = (date.getTime() - Date.now()) / 86_400_000;
  try {
    if (days < 0.5) return 'today';
    return new Intl.DateTimeFormat('en-GB', days < 6.5 ? { weekday: 'long', timeZone: timeZone || undefined } : { day: 'numeric', month: 'long', timeZone: timeZone || undefined }).format(date);
  } catch {
    return dayWords(iso);
  }
}

/**
 * A moved table's new day and hour on the table's own clock, short enough for the row's second line on a
 * phone: "Moved: Sat, 4:00 pm". The tile beside it carries the date, and the invitation the whole sentence.
 */
export function movedWhen(iso: string, timeZone?: string | null): string {
  const clock = tableClock(iso, timeZone || 'UTC');
  const [hour, minute] = clock.time.split(':').map(Number);
  const weekday = tableDayWords(clock.date).slice(0, 3);
  return `Moved: ${weekday}, ${((hour + 11) % 12) + 1}:${String(minute).padStart(2, '0')} ${hour < 12 ? 'am' : 'pm'}`;
}

/** A deadline as a guest reads it: "6 pm today", else "6 pm Sat 19 Dec". */
export function heldUntil(iso: string, timeZone?: string | null): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'soon';
  try {
    const zone = timeZone || undefined;
    const time = new Intl.DateTimeFormat('en-GB', { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: zone }).format(date).replace(':00', '');
    const sameDay = new Intl.DateTimeFormat('en-CA', { timeZone: zone }).format(date) === new Intl.DateTimeFormat('en-CA', { timeZone: zone }).format(new Date());
    return sameDay ? `${time} today` : `${time} ${dayWords(iso, timeZone)}`;
  } catch {
    return date.toUTCString();
  }
}
