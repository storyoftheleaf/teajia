import { describe, expect, it } from 'vitest';
import { serverStampDate } from './serverStamp';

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
