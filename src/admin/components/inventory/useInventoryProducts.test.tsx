import { createElement, useState } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { Product } from '../../types';
import { useInventoryProducts } from './useInventoryProducts';

const tea = (id: string, overrides: Partial<Product> = {}): Product => ({
  id, type: 'Oolong', givenName: '', productName: 'Mountain tea', originCountry: 'Taiwan', originRegion: 'Alishan',
  pricePerGramUSD: .4, costPerGramUSD: .1, costAmount: 100, stockGrams: 100, lowStockThreshold: 50,
  description: 'A mountain tea.', tastingNotes: [], imageUrl: '', status: 'Active', costCurrency: 'USD',
  quantityPurchased: 1000, isPersonal: false, canReorder: true, isPublic: false, shownInShop: false,
  inventoryPurpose: 'sample', ...overrides,
});

const products = [
  tea('sample-tasted'),
  tea('sample-untasted'),
  tea('working-untasted', { inventoryPurpose: 'working' }),
  tea('red-untasted', { type: 'Red' }),
];

function read(overrides: Partial<Parameters<typeof useInventoryProducts>[0]> = {}) {
  let result: ReturnType<typeof useInventoryProducts> | undefined;
  function Capture() {
    result = useInventoryProducts({
      localProducts: products, inventoryCategory: 'tea', searchQuery: '', filterType: 'All',
      inventorySortConfig: [], inventoryColumns: [], inventoryGroupBy: 'vendor', supplierOrder: { sort: items => [...items], keep: () => {} }, priceMode: 'retail', isEditMode: false,
      personalTastingByProductId: { 'sample-tasted': { count: 1 } }, ...overrides,
    });
    return null;
  }
  renderToStaticMarkup(createElement(Capture));
  return result!;
}

describe('independent Stock filters', () => {
  it('retains the full weight of a fractional sample in every stock grouping', () => {
    const localProducts = [tea('small sample', { vendor: 'Hill', stockGrams: 0.375 })];
    for (const inventoryGroupBy of ['vendor', 'type', 'stage'] as const) {
      const groups = read({ localProducts, filterType: 'Samples', inventoryGroupBy }).groupedProducts!;
      expect(groups.find(group => group.items.length)?.totalStock).toBe(0.375);
    }
  });

  it('combines purpose, tea type and personal tasting state', () => {
    expect(read({ filterType: 'Samples', teaTypeFilter: 'Oolong', tastingFilter: 'Untasted' }).processedProducts.map(product => product.id)).toEqual(['sample-untasted']);
    expect(read({ filterType: 'Samples', teaTypeFilter: 'Oolong', tastingFilter: 'Tasted' }).processedProducts.map(product => product.id)).toEqual(['sample-tasted']);
  });

  it('keeps the tea type and purpose constraints when searching', () => {
    expect(read({ searchQuery: 'Mountain tea', teaTypeFilter: 'Red', filterType: 'Samples', tastingFilter: 'Untasted' }).processedProducts.map(product => product.id)).toEqual(['red-untasted']);
  });

  it('finds what is only missing, taking a typed zero as an answer', () => {
    const localProducts = [
      tea('bare', { inventoryPurpose: 'working', costAmount: null, pricePerGramUSD: null as unknown as number }),
      tea('zero', { inventoryPurpose: 'working', costAmount: 0, pricePerGramUSD: 0, imageUrl: 'leaf.jpg' }),
      tea('kept', { inventoryPurpose: 'personal', pricePerGramUSD: null as unknown as number, imageUrl: 'leaf.jpg' }),
    ];
    for (const filterType of ['NoCost', 'NoPrice', 'NoPhoto']) {
      expect(read({ localProducts, filterType }).processedProducts.map(product => product.id)).toEqual(['bare']);
    }
  });

  it('drops the old holdings immediately when the rows change during a search', () => {
    const original = [tea('previous', { stockGrams: 80.125 })];
    const refreshed = [tea('current', { stockGrams: 75 })];
    function Capture() {
      const [rows, setRows] = useState(original);
      const { processedProducts } = useInventoryProducts({
        localProducts: rows, inventoryCategory: 'tea', searchQuery: 'Mountain tea', filterType: 'All',
        inventorySortConfig: [], inventoryColumns: [], inventoryGroupBy: 'vendor', supplierOrder: { sort: items => [...items], keep: () => {} }, priceMode: 'retail', isEditMode: false,
      });
      if (rows === original) setRows(refreshed);
      return createElement('p', null, processedProducts.map(product => `${product.id} ${product.stockGrams}`).join(', '));
    }
    expect(renderToStaticMarkup(createElement(Capture))).toBe('<p>current 75</p>');
  });

  it('does not classify unavailable tasting summaries as untasted', () => {
    expect(read({ filterType: 'Samples', teaTypeFilter: 'Oolong', tastingFilter: 'Untasted', summaryStatus: 'loading' }).processedProducts.map(product => product.id)).toEqual(['sample-tasted', 'sample-untasted']);
  });

  it('can combine purchase purpose with a product tasting profile filter', () => {
    const localProducts = [tea('with-profile', { tastingSource: 'owner', tasting: { aroma: ['Orchid'] } }), tea('without-profile')];
    expect(read({ localProducts, filterType: 'Samples', tastingFilter: 'HasProductTasting' }).processedProducts.map(product => product.id)).toEqual(['with-profile']);
    expect(read({ localProducts, filterType: 'Samples', tastingFilter: 'NeedsProductTasting' }).processedProducts.map(product => product.id)).toEqual(['without-profile']);
  });

  it('shows blank and whitespace-only suppliers as Unknown without changing products', () => {
    const localProducts = [tea('blank', { vendor: '' }), tea('whitespace', { vendor: '   ' }), tea('missing')];
    const groups = read({ localProducts }).groupedProducts!;
    expect(groups).toHaveLength(1);
    expect(groups[0].label).toBe('Unknown supplier');
    expect(groups[0].items).toHaveLength(3);
    expect(localProducts[1].vendor).toBe('   ');
  });
});

