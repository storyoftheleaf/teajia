import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({ failed: false, alerts: [] as unknown[], products: [] as unknown[], productsLoaded: true, costless: 0 }));
vi.mock('../../../lib/store', () => ({ useAppStore: () => 'account-test' }));
vi.mock('../../../lib/api', () => ({ getTokenClaims: () => ({ sub: 'owner-test' }), api: { analytics: { revenue: vi.fn(), rfm: vi.fn() } } }));
vi.mock('../../hooks/useAdminData', () => ({
  useRates: () => ({ data: [{ currency: 'USD', rateToUSD: 1 }], isLoading: false }),
  useProducts: () => ({ data: state.products, isLoading: !state.productsLoaded, isSuccess: state.productsLoaded }),
  useCustomers: () => ({ data: [] }),
}));
vi.mock('../../../lib/teaCompassStore', () => ({ useTeaCompassStore: (select: (s: { entries: unknown[] }) => unknown) => select({ entries: [] }) }));
vi.mock('../../../components/AccountPanel/ledger/LedgerCostAsks', () => ({ useNeedsCost: () => ({ data: { total: state.costless, teas: [] } }) }));
vi.mock('../Toast', () => ({ useToast: () => ({ showToast: vi.fn() }) }));
vi.mock('@tanstack/react-query', () => ({
  useQueryClient: () => ({ invalidateQueries: vi.fn() }),
  useQuery: ({ queryKey }: { queryKey: string[] }) => {
    expect(queryKey.slice(1)).toEqual(['account-test', 'owner-test']);
    return { isError: state.failed, isPending: false, isFetching: false, isSuccess: !state.failed, refetch: vi.fn(), data: queryKey[0] === 'shop-revenue' ? { weekly_revenue: [], inventory_age_alerts: state.alerts } : { lapsed: [], new_this_month: [], top10: [] } };
  },
}));
import { ShelfList, ShelfWords, ShopFolds } from './ShopToday';

const folds = (path = '/account') => renderToStaticMarkup(<MemoryRouter initialEntries={[path]}><ShopFolds /></MemoryRouter>);
const draw = (part: React.ReactElement, path = '/account') => renderToStaticMarkup(<MemoryRouter initialEntries={[path]}>{part}</MemoryRouter>);
const count = (path?: string) => draw(<ShelfList part="count" open="" setOpen={() => {}} />, path);

beforeEach(() => { state.failed = false; state.alerts = []; state.products = []; state.productsLoaded = true; state.costless = 0; });

describe("The owner's Today on Your Table", () => {
  const tea = (id: string, vendor: string, type: string, extra = {}) => ({ id, productName: id, vendor, type, status: 'Active', stockGrams: 100, lowStockThreshold: 0, stockKnownAt: '2026-09-01', stockVerifiedAt: null, ...extra });

  it('keeps the shop folded', () => {
    const html = folds();
    expect(html).toContain('The business at a glance');
    expect(html).toContain('People to reconnect with');
    expect(html).toContain('Where the stock value sits');
  });

  it('says the shelf in a word each, every one leading somewhere', () => {
    state.products = [tea('a', 'V1', 'Shou Puer'), tea('b', 'V1', 'Oolong')];
    state.costless = 3;
    const curate = [
      { id: 'arrival', title: 'Arrivals to approve', names: ['A'], more: true, count: 12 },
      { id: 'taste', title: 'Samples to taste', names: ['B'], more: true, count: 14 },
      { id: 'reach', title: 'Suppliers to reach', names: ['C'], more: false, count: 1 },
      { id: 'photo', title: 'Needs photos', names: ['E'], more: true, count: 22 },
      { id: 'cost', title: 'No cost', names: ['D'], more: true, count: 9 },
    ] as never[];
    const html = draw(<ShelfWords curate={curate} ownsStock setPart={() => {}} />);
    expect(html).toContain('2 to count');
    expect(html).toContain('3 no cost yet');
    expect(html).toContain('14 to taste');
    expect(html).toContain('href="/admin/stock?view=needs"');
    expect(html).not.toContain('group=arrival');
    expect(html).toContain('/admin/people?tab=sources&amp;reach=none');
    expect(html).toContain('/admin/stock?view=needs&amp;for=photo');
    expect(html).not.toContain('9 '); // the cost asks are said once, by the shop itself
    const seller = draw(<ShelfWords curate={[]} ownsStock={false} setPart={() => {}} />);
    expect(seller).not.toContain('to count');
  });

  it('does not claim an empty shelf before the stock has been read', () => {
    state.productsLoaded = false;
    expect(count()).not.toContain('Nothing left here.');
    state.productsLoaded = true;
    expect(count()).toContain('Nothing left here.');
  });

  it('offers Try again on a failed read', () => {
    state.failed = true;
    expect(folds('/account?fold=people')).toContain('Try again');
  });

  it('sorts the teas to count by supplier, one line each, and by kind from the address', () => {
    state.products = [tea('a', 'V1', 'Shou Puer'), tea('b', 'V1', 'Oolong'), tea('c', 'V2', 'Oolong'), tea('counted', 'V2', 'Oolong', { stockVerifiedAt: '2026-11-28' })];
    const html = count();
    expect(html).toContain('V1');
    expect(html).toContain('Count 2');
    expect(html).toContain('Count 1');
    const byKind = count('/account?count_by=type');
    expect(byKind).toContain('today-count-by-oolong');
    expect(byKind).toContain('today-count-by-shou puer');
  });

  it('keeps age alerts in their fold, opened from the address', () => {
    state.alerts = [{ id: 'tea', product_name: 'An old tea', stock_grams: 100, last_sold_at: null }];
    expect(folds()).not.toContain('An old tea');
    const html = folds('/account?fold=resting');
    expect(html).toContain('An old tea');
    expect(html).toContain('No recorded sale');
  });
});
