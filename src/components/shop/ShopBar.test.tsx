import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { ShopBar, type ShopBarFilters, type ShopBarHead } from './ShopBar';

vi.mock('../../admin/hooks/useRates', () => ({ useRates: () => ({ data: [] }) }));

// The menu opens through a portal, which a server render has no document for.
vi.mock('../shared/AnchoredMenu', () => ({
  AnchoredMenu: ({ trigger }: { trigger: (props: object) => React.ReactNode }) => <>{trigger({})}</>,
}));

const noop = () => {};
const choice = (name: string, currentLabel: string) => ({ name, current: '', currentLabel, changed: false, options: [{ id: '', label: currentLabel }], pick: noop });

const filters = (over: Partial<ShopBarFilters> = {}): ShopBarFilters => ({
  type: choice('Type', 'All'),
  sort: choice('Sort', 'Featured'),
  saved: { on: false, set: noop },
  search: { text: '', set: noop },
  weight: { value: 50, set: noop },
  ...over,
});

const head = (over: Partial<ShopBarHead> = {}): ShopBarHead => ({
  tabs: [{ id: 'tea', label: 'Tea' }, { id: 'teaware', label: 'Teaware' }, { id: 'collection', label: 'Kept' }],
  activeTab: 'tea',
  onTab: noop,
  cart: { count: 2, open: noop },
  ...over,
});

describe('ShopBar', () => {
  it('rests as one row: shelves, search, filters, the price chip and the cart', () => {
    const html = renderToStaticMarkup(<ShopBar head={head()} filters={filters()} />);

    expect(html.indexOf('>Tea<')).toBeLessThan(html.indexOf('>Teaware<'));
    expect(html.indexOf('>Teaware<')).toBeLessThan(html.indexOf('>Kept<'));
    expect(html).toContain('aria-label="Search teas"');
    expect(html).toContain('aria-label="Filters"');
    expect(html).toContain('aria-label="Open shopping cart"');
    expect(html).toMatch(/aria-label="Prices in \w+, for 50 grams"/);
    expect(html).toContain('data-open="false"');
    // The search field is not there until its drawer is opened.
    expect(html).not.toContain('type="search"');
    expect(html).not.toContain('overflow-x-auto');
  });

  it('counts the filters that are on, on the mark', () => {
    const html = renderToStaticMarkup(
      <ShopBar head={head()} filters={filters({ type: { ...choice('Type', 'Oolong'), changed: true }, saved: { on: true, set: noop } })} />,
    );
    expect(html).toMatch(/aria-label="Filters".*?>2<\/span>/s);
  });

  it('offers the tags beside the tea shelf\u2019s filters, and not over teaware', () => {
    const tagged = head({ tag: { ...choice('Tag', 'Liu Bao'), changed: true } });
    expect(renderToStaticMarkup(<ShopBar head={tagged} filters={filters()} />)).toContain('aria-label="Tag: Liu Bao"');
    expect(renderToStaticMarkup(<ShopBar head={tagged} />)).not.toContain('Tag: Liu Bao');
  });

  it('offers the owner the unpublished view and nobody else', () => {
    const owner = renderToStaticMarkup(<ShopBar head={head({ review: { unpublished: false, set: noop } })} filters={filters()} />);
    expect(owner).toContain('aria-label="Show unpublished"');
    expect(renderToStaticMarkup(<ShopBar head={head()} filters={filters()} />)).not.toContain('Unpublished');
  });

  it('opens the Likes shelf on its collections, with New only when one can be made', () => {
    const saved = { options: [{ id: '', label: 'All kept' }, { id: 'evening', label: 'Evening teas' }], active: 'evening', pick: noop };
    const guest = renderToStaticMarkup(<ShopBar head={head({ activeTab: 'collection', saved: { ...saved, options: saved.options.slice(0, 1), active: '' } })} />);
    expect(guest).toContain('data-open="true"');
    expect(guest).toContain('All kept');
    expect(guest).not.toContain('aria-label="New collection"');
    // No list is showing, so there is nothing to search or filter.
    expect(guest).not.toContain('aria-label="Search teas"');
    expect(guest).not.toContain('aria-label="Filters"');

    const member = renderToStaticMarkup(<ShopBar head={head({ activeTab: 'collection', saved: { ...saved, make: noop } })} />);
    expect(member).toMatch(/aria-pressed="true"><span>Evening teas/);
    expect(member).toContain('aria-label="New collection"');
  });

  it('on a storefront has no shelves or cart, and keeps the list controls', () => {
    const html = renderToStaticMarkup(<ShopBar filters={filters()} />);
    expect(html).not.toContain('role="tablist"');
    expect(html).not.toContain('aria-label="Open shopping cart"');
    expect(html).toContain('aria-label="Search teas"');
  });
});
