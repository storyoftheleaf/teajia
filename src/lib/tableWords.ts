// The words a table is written in on its card (Host a table, 2026-12-04):
// the coming days with their moon, the hour as a time of day, the seats as a
// word. Pure, so the card, its tests and any later page say it the same way.
import { sessionInstant } from '../../shared/sessionEnd';

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const NUMBERS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve'];
/** A count as it is written on a table's card: "Four", and figures past twelve. */
export const numberWord = (n: number): string => NUMBERS[n] ?? String(n);

/** A local calendar day as YYYY-MM-DD (never through toISOString, which is UTC). */
export function dayValue(day: Date): string {
  return `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`;
}

/** YYYY-MM-DD read as noon that day, on this device's clock. */
export function readDay(value: string): Date {
  const [y, m, d] = value.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 12);
}

/** "December 2026" */
export const monthWords = (year: number, month: number): string => `${MONTHS[month]} ${year}`;

/**
 * One month as calendar weeks, Monday first: each cell a day at noon, or null
 * before the first and after the last.
 */
export function monthWeeks(year: number, month: number): (Date | null)[][] {
  const first = new Date(year, month, 1, 12);
  const lead = (first.getDay() + 6) % 7;
  const length = new Date(year, month + 1, 0).getDate();
  const cells: (Date | null)[] = [
    ...Array.from({ length: lead }, () => null),
    ...Array.from({ length }, (_, i) => new Date(year, month, i + 1, 12)),
  ];
  while (cells.length % 7) cells.push(null);
  return Array.from({ length: cells.length / 7 }, (_, w) => cells.slice(w * 7, w * 7 + 7));
}

export const WEEKDAY_WORDS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/** "Saturday, 12 December" */
export function dayWords(value: string): string {
  const day = readDay(value);
  return `${WEEKDAYS[day.getDay()]}, ${day.getDate()} ${MONTHS[day.getMonth()]}`;
}


/** The line a host's invitation opens with; the link goes after it. */
export function inviteWords(day?: string): string {
  return day ? `Join my tea table on ${dayWords(day)}.` : 'Join my tea table.';
}

/** "16:00" as "4:00". */
export function clockWords(time: string): string {
  const [h, m] = time.split(':');
  return `${((Number(h) + 11) % 12) + 1}:${m ?? '00'}`;
}

/** "16:00" as "4:00 in the afternoon". */
export function hourWords(time: string): string {
  return `${clockWords(time)} ${dayPart(time)}`;
}

function dayPart(time: string): string {
  const [h, m] = time.split(':').map(Number);
  const at = h + (m || 0) / 60;
  return at < 12 ? 'in the morning' : at < 13 ? 'at midday' : at < 17 ? 'in the afternoon' : at < 19 ? 'at dusk' : 'in the evening';
}

/** "16:00" to "18:00" as "4:00 to 6:00 in the afternoon"; across midday, each end says its own part of the day. */
export function rangeWords(start: string, until: string): string {
  if (!until) return hourWords(start);
  const morning = (time: string) => Number(time.slice(0, 2)) < 12;
  return morning(start) === morning(until)
    ? `${clockWords(start)} to ${clockWords(until)} ${dayPart(start)}`
    : `${hourWords(start)} to ${hourWords(until)}`;
}

/** "HH:MM" moved by minutes, or '' past the end of the day. */
export function clockPlus(time: string, minutes: number): string {
  const [h, m] = time.split(':').map(Number);
  const at = h * 60 + (m || 0) + minutes;
  if (at < 0 || at > 23 * 60 + 59) return '';
  return `${String(Math.floor(at / 60)).padStart(2, '0')}:${String(at % 60).padStart(2, '0')}`;
}

/** How long a table usually lasts, offered as its end. */
export const TABLE_LENGTHS: { minutes: number; word: string }[] = [
  { minutes: 60, word: '1 hour' }, { minutes: 90, word: '1½ hours' }, { minutes: 120, word: '2 hours' }, { minutes: 180, word: '3 hours' },
];

/** The six hours a table is usually poured at, with their word. */
export const WARM_HOURS: { time: string; word: string }[] = [
  { time: '09:00', word: 'morning' }, { time: '11:00', word: 'near noon' }, { time: '14:00', word: 'after lunch' },
  { time: '16:00', word: 'afternoon' }, { time: '18:00', word: 'dusk' }, { time: '19:30', word: 'evening' },
];

/** "Six seats", "One seat", "14 seats". */
export function seatWords(seats: number): string {
  return `${numberWord(seats)} ${seats === 1 ? 'seat' : 'seats'}`;
}

/** Where the moon is in its month on that day, 0 new, 0.5 full. */
export function moonPhase(day: Date): number {
  const month = 29.530588853;
  const knownNew = Date.UTC(2000, 0, 6, 18, 14);
  const phase = ((day.getTime() - knownNew) / 86_400_000 / month) % 1;
  return phase < 0 ? phase + 1 : phase;
}

/**
 * The moment of a new moon (`k` whole) or a full moon (`k` and a half), counted
 * in lunations from January 2000: Meeus, Astronomical Algorithms, chapter 49,
 * main terms, good to a few minutes.
 */
