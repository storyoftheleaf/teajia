import { describe, expect, it } from 'vitest';
import { zoneIfElsewhere } from './sessionClock';

describe('the zone on a table card', () => {
  const at = '2026-12-20T03:00:00.000Z'; // 11:00 in Bali

  it('is left out for a guest whose clock reads the same hour', () => {
    expect(zoneIfElsewhere(at, 'Asia/Makassar', 'Asia/Makassar')).toBe('');
    // Singapore keeps the same hour as Bali.
    expect(zoneIfElsewhere(at, 'Asia/Makassar', 'Asia/Singapore')).toBe('');
  });

  it('is named for a guest elsewhere, who would take the hour for their own', () => {
    expect(zoneIfElsewhere(at, 'Asia/Makassar', 'Europe/Berlin')).toBe('Bali time');
    expect(zoneIfElsewhere(at, 'UTC', 'Asia/Makassar')).toBe('UTC');
  });

  it('is left out when the table states no zone or no readable time', () => {
    expect(zoneIfElsewhere(at, null, 'Europe/Berlin')).toBe('');
    expect(zoneIfElsewhere('', 'Asia/Makassar', 'Europe/Berlin')).toBe('');
  });
});
