import { describe, expect, it } from 'vitest';
import { dayWords, hourWords, monthWeeks, moonEvent, moonWord, seatWords } from './tableWords';

describe('the words a table is written in', () => {
  it('writes days, hours and seats plainly', () => {
    expect(dayWords('2026-12-12')).toBe('Saturday, 12 December');
    expect(hourWords('16:00')).toBe('4:00 in the afternoon');
    expect(hourWords('09:00')).toBe('9:00 in the morning');
    expect(hourWords('12:30')).toBe('12:30 at midday');
    expect(hourWords('19:30')).toBe('7:30 in the evening');
    expect(seatWords(1)).toBe('One seat');
    expect(seatWords(6)).toBe('Six seats');
    expect(seatWords(14)).toBe('14 seats');
  });

  it('lays a month out in weeks, Monday first', () => {
    const weeks = monthWeeks(2026, 11);
    expect(weeks[0].map(d => d?.getDate() ?? null)).toEqual([null, 1, 2, 3, 4, 5, 6]);
    expect(weeks.flat().filter(Boolean)).toHaveLength(31);
    expect(weeks.every(w => w.length === 7)).toBe(true);
  });

  it('marks the one day of each new and full moon', () => {
    const days = monthWeeks(2026, 0).flat().filter((d): d is Date => Boolean(d));
    const events = days.map(d => [d.getDate(), moonEvent(d)]).filter(([, e]) => e);
    expect(events.length).toBeGreaterThanOrEqual(2);
    expect(events.filter(([, e]) => e === 'full').length).toBeGreaterThanOrEqual(1);
  });

  it('knows the moon', () => {
    expect(moonWord(new Date(Date.UTC(2026, 0, 3, 12)))).toBe('full moon');
    expect(moonWord(new Date(Date.UTC(2026, 0, 18, 20)))).toBe('new moon');
  });
});

describe('a table time is read on the table clock', () => {
  it('reads a wall time without an offset in the table zone, whoever looks', async () => {
    const { tableClock } = await import('./tableWords');
    expect(tableClock('2026-12-19T16:00:00', 'Asia/Makassar').time).toBe('16:00');
  });
  it('the guest pass says the hour as the invitation does, with the zone', async () => {
    const { formatTime } = await import('../components/events/GuestManagement/helpers');
    expect(formatTime('2026-12-19T16:00:00', 'Asia/Makassar')).toBe('4:00 in the afternoon, Bali time');
  });
});
