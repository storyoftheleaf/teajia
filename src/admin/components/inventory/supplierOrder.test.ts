import { describe, expect, it } from 'vitest';
import type { Product } from '../../types';
import { afterDrag, everySupplier, publishedOrder, supplierKey } from './supplierOrder';

const tea = (vendor: string, published: boolean) => ({
  vendor, type: 'Red', status: 'Active', inventoryPurpose: 'working', isPublic: published, shownInShop: published,
}) as Product;
const shelf = [
  tea('Big Private', false), tea('Big Private', false), tea('Big Private', false),
  tea('Two', true), tea('two', true), tea('One', true), tea('', true), tea('', true), tea('', true),
];
const published = publishedOrder(shelf);

describe('one order of suppliers for every Stock tab', () => {
  it('is read from the published teas, then all teas, with no supplier last', () => {
    expect(published).toEqual(['two', 'one', 'big private', 'unknown']);
  });

  it('knows one supplier however a tab spells it, or says there is none', () => {
    expect([' Lao  Cheng', 'lao cheng'].map(supplierKey)).toEqual(['lao cheng', 'lao cheng']);
    expect(['', null, 'No supplier', 'Unknown', 'Unknown supplier'].map(supplierKey)).toEqual(Array(5).fill('unknown'));
  });

  it('places a supplier with only samples after the published ones, and no supplier still last', () => {
    expect(everySupplier(published, [], ['Unknown', 'Samples Only', 'One'])).toEqual(['two', 'one', 'big private', 'samples only', 'unknown']);
  });

  it('keeps a drag for every tab without losing suppliers that tab does not show', () => {
    const first = afterDrag(everySupplier(published, [], ['One', 'Two']), ['One', 'Two']);
    expect(first).toEqual(['one', 'two', 'big private', 'unknown']);
    const second = afterDrag(everySupplier(published, first, ['Big Private', 'One']), ['Big Private', 'One']);
    expect(second).toEqual(['big private', 'two', 'one', 'unknown']);
    expect(everySupplier(published, second, ['New One'])).toEqual(['big private', 'two', 'one', 'new one', 'unknown']);
  });
});
