import { describe, expect, it } from 'vitest';
import { countAge } from './CountFreshness';

describe('countAge', () => {
  const now = Date.parse('2026-12-17T00:00:00Z');
  it('says how current a count is without a date', () => {
    expect(countAge('2026-12-10', now)).toBe('fresh');
    expect(countAge('2026-10-01', now)).toBe('recent');
    expect(countAge('2026-01-01', now)).toBe('old');
    expect(countAge(null, now)).toBe('never');
    expect(countAge('nonsense', now)).toBe('never');
  });
});
