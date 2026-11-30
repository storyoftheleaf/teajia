import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';
import { ArrowUpRight, RefreshCw } from 'lucide-react';
import type { Product } from '../types';
import { useRates } from '../hooks/useAdminData';
import { inventoryMetrics, type NamedValue } from '../lib/inventoryMetrics';
import { dashboardStockSignals } from '../lib/dashboardSignals';
import { fmtRecordDollars } from '../../utils/formatNumber';
import { api, getTokenClaims } from '../../lib/api';
import { useAppStore } from '../../lib/store';
import { useStepParam } from '../../hooks/useStepParam';
import { TYPOGRAPHY_CLASSES as T } from '../../designTokens';
import { SubHead } from './IndexRow';
import { TodayList, type StockRow } from './today/TodayList';

interface WeeklyRevenue { week: string; revenue: number; order_count: number }
interface InventoryAlert { id: string; product_name: string; stock_grams: number; last_sold_at: string | null }
interface RevenueData { weekly_revenue: WeeklyRevenue[]; inventory_age_alerts: InventoryAlert[] }
interface Customer { id: string; name: string; lifetime_usd: number; last_order_at?: string }
interface RFMData { top10: Customer[]; lapsed: Customer[]; new_this_month: Customer[] }

const linkRow = 'flex min-h-tap items-center justify-between gap-4 border-b border-tea-border py-3 text-left transition-colors last:border-b-0 hover:text-tea-gold focus-visible:outline focus-visible:outline-2 focus-visible:outline-tea-gold';

function ReadState({ failed, loading, retry }: { failed: boolean; loading: boolean; retry: () => void }) {
  if (failed) return <div className="flex flex-wrap items-center gap-3 py-4 text-tea-text-sec"><p className={T.bodyLight}>This part couldn’t load.</p><button onClick={retry} className={`tap-target underline underline-offset-4 ${T.link}`}>Try again</button></div>;
  if (loading) return <p role="status" className={`${T.bodyLight} py-4 text-tea-text-dim`}>Loading…</p>;
  return null;
}

function Breakdown({ title, values }: { title: string; values: NamedValue[] }) {
  return <div className="min-w-0"><h3 className={`${T.h3} mb-3`}>{title}</h3>{values.length ? values.map(item => <div key={item.name} className="flex flex-wrap justify-between gap-2 border-b border-tea-border py-3"><span className={`${T.link} break-words`}>{item.name}</span><span className={`${T.mono} text-tea-text-sec`}>{fmtRecordDollars(item.value)}</span></div>) : <p className={`${T.bodyLight} text-tea-text-dim`}>No stock to summarise.</p>}</div>;
}

/** One quiet line that folds its part open under it; the open fold is a step in the address. */
function Fold({ id, title, open, onToggle, children }: { id: string; title: string; open: boolean; onToggle: (id: string) => void; children: React.ReactNode }) {
  return <>
    <SubHead small title={title} folded={!open} onFold={() => onToggle(id)} />
    {open && <li className="border-b border-tea-border px-3 pb-6 pt-3">{children}</li>}
  </>;
}

/**
 * Today: what waits on the owner, longest first, each thing done on its own
 * row (TodayList). The numbers, the people and the stock value fold away at
 * the foot, one line each. Edge to edge, like a ledger page.
 */
