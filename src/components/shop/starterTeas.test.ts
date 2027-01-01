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

  it('opens the same three doors on a seller\u2019s own teas, each the least to try', () => {
    const seller = { slug: 'leafroom', name: 'Leafroom', personSlug: null, shipsTo: [], shipsFrom: null };
    const tea = (id: string, type: string, usd: number, available = true) => ({ id, type, image: 'x.jpg', seller,
      packs: [{ id, label: '50g', grams: 50, amount: usd, currency: 'USD', usd, available }] });
    const shelf = [tea('shou-dear', 'Shou Puer', 60), tea('shou', 'Shou Puer', 9), tea('gone', 'Shou Puer', 2, false), tea('oolong', 'Oolong', 17), tea('green', 'Green', 40)];
    expect(starterTeasFrom(shelf).map(({ item, kind }) => [item.id, kind])).toEqual([['green', 'a fresh green'], ['oolong', 'a fragrant oolong'], ['shou', 'a rich, dark pu\u2019er']]);
  });
});
