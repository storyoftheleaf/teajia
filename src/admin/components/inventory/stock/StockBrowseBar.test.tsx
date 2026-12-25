import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { StockBrowseBar, activeStockChoices } from './StockBrowseBar';

const views = [
  { value: 'default-all', label: 'All', filter: 'All' },
  { value: 'default-samples', label: 'Samples', filter: 'Samples' },
];
const base = { tea: true, type: '', types: ['Oolong'], supplier: '', suppliers: ['SongYun'], view: 'default-all', views, tasting: '' };
const noop = () => {};
const render = (overrides: Partial<typeof base> & { placeSwitch?: boolean }, onClearAll?: () => void) => renderToStaticMarkup(
  <StockBrowseBar {...base} {...overrides} onType={noop} onSupplier={noop} onView={noop} onTasting={noop} onClearAll={onClearAll} />,
);

describe('stock filters say what they are hiding', () => {
  it('keeps saved selling views when the path buttons replace built-in choices', () => {
    const html = render({ placeSwitch: true, views: [
      ...views,
      { value: 'default-forsale', label: 'Shop stock', filter: 'Working' },
      { value: 'custom-legacy-selling', label: 'My selling list', filter: 'ForSale' },
    ] });
    expect(html).not.toContain('default-forsale');
    expect(html).toContain('My selling list');
  });

  it('names every narrowing choice in plain words', () => {
    expect(activeStockChoices({ ...base, view: 'default-samples', supplier: 'SongYun', type: 'Oolong', tasting: 'Untasted' }))
      .toEqual(['Stock: Samples', 'Type: Oolong', 'Supplier: SongYun', 'Tasting: To taste']);
    expect(activeStockChoices(base)).toEqual([]);
  });

  it('offers Clear all only while something narrows the list', () => {
    expect(render({ view: 'default-samples' }, noop)).toContain('Showing only Stock: Samples');
    expect(render({ view: 'default-samples' }, noop)).toContain('Clear all');
    expect(render({}, noop)).not.toContain('Clear all');
  });

  it('puts how many wait beside Needs you, and never calls it a filter', () => {
    const needs = [...views, { value: 'stock-needs', label: 'Needs you', filter: 'Needs' }];
    const html = renderToStaticMarkup(<StockBrowseBar {...base} placeSwitch view="stock-needs" views={needs} needsCount={7} onType={noop} onSupplier={noop} onView={noop} onTasting={noop} />);
    expect(html).toContain('Needs you<span>7</span>');
    expect(activeStockChoices({ ...base, view: 'stock-needs', views: needs })).toEqual([]);
  });
});
