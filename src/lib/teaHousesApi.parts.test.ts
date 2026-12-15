import { describe, expect, it } from 'vitest';
import { photosByPart } from './teaHousesApi';

describe('photosByPart', () => {
  it('shares the photographs out in order, so each part keeps its own', () => {
    expect(photosByPart(['a', 'b', 'c', 'd', 'e'], 3)).toEqual([['a'], ['b', 'c'], ['d', 'e']]);
    expect(photosByPart(['a', 'b', 'c'], 3)).toEqual([['a'], ['b'], ['c']]);
  });
  it('gives a sparse space its photographs from the room first', () => {
    expect(photosByPart(['a'], 3)).toEqual([['a'], [], []]);
    expect(photosByPart([], 2)).toEqual([[], []]);
    expect(photosByPart(['a'], 0)).toEqual([]);
  });
});
