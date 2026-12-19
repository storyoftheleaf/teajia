import { describe, expect, it } from 'vitest';
import { quoteWeightsFor, weightWord } from './curateRedesign';

describe('the standard weights on the gram slider', () => {
  it('marks the weights Adrian named for loose leaf: the kilo and both jin', () => {
    expect(quoteWeightsFor('Loose')).toEqual(expect.arrayContaining([500, 600, 1000]));
    expect(quoteWeightsFor(undefined)).toEqual(quoteWeightsFor('Loose'));
  });

  it('runs every form low to high, as the slider needs', () => {
    for (const form of ['Loose', 'Rolled', 'Cake', 'Brick', 'Tuo', 'Ball', 'Bag'] as const) {
      const marks = quoteWeightsFor(form);
      expect([...marks].sort((a, b) => a - b)).toEqual([...marks]);
    }
  });

  it('marks cakes at their pressed sizes', () => {
    expect(quoteWeightsFor('Cake')).toEqual(expect.arrayContaining([75, 150, 357]));
  });

  it('reads a kilo as 1 kg and every other weight as its number', () => {
    expect(weightWord(1000)).toBe('1 kg');
    expect(weightWord(357)).toBe('357');
  });
});