it('combines short and full Puer group names without losing teas or grams', () => {
  const localProducts = [
    tea('ripe-short', { type: 'Shou', stockGrams: 2000 }),
    tea('ripe-full', { type: 'Shou Puer' as Product['type'], stockGrams: 25464 }),
    tea('raw-short', { type: 'Sheng' }), tea('raw-full', { type: 'Sheng Puer' as Product['type'] }),
  ];
  const groups = read({ localProducts, inventoryGroupBy: 'type' }).groupedProducts ?? [];
  expect(groups.map(group => group.label).sort()).toEqual(['Sheng Puer', 'Shou Puer']);
  const ripe = groups.find(group => group.label === 'Shou Puer')!;
  expect(ripe.items).toHaveLength(2);
  expect(ripe.totalStock).toBe(27464);
  for (const teaTypeFilter of ['Shou', 'Shou Puer']) {
    expect(read({ localProducts, teaTypeFilter }).processedProducts).toHaveLength(2);
  }
});

describe('Stock opens grouped by supplier (2026-11-25)', () => {
  const localProducts = [
    tea('none', { vendor: '' }),
    tea('old-a', { vendor: 'Old Tree Co' }),
    tea('chen-a', { vendor: 'Chen Family' }),
    tea('chen-b', { vendor: 'chen family ' }),
  ];

  it('lists suppliers in the side bar order, one group per supplier whatever the capitals', () => {
    const order = ['Old Tree Co', 'Chen Family', 'Unknown'];
    const supplierOrder = { sort: <T,>(items: readonly T[], nameOf: (item: T) => string) => [...items].sort((a, b) => order.indexOf(nameOf(a)) - order.indexOf(nameOf(b))), keep: () => {} };
    const groups = read({ localProducts, supplierOrder }).groupedProducts!;
    expect(groups.map(group => group.label)).toEqual(['Old Tree Co', 'Chen Family', 'Unknown supplier']);
    expect(groups[1].items.map(product => product.id).sort()).toEqual(['chen-a', 'chen-b']);
  });

  it('keeps Stage and None as real choices', () => {
    expect(read({ localProducts, inventoryGroupBy: 'stage' }).groupedProducts!.every(group => group.lifecycle)).toBe(true);
    expect(read({ localProducts, inventoryGroupBy: 'none' }).groupedProducts).toBeNull();
  });
});
