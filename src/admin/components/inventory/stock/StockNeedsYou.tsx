import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useLiveSearchParams } from '../../../../hooks/useStepParam';
import { useQueryClient } from '@tanstack/react-query';
import { ArrivalReview, useArrivalStep } from '../../../../components/curate/ArrivalReview';
import { NEW_CURATE } from '../../../../components/curate/curateRedesign';
import { pairAnswerOf, pairPatch, rejectReasonNotes, type PairAnswer } from '../../../../components/curate/DecisionControl';
import { EntryTasting } from '../../../../components/curate/EntryTasting';
import { plainFailure } from '../../../../components/curate/plainFailure';
import { RejectReasonSheet } from '../../../../components/curate/RejectReasonSheet';
import { saveCompassEntry } from '../../../../components/curate/saveCompassEntry';
import type { TeaCompassEntry } from '../../../../components/curate/types';
import { useTasteStep } from '../../../../components/curate/useTasteStep';
import { Button } from '../../../../components/shared/Button';
import { SupplierLine } from '../../../../components/shared/SupplierLine';
import { useLibraryPurchases } from '../../../../lib/libraryPurchaseState';
import { useTeaCompassStore } from '../../../../lib/teaCompassStore';
import { GROUP_TITLES } from '../../../../../shared/needsYou/kinds';
import type { Product } from '../../../types';
import { useWisdomEntryIds } from '../../../../components/curate/useWisdomEntryIds';
import { cardAsProduct, isShelfWait, NEEDS_GROUPS, needsTitle, needsYouRows, shelfWaits, type NeedsProduct } from '../needsYouRows';
import { refreshOnTheWay } from '../onTheWayActions';
import { refreshSamples } from '../sampleHoldings';
import { withParam } from '../helpers';
import { splitItemCode } from '../sampleRows';
import type { InventoryProductGroup } from '../types';
import { useNeedsTodoCount } from './useNeedsTodoCount';

// Reading a list is a large part of Curate, so it loads with the group.
const StockNeedsTodo = lazy(() => import('./StockNeedsTodo'));

// "Needs you", a word over All teas (Adrian, 2026-12-25). Stock's own table,
// under what each tea waits for, with its one action in the row. The rule is
// Curate's Waiting; the arrival, the tasting and the reason are its own sheets.

export const NEEDS_COLUMNS = [
  { key: 'productName', label: 'Product', defaultWidth: 'w-[28%]', alwaysVisible: true },
  { key: 'photo', label: 'Photo', defaultWidth: 'w-[5%]' },
  { key: 'type', label: 'Type', defaultWidth: 'w-[11%]' },
  { key: 'vendor', label: 'Seller', defaultWidth: 'w-[18%]' },
  { key: 'needsAmount', label: 'Amount', defaultWidth: 'w-[11%]' },
  { key: 'needsAct', label: '', defaultWidth: 'w-[27%]' },
] as const;

const nameOf = (product: Product) => splitItemCode(product.givenName || product.productName).name || 'Unnamed tea';

