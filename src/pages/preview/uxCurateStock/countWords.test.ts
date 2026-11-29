import { describe, expect, it } from 'vitest';
import { readCount } from './countWords';

const here = { shop: 1460, house: 0 };

describe('the preview reads a count the way it is said', () => {
  it('reads a plain number, a sum and zero', () => {
    expect(readCount('1485', here)).toMatchObject({ ok: true, total: 1485, shop: 1485, house: 0, summary: '1,485 g' });
    expect(readCount('1000+485', here)).toMatchObject({ ok: true, total: 1485, summary: '1,485 g' });
    expect(readCount('1000 plus 485', here)).toMatchObject({ ok: true, total: 1485 });
    expect(readCount('0', here)).toMatchObject({ ok: true, total: 0, shop: 0, house: 0 });
  });
  it('keeps the total when only one place is said', () => {
    const now = { shop: 1485, house: 0 };
    expect(readCount('140 house', now)).toMatchObject({ ok: true, total: 1485, house: 140, shop: 1345, summary: "140 at Adrian's house, 1,345 at The shop" });
    expect(readCount('140 house rest shop', now)).toMatchObject({ ok: true, house: 140, shop: 1345 });
  });
  it('refuses what it cannot read', () => {
    expect(readCount('lots', here).ok).toBe(false);
    expect(readCount('2000 house', here).ok).toBe(false);
  });
});