export const DashboardView = ({ products = [], isLoading }: { products?: Product[]; isLoading: boolean }) => {
  const activeAccountId = useAppStore(s => s.activeAccountId);
  const userScope = getTokenClaims()?.sub ?? 'anonymous';
  const scope = [activeAccountId ?? 'no-account', userScope];
  const [open, setOpen] = useStepParam('open');
  const toggle = (id: string) => setOpen(open === id ? null : id);
  const { data: rates = [], isLoading: ratesLoading } = useRates();
  const attention = useQuery({ queryKey: ['dashboard-attention', ...scope], queryFn: () => api.attention.list(), staleTime: 60_000, refetchOnMount: 'always', retry: false });
  const revenue = useQuery({ queryKey: ['dashboard-revenue', ...scope], queryFn: async () => await api.analytics.revenue() as RevenueData, staleTime: 60_000, retry: false });
  const customers = useQuery({ queryKey: ['dashboard-rfm', ...scope], queryFn: async () => await api.analytics.rfm() as RFMData, staleTime: 60_000, retry: false });
  const metrics = useMemo(() => inventoryMetrics(products, rates), [products, rates]);
  const signals = useMemo(() => dashboardStockSignals(products), [products]);
  const stock = useMemo<StockRow[]>(() => [
    ...signals.recheck.map(product => ({ product, word: 'Stock', note: product.stockKnownAt ? 'Check what is on hand' : 'Never counted' })),
    ...signals.low.map(product => ({ product, word: 'Low', note: `${product.stockGrams} g on hand` })),
  ], [signals]);
  const weeks = revenue.data?.weekly_revenue ?? [];
  const salesTotal = weeks.reduce((total, w) => total + w.revenue, 0);
  const orderCount = weeks.reduce((total, w) => total + w.order_count, 0);
  const omitted = Array.from(metrics.costlessCurrencies.values()).reduce((sum, count) => sum + count, 0);
  const refresh = () => { void attention.refetch(); void revenue.refetch(); void customers.refetch(); };
  const refreshing = attention.isFetching || revenue.isFetching || customers.isFetching;
  const items = attention.isSuccess ? attention.data.items : [];
  const clear = attention.isSuccess && items.length === 0 && !isLoading && stock.length === 0;
  const resting = revenue.data?.inventory_age_alerts ?? [];

  return <>
    <header className="sticky top-0 z-sticky flex min-h-16 flex-wrap items-center justify-between gap-3 border-b border-tea-border bg-tea-bg/90 px-4 py-3 backdrop-blur-md md:px-6">
      <h1 className={`${T.h2} text-tea-text`}>Today</h1>
      <button type="button" onClick={refresh} disabled={refreshing} className={`tap-target flex items-center gap-2 text-tea-text-sec disabled:opacity-50 ${T.link}`}><RefreshCw size={14} className={refreshing ? 'animate-spin' : ''} aria-hidden="true" />Refresh</button>
    </header>
    <div className="pb-nav-gap-lg text-tea-text">
      <section aria-label="What needs you">
        {(attention.isError || attention.isPending) && <div className="px-4 md:px-6"><ReadState failed={attention.isError} loading={attention.isPending} retry={() => void attention.refetch()} /></div>}
        {clear && <p className={`${T.bodyLight} border-b border-tea-border px-4 py-8 text-center text-tea-text-sec md:px-6`}>Nothing is waiting on you.</p>}
        {(items.length > 0 || stock.length > 0) && <TodayList items={items} stock={stock} products={products} open={open} setOpen={setOpen} />}
      </section>

      <ul className="mt-10 border-t border-tea-border" aria-label="The shop">
        <Fold id="glance" title="The business at a glance" open={open === 'glance'} onToggle={toggle}>
          <dl className="grid grid-cols-2 gap-x-5 gap-y-6 lg:grid-cols-4">
            {[['Sales · 26 weeks', revenue.isSuccess ? fmtRecordDollars(salesTotal) : '—'], ['Orders · 26 weeks', revenue.isSuccess ? String(orderCount) : '—'], ['Stock at cost', isLoading || ratesLoading ? '—' : fmtRecordDollars(metrics.totalCostUSD)], ['Retail value', isLoading ? '—' : fmtRecordDollars(metrics.totalRetailUSD)]].map(([label, value]) => <div key={label} className="min-w-0"><dt className={`${T.label} text-tea-text-dim`}>{label}</dt><dd className="num mt-2 break-words text-ui-22 text-tea-text">{value}</dd></div>)}
          </dl>
          {!isLoading && !ratesLoading && omitted > 0 && <p className={`${T.bodyLight} mt-4 text-tea-text-sec`}>{omitted} {omitted === 1 ? 'tea has' : 'teas have'} no {Array.from(metrics.costlessCurrencies.keys()).join(', ')} rate. <Link to="/admin/currency" className="underline underline-offset-4">Set a rate</Link></p>}
          <ReadState failed={revenue.isError} loading={revenue.isPending} retry={() => void revenue.refetch()} />
          {revenue.isSuccess && weeks.length > 0 && <div className="mt-5 h-40 min-w-0" aria-label="Fulfilled sales by invoice week"><ResponsiveContainer width="100%" height="100%"><LineChart data={weeks} margin={{ top: 10, right: 10, left: 0, bottom: 5 }}><XAxis dataKey="week" stroke="var(--tea-text-dim)" fontSize={10} tickLine={false} axisLine={false} /><YAxis width={48} stroke="var(--tea-text-dim)" fontSize={10} tickLine={false} axisLine={false} tickFormatter={v => `$${v}`} /><Tooltip contentStyle={{ background: 'var(--tea-surface)', borderColor: 'var(--tea-border)', color: 'var(--tea-text)' }} formatter={(v: number) => [fmtRecordDollars(v), 'Sales']} /><Line dataKey="revenue" stroke="var(--tea-gold)" strokeWidth={1.5} dot={weeks.length === 1} /></LineChart></ResponsiveContainer></div>}
        </Fold>
        <Fold id="people" title="People to reconnect with" open={open === 'people'} onToggle={toggle}>
          <ReadState failed={customers.isError} loading={customers.isPending} retry={() => void customers.refetch()} />
          {customers.isSuccess && <div className="grid gap-7 md:grid-cols-2">{[{ title: 'It’s been a while', people: customers.data.lapsed }, { title: 'First orders', people: customers.data.new_this_month }].map(group => <div key={group.title} className="min-w-0"><h3 className={T.h3}>{group.title}</h3>{group.people.length === 0 ? <p className={`${T.bodyLight} mt-3 text-tea-text-dim`}>Nobody right now.</p> : <div className="mt-2">{group.people.slice(0, 6).map(person => <Link key={person.id} to={`/admin/people/${encodeURIComponent(person.id)}`} className={linkRow}><span className={`${T.link} break-words`}>{person.name}</span><ArrowUpRight size={15} className="shrink-0" aria-hidden="true" /></Link>)}</div>}</div>)}</div>}
        </Fold>
        {resting.length > 0 && <Fold id="resting" title="Worth revisiting" open={open === 'resting'} onToggle={toggle}>
          {resting.map(p => <Link key={p.id} to={`/admin/stock?panel=${encodeURIComponent(p.id)}`} className={linkRow}><span className={`${T.link} min-w-0 break-words`}>{p.product_name}<span className={`${T.accountMeta} mt-1 block text-tea-text-dim`}>{p.last_sold_at ? 'No sale in 90+ days' : 'No recorded sale'} · {p.stock_grams} g on hand</span></span><ArrowUpRight size={15} className="shrink-0" aria-hidden="true" /></Link>)}
        </Fold>}
        <Fold id="value" title="Where the stock value sits" open={open === 'value'} onToggle={toggle}>
          {isLoading || ratesLoading ? <p className={T.bodyLight}>Loading…</p> : <div className="grid gap-7 md:grid-cols-3"><Breakdown title="Cost by currency" values={metrics.currencyExposure} /><Breakdown title="Retail by region" values={metrics.regionValue} /><Breakdown title="Retail by tea type" values={metrics.typeValue} /></div>}
        </Fold>
      </ul>
    </div>
  </>;
};
