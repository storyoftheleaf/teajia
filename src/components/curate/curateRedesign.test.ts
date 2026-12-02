import { describe, expect, it } from 'vitest';
import { quoteWeightsFor, weightWord } from './curateRedesign';

describe('the standard weights on the gram slider', () => {
  it('marks loose leaf from 50 g to the kilo, with both jin', () => {
    expect(quoteWeightsFor('Loose')).toEqual([50, 100, 150, 250, 500, 600, 1000]);
    expect(quoteWeightsFor(undefined)).toEqual(quoteWeightsFor('Loose'));
  });

  it('marks cakes at their pressed sizes', () => {
    expect(quoteWeightsFor('Cake')).toEqual(expect.arrayContaining([75, 150, 357]));
  });

  it('reads a kilo as 1 kg and every other weight as its number', () => {
    expect(weightWord(1000)).toBe('1 kg');
    expect(weightWord(357)).toBe('357');
  });
});