/** Reject and Want. The answered tea stays where it is and says so, with Undo. */
function NeedsDecide({ entryId, name, before, onAnswered, onReason }: {
  entryId: string; name: string;
  /** What the tea said before the answer just given; the list keeps it, so a folded or redrawn row still offers Undo. */
  before: PairAnswer | undefined;
  onAnswered: (id: string, held: boolean, before?: PairAnswer) => void; onReason: (id: string) => void;
}) {
  const entry = useTeaCompassStore(state => state.entries.find(found => found.id === entryId));
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState('');
  if (!entry) return null;
  const save = async (next: PairAnswer, undoing = false) => {
    const previous = pairAnswerOf(entry);
    setBusy(true); setFailure('');
    // Held first, so the row is still here when the answer lands.
    onAnswered(entryId, true, undoing ? undefined : previous);
    try { await saveCompassEntry(entryId, pairPatch(entry, next)); if (undoing) onAnswered(entryId, false); }
    catch (error) { setFailure(plainFailure(error, undoing ? 'Undo' : next === 'want' ? 'Want' : 'Reject')); }
    finally { setBusy(false); }
  };
  const answer = pairAnswerOf(entry);
  if (before !== undefined && answer) return <span className="needs-act">
    <span className="needs-said" role={failure ? 'alert' : 'status'}>{failure || (answer === 'reject' ? 'Rejected' : 'Wanted')}</span>
    {answer === 'reject' && <Button variant="plain" type="button" className="tap-target needs-word" disabled={busy} onClick={() => onReason(entryId)}>Add a reason</Button>}
    <Button variant="secondary" type="button" className="way-act btn-words" disabled={busy} aria-label={`Undo for ${name}`} onClick={() => void save(before, true)}>Undo</Button>
  </span>;
  return <span className="needs-act">
    {failure && <span className="needs-said" role="alert">{failure}</span>}
    <Button variant="secondary" type="button" className="way-act btn-words" disabled={busy} aria-label={`Reject ${name}`} onClick={() => void save('reject')}>Reject</Button>
    <Button variant="secondary" type="button" className="way-act btn-words" disabled={busy} aria-label={`Want ${name}`} onClick={() => void save('want')}>Want</Button>
  </span>;
}

/** To do's own key among Stock's folds. */
export const NEEDS_TODO = 'needs-todo';

export interface StockNeedsYou {
  on: boolean;
  /** How many wait; null until arrivals have been read. */
  count: number | null;
  products: NeedsProduct[];
  /** How many of `count` are under To do. */
  todoCount: number;
  /** The rows under what each waits for. */
  group: (products: readonly Product[]) => InventoryProductGroup[];
  cell: (colKey: string, product: Product) => { content: ReactNode; number?: boolean } | undefined;
  /** Said in place of the list while there is nothing to show. */
  empty: ReactNode;
  /** `folded` and `onFold` are Stock's own folds, kept in the address. `withTodo`: To do is drawn under this list. */
  phoneList: (products: readonly Product[], folded: ReadonlySet<string>, onFold: (key: string) => void, withTodo: boolean) => ReactNode;
  /** The last group, what is not a tea on a shelf: finds, unfinished lists, shared teas and reminders. Not while a search or one supplier narrows the list. */
  todo: (folded: ReadonlySet<string>, onFold: (key: string) => void, columns?: { keys: readonly string[]; group: ReactNode }) => ReactNode;
  /** The one group chosen from the words under the list (`?for=`), said as what narrows it. */
  waitTitle: string | null;
  /** What else waits before the shop, each a word with its count that shows those teas here. */
  waits: ReactNode;
  /** The arrival, the tasting and the reason, each over the list. */
  over: ReactNode;
}

