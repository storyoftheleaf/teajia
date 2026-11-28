import { describe, expect, it } from 'vitest';
import { needsYou, type NeedsYouTea } from './needsYou';
import { teaPath } from './teaPath';

// The rule with plain rows, the way the worker will hand them in.
const tea = (id: string, over: Partial<NeedsYouTea<string>> = {}): NeedsYouTea<string> => ({
  item: id, entry: { category: 'tea', status: 'noted' }, ...over,
});
const tasted = { tasting: { score: 8 } };
const groups = (teas: NeedsYouTea<string>[]) => Object.fromEntries(needsYou(teas).map(g => [g.id, g.items]));

describe('needsYou', () => {
  it('lists each tea once, in the fixed order', () => {
    expect(groups([
      tea('chosen', { entry: { ...tasted, decision: 'selected' } }),
      tea('sample', { entry: { sampleState: 'received' } }),
      tea('arrived', { arrivalWaiting: true }),
    ])).toEqual({ arrival: ['arrived'], taste: ['sample'], stock: ['chosen'] });
    expect(needsYou([tea('a', { arrivalWaiting: true }), tea('s', { entry: { sampleState: 'received' } })]).map(g => g.title))
      .toEqual(['Arrivals to approve', 'Samples to taste']);
  });

  it('a typed zero cost is an answer; only a missing cost is asked', () => {
    const inStock = { stockGrams: 100, status: 'Draft', description: '' };
    expect(groups([tea('blank', { entry: { ...tasted, decision: 'selected' }, stock: { ...inStock, costAmount: null } })])).toEqual({ cost: ['blank'] });
    expect(groups([tea('zero', { entry: { ...tasted, decision: 'selected' }, stock: { ...inStock, costAmount: 0 } })])).toEqual({ writeup: ['zero'] });
  });

  it('never asks a sample to be weighed', () => {
    expect(teaPath({ entry: { sampleState: 'received' } }).steps.some(s => /weigh/i.test(s.todoLabel))).toBe(false);
  });

  it('waits on nobody for a tea the supplier owes', () => {
    expect(groups([tea('ordered', { entry: { ...tasted, decision: 'selected' }, purchaseStatus: 'ordered' })])).toEqual({});
  });
});