export function lunationTime(k: number): Date {
  const T = k / 1236.85;
  const rad = Math.PI / 180;
  const jde = 2451550.09766 + 29.530588861 * k + 0.00015437 * T * T;
  const E = 1 - 0.002516 * T;
  const M = (2.5534 + 29.1053567 * k) * rad;
  const Mp = (201.5643 + 385.81693528 * k + 0.0107582 * T * T) * rad;
  const F = (160.7108 + 390.67050284 * k) * rad;
  const O = (124.7746 - 1.56375588 * k) * rad;
  const full = Math.abs(k % 1) > 0.25;
  const c = full
    ? -0.40614 * Math.sin(Mp) + 0.17302 * E * Math.sin(M) + 0.01614 * Math.sin(2 * Mp) + 0.01043 * Math.sin(2 * F)
      + 0.00734 * E * Math.sin(Mp - M) - 0.00515 * E * Math.sin(Mp + M) + 0.00209 * E * E * Math.sin(2 * M)
      - 0.00111 * Math.sin(Mp - 2 * F) - 0.00057 * Math.sin(Mp + 2 * F) + 0.00056 * E * Math.sin(2 * Mp + M)
      - 0.00042 * Math.sin(3 * Mp) + 0.00042 * E * Math.sin(M + 2 * F) + 0.00038 * E * Math.sin(M - 2 * F)
      - 0.00024 * E * Math.sin(2 * Mp - M) - 0.00017 * Math.sin(O)
    : -0.4072 * Math.sin(Mp) + 0.17241 * E * Math.sin(M) + 0.01608 * Math.sin(2 * Mp) + 0.01039 * Math.sin(2 * F)
      + 0.00739 * E * Math.sin(Mp - M) - 0.00514 * E * Math.sin(Mp + M) + 0.00208 * E * E * Math.sin(2 * M)
      - 0.00111 * Math.sin(Mp - 2 * F) - 0.00057 * Math.sin(Mp + 2 * F) + 0.00056 * E * Math.sin(2 * Mp + M)
      - 0.00042 * Math.sin(3 * Mp) + 0.00042 * E * Math.sin(M + 2 * F) + 0.00038 * E * Math.sin(M - 2 * F)
      - 0.00024 * E * Math.sin(2 * Mp - M) - 0.00017 * Math.sin(O);
  return new Date((jde + c - 2440587.5) * 86_400_000);
}

/** Whether the new or the full moon falls on this calendar day, on this device's clock. */
export function moonEvent(day: Date): 'new' | 'full' | null {
  const start = new Date(day.getFullYear(), day.getMonth(), day.getDate()).getTime();
  const end = new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1).getTime();
  const near = Math.round(((start - Date.UTC(2000, 0, 6, 18, 14)) / 86_400_000 / 29.530588853) * 2) / 2;
  for (const k of [near - 0.5, near, near + 0.5]) {
    const at = lunationTime(k).getTime();
    if (at >= start && at < end) return Math.abs(k % 1) > 0.25 ? 'full' : 'new';
  }
  return null;
}

export function moonWord(day: Date): string {
  const event = moonEvent(day);
  if (event) return `${event} moon`;
  return moonPhase(day) < 0.5 ? 'waxing moon' : 'waning moon';
}

/** A table's day and hour on its own clock, as the card writes them. */
export function tableClock(eventDate: string, timezone: string | null): { date: string; time: string } {
  // A time stored without an offset is the table's own wall clock (shared/sessionEnd.ts), never the viewer's.
  const instant = sessionInstant(eventDate, timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone)?.at ?? new Date(eventDate).getTime();
  const format = (zone?: string) => new Intl.DateTimeFormat('en-CA', {
    timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(new Date(instant));
  let parts: Intl.DateTimeFormatPart[];
  try { parts = format(timezone ?? undefined); } catch { parts = format(); }
  const part = (type: string) => parts.find(p => p.type === type)?.value ?? '';
  return { date: `${part('year')}-${part('month')}-${part('day')}`, time: `${part('hour')}:${part('minute')}` };
}

/** How a gathering runs (Adrian, 2026-12-13): to a timetable, or in free flow. */
export type GatheringFlow = 'timetable' | 'free_flow';
export type GatheringMoment = { at: string; words: string };

/** "Free flow, 3:00 to 8:00" or "A timetable, 3:30 to 7:00". */
export function flowWords(flow: GatheringFlow, start: string, until: string): string {
  const window = start ? `${clockWords(start)} to ${clockWords(until)}` : `until ${clockWords(until)}`;
  return `${flow === 'free_flow' ? 'Free flow' : 'A timetable'}, ${window}`;
}

/** A timetable's moments from the session's flow, each with its clock time. */
export function flowMoments(raw: unknown): GatheringMoment[] {
  let list: unknown = raw;
  if (typeof raw === 'string') { try { list = JSON.parse(raw); } catch { return []; } }
  if (!Array.isArray(list)) return [];
  return list.flatMap(step => (typeof step?.at === 'string' && typeof step?.title === 'string' ? [{ at: step.at, words: step.title }] : []));
}
