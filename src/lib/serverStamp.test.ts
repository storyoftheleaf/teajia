import { describe, expect, it } from 'vitest';
import { serverStampDate, stampDay, stampMoment } from './serverStamp';

describe('serverStampDate', () => {
  it('reads the database\'s bare stamp as UTC, the same moment as its ISO form', () => {
    expect(serverStampDate('2026-12-16 06:18:46')?.toISOString()).toBe('2026-12-16T06:18:46.000Z');
    expect(serverStampDate('2026-12-16T06:18:46')?.toISOString()).toBe('2026-12-16T06:18:46.000Z');
    expect(serverStampDate('2026-12-16T06:18:46.000Z')?.toISOString()).toBe('2026-12-16T06:18:46.000Z');
  });
  it('keeps a stamp that names its own offset', () => {
    expect(serverStampDate('2026-12-16T06:18:46+08:00')?.toISOString()).toBe('2026-12-15T22:18:46.000Z');
  });
  it('answers nothing for nothing and for words that are not a date', () => {
    expect(serverStampDate(null)).toBeNull();
    expect(serverStampDate('')).toBeNull();
    expect(serverStampDate('soon')).toBeNull();
  });
});

describe('stampDay and stampMoment', () => {
  it('writes one form of day, and keeps a day with no hour on that day', () => {
    expect(stampDay('2026-12-23')).toBe('Dec 23, 2026');
    expect(stampDay(new Date(2026, 11, 23, 9))).toBe('Dec 23, 2026');
    expect(stampMoment(new Date(2026, 11, 23, 10, 16))).toMatch(/^Dec 23, 2026, 10:16\sAM$/);
  });
  it('keeps a session start typed into a date field on its own day and hour', () => {
    expect(stampDay('2026-12-23T23:30')).toBe('Dec 23, 2026');
    expect(stampMoment('2026-12-23T00:15')).toMatch(/^Dec 23, 2026, 12:15\sAM$/);
  });
  it('writes nothing for nothing', () => {
    expect(stampDay(null)).toBe('');
    expect(stampDay('soon')).toBe('');
    expect(stampMoment(undefined)).toBe('');
  });
});
