import { describe, expect, it } from 'vitest';
import { ageProblems, numberInWords, withAges } from './teaAge';

describe('withAges', () => {
  it('turns a year older on 1 January, with nothing edited', () => {
    const text = 'At {age 1990} years it has settled. {Age 1990} years have passed.';
    expect(withAges(text, 2026)).toBe('At thirty-six years it has settled. Thirty-six years have passed.');
    expect(withAges(text, 2027)).toBe('At thirty-seven years it has settled. Thirty-seven years have passed.');
  });

  it('says one year, not one years', () => {
    expect(withAges('it is {age 2025} years old', 2026)).toBe('it is one year old');
    expect(withAges('it is {age 2025} years old', 2027)).toBe('it is two years old');
  });

  it('reads a decade to the nearest ten', () => {
    expect(['1970s', '1980s', '1990s'].map(decade => withAges(`about {age ${decade}} years`, 2026)))
      .toEqual(['about fifty years', 'about forty years', 'about thirty years']);
  });

  it('writes a century in words', () => {
    expect([20, 99, 100, 106, 121].map(numberInWords)).toEqual(['twenty', 'ninety-nine', 'one hundred', 'one hundred and six', 'one hundred and twenty-one']);
  });
});

describe('ageProblems', () => {
  it('refuses an age written in by hand, whatever the date', () => {
    for (const text of ['Thirty-six years have passed since then.', 'It has had thirty-six years to rest.', 'At thirty years, this cake is aged.', 'It is now two years old.', 'made in 1930, ninety-six years ago']) {
      expect(ageProblems(text, 1990)).toHaveLength(1);
    }
  });

  it('leaves the trade’s own marks, tree ages and spans between fixed dates', () => {
    for (const text of ['Some put it at ten years, many wait for twenty or more.', 'leaf from gardens over 100 years old', 'medicine at three years', 'five years after that trip', 'when this leaf was already nineteen years old', 'At {age 1990} years it is aged.']) {
      expect(ageProblems(text, 1990)).toEqual([]);
    }
  });

  it('refuses a mark from before the tea was made, or on a tea with no year', () => {
    expect(ageProblems('At {age 1980} years', 1990)).toHaveLength(1);
    expect(ageProblems('At {age 1980} years', null)).toHaveLength(1);
  });
});
