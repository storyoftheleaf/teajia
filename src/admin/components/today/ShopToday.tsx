// The owner's shop on Your Table (Adrian, 2026-12-02: Today folds into Your
// Table): the shelf (teas to count, running low, no cost yet, and Curate's
// waiting groups, one quiet word each) and, folded one line each, the numbers,
// the people and the stock value. What waits on the owner in person is in Your
// Table's piles (src/components/AccountPanel/ledger/PileDesk.tsx).
import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowUpRight } from 'lucide-react';
import type { Product } from '../../types';
import type { WaitingSummaryRow } from '../../../../shared/needsYou/kinds';
import { useNeedsCost } from '../../../components/AccountPanel/ledger/LedgerCostAsks';
import { useProducts, useRates } from '../../hooks/useAdminData';
import { inventoryMetrics, type NamedValue } from '../../lib/inventoryMetrics';
import { dashboardStockSignals } from '../../lib/dashboardSignals';
import { fmtRecordDollars } from '../../../utils/formatNumber';
import { api, getTokenClaims } from '../../../lib/api';
import { useAppStore } from '../../../lib/store';
import { useStepParam } from '../../../hooks/useStepParam';
import { TYPOGRAPHY_CLASSES as T } from '../../../designTokens';
import { SubHead } from '../IndexRow';
import { TodayList, type StockRow } from './TodayList';
import type { WeeklyRevenue } from './SalesChart';

const SalesChart = React.lazy(() => import('./SalesChart'));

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

function useScope() {
  const activeAccountId = useAppStore(s => s.activeAccountId);
  return [activeAccountId ?? 'no-account', getTokenClaims()?.sub ?? 'anonymous'];
}

/** The parts of the shelf worked through on Your Table itself; the rest open where they live. */
export type ShelfPart = 'count' | 'low' | 'cost';

/** Curate's Waiting groups as the shelf says them. `cost` is asked on Your Table and `decide` sits in To settle. */
const SHELF_WORDS: Partial<Record<WaitingSummaryRow['id'], string>> = {
  arrival: 'arrivals', taste: 'to taste', stock: 'to put in Stock', amount: 'with no amount', writeup: 'to write up', entry: 'pages to write', priced: 'to price',
  photo: 'need photos', public: 'ready to publish', found: 'found for you', shared: 'shared with you', imports: 'imports to finish', todo: 'to-dos', reach: 'suppliers to reach',
};

/** Where each of them is answered. The rest are read in Curate's Waiting, whose groups count a tea once. */
const NEEDS_YOU = '/admin/stock?view=needs';
const SHELF_HREFS: Partial<Record<WaitingSummaryRow['id'], string>> = {
  arrival: NEEDS_YOU, taste: NEEDS_YOU, found: NEEDS_YOU, shared: NEEDS_YOU, imports: NEEDS_YOU, todo: NEEDS_YOU, reach: '/admin/people?tab=sources&reach=none',
};

function useStockSignals() {
  const query = useProducts();
  const products = query.data ?? [];
  const signals = useMemo(() => dashboardStockSignals(products), [products]);
  return { products, signals, loaded: query.isSuccess };
}

function StockWords({ setPart }: { setPart: (part: ShelfPart) => void }) {
  const { signals } = useStockSignals();
  const needs = useNeedsCost();
  const costless = Math.max(needs.data?.total ?? 0, needs.data?.teas?.length ?? 0);
  const words: Array<[ShelfPart, number, string]> = [['count', signals.recheck.length, 'to count'], ['cost', costless, 'no cost yet'], ['low', signals.low.length, 'running low']];
  return <>{words.filter(([, count]) => count > 0).map(([part, count, word]) => (
    <button key={part} type="button" className="btn-quiet" data-testid={`shelf-${part}`} onClick={() => setPart(part)}>{count} {word}</button>
  ))}</>;
}

