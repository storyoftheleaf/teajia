import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { Button } from '../../../../components/shared/Button';
import { money } from '../../../../components/shared/BuyingBasket';
import type { PurchaseTrackingRow } from '../../../../lib/api';
import { api } from '../../../../lib/api';
import { useLedgerStore } from '../../../../lib/ledgerStore';
import { useAppStore } from '../../../../lib/store';
import { moneyMark } from '../../../../lib/currency';
import { stampDayMonth } from '../../../../lib/serverStamp';
import { useRates } from '../../../hooks/useAdminData';
import { enteredNumber } from '../../../productUpdatePayload';
import { refreshOnTheWay } from '../onTheWayActions';
import { NO_SUPPLIER } from '../onTheWay';
import { readSpending, spendOrders, type SpendGap, type SpendOrder } from '../spending';

type Say = (message: string, type: 'success' | 'error' | 'info') => void;
const supplierWords = (name: string) => (name === NO_SUPPLIER ? 'Unknown supplier' : name);
const PAID_IN: readonly string[] = ['Yuan', 'USD', 'NT'];

/** What one tea on an order cost, typed right on it. It stays in view once saved, so a slip can be typed over. */
function GapAmount({ gap, currency, say }: { gap: SpendGap; currency: string; say: Say }) {
  const client = useQueryClient();
  const accountId = useAppStore(state => state.activeAccountId);
  const [typed, setTyped] = useState('');
  const [saved, setSaved] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const tried = useRef<string | null>(null);
  const save = async () => {
    const amount = enteredNumber(typed);
    const said = `${amount}:${currency}`;
    if (amount === null || said === saved || busy) return;
    // Marked first, or a refused figure would be refused again on every draw.
    tried.current = said;
    if (amount < 0) { say('Say what it cost. 0 is free.', 'error'); return; }
    setBusy(true);
    try {
      await api.onTheWay.setLineCost(gap.lineId!, amount, currency);
      setSaved(said);
      await refreshOnTheWay(client, accountId).catch(() => {});
      say(`${gap.name}: ${money(amount, currency)}.`, 'success');
    } catch (error) { say(error instanceof Error ? error.message : 'It could not be saved. Try again.', 'error'); }
    finally { setBusy(false); }
  };
  // The money chosen after the amount was typed saves it again in that money, once.
  useEffect(() => { if (tried.current && !busy && !tried.current.endsWith(`:${currency}`)) void save(); });
  return <label className="stock-tea-rail-line focus-within:border-tea-gold">
    <span className="min-w-0 flex-1 break-words py-2 font-display text-ui-15 leading-snug text-tea-text">{gap.name}</span>
    <span className="flex shrink-0 items-baseline gap-1 self-center text-ui-13 text-tea-text-sec">{moneyMark(currency)}
      <input inputMode="decimal" aria-label={`What ${gap.name} cost`} placeholder="how much" value={typed} readOnly={busy} onChange={event => setTyped(event.target.value)} onBlur={() => { void save(); }}
        onKeyDown={event => { if (event.key === 'Enter') event.currentTarget.blur(); }}
        className="num min-h-tap w-20 bg-transparent text-right text-ui-16 text-tea-text outline-none placeholder:text-ui-13 placeholder:text-tea-text-sec" /></span>
  </label>;
}

function MissingOrder({ order, twice, onDone, say }: { order: SpendOrder; twice: boolean; onDone: () => void; say: Say }) {
  const [open, setOpen] = useState(false);
  const [currency, setCurrency] = useState(order.currency ?? 'Yuan');
  // An order placed in another money is offered that money too.
  const paidIn = order.currency && !PAID_IN.includes(order.currency) ? [...PAID_IN, order.currency] : PAID_IN;
  const name = supplierWords(order.supplier);
  const teas = order.gaps.filter(gap => gap.lineId);
  const label = <>{name}{twice && order.at ? <span className="ml-2 text-ui-12 text-tea-text-sec">{stampDayMonth(order.at)}</span> : null}</>;
  return <li>
    <div className="stock-tea-rail-line">
      <span className="min-w-0 flex-1 break-words py-2 text-ui-14 text-tea-text">{label}</span>
      {teas.length ? <Button variant="quiet" type="button" className="self-center text-tea-gold-lt" aria-expanded={open} aria-label={`${open ? 'Close' : 'Add'} what ${name}'s order cost`} onClick={() => { if (open) onDone(); setOpen(!open); }}>{open ? 'done' : 'add'}</Button>
        // Its teas were never matched to Stock, and Purchases is where that is done.
        : order.purchaseId ? <Link className="btn-quiet self-center" to={`/admin/purchase-orders?purchaseId=${encodeURIComponent(order.purchaseId)}`} aria-label={`Open ${name}'s order`}>open</Link> : null}
    </div>
    {open ? <div className="mb-3 pl-4">
      <div role="group" aria-label="Paid in" className="flex gap-1 pt-2">{paidIn.map(code => <Button key={code} variant="chip" type="button" aria-label={code} aria-pressed={currency === code} onClick={() => setCurrency(code)}>{moneyMark(code).trim()}</Button>)}</div>
      {teas.map(gap => <GapAmount key={gap.lineId} gap={gap} currency={currency} say={say} />)}
    </div> : null}
  </li>;
}

