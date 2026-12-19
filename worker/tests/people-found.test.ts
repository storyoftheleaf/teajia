import { describe, expect, it } from 'vitest';
import { peopleFound } from '../src/tastingFound';

const row = (user: string, tasting: Record<string, string[]>, legacy = false) => legacy
  ? { user_id: user, tasting: JSON.stringify(tasting) }
  : { user_id: user, note: JSON.stringify({ tasting }) };

describe('people found', () => {
  it('shows a word only once two different people chose it, most found first, with no counts', () => {
    const found = peopleFound([
      row('a', { flavor: ['honey', 'apricot'], aroma: ['orchid'] }),
      row('b', { flavor: ['honey'], aroma: ['orchid'] }),
      row('c', { flavor: ['honey', 'smoke'] }, true),
      row('a', { flavor: ['apricot'] }),
    ]);
    expect(found).toEqual([{ part: 'flavor', term: 'honey' }, { part: 'aroma', term: 'orchid' }]);
    expect(JSON.stringify(found)).not.toMatch(/\d/);
  });

  it('keeps one person private and survives broken rows', () => {
    expect(peopleFound([row('a', { flavor: ['honey'] }), { user_id: 'b', note: '{oops' }])).toEqual([]);
  });
});
