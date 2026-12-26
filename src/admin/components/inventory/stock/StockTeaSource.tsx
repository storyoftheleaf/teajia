import { useEffect, type ReactNode } from 'react';
import { ChevronRight } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useLiveSearchParams } from '../../../../hooks/useStepParam';
import type { ShopOrder } from '../../../../components/curate/shopOrders';
import { Button } from '../../../../components/shared/Button';
import { libraryCardAmounts } from '../../../../components/TeaCompass/libraryCardWorkflow';
import { moneyMark } from '../../../../lib/currency';
import type { LedgerLineItem } from '../../../../lib/ledgerStore';
import { purchaseStateLabel, useLibraryPurchases } from '../../../../lib/libraryPurchaseState';
import { useAppStore } from '../../../../lib/store';
import { useTeaCompassStore } from '../../../../lib/teaCompassStore';
import { hydrateCompassEntries } from '../../../../lib/teaCompassSync';
import type { Product } from '../../../types';
import { withParam } from '../helpers';
import { countedOn } from '../TeaPlace';
import { CURATE_ROW_PREFIX, linkedEntryId } from '../sampleRows';

/** The record a stocked tea was bought from, once this device has read it. */
export function useTeaSource(tea: Product) {
  const accountId = useAppStore(state => state.activeAccountId);
  const entries = useTeaCompassStore(state => state.entries);
  const id = linkedEntryId(tea, entries);
  const entry = id ? entries.find(item => item.id === id) : undefined;
  const unread = !!id && !entry;
  useEffect(() => { if (unread) void hydrateCompassEntries(accountId ?? undefined).catch(() => {}); }, [unread, accountId]);
  const status = useTeaCompassStore(state => state.hydrationStatus);
  return { id, entry, status };
}

/** What was quoted and ordered before a tea was stock, at the foot of Deep, so
 *  buying it again starts from here. Its tastings are in StockTeaYours. */
export function StockTeaSource({ tea, source, line }: {
  tea: Product;
  source: ReturnType<typeof useTeaSource>;
  /** The side bar's own row. */
  line: (label: string, value: ReactNode, open?: () => void, note?: ReactNode) => ReactNode;
}) {
  const navigate = useNavigate();
  const [, setParams] = useLiveSearchParams();
  const purchases = useLibraryPurchases();
  const { id, entry, status } = source;
  // Read and not there (removed, or not this person's to see): nothing to show.
  if (!id || (!entry && status === 'ready')) return null;
  if (!entry) return <p role="status" className="py-4 text-ui-13 text-tea-text-sec">{status === 'error' ? 'Its record could not be opened.' : 'Opening its record…'}</p>;
  // A step of its own: Back, and the record's own way back, return to this tea.
  const whole = () => setParams(current => withParam(withParam(current, 'side', null), 'panel', `${CURATE_ROW_PREFIX}${id}`), { state: { panelOpenedHere: true, backTo: tea.productName } });
  const amounts = libraryCardAmounts(entry, 'source');
  const isThis = (item: LedgerLineItem) => item.compassEntryId === id || item.productId === tea.id;
  const orders = purchases.orders.filter(order => order.status !== 'cancelled' && order.items.some(isThis));
  const amountIn = (order: ShopOrder) => order.items.filter(isThis).map(item => item.priceIsPerGram ? item.quantityGrams == null ? '?' : `${item.quantityGrams.toLocaleString()} g` : item.quantityUnits == null ? '?' : `${item.quantityUnits.toLocaleString()} pcs`).join(', ');
  const bought = purchaseStateLabel(purchases.stateFor({ entryId: id, productId: tea.id }));
  return <>
    <div className="stock-tea-rail-lines">
      {line('Quote', entry.priceAmount == null ? 'None' : `${moneyMark(entry.priceCurrency)}${amounts.quote.replace(/\.00$/, '')}`, undefined,
        [entry.pricePerUnitGrams ? `for ${entry.pricePerUnitGrams.toLocaleString()} g` : '', amounts.perGram === '—' || entry.category === 'teaware' ? '' : `${amounts.perGram} a gram`].filter(Boolean).join(' · ') || undefined)}
      {orders.length ? null : line('Orders', bought || 'None yet')}
      {orders.map(order => <div key={order.id}>{line(`Ordered ${countedOn(order.createdAt)}`, amountIn(order), () => navigate(`/admin/purchase-orders?purchaseId=${encodeURIComponent(order.id)}`), [`${order.status[0].toUpperCase()}${order.status.slice(1)}`, order.vendorName].join(' · '))}</div>)}
    </div>
    <Button variant="plain" type="button" className="stock-tea-rail-all" onClick={whole}>The whole record<ChevronRight size={14} aria-hidden="true" /></Button>
  </>;
}
