import { describe, expect, it } from 'vitest';
import { comingDays, dayValue, dayWords, hourWords, moonWord, seatWords } from './tableWords';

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

  it('counts the coming days from today on this device, across a month', () => {
    const days = comingDays(14, new Date(2026, 11, 25, 23, 30));
    expect(days).toHaveLength(14);
    expect(dayValue(days[0])).toBe('2026-12-25');
    expect(dayValue(days[13])).toBe('2027-01-07');
  });

  it('knows the moon', () => {
    expect(moonWord(new Date(Date.UTC(2026, 0, 3, 12)))).toBe('full moon');
    expect(moonWord(new Date(Date.UTC(2026, 0, 18, 20)))).toBe('new moon');
  });
});
