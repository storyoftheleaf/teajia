import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({ failed: false, attention: [] as unknown[], alerts: [] as unknown[], products: [] as unknown[] }));
vi.mock('../../lib/store', () => ({ useAppStore: () => 'account-test' }));
vi.mock('../../lib/api', () => ({ getTokenClaims: () => ({ sub: 'owner-test' }), api: { attention: { list: vi.fn() }, analytics: { revenue: vi.fn(), rfm: vi.fn() } } }));
vi.mock('../hooks/useAdminData', () => ({ useRates: () => ({ data: [{ currency: 'USD', rateToUSD: 1 }], isLoading: false }) }));
vi.mock('./Toast', () => ({ useToast: () => ({ showToast: vi.fn() }) }));
vi.mock('@tanstack/react-query', () => ({
  useQueryClient: () => ({ invalidateQueries: vi.fn() }),
  useQuery: ({ queryKey }: { queryKey: string[] }) => {
    expect(queryKey.slice(1)).toEqual(['account-test', 'owner-test']);
    return { isError: state.failed, isPending: false, isFetching: false, isSuccess: !state.failed, refetch: vi.fn(), data: queryKey[0] === 'dashboard-attention' ? { items: state.attention } : queryKey[0] === 'dashboard-revenue' ? { weekly_revenue: [], inventory_age_alerts: state.alerts } : { lapsed: [], new_this_month: [], top10: [] } };
  },
}));
import { DashboardView } from './DashboardView';
const render = (path = '/admin/dashboard') => renderToStaticMarkup(<MemoryRouter initialEntries={[path]}><DashboardView products={state.products as never[]} isLoading={false} /></MemoryRouter>);

beforeEach(() => { state.failed = false; state.attention = []; state.alerts = []; state.products = []; });
describe('Today', () => {
  it('says once that nothing waits, and keeps the shop folded at the foot', () => {
    const html = render();
    expect(html).toContain('Nothing is waiting on you.');
    expect(html).toContain('The business at a glance');
    expect(html).not.toContain('Fulfilled invoice line items');
  });
  it('does not claim an empty day after a failed read', () => {
    state.failed = true;
    const html = render();
    expect(html).toContain('Try again');
    expect(html).not.toContain('Nothing is waiting on you.');
  });
  it('puts the move on the row: a payment report carries its own Confirm, not a link away', () => {
    state.attention = [{ kind: 'claim', id: 'pay-1', person: 'Mei', invoice_id: 'inv-1', invoice_number: 'TJ-10', amount_usd: 64, method: 'Wise', label: 'Mei reports paying $64.00 on TJ-10', meta: 'waiting 2 days', waiting_since: new Date().toISOString(), href: '/admin/activity?tab=orders&search=TJ-10' }];
    const html = render();
    expect(html).toContain('Confirm $64');
    expect(html).toContain('says they sent $64.00 · by Wise');
    expect(html).not.toContain('href="/admin/activity');
  });
  it('groups the day and shows three a group, the rest behind one line', () => {
    state.attention = ['A', 'B', 'C', 'D', 'E'].map(person => ({ kind: 'claim', id: `pay-${person}`, person, invoice_id: `inv-${person}`, amount_usd: 10, label: '', meta: null, waiting_since: new Date().toISOString(), href: '/' }));
    const html = render();
    expect(html).toContain('Payments to confirm');
    expect(html).toContain('2 more');
    expect(html).toContain('today-claim-pay-C');
    expect(html).not.toContain('today-claim-pay-D');
  });
  it('sorts the teas to count by supplier, one line each, and by kind from the address', () => {
    const tea = (id: string, vendor: string, type: string, extra = {}) => ({ id, productName: id, vendor, type, status: 'Active', stockGrams: 100, lowStockThreshold: 0, stockKnownAt: '2026-09-01', stockVerifiedAt: null, ...extra });
    state.products = [tea('a', 'Lao Tongzhi', 'Shou Puer'), tea('b', 'Lao Tongzhi', 'Oolong'), tea('c', 'Lidia', 'Oolong'), tea('counted', 'Lidia', 'Oolong', { stockVerifiedAt: '2026-11-28' })];
    const html = render();
    expect(html).toContain('To count');
    expect(html).toContain('Lao Tongzhi');
    expect(html).toContain('Count 2');
    expect(html).toContain('Count 1');
    const byKind = render('/admin/dashboard?count_by=type');
    expect(byKind).toContain('today-count-by-oolong');
    expect(byKind).toContain('today-count-by-shou puer');
  });
  it('keeps age alerts in their fold, opened from the address', () => {
    state.alerts = [{ id: 'tea', product_name: 'An old tea', stock_grams: 100, last_sold_at: null }];
    expect(render()).not.toContain('An old tea');
    const html = render('/admin/dashboard?open=resting');
    expect(html).toContain('An old tea');
    expect(html).toContain('No recorded sale');
  });
});
