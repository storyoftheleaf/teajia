import { describe, expect, it } from 'vitest';
import type { PublicSessionTea } from '../../../shared/sessionTea';
import { byPourer } from '../sessions/SessionTeas';
import { sheetCount } from './PhotoSheet';

describe('the contact sheet ends on a full row', () => {
  it('shows a lead with four beside it, then rows of four, at most thirteen', () => {
    expect([0, 1, 2, 3, 4].map(sheetCount)).toEqual([0, 1, 2, 3, 4]);
    expect([5, 6, 8, 9, 12, 13, 20].map(sheetCount)).toEqual([5, 5, 5, 9, 9, 13, 13]);
  });
});

describe('a sit\'s teas under each pourer', () => {
  const tea = (name: string, by?: string): PublicSessionTea => ({ kind: 'name', id: name, name, ...(by ? { by } : {}) });
  it('one pourer is one group with no heading', () => {
    expect(byPourer([tea('a'), tea('b')], 'Adrian')).toEqual([{ by: null, teas: [{ tea: tea('a'), index: 0 }, { tea: tea('b'), index: 1 }] }]);
  });
  it('two pourers group in pouring order, the host for teas with no pourer of their own', () => {
    const groups = byPourer([tea('a'), tea('b', 'Yan'), tea('c')], 'Adrian');
    expect(groups.map(group => [group.by, group.teas.map(entry => entry.tea.name)])).toEqual([['Adrian', ['a', 'c']], ['Yan', ['b']]]);
  });
});
