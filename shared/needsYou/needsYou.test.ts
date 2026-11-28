import { describe, expect, it } from 'vitest';
import { needsYou, stockOnlyTea, type NeedsYouTea } from './needsYou';
import { teaPath } from './teaPath';
import { suppliersToReach, type SupplierReach } from './suppliersToReach';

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
    const inStock = { stockGrams: 100, status: 'Draft', description: '', quantityPurchased: 100 };
    expect(groups([tea('blank', { entry: { ...tasted, decision: 'selected' }, stock: { ...inStock, costAmount: null } })])).toEqual({ cost: ['blank'] });
    expect(groups([tea('zero', { entry: { ...tasted, decision: 'selected' }, stock: { ...inStock, costAmount: 0 } })])).toEqual({ writeup: ['zero'] });
  });

  it('a Stock tea with no Library card shows its gaps once', () => {
    expect(groups([stockOnlyTea('bulk', { stockGrams: 0, status: 'Draft', costAmount: null })])).toEqual({ amount: ['bulk'] });
    expect(groups([stockOnlyTea('bulk', { stockGrams: 200, status: 'Draft', costAmount: null })])).toEqual({ cost: ['bulk'] });
    expect(groups([stockOnlyTea('pot', { stockGrams: 0, quantityUnits: 1, type: 'Teaware', status: 'Draft', costAmount: 90, description: 'A pot.' })])).toEqual({});
  });

  it('never asks a sample to be weighed', () => {
    expect(teaPath({ entry: { sampleState: 'received' } }).steps.some(s => /weigh/i.test(s.todoLabel))).toBe(false);
  });

  it('waits on nobody for a tea the supplier owes', () => {
    expect(groups([tea('ordered', { entry: { ...tasted, decision: 'selected' }, purchaseStatus: 'ordered' })])).toEqual({});
  });
});

describe('suppliersToReach', () => {
  const supplier = (id: string, over: Partial<SupplierReach> = {}): SupplierReach => ({ id, name: id, ...over });
  it('lists every supplier with a live tea and no WeChat, WhatsApp or phone, by name', () => {
    const teas = [{ supplierId: 'wang', rejected: false }, { supplierId: 'an', rejected: false }, { supplierId: 'li', rejected: false }, { supplierId: 'zhou', rejected: false }];
    expect(suppliersToReach([supplier('wang'), supplier('an'), supplier('li'), supplier('zhou')], teas).map(s => s.id)).toEqual(['an', 'li', 'wang', 'zhou']);
  });
  it('leaves out a supplier with a way to reach them, or with only rejected teas', () => {
    const teas = [{ supplierId: 'wechat', rejected: false }, { supplierId: 'phone', rejected: false }, { supplierId: 'gone', rejected: true }];
    expect(suppliersToReach([
      supplier('wechat', { contacts: [{ channel: 'wechat', handle: 'wang88' }] }),
      supplier('phone', { phone: '+86 138' }),
      supplier('gone'),
      supplier('no-tea'),
    ], teas)).toEqual([]);
    // An email is not a way to reach a tea supplier here.
    expect(suppliersToReach([supplier('mail', { contacts: [{ channel: 'email', handle: 'a@b.c' }] })], [{ supplierId: 'mail', rejected: false }]).map(s => s.id)).toEqual(['mail']);
  });
});
