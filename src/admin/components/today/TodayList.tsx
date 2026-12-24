import React from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useNavigate, useSearchParams } from 'react-router-dom';
import type { AttentionItem } from '../../../lib/attentionTypes';
import type { WaitingSummaryRow } from '../../../../shared/needsYou/kinds';
import type { Product } from '../../types';
import { api } from '../../../lib/api';
import { buildWhatsAppUrl } from '../../../lib/whatsapp';
import { Button } from '../../../components/shared/Button';
import { GroupHead, IndexRow, Settled, useIsWide } from '../IndexRow';
import { groupStock, onHand } from '../inventory/phone/groupStock';
import { SHELF_WALK_PATH } from '../inventory/walk/shelfWalk';
import { StockCountBar } from '../inventory/stock/StockCount';
import { NOTE } from '../sendType';
import { ActionWord } from '../Sheet';
import { useToast } from '../Toast';
import { waitingInvoiceOf } from '../../../components/AccountPanel/invoicesWaiting';
import type { InvoicePayment } from '../../../lib/api';
import { KIND_GROUND, KIND_WORD, actionLabel, askFor, doneWords, needsPrice, needsStock, noteFor, waited } from './todayWords';

const EditOrderModal = React.lazy(() => import('../EditOrderModal').then(m => ({ default: m.EditOrderModal })));
const OrderRefund = React.lazy(() => import('../OrderRefund').then(m => ({ default: m.OrderRefund })));
const InvoiceInPlace = React.lazy(() => import('../../../components/AccountPanel/InvoiceInPlace'));
const StockMovementPanel = React.lazy(() => import('../inventory/StockMovementPanel').then(m => ({ default: m.StockMovementPanel })));

/** Every list a Today move changes, so Sales, Your Table and the counts agree. */
const SETTLE_KEYS = [['panel-invoice-counts'], ['panel-attention'], ['orders'], ['invoices-pending-summary'], ['invoices-claims-summary'], ['admin-inquiries'], ['inquiries-new-count']];

/** The same writes Sales and Your Table make, one a kind. */
async function act(item: AttentionItem): Promise<string | undefined> {
  if (item.kind === 'claim') { await api.invoicePayments.confirm(item.id); return undefined; }
  if (item.kind === 'unsent' && needsStock(item)) {
    const result = await api.rpc.retryPaidStock(item.invoice_id ?? item.id);
    if (result.stock.state !== 'deducted' && result.stock.state !== 'already_deducted') throw new Error('The stock could not be taken. Open the order in Sales to see why.');
    return undefined;
  }
  if (item.kind === 'unsent') { await api.rpc.shipInvoice(item.invoice_id ?? item.id); return undefined; }
  if (item.kind === 'request') return (await api.inquiries.convert(item.id)).invoice_number;
  if (item.kind === 'unpriced') { await api.invoices.update(item.invoice_id ?? item.id, { status: 'Pending' }); return undefined; }
  return undefined;
}

const errorWords = (failure: unknown) => (failure instanceof Error && failure.message ? failure.message : 'That did not go through. Try again.');

/** The strip under a row: the one question before a move that cannot be undone, or its error. */
const UnderRow: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className="flex flex-wrap items-center justify-end gap-x-4 gap-y-2 bg-tea-surface px-3 pb-3 pt-1">{children}</div>
);

export interface StockRow { product: Product; word: string; note: string }

/** How many rows a group shows before its "more" line (Adrian, 2026-12-02: "three plus from each section"). */
const TODAY_SHOWN = 3;

/** Today's groups, in the order the day is worked. Names: Adrian's yes, 2026-12-02. */
const TODAY_GROUPS: Array<{ id: string; label: string; kinds: AttentionItem['kind'][] }> = [
  { id: 'money', label: 'Payments to confirm', kinds: ['claim'] },
  { id: 'send', label: 'To send', kinds: ['unsent'] },
  { id: 'requests', label: 'Requests', kinds: ['request'] },
  { id: 'orders', label: 'Orders to finish', kinds: ['unpriced'] },
  { id: 'refunds', label: 'Refunds', kinds: ['refund'] },
  { id: 'count', label: 'To count', kinds: [] },
  { id: 'curate', label: 'Curate', kinds: [] },
  { id: 'stock', label: 'Running low', kinds: [] },
];

/**
 * Curate on Today is one line, never a row a tea (Adrian, 2026-12-03): what to
 * taste, what has arrived, what was tasted and waits on a yes. Write-ups and
 * the rest stay in Curate's Waiting, where each word below opens its group.
 */
