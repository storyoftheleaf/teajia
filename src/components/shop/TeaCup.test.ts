import { describe, expect, it } from 'vitest';
import { cupWords } from './TeaCup';

describe('cupWords', () => {
  it("puts the shop's own tasting first and adds only what people found beyond it", () => {
    const item = { tastingSource: 'owner' as const, tasting: { flavor: ['honey'], aroma: ['orchid'] } };
    expect(cupWords(item, [{ part: 'flavor', term: 'honey' }, { part: 'flavor', term: 'apricot' }]))
      .toEqual(['Honey', 'Orchid', 'Apricot'].map(word => expect.stringMatching(new RegExp(word, 'i'))));
  });

  it('shows people found alone when the shop has not tasted, and nothing from a tasting that is not the shop’s', () => {
    const item = { tastingSource: 'guest' as never, tasting: { flavor: ['smoke'] } };
    expect(cupWords(item, [{ part: 'aroma', term: 'camphor' }])).toEqual([expect.stringMatching(/camphor/i)]);
  });
});
