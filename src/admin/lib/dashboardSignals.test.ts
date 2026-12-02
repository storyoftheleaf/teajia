import { describe, expect, it } from 'vitest';
import type { Product } from '../types';
import { dashboardStockSignals } from './dashboardSignals';

const product = (overrides: Partial<Product>): Product => ({ id: 'tea', type: 'Sheng', status: 'Active', stockGrams: 40, lowStockThreshold: 100, stockKnownAt: '2026-09-25', stockVerifiedAt: '2026-11-28', ...overrides } as Product);

describe('dashboard stock decisions', () => {
  it('separates teas to count from counted low stock and respects zero thresholds', () => {
    const result = dashboardStockSignals([
      product({ id: 'low' }), product({ id: 'never-counted', stockVerifiedAt: null }),
      product({ id: 'recheck', recheckStock: true }), product({ id: 'disabled', lowStockThreshold: 0 }),
      product({ id: 'empty', stockGrams: 0 }), product({ id: 'pot', type: 'Teaware' }),
      product({ id: 'no-amount', stockGrams: 0, stockKnownAt: null, stockVerifiedAt: null }),
    ]);
    expect(result.low.map(p => p.id)).toEqual(['low']);
    expect(result.recheck.map(p => p.id)).toEqual(['never-counted', 'recheck', 'no-amount']);
  });
  it('leaves off what has nothing to count: a counted tea, an empty draft or sold-out tea', () => {
    const result = dashboardStockSignals([
      product({ id: 'counted', stockGrams: 1500, lowStockThreshold: 100 }),
      product({ id: 'draft', status: 'Draft', stockGrams: 0, stockKnownAt: null, stockVerifiedAt: null }),
      product({ id: 'sold-out', status: 'Sold Out', stockGrams: 0, stockKnownAt: null, stockVerifiedAt: null }),
    ]);
    expect(result.recheck).toEqual([]);
  });
  it('keeps incoming stock visible without including archived holdings', () => {
    const result = dashboardStockSignals([product({ id: 'incoming', inTransit: true }), product({ id: 'archived', status: 'Archived', inTransit: true, recheckStock: true })]);
    expect(result.incoming.map(p => p.id)).toEqual(['incoming']);
    expect(result.recheck).toEqual([]);
  });
});
