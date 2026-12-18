import { describe, expect, it } from 'vitest';
import { writtenDay } from './WrittenMark';

describe('writtenDay', () => {
  it('reads the day the writing was done, the same in every time zone', () => {
    expect(writtenDay('2026-12-16')).toBe('16 Dec');
    expect(writtenDay('2026-12-01T23:59:00Z')).toBe('1 Dec');
    expect(writtenDay('not a day')).toBe('');
  });
});
