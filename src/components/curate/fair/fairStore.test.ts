import { describe, expect, it } from 'vitest';
import { bagRange, fairGuidance, newFairDay, nextCode, nextMaker, shotFileName, takeCode, type FairShot } from './fairStore';

const shot = (over: Partial<FairShot>): FairShot => ({ id: 'x', accountId: 'a', fairId: 'f', maker: 1, kind: 'bag', createdAt: 0, sent: false, ...over });

describe('fair capture', () => {
  it('names bag photos by their handwritten number, so the analysis can tell bags apart', () => {
    expect(shotFileName(shot({ bag: 'D4' }), 2)).toBe('bag-D4-2.jpg');
    expect(shotFileName(shot({ kind: 'card' }), 1)).toBe('card-1.jpg');
  });

  it('tells the analysis to keep the bag number on every tea', () => {
    expect(fairGuidance('Tea fair 8 Dec 2026', 3)).toContain('Fair bag D4');
  });

  it('opens the next maker only once this one has a shot, and keeps the kind and its count', () => {
    const day = { ...newFairDay(0), kind: 'D', next: { D: 5 } };
    expect(nextMaker(day, () => false)).toBe(day);
    const next = nextMaker(day, () => true);
    expect(next.maker).toBe(2);
    expect(nextCode(next)).toBe('D5');
    expect(next.makers[1].closed).toBe(true);
  });

  it('counts each kind on its own and never gives a code twice, even at the next fair', () => {
    let day = { ...newFairDay(0), kind: 'D' };
    const a = takeCode(day); day = a.day;
    const b = takeCode(day); day = { ...b.day, kind: 'W' };
    const c = takeCode(day); day = c.day;
    expect([a.code, b.code, c.code]).toEqual(['D1', 'D2', 'W1']);
    const nextFair = newFairDay(1, { ...day, kind: 'D' });
    expect(nextCode(nextFair)).toBe('D3');
  });

  it('reads a maker\'s bags as a range', () => {
    expect(bagRange([shot({ bag: 'K1' }), shot({ bag: 'K2' }), shot({ bag: 'K2' }), shot({ bag: 'K3' }), shot({ bag: 'D1' })])).toBe('K1–K3, D1');
    expect(bagRange([shot({ bag: 'W7' })])).toBe('W7');
    expect(bagRange([shot({ kind: 'card' })])).toBe('No bags yet');
  });
});