const CURATE_WORDS: Array<{ id: 'taste' | 'arrival' | 'decide'; word: string }> = [
  { id: 'taste', word: 'to taste' }, { id: 'arrival', word: 'arrivals' }, { id: 'decide', word: 'to decide' },
];
const waitingGroup = (id: string) => `/admin/compass?tab=library&show=waiting&group=${id}`;

/** How the teas to count are sorted out: who they came from, or their kind. */
type CountBy = 'vendor' | 'type';
const COUNT_BY_WORD: Record<CountBy, string> = { vendor: 'By supplier', type: 'By kind' };

/** What one tea to count says on its line: what the books hold, if anything. */
function countNote(product: Product): string {
  const amount = onHand(product);
  if (!product.stockKnownAt && amount === 0) return 'no amount yet';
  const books = product.type === 'Teaware' ? `${amount} on the books` : `${amount} g on the books`;
  return product.recheckStock ? `${books}, marked to check` : books;
}

/**
 * Today's list: whoever has waited longest first, every row carrying its one
 * move. A move that cannot be undone asks once under its row. A done row
 * stays where it is, dimmed, until Today is left, so nothing jumps under the
 * thumb. Tapping a row opens it under itself: an order as Your Table opens it
 * (pay link, sends, payments, Edit), a request with what was asked. `open` is
 * the page's one step (an open row, the edit form, a refund, a count), kept
 * in the address by the page.
 */
