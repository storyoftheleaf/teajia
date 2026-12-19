import { describe, expect, it } from 'vitest';
import { inSavedOrder, moveKey } from './useDragReorder';

describe('moveKey', () => {
  const keys = ['hangjia', 'edward', 'master bo', 'lidia'];
  it('moves a line down to just above the insertion point', () => {
    expect(moveKey(keys, 'hangjia', 4)).toEqual(['edward', 'master bo', 'lidia', 'hangjia']);
    expect(moveKey(keys, 'hangjia', 2)).toEqual(['edward', 'hangjia', 'master bo', 'lidia']);
  });
  it('moves a line up', () => {
    expect(moveKey(keys, 'lidia', 0)).toEqual(['lidia', 'hangjia', 'edward', 'master bo']);
  });
  it('leaves the order alone when dropped where it was', () => {
    expect(moveKey(keys, 'edward', 1)).toEqual(keys);
    expect(moveKey(keys, 'edward', 2)).toEqual(keys);
  });
});

describe('inSavedOrder', () => {
  it('puts saved lines first and keeps the rest in their own order', () => {
    const items = ['a', 'b', 'c', 'd'];
    expect(inSavedOrder(items, item => item, ['c', 'a'])).toEqual(['c', 'a', 'b', 'd']);
    expect(inSavedOrder(items, item => item, ['gone', 'd'])).toEqual(['d', 'a', 'b', 'c']);
    expect(inSavedOrder(items, item => item, null)).toEqual(items);
  });
});
