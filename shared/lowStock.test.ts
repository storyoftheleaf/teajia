import { describe, expect, it } from 'vitest';
import { isLowStock } from './lowStock';

describe('isLowStock', () => {
  it('is low below the threshold for a tea on sale', () => {
    expect(isLowStock({ type: 'Oolong', status: 'Active', stockGrams: 99, lowStockThreshold: 100 })).toBe(true);
    expect(isLowStock({ type: 'Oolong', status: 'Active', stockGrams: 100, lowStockThreshold: 100 })).toBe(false);
  });
  it('counts teaware in pieces and is low only at none', () => {
    expect(isLowStock({ type: 'Teaware', status: 'Active', stockGrams: 0, quantityUnits: 2, lowStockThreshold: 100 })).toBe(false);
    expect(isLowStock({ type: 'Teaware', status: 'Active', stockGrams: 0, quantityUnits: 0, lowStockThreshold: 100 })).toBe(true);
  });
  it('leaves drafts, archived teas and teas with no threshold alone', () => {
    expect(isLowStock({ type: 'Oolong', status: 'Draft', stockGrams: 0, lowStockThreshold: 100 })).toBe(false);
    expect(isLowStock({ type: 'Oolong', status: 'Archived', stockGrams: 0, lowStockThreshold: 100 })).toBe(false);
    expect(isLowStock({ type: 'Oolong', status: 'Active', stockGrams: 0, lowStockThreshold: null })).toBe(false);
  });
});
