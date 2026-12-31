import { describe, expect, it } from 'vitest';
import { STARTER_TEAS, starterTeasFrom } from './starterTeas';

describe('the newcomer’s three teas', () => {
  it('keeps the shop’s order and words for the teas still on the shelf', () => {
    const shelf = [...STARTER_TEAS].reverse().map(tea => ({ id: tea.id }));
    expect(starterTeasFrom(shelf).map(tea => tea.kind)).toEqual(STARTER_TEAS.map(tea => tea.kind));
  });

  it('draws nothing when fewer than two are left', () => {
    expect(starterTeasFrom([{ id: STARTER_TEAS[0].id }, { id: 'another-tea' }])).toEqual([]);
  });
});
