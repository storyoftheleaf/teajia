import { describe, expect, it } from 'vitest';
import { inSavedOrder, moveKey } from './useDragReorder';

describe('moveKey', () => {
  const keys = ['songyun', 'edmund', 'maple bay', 'linda'];
  it('moves a line down to just above the insertion point', () => {
    expect(moveKey(keys, 'songyun', 4)).toEqual(['edmund', 'maple bay', 'linda', 'songyun']);
    expect(moveKey(keys, 'songyun', 2)).toEqual(['edmund', 'songyun', 'maple bay', 'linda']);
  });
  it('moves a line up', () => {
    expect(moveKey(keys, 'linda', 0)).toEqual(['linda', 'songyun', 'edmund', 'maple bay']);
  });
  it('leaves the order alone when dropped where it was', () => {
    expect(moveKey(keys, 'edmund', 1)).toEqual(keys);
    expect(moveKey(keys, 'edmund', 2)).toEqual(keys);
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
