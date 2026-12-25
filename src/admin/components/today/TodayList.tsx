import React from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useNavigate, useSearchParams } from 'react-router-dom';
import type { Product } from '../../types';
import { Button } from '../../../components/shared/Button';
import { IndexRow, Settled, useIsWide } from '../IndexRow';
import { groupStock, onHand } from '../inventory/phone/groupStock';
import { SHELF_WALK_PATH } from '../inventory/walk/shelfWalk';
import { StockCountBar } from '../inventory/stock/StockCount';
import { NOTE } from '../sendType';
import { ActionWord } from '../Sheet';

const StockMovementPanel = React.lazy(() => import('../inventory/StockMovementPanel').then(m => ({ default: m.StockMovementPanel })));

export interface StockRow { product: Product; word: string; note: string }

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
 * The shelf's two lists on Your Table: the teas to count, sorted out by
 * supplier or kind, and the ones running low, each counted from its row. A
 * done row stays where it is, dimmed, until the list is left. `open` is the
 * page's one step (an open supplier, a count), kept in the address by the page.
 */
export const TodayList: React.FC<{
  part: 'count' | 'low';
  /** Teas that want counting (`needsCount`), sorted out by supplier or kind. */
  toCount: Product[];
  stock: StockRow[];
  products: Product[];
  open: string;
  setOpen: (value: string | null) => void;
}> = ({ part, toCount, stock, products, open, setOpen }) => {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [done, setDone] = React.useState<ReadonlyMap<string, string>>(new Map());
  const [counting, setCounting] = React.useState<{ ids: string[]; group: string } | null>(null); // history: not a step
  const [params, setParams] = useSearchParams();
  const countBy: CountBy = params.get('count_by') === 'type' ? 'type' : 'vendor';
  const setCountBy = (by: CountBy) => setParams(current => { const next = new URLSearchParams(current); if (by === 'vendor') next.delete('count_by'); else next.set('count_by', by); return next; }, { replace: true }); // history: refine
  const wide = useIsWide();
  const markDone = (id: string, words: string) => setDone(current => new Map(current).set(id, words));
  const countGroups = React.useMemo(() => groupStock(toCount, countBy), [toCount, countBy]);
  const countProduct = open.startsWith('count-') && !open.startsWith('count-by-')
    ? [...stock.map(row => row.product), ...toCount].find(product => `count-${product.id}` === open)
    : undefined;
  const groupOf = (productId: string) => countGroups.find(group => group.products.some(product => product.id === productId));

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

  return (
    <>
      {part === 'count' && (
        <div className="flex flex-wrap items-center gap-3 pb-2" data-testid="today-count-by">
          <ActionWord data-testid="today-shelf-walk" onClick={() => navigate(SHELF_WALK_PATH)}>Walk the shelf</ActionWord>
          {(Object.keys(COUNT_BY_WORD) as CountBy[]).map(by => (
            <ActionWord key={by} aria-pressed={countBy === by} className={countBy === by ? 'text-tea-text underline decoration-tea-gold underline-offset-4' : 'text-tea-text-dim'} onClick={() => setCountBy(by)}>{COUNT_BY_WORD[by]}</ActionWord>
          ))}
        </div>
      )}
      <ul className="border-y border-tea-border" data-testid="today-list">
        {part === 'count' ? countGroups.map(renderCountGroup) : stock.map(renderStock)}
      </ul>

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