/** The stock backlog, kept quiet: a word each, opening here or in Curate. Nothing on it is counted as waiting on the owner. */
export function ShelfWords({ curate, ownsStock, setPart }: { curate: WaitingSummaryRow[]; ownsStock: boolean; setPart: (part: ShelfPart) => void }) {
  return (
    <div className="-mx-2 flex flex-wrap" data-testid="shelf-words">
      {ownsStock && <StockWords setPart={setPart} />}
      {curate.filter(row => SHELF_WORDS[row.id] && (row.count ?? row.names.length) > 0).map(row => (
        <Link key={row.id} to={SHELF_HREFS[row.id] ?? `/admin/compass?tab=library&show=waiting&group=${row.id}`} className="btn-quiet">{row.count != null ? `${row.count} ${SHELF_WORDS[row.id]}` : row.title}</Link>
      ))}
    </div>
  );
}

/** One part of the shelf, worked through in place: the teas to count, or the ones running low. */
export function ShelfList({ part, open, setOpen }: { part: 'count' | 'low'; open: string; setOpen: (value: string | null) => void }) {
  const { products, signals, loaded } = useStockSignals();
  const stock = useMemo<StockRow[]>(() => signals.low.map(product => ({ product, word: 'Low', note: `${product.stockGrams} g on hand` })), [signals]);
  if (!loaded) return <p className={`${T.bodyLight} py-6 text-tea-text-sec`}>Opening…</p>;
  if ((part === 'count' ? signals.recheck : stock).length === 0) return <p className={`${T.bodyLight} py-6 text-tea-text-sec`}>Nothing left here.</p>;
  return <TodayList part={part} toCount={signals.recheck} stock={stock} products={products} open={open} setOpen={setOpen} />;
}

/** The numbers, the people and the stock value, folded one line each. */
export function ShopFolds() {
  const scope = useScope();
  const [open, setOpen] = useStepParam('fold');
  const toggle = (id: string) => setOpen(open === id ? null : id);
  const productsQuery = useProducts();
  const products: Product[] = productsQuery.data ?? [];
  const isLoading = productsQuery.isLoading;
  const { data: rates = [], isLoading: ratesLoading } = useRates();
  const revenue = useQuery({ queryKey: ['shop-revenue', ...scope], queryFn: async () => await api.analytics.revenue() as RevenueData, staleTime: 60_000, retry: false });
  const customers = useQuery({ queryKey: ['shop-rfm', ...scope], queryFn: async () => await api.analytics.rfm() as RFMData, staleTime: 60_000, retry: false });
  const metrics = useMemo(() => inventoryMetrics(products, rates), [products, rates]);
  const weeks = revenue.data?.weekly_revenue ?? [];
  const salesTotal = weeks.reduce((total, w) => total + w.revenue, 0);
  const orderCount = weeks.reduce((total, w) => total + w.order_count, 0);
  const omitted = Array.from(metrics.costlessCurrencies.values()).reduce((sum, count) => sum + count, 0);
  const resting = revenue.data?.inventory_age_alerts ?? [];

  return (
    <ul className="m-0 list-none p-0" aria-label="The shop">
      <Fold id="glance" title="The business at a glance" open={open === 'glance'} onToggle={toggle}>
        <dl className="grid grid-cols-2 gap-x-5 gap-y-6 lg:grid-cols-4">
          {[['Sales · 26 weeks', revenue.isSuccess ? fmtRecordDollars(salesTotal) : '—'], ['Orders · 26 weeks', revenue.isSuccess ? String(orderCount) : '—'], ['Stock at cost', isLoading || ratesLoading ? '—' : fmtRecordDollars(metrics.totalCostUSD)], ['Retail value', isLoading ? '—' : fmtRecordDollars(metrics.totalRetailUSD)]].map(([label, value]) => <div key={label} className="min-w-0"><dt className={`${T.label} text-tea-text-dim`}>{label}</dt><dd className="num mt-2 break-words text-ui-22 text-tea-text">{value}</dd></div>)}
        </dl>
        {!isLoading && !ratesLoading && omitted > 0 && <p className={`${T.bodyLight} mt-4 text-tea-text-sec`}>{omitted} {omitted === 1 ? 'tea has' : 'teas have'} no {Array.from(metrics.costlessCurrencies.keys()).join(', ')} rate. <Link to="/admin/currency" className="underline underline-offset-4">Set a rate</Link></p>}
        <ReadState failed={revenue.isError} loading={revenue.isPending} retry={() => void revenue.refetch()} />
        {revenue.isSuccess && weeks.length > 0 && <React.Suspense fallback={<div className="mt-5 h-40" />}><SalesChart weeks={weeks} /></React.Suspense>}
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
  );
}