export const TodayList: React.FC<{
  items: AttentionItem[];
  /** Teas that want counting (`needsCount`), sorted out by supplier or kind. */
  toCount: Product[];
  /** Curate's Waiting, one row a group, when this person manages Curate. */
  curate?: WaitingSummaryRow[] | null;
  stock: StockRow[];
  products: Product[];
  open: string;
  setOpen: (value: string | null) => void;
}> = ({ items, toCount, curate, stock, products, open, setOpen }) => {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { showToast } = useToast();
  const [asking, setAsking] = React.useState<string | null>(null); // history: not a step
  const [shownAll, setShownAll] = React.useState<ReadonlySet<string>>(new Set()); // history: not a step
  const [busy, setBusy] = React.useState<string | null>(null);
  const [failed, setFailed] = React.useState<{ id: string; message: string } | null>(null);
  const [done, setDone] = React.useState<ReadonlyMap<string, string>>(new Map());
  // A paid order whose stock was just taken stays on its row, now ready to send.
  const [taken, setTaken] = React.useState<ReadonlySet<string>>(new Set());
  const [counting, setCounting] = React.useState<{ ids: string[]; group: string } | null>(null); // history: not a step
  const [params, setParams] = useSearchParams();
  const countBy: CountBy = params.get('count_by') === 'type' ? 'type' : 'vendor';
  const setCountBy = (by: CountBy) => setParams(current => { const next = new URLSearchParams(current); if (by === 'vendor') next.delete('count_by'); else next.set('count_by', by); return next; }, { replace: true }); // history: refine
  const wide = useIsWide();
  const [orderRow, setOrderRow] = React.useState<Record<string, unknown> | null>(null);
  const key = (item: AttentionItem) => `${item.kind}-${item.id}`;

  const markDone = (id: string, words: string) => setDone(current => new Map(current).set(id, words));
  const settle = () => { for (const queryKey of SETTLE_KEYS) void queryClient.invalidateQueries({ queryKey }); };

  const run = async (item: AttentionItem) => {
    const id = key(item);
    setAsking(null);
    setFailed(null);
    setBusy(id);
    try {
      const made = await act(item);
      if (needsStock(item)) setTaken(current => new Set(current).add(id));
      else markDone(id, doneWords(item, made));
      settle();
    } catch (failure) {
      setFailed({ id, message: errorWords(failure) });
    } finally {
      setBusy(null);
    }
  };

  const press = (item: AttentionItem) => {
    const id = key(item);
    if (needsPrice(item)) { setOpen(`edit-${item.id}`); return; }
    if (item.kind === 'refund') { setOpen(open === `refund-${item.id}` ? null : `refund-${item.id}`); return; }
    if (askFor(item)) { setFailed(null); setAsking(asking === id ? null : id); return; }
    void run(item);
  };

  /** The open row's order, read from the same list Sales reads. */
  const readOrder = async (item: AttentionItem) => {
    const rows = await api.invoices.list(200);
    const row = rows.find(candidate => candidate.id === item.invoice_id);
    if (!row) throw new Error('That order could not be found in the last 200. Open it in Sales.');
    setOrderRow(row);
  };
  const toggle = (item: AttentionItem) => { setAsking(null); setOpen(open === `order-${item.id}` ? null : `order-${item.id}`); };

  const openedItem = items.find(item => open === `order-${item.id}` || open === `edit-${item.id}`);
  const editItem = open.startsWith('edit-') ? openedItem : undefined;
  // Opening a row, or Back and forward onto one: read its order.
  React.useEffect(() => {
    if (!openedItem?.invoice_id || orderRow?.id === openedItem.invoice_id) return;
    setOrderRow(null);
    readOrder(openedItem).catch(failure => setFailed({ id: key(openedItem), message: errorWords(failure) }));
  }, [openedItem?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const refreshOrder = () => { if (openedItem) void readOrder(openedItem).catch(() => undefined); settle(); };
  const countGroups = React.useMemo(() => groupStock(toCount, countBy), [toCount, countBy]);
  const countProduct = open.startsWith('count-') && !open.startsWith('count-by-')
    ? [...stock.map(row => row.product), ...toCount].find(product => `count-${product.id}` === open)
    : undefined;
  const groupOf = (productId: string) => countGroups.find(group => group.products.some(product => product.id === productId));

  const renderItem = (listed: AttentionItem) => {
          const id = key(listed);
          const item = taken.has(id) ? { ...listed, stock_taken: true } : listed;
          const settled = done.get(id);
          const question = asking === id ? askFor(item) : null;
          const refundOpen = open === `refund-${item.id}` && !settled;
          const rowOpen = open === `order-${item.id}`;
          const loaded = rowOpen && orderRow?.id === item.invoice_id && orderRow?.payment ? orderRow as Record<string, unknown> & { id: string; payment: InvoicePayment } : null;
          return (
            <IndexRow key={id} testId={`today-${id}`} word={KIND_WORD[item.kind]} caption={waited(item.waiting_since)} ground={KIND_GROUND[item.kind]}
              name={item.person ?? item.label} after={item.invoice_number ?? item.reference ?? undefined} afterIsFigure
              note={settled ?? noteFor(item)} dim={!!settled} open={!!question || refundOpen || rowOpen} onToggle={() => toggle(item)}
              press={settled
                ? item.kind === 'request' && item.whatsapp
                  ? <a href={buildWhatsAppUrl(item.whatsapp, `Hi ${item.person ?? ''}, `)} target="_blank" rel="noopener noreferrer" className="btn-secondary btn-sm">Reply</a>
                  : <Settled>Done</Settled>
                : <Button className="btn-words" variant="secondary" size="sm" loading={busy === id} data-testid={`today-act-${id}`} onClick={() => press(item)}>{actionLabel(item)}</Button>}>
              {question && (
                <UnderRow>
                  <span className={`${NOTE} mr-auto text-ui-14`}>{question.question}</span>
                  <Button variant="quiet" size="sm" onClick={() => setAsking(null)}>Not yet</Button>
                  {item.kind === 'unpriced' && <Button variant="secondary" size="sm" onClick={() => { setAsking(null); setOpen(`edit-${item.id}`); }}>Edit</Button>}
                  <Button className="btn-words" size="sm" loading={busy === id} data-testid={`today-yes-${id}`} onClick={() => void run(item)}>{question.yes}</Button>
                </UnderRow>
              )}
              {failed?.id === id && <UnderRow><p role="alert" className="mr-auto text-ui-13 text-tea-text">{failed.message}</p></UnderRow>}
              {rowOpen && item.kind === 'request' && (
                <div className="space-y-3 bg-tea-surface px-3 pb-4 pt-1" data-testid={`today-open-${id}`}>
                  {(item.teas ?? []).length > 0 && <ul className="space-y-1">{(item.teas ?? []).map(tea => <li key={tea} className="text-ui-14 text-tea-text">{tea}</li>)}</ul>}
                  {item.message && <p className={`${NOTE} text-ui-14`}>{item.message}</p>}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Button variant="quiet" size="sm" onClick={() => setOpen(null)}>Close</Button>
                    <span className="flex flex-wrap items-center gap-2">
                      {!settled && <Button variant="quiet" size="sm" onClick={() => { void api.inquiries.updateStatus(item.id, 'closed').then(() => { markDone(id, 'Closed'); setOpen(null); settle(); }).catch(failure => setFailed({ id, message: errorWords(failure) })); }}>Close request</Button>}
                      {item.whatsapp && <a href={buildWhatsAppUrl(item.whatsapp, `Hi ${item.person ?? ''}, `)} target="_blank" rel="noopener noreferrer" className="btn-secondary btn-sm">Reply on WhatsApp</a>}
                    </span>
                  </div>
                </div>
              )}
              {rowOpen && item.kind !== 'request' && (
                <div className="bg-tea-surface px-3 pt-1" data-testid={`today-open-${id}`}>
                  {loaded ? (
                    <React.Suspense fallback={<p className={`${NOTE} pb-4 text-ui-12`}>Opening…</p>}>
                      <InvoiceInPlace invoice={waitingInvoiceOf(loaded)} onChanged={refreshOrder} onClose={() => setOpen(null)}
                        onGo={path => navigate(path)} onEdit={() => setOpen(`edit-${item.id}`)} />
                    </React.Suspense>
                  ) : failed?.id !== id && <p className={`${NOTE} pb-4 text-ui-12`}>Opening…</p>}
                </div>
              )}
              {refundOpen && (
                <div className="bg-tea-surface px-3 pb-4 pt-1">
                  <React.Suspense fallback={null}>
                    <OrderRefund invoiceId={item.invoice_id ?? item.id} due={Number(item.amount_usd || 0)} refunded={Number(item.refunded_usd || 0)}
                      onChanged={() => { markDone(id, doneWords(item)); setOpen(null); settle(); }} />
                  </React.Suspense>
                </div>
              )}
            </IndexRow>
          );
        };
  const counted = (after: number, unit: 'g' | 'unit') => (unit === 'g' ? `${after} g counted` : `${after} counted`);
  // A count opened from a supplier's line goes back to that line when it closes.
  const back = (productId: string) => { const group = groupOf(productId); return group ? `count-by-${group.key}` : null; };
  const renderStock = ({ product, word, note }: StockRow) => {
          const id = `stock-${product.id}`;
          const settled = done.get(id);
          return (
            <IndexRow key={id} testId={`today-${id}`} word={word} caption="" ground={product.type} name={product.givenName || product.productName}
              note={settled ?? note} dim={!!settled}
              press={settled ? <Settled>Done</Settled> : <Button variant="secondary" size="sm" onClick={() => setOpen(`count-${product.id}`)}>Count</Button>} />
          );
        };

  // One line a supplier (or kind): how many want counting, a Count that walks
  // them with Stock's own count bar, and opened, every tea with its own Count.
  const renderCountGroup = (group: ReturnType<typeof groupStock>[number]) => {
    const step = `count-by-${group.key}`;
    const left = group.products.filter(product => !done.has(`stock-${product.id}`));
    const opened = open === step || group.products.some(product => open === `count-${product.id}`) || counting?.group === group.key;
    const noAmount = group.products.filter(product => !product.stockKnownAt && onHand(product) === 0).length;
    return (
      <IndexRow key={step} testId={`today-${step}`} word="Count" caption={String(group.count)} ground={group.products[0]?.type ?? ''} name={group.label}
        note={left.length === 0 ? 'All counted' : [`${left.length} to count`, noAmount ? `${noAmount} with no amount yet` : ''].filter(Boolean).join(' · ')}
        dim={left.length === 0} open={opened} onToggle={() => setOpen(open === step ? null : step)}
        press={left.length === 0 ? <Settled>Done</Settled> : <Button className="btn-words" variant="secondary" size="sm" data-testid={`today-count-${group.key}`}
          onClick={() => { setOpen(step); setCounting({ ids: left.map(product => product.id), group: group.key }); }}>Count {left.length}</Button>}>
        {opened && (
          <ul className="bg-tea-surface pb-2" data-testid={`today-open-${step}`}>
            {group.products.map(product => {
              const settled = done.get(`stock-${product.id}`);
              return (
                <li key={product.id} data-product-id={product.id} className={`flex items-center gap-3 px-3 py-2 data-[counting]:bg-tea-elevated ${settled ? 'opacity-60' : ''}`}>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-ui-14 text-tea-text">{product.givenName || product.productName}</span>
                    <span className={`${NOTE} block text-ui-12`}>{settled ?? countNote(product)}</span>
                  </span>
                  {settled ? <Settled>Done</Settled> : <Button variant="quiet" size="sm" onClick={() => setOpen(`count-${product.id}`)}>Count</Button>}
                </li>
              );
            })}
          </ul>
        )}
      </IndexRow>
    );
  };

  const curateParts = CURATE_WORDS
    .map(({ id, word }) => ({ id, word, count: curate?.find(row => row.id === id)?.count ?? 0 }))
    .filter(part => part.count > 0);
  const curateLine = (
    <IndexRow key="curate" testId="today-curate" word="Curate" caption="" ground="Green" name="Teas waiting on you"
      note={curateParts.map(part => `${part.count} ${part.word}`).join(' · ')}
      open={open === 'curate'} onToggle={() => setOpen(open === 'curate' ? null : 'curate')}
      press={<Button variant="secondary" size="sm" onClick={() => navigate(waitingGroup(curateParts[0]?.id ?? 'taste'))}>Open</Button>}>
      {open === 'curate' && (
        <div className="flex flex-wrap gap-x-5 gap-y-1 bg-tea-surface px-3 pb-3 pt-1" data-testid="today-open-curate">
          {curateParts.map(part => <ActionWord key={part.id} onClick={() => navigate(waitingGroup(part.id))}>{part.count} {part.word}</ActionWord>)}
        </div>
      )}
    </IndexRow>
  );

  const groups = TODAY_GROUPS.map(group => ({
    ...group,
    rows: group.id === 'curate'
      ? (curateParts.length ? [{ node: curateLine, opens: ['curate'] }] : [])
      : group.id === 'count'
      ? countGroups.map(row => ({ node: renderCountGroup(row), opens: [`count-by-${row.key}`, ...row.products.map(product => `count-${product.id}`)] }))
      : group.id === 'stock'
      ? stock.map(row => ({ node: renderStock(row), opens: [`count-${row.product.id}`] }))
      : items.filter(item => group.kinds.includes(item.kind)).map(item => ({ node: renderItem(item), opens: [`order-${item.id}`, `edit-${item.id}`, `refund-${item.id}`] })),
  })).filter(group => group.rows.length > 0);

  return (
    <>
      <ul className="border-y border-tea-border" data-testid="today-list">
        {groups.map(group => {
          const full = shownAll.has(group.id) || group.rows.slice(TODAY_SHOWN).some(row => row.opens.some(step => open === step));
          const rows = full ? group.rows : group.rows.slice(0, TODAY_SHOWN);
          const more = group.rows.length - rows.length;
          return (
            <React.Fragment key={group.id}>
              <GroupHead label={group.label} count={group.id === 'count' ? toCount.length : group.rows.length}>
                {group.id === 'count' && (
                  <span className="flex flex-wrap items-center gap-3" data-testid="today-count-by">
                    <ActionWord data-testid="today-shelf-walk" onClick={() => navigate(SHELF_WALK_PATH)}>Walk the shelf</ActionWord>
                    {(Object.keys(COUNT_BY_WORD) as CountBy[]).map(by => (
                      <ActionWord key={by} aria-pressed={countBy === by} className={countBy === by ? 'text-tea-text underline decoration-tea-gold underline-offset-4' : 'text-tea-text-dim'} onClick={() => setCountBy(by)}>{COUNT_BY_WORD[by]}</ActionWord>
                    ))}
                  </span>
                )}
              </GroupHead>
              {rows.map(row => row.node)}
              {more > 0 && (
                <li className="flex border-b border-tea-border px-3">
                  <ActionWord data-testid={`today-more-${group.id}`} onClick={() => setShownAll(current => new Set(current).add(group.id))}>
                    {more} more
                  </ActionWord>
                </li>
              )}
            </React.Fragment>
          );
        })}
      </ul>

      {editItem && orderRow?.id === editItem.invoice_id && (
        <React.Suspense fallback={null}>
          <EditOrderModal isOpen invoice={orderRow} showToast={showToast} onClose={() => setOpen(`order-${editItem.id}`)}
            onSuccess={() => { if (needsPrice(editItem)) markDone(key(editItem), doneWords(editItem)); refreshOrder(); }} />
        </React.Suspense>
      )}
      {countProduct && (
        <React.Suspense fallback={null}>
          <StockMovementPanel product={countProduct} products={products} initialMovementType="recount" onClose={() => setOpen(back(countProduct.id))}
            onRecorded={(after, unit) => { markDone(`stock-${countProduct.id}`, counted(after, unit)); setOpen(back(countProduct.id)); void queryClient.invalidateQueries({ queryKey: ['products'] }); }} />
        </React.Suspense>
      )}
      {counting && (
        <StockCountBar ids={counting.ids} from={0} rows="li" phone={!wide} find={id => products.find(product => product.id === id)}
          onCounted={(id, after, unit) => markDone(`stock-${id}`, counted(after, unit))} onClose={() => setCounting(null)} />
      )}
    </>
  );
};