/** Spending, beside On the way: what every order came to, by month and by supplier, and the ones nobody priced. */
export function WaySpending({ tracking, failed, onRetry, onSupplier, say }: {
  tracking: readonly PurchaseTrackingRow[] | undefined; failed: boolean; onRetry: () => void;
  /** Opens a supplier with something on the way; undefined when nothing of theirs is coming. */
  onSupplier: (name: string) => (() => void) | undefined; say: Say;
}) {
  const transactions = useLedgerStore(state => state.transactions);
  const { data: rates } = useRates();
  const spent = useMemo(() => tracking && readSpending(spendOrders(tracking, transactions), rates), [tracking, transactions, rates]);
  // An order being priced stays in the list, whole, until he says done.
  const [asked, setAsked] = useState<SpendOrder[]>([]);
  const fresh = spent?.missing.filter(order => !asked.some(known => known.id === order.id)) ?? [];
  if (fresh.length) setAsked([...asked, ...fresh]);

  if (!spent) return <div data-testid="way-spending"><h2 className="stock-tea-rail-name">Spending</h2>
    {failed ? <Button variant="plain" type="button" onClick={onRetry} className="tap-target mt-4 text-ui-14 text-tea-text">Orders could not be read. Try again</Button>
      : <p className="mt-4 text-ui-14 text-tea-text-sec">Reading the orders</p>}</div>;
  const line = (key: string, name: string, amount: number, open?: () => void) => <div key={key} className="stock-tea-rail-line">
    {open ? <button type="button" className="min-h-tap min-w-0 flex-1 break-words py-2 text-left text-ui-14 text-tea-text hover:text-tea-gold-lt" onClick={open}>{name}</button>
      : <span className="min-w-0 flex-1 break-words py-2 text-ui-14 text-tea-text">{name}</span>}
    <span className="stock-tea-rail-value self-center">{money(amount, spent.currency)}</span>
  </div>;
  const head = (words: string) => <h3 className="pb-1 pt-8 text-ui-12 uppercase tracking-[0.08em] text-tea-text-sec">{words}</h3>;
  const noRate = Object.entries(spent.noRate);
  return <div data-testid="way-spending">
    <h2 className="stock-tea-rail-name">Spending</h2>
    <p className="mt-1 text-ui-13 text-tea-text-sec">{spent.orders ? `${spent.orders} ${spent.orders === 1 ? 'order' : 'orders'}` : 'No orders yet'}</p>
    {spent.suppliers.length ? <>
      <p className="num mt-4 text-ui-28 text-tea-text" data-testid="way-spent">{money(spent.total, spent.currency)}</p>
      <p className="text-ui-13 text-tea-text-sec">so far</p>
      {spent.months.length ? <>{head('By month')}{spent.months.map(month => line(month.key, month.label, month.amount))}</> : null}
      {head('By supplier')}{spent.suppliers.map(({ name, amount }) => line(name, supplierWords(name), amount, onSupplier(name)))}
    </> : null}
    {noRate.length ? <p className="mt-4 text-ui-13 text-tea-text-sec">Not counted, no exchange rate: {noRate.map(([code, count]) => `${count} in ${code}`).join(', ')}</p> : null}
    {asked.length ? <>{head('No amount yet')}<ul>{asked.map(order => <MissingOrder key={order.id} order={order} twice={asked.filter(other => other.supplier === order.supplier).length > 1} onDone={() => setAsked(asked.filter(known => known.id !== order.id))} say={say} />)}</ul></> : null}
    <Link to="/admin/compass?tab=buying" className="tap-target mt-8 inline-flex min-h-tap items-center text-ui-13 text-tea-text-sec hover:text-tea-text">Quick notes and sales</Link>
  </div>;
}
