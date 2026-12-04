// The words a table is written in on its card (Host a table, 2026-12-04):
// the coming days with their moon, the hour as a time of day, the seats as a
// word. Pure, so the card, its tests and any later page say it the same way.

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const NUMBERS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve'];

/** A local calendar day as YYYY-MM-DD (never through toISOString, which is UTC). */
export function dayValue(day: Date): string {
  return `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`;
}

/** YYYY-MM-DD read as noon that day, on this device's clock. */
export function readDay(value: string): Date {
  const [y, m, d] = value.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 12);
}

/** Today and the days after it, `count` in all. */
export function comingDays(count = 14, from = new Date()): Date[] {
  const start = new Date(from.getFullYear(), from.getMonth(), from.getDate(), 12);
  return Array.from({ length: count }, (_, i) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + i, 12));
}

/** "Saturday, 12 December" */
export function dayWords(value: string): string {
  const day = readDay(value);
  return `${WEEKDAYS[day.getDay()]}, ${day.getDate()} ${MONTHS[day.getMonth()]}`;
}

export const weekdayShort = (day: Date): string => WEEKDAYS[day.getDay()].slice(0, 3);

/** "16:00" as "4:00". */
export function clockWords(time: string): string {
  const [h, m] = time.split(':');
  return `${((Number(h) + 11) % 12) + 1}:${m ?? '00'}`;
}

/** "16:00" as "4:00 in the afternoon". */
export function hourWords(time: string): string {
  const [h, m] = time.split(':').map(Number);
  const at = h + (m || 0) / 60;
  const part = at < 12 ? 'in the morning' : at < 13 ? 'at midday' : at < 17 ? 'in the afternoon' : at < 19 ? 'at dusk' : 'in the evening';
  return `${clockWords(time)} ${part}`;
}

/** The six hours a table is usually poured at, with their word. */
export const WARM_HOURS: { time: string; word: string }[] = [
  { time: '09:00', word: 'morning' }, { time: '11:00', word: 'near noon' }, { time: '14:00', word: 'after lunch' },
  { time: '16:00', word: 'afternoon' }, { time: '18:00', word: 'dusk' }, { time: '19:30', word: 'evening' },
];

/** "Six seats", "One seat", "14 seats". */
export function seatWords(seats: number): string {
  return `${seats <= 12 && seats >= 0 ? NUMBERS[seats] : seats} ${seats === 1 ? 'seat' : 'seats'}`;
}

/** Where the moon is in its month on that day, 0 new, 0.5 full. */
export function moonPhase(day: Date): number {
  const month = 29.530588853;
  const knownNew = Date.UTC(2000, 0, 6, 18, 14);
  const phase = ((day.getTime() - knownNew) / 86_400_000 / month) % 1;
  return phase < 0 ? phase + 1 : phase;
}

export function moonWord(day: Date): string {
  const p = moonPhase(day);
  if (p < 0.035 || p > 0.965) return 'new moon';
  if (Math.abs(p - 0.5) < 0.035) return 'full moon';
  return p < 0.5 ? 'waxing moon' : 'waning moon';
}