export function useStockNeedsYou({ allowed, on, accountId, products, entries, wares, onOpenTea }: {
  /** This person may answer for the shop. */
  allowed: boolean;
  on: boolean; accountId: string | null; products: readonly Product[]; entries: readonly TeaCompassEntry[]; wares: boolean; onOpenTea: (product: Product) => void;
}): StockNeedsYou {
  const client = useQueryClient();
  const purchases = useLibraryPurchases(allowed);
  const { stateFor, receiptProposals } = purchases;
  const arrival = useArrivalStep();
  const { open: openArrival } = arrival;
  const taste = useTasteStep(on);
  const { set: openTaste } = taste;
  // The teas answered on this visit, each with what it said before.
  const [answers, setAnswers] = useState<ReadonlyMap<string, PairAnswer | undefined>>(() => new Map());
  const held = useMemo(() => new Set(answers.keys()), [answers]);
  const [reasonFor, setReasonFor] = useState<string | null>(null);
  const [reasonFailed, setReasonFailed] = useState('');
  // Answered teas leave once the list is left.
  useEffect(() => { if (!on) setAnswers(now => now.size ? new Map() : now); }, [on]);

  const { rows, count } = useMemo(() => allowed ? needsYouRows({ entries, products, proposals: receiptProposals, wares, held,
    purchaseStatusFor: (entry, productId) => stateFor({ entryId: entry.id, productId: productId ?? entry.draftProductId, chosen: entry.decision === 'selected' }).status,
  }) : { rows: [], count: 0 }, [allowed, entries, products, receiptProposals, stateFor, wares, held]);

  // What waits after his decision (writing, a price, photos): Curate's Waiting groups, one at a time.
  const [params, setParams] = useLiveSearchParams();
  const wisdomEntryIds = useWisdomEntryIds(on);
  const shelfGroups = useMemo(() => on ? shelfWaits({ entries, products, proposals: receiptProposals, wares, wisdomEntryIds: wisdomEntryIds ?? undefined,
    purchaseStatusFor: (entry, productId) => stateFor({ entryId: entry.id, productId: productId ?? entry.draftProductId, chosen: entry.decision === 'selected' }).status,
  }) : [], [on, entries, products, receiptProposals, stateFor, wares, wisdomEntryIds]);
  const asked = on ? params.get('for') : null;
  const waitFor = isShelfWait(asked) ? asked : null;
  const waiting = shelfGroups.find(found => found.id === waitFor);

  // What was approved is on the shelf once the arrival closes.
  const arrivalOpen = on && arrival.scope?.kind === 'tea';
  const wasOpen = useRef(false);
  useEffect(() => {
    if (wasOpen.current && !arrivalOpen) void refreshOnTheWay(client, accountId).catch(() => {});
    wasOpen.current = arrivalOpen;
  }, [arrivalOpen, client, accountId]);

  const answered = useCallback((id: string, keep: boolean, before?: PairAnswer) => {
    setAnswers(now => { const next = new Map(now); if (keep) next.set(id, before); else next.delete(id); return next; });
    refreshSamples(client);
  }, [client]);

  const cell = useCallback<StockNeedsYou['cell']>((colKey, product) => {
    const { needs, needsEntryId, needsAmountText } = product as NeedsProduct;
    if (colKey === 'needsAmount') return { number: true, content: needsAmountText ? <span className="text-tea-text">{needsAmountText}</span> : null };
    if (colKey !== 'needsAct') return undefined;
    if (!needsEntryId) return { content: null };
    const name = nameOf(product);
    return { content: <span className="needs-act" onClick={event => event.stopPropagation()}>
      {needs === 'arrival' ? <Button variant="secondary" type="button" className="way-act btn-words" aria-label={`${name} arrived`} onClick={() => openArrival({ kind: 'tea', entryId: needsEntryId })}>It arrived</Button>
        : needs === 'taste' ? <Button variant="secondary" type="button" className="way-act btn-words" aria-label={`Taste ${name}`} onClick={() => openTaste(needsEntryId)}>Taste</Button>
          : <NeedsDecide entryId={needsEntryId} name={name} before={answers.get(needsEntryId)} onAnswered={answered} onReason={setReasonFor} />}
    </span> };
  }, [openArrival, openTaste, answered, answers]);

  // The samples in the order they are drawn, so a run of tastings follows the list.
  const drawn = useRef<string[]>([]);
  const group = useCallback((list: readonly Product[]) => waitFor ? (list.length ? [{ key: `needs-${waitFor}`, label: GROUP_TITLES[waitFor], items: [...list], totalStock: 0, totalRetail: 0, lifecycle: false }] : []) : NEEDS_GROUPS.flatMap((id): InventoryProductGroup[] => {
    const items = list.filter(product => (product as NeedsProduct).needs === id);
    if (id === 'taste') drawn.current = items.map(product => (product as NeedsProduct).needsEntryId!);
    return items.length ? [{ key: `needs-${id}`, label: needsTitle(id, wares), items, totalStock: 0, totalRetail: 0, lifecycle: false }] : [];
  }), [wares, waitFor]);

  const tasting = taste.id ? entries.find(entry => entry.id === taste.id) : undefined;
  // The run is set when a tasting opens: a saved tasting leaves "Samples to taste" before it is answered.
  const tasteRun = useRef<string[]>([]);
  if (taste.id && !tasteRun.current.includes(taste.id)) tasteRun.current = [...drawn.current];
  if (!taste.id) tasteRun.current = [];
  const run = tasteRun.current;
  const at = taste.id ? run.indexOf(taste.id) : -1;
  const saveReason = (reason: string) => {
    const id = reasonFor;
    if (!id || !reason.trim()) { setReasonFor(null); return; }
    setReasonFailed('');
    saveCompassEntry(id, { notes: rejectReasonNotes(useTeaCompassStore.getState().getEntry(id)?.notes, reason) })
      .then(() => setReasonFor(null)).catch(error => setReasonFailed(plainFailure(error, 'Add a reason')));
  };

  // Reminders are not of one side, so they stand with the teas.
  const todoCount = useNeedsTodoCount(allowed && !wares, accountId);
  const openEntry = (id: string) => {
    const entry = entries.find(found => found.id === id);
    if (entry) onOpenTea(rows.find(row => row.needsEntryId === id) ?? cardAsProduct(entry));
  };
  const shown = waitFor ? waiting?.rows ?? [] : rows;
  const empty = !on || shown.length || (todoCount && !waitFor) ? null : purchases.isLoading ? 'Reading the arrivals' : purchases.isError ? 'Arrivals could not be read. Open this again in a moment.' : waitFor ? 'Nothing waits here.' : 'Nothing needs you.';
  return {
    on, empty, count: purchases.isLoading ? null : count + todoCount, products: shown, waitTitle: waitFor && GROUP_TITLES[waitFor],
    waits: on && !waitFor && shelfGroups.length ? <div className="flex flex-wrap px-1 py-2" role="group" aria-label="Before the shop" data-testid="needs-waits">
      {shelfGroups.map(found => <Button key={found.id} variant="quiet" type="button" onClick={() => setParams(current => withParam(current, 'for', found.id))}>{found.title} {found.rows.length}</Button>)}
    </div> : null, todoCount, group, cell,
    phoneList: (list, folded, onFold, withTodo) => {
      const groups = group(list);
      if (!groups.length) return withTodo && todoCount && !shown.length ? null : <p className="px-3 py-10 text-center text-ui-14 text-tea-text-sec">{empty ?? 'Nothing here matches.'}</p>;
      return <div data-testid="needs-phone-list">{groups.map(({ key, label, items }) => <section key={key} aria-label={label}>
        <div className="px-2"><SupplierLine plain name={label} meta={items.length} expanded={!folded.has(key)}
          onToggle={() => onFold(key)} /></div>
        {!folded.has(key) && <ul>{items.map(product => <li key={product.id} data-product-id={product.id} className="needs-phone-row">
          <button type="button" className="min-h-tap min-w-0 flex-1 text-left" onClick={() => onOpenTea(product)}>
            <span className="block break-words font-display text-ui-16 leading-snug text-tea-text">{nameOf(product)}</span>
            <span className="flex flex-wrap gap-x-3 text-ui-12 text-tea-text-sec">{[product.year, product.vendor, (product as NeedsProduct).needsAmountText].filter(Boolean).map((fact, index) => <span key={index}>{fact}</span>)}</span>
          </button>
          {cell('needsAct', product)?.content}
        </li>)}</ul>}
      </section>)}</div>;
    },
    todo: (folded, onFold, columns) => on && !wares ? <Suspense fallback={null}>
      <StockNeedsTodo folded={folded.has(NEEDS_TODO)} onFold={() => onFold(NEEDS_TODO)} onOpenTea={openEntry} columns={columns} />
    </Suspense> : null,
    over: on ? <>
      <ArrivalReview accepts="tea" />
      {tasting && <EntryTasting key={tasting.id} entry={tasting} onClose={() => { openTaste(null); refreshSamples(client); }} closeRequest={taste.closeRequest} pairLook={NEW_CURATE.pairLook}
        sequence={at >= 0 && run.length > 1 ? { index: at, count: run.length, onSelect: index => { if (run[index]) taste.move(run[index]); } } : undefined} />}
      <RejectReasonSheet open={!!reasonFor} onOpenChange={open => { if (!open) { setReasonFor(null); setReasonFailed(''); } }} submitLabel="Save reason" error={reasonFailed} onSubmit={saveReason} />
    </> : null,
  };
}
