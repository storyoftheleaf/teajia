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
    expect(groups([stockOnlyTea('pot', { stockGrams: 0, quantityUnits: 1, type: 'Teaware', status: 'Draft', costAmount: 90, description: 'A pot.' })])).toEqual({ priced: ['pot'] });
  });

  it('a tea in Stock waits until it is live on the shop (Adrian, 2026-12-16)', () => {
    const written = { stockGrams: 100, status: 'Draft', costAmount: 10, quantityPurchased: 100, description: 'Words.' };
    const chosen = { entry: { ...tasted, decision: 'selected' } };
    expect(groups([tea('t', { ...chosen, stock: written, wisdomEntry: false })])).toEqual({ entry: ['t'] });
    expect(groups([tea('t', { ...chosen, stock: written, wisdomEntry: true })])).toEqual({ priced: ['t'] });
    expect(groups([tea('t', { ...chosen, stock: { ...written, pricePerGramUSD: 0.5 }, wisdomEntry: true })])).toEqual({ photo: ['t'] });
    expect(groups([tea('t', { ...chosen, stock: { ...written, pricePerGramUSD: 0.5, imageUrl: 'x' }, wisdomEntry: true })])).toEqual({ public: ['t'] });
    const live = { ...written, pricePerGramUSD: 0.5, imageUrl: 'x', status: 'Active', isPublic: true, shownInShop: true };
    expect(groups([tea('t', { ...chosen, stock: live, wisdomEntry: true })])).toEqual({});
  });

  it('counts a composed entry as the write-up, whose description is cleared', () => {
    const cleared = { stockGrams: 100, status: 'Draft', costAmount: 10, quantityPurchased: 100, description: null };
    const chosen = { entry: { ...tasted, decision: 'selected' } };
    expect(groups([tea('t', { ...chosen, stock: cleared, wisdomEntry: true })])).toEqual({ priced: ['t'] });
    expect(groups([tea('t', { ...chosen, stock: cleared, wisdomEntry: false })])).toEqual({ writeup: ['t'] });
  });

  it('never asks a private tea for writing, a price, a photo or the site', () => {
    const cabinet = { stockGrams: 100, status: 'Active', costAmount: 10, quantityPurchased: 100, inventoryPurpose: 'personal' };
    expect(groups([stockOnlyTea('mine', cabinet, false)])).toEqual({});
    expect(groups([stockOnlyTea('mine', { ...cabinet, costAmount: null }, false)])).toEqual({ cost: ['mine'] });
    expect(groups([stockOnlyTea('sold', { ...cabinet, inventoryPurpose: 'working', isPersonal: true }, false)])).toEqual({ writeup: ['sold'] });
    expect(groups([stockOnlyTea('old', { ...cabinet, inventoryPurpose: null, isSample: true, isPersonal: true }, false)])).toEqual({ writeup: ['old'] });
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
    // Older rows were written as {type, value}.
    const old = [{ type: 'wechat', value: 'qing' }] as unknown as SupplierReach['contacts'];
    expect(suppliersToReach([supplier('old', { contacts: old })], [{ supplierId: 'old', rejected: false }])).toEqual([]);
  });
});
