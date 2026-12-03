import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({ failed: false, alerts: [] as unknown[], products: [] as unknown[], productsLoaded: true }));
vi.mock('../../../lib/store', () => ({ useAppStore: () => 'account-test' }));
vi.mock('../../../lib/api', () => ({ getTokenClaims: () => ({ sub: 'owner-test' }), api: { analytics: { revenue: vi.fn(), rfm: vi.fn() } } }));
vi.mock('../../hooks/useAdminData', () => ({
  useRates: () => ({ data: [{ currency: 'USD', rateToUSD: 1 }], isLoading: false }),
  useProducts: () => ({ data: state.products, isLoading: !state.productsLoaded, isSuccess: state.productsLoaded }),
}));
vi.mock('../Toast', () => ({ useToast: () => ({ showToast: vi.fn() }) }));
vi.mock('@tanstack/react-query', () => ({
  useQueryClient: () => ({ invalidateQueries: vi.fn() }),
  useQuery: ({ queryKey }: { queryKey: string[] }) => {
    expect(queryKey.slice(1)).toEqual(['account-test', 'owner-test']);
    return { isError: state.failed, isPending: false, isFetching: false, isSuccess: !state.failed, refetch: vi.fn(), data: queryKey[0] === 'shop-revenue' ? { weekly_revenue: [], inventory_age_alerts: state.alerts } : { lapsed: [], new_this_month: [], top10: [] } };
  },
}));
import { ShopFolds, ShopWaiting } from './ShopToday';

const folds = (path = '/account') => renderToStaticMarkup(<MemoryRouter initialEntries={[path]}><ShopFolds /></MemoryRouter>);
const waiting = (items: unknown[] = [], path = '/account') => renderToStaticMarkup(<MemoryRouter initialEntries={[path]}><ShopWaiting items={items as never[]} open="" setOpen={() => {}} /></MemoryRouter>);

beforeEach(() => { state.failed = false; state.alerts = []; state.products = []; state.productsLoaded = true; });

describe("The owner's Today on Your Table", () => {
  it('says once that nothing waits, and keeps the shop folded', () => {
    expect(waiting()).toContain('Nothing is waiting on you.');
    const html = folds();
    expect(html).toContain('The business at a glance');
    expect(html).toContain('People to reconnect with');
    expect(html).toContain('Where the stock value sits');
  });

  it('does not claim an empty day before the stock has been read', () => {
    state.productsLoaded = false;
    expect(waiting()).not.toContain('Nothing is waiting on you.');
  });

  it('offers Try again on a failed read', () => {
    state.failed = true;
    expect(folds('/account?fold=people')).toContain('Try again');
  });

  it('puts the move on the row: a payment report carries its own Confirm, not a link away', () => {
    const html = waiting([{ kind: 'claim', id: 'pay-1', person: 'Mei', invoice_id: 'inv-1', invoice_number: 'TJ-10', amount_usd: 64, method: 'Wise', label: 'Mei reports paying $64.00 on TJ-10', meta: 'waiting 2 days', waiting_since: new Date().toISOString(), href: '/admin/activity?tab=orders&search=TJ-10' }]);
    expect(html).toContain('Confirm $64');
    expect(html).toContain('says they sent $64.00 · by Wise');
    expect(html).not.toContain('href="/admin/activity');
  });

  it('sorts the teas to count by supplier, one line each, and by kind from the address', () => {
    const tea = (id: string, vendor: string, type: string, extra = {}) => ({ id, productName: id, vendor, type, status: 'Active', stockGrams: 100, lowStockThreshold: 0, stockKnownAt: '2026-09-01', stockVerifiedAt: null, ...extra });
    state.products = [tea('a', 'Lao Tongzhi', 'Shou Puer'), tea('b', 'Lao Tongzhi', 'Oolong'), tea('c', 'Lidia', 'Oolong'), tea('counted', 'Lidia', 'Oolong', { stockVerifiedAt: '2026-11-28' })];
    const html = waiting();
    expect(html).toContain('To count');
    expect(html).toContain('Lao Tongzhi');
    expect(html).toContain('Count 2');
    expect(html).toContain('Count 1');
    const byKind = waiting([], '/account?count_by=type');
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
