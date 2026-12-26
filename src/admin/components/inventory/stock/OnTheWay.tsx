import { useCallback, useMemo, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, X } from 'lucide-react';
import { Button } from '../../../../components/shared/Button';
import { BottomSheet } from '../../../../components/shared/BottomSheet';
import { CapsTabs } from '../../../../components/shared/CapsTabs';
import { ConfirmDialog } from '../../../../components/shared/ConfirmDialog';
import { CartPanel } from '../../../../components/shared/CartPanel';
import { PointerMenu } from '../../../../components/shared/PointerMenu';
import type { TeaCompassEntry } from '../../../../components/curate/types';
import { useStepParam } from '../../../../hooks/useStepParam';
import { api } from '../../../../lib/api';
import { shopOrderAsTransaction, useShopOrders } from '../../../../components/curate/shopOrders';
import { useLedgerStore } from '../../../../lib/ledgerStore';
import { useReconcileReceivedSampleDrafts } from '../../../../lib/libraryPurchaseState';
import { stockQuantityLabel } from '../domain';
import { noteDay } from '../../../../lib/teaNotes';
import type { Product } from '../../../types';
import { withParam } from '../helpers';
import { effectivePurpose } from '../domain';
import { curateHoldingAsProduct, linkedEntryId } from '../sampleRows';
import type { SampleHolding } from '../phone/PhoneSamplesList';
import { NO_SUPPLIER, WAY_STEPS, amountWords, arrivable, readOnTheWay, supplierNote, wayAmounts, wayCostPerGram, wayCosts, waySuppliers, wayStepLabel, type WayRow, type WayStep, type WaySupplier } from '../onTheWay';
import { typedGrams } from '../../../../components/curate/nextOrder';
import { readyTheOrder, refreshOnTheWay, sayHowMuch, setWayStep, takeOffTheWay } from '../onTheWayActions';
import type { SupplierOrder } from '../supplierOrder';
import { WayPhoneList } from './OnTheWayLists';
import { WayAdd, wayChoices } from './WayAdd';
import { WaySpending } from './WaySpending';
import { WayArrivalList, WayRail, WaySupplierCard, costWords } from './OnTheWayPanel';
import { ManagePageLink } from '../../../../components/ManagePageLink';

// Stock's On the way tab (Adrian, 2026-12-23: "yes" to the pictures in
// on-the-way/same-table.png). It is Stock's own table: each tea on its way
// becomes a row like any other, so search, sort and suppliers work as they
// do everywhere (always the sheet, never cards), and only the columns after Type are its own.

/** A Stock row that is on its way. The figures it shows come from `way`, never from the shelf. */
export type WayProduct = Product & { way?: WayRow; arrivedAt?: string;
  /** What each of the tab's own columns sorts by. */
  wayOrdered?: string | null; wayAmount?: number | null; wayCost?: number | null; wayCostPerGram?: number | null; wayStep?: number };
const WAY_ROW_PREFIX = 'way:';
/** A tea on the way with neither a shelf product nor a Curate record: it only arrives. */
const isWayOnlyRow = (id: string) => id.startsWith(WAY_ROW_PREFIX);

export const WAY_COLUMNS = [
  { key: 'productName', label: 'Product', defaultWidth: 'w-[25%]', alwaysVisible: true },
  { key: 'photo', label: 'Photo', defaultWidth: 'w-[5%]' },
  { key: 'type', label: 'Type', defaultWidth: 'w-[10%]' },
  { key: 'wayAmount', label: 'Amount', defaultWidth: 'w-[11%]' },
  { key: 'wayCost', label: 'Cost', defaultWidth: 'w-[9%]' },
  { key: 'wayCostPerGram', label: 'Cost/g', defaultWidth: 'w-[8%]' },
  { key: 'wayOrdered', label: 'Ordered', defaultWidth: 'w-[8%]' },
  { key: 'wayStep', label: 'Step', defaultWidth: 'w-[24%]' },
] as const;
type Step = WayStep | 'arrived';
const isStep = (value: string | null): value is Step => WAY_STEPS.some(step => step.value === value);

/** The orders, arrivals and next order, read once and shared by On the way and by Samples' marks. */
function useWayRows(accountId: string | null, products: readonly Product[], entries: readonly TeaCompassEntry[], on: boolean) {
  const tracking = useQuery({ queryKey: ['purchase-tracking', accountId], queryFn: () => api.purchaseOrders.tracking(), enabled: on && !!accountId, staleTime: 15_000 });
  const transactions = useLedgerStore(state => state.transactions);
  const rows = useMemo(() => {
    if (!on || !tracking.data?.rows) return [];
    const byId = new Map(products.map(product => [product.id, product]));
    return readOnTheWay({ tracking: tracking.data.rows, transactions, entries, shelf: id => { const product = byId.get(id); return product && { type: product.type, entryId: linkedEntryId(product, entries) }; } });
  }, [on, tracking.data, transactions, products, entries]);
  return { rows, tracking };
}

/** "on the way, 1,400 g" beside a sample whose order is still coming; "sample here" beside a tea on the way that he already holds. */
function comingMark(row: WayRow | undefined): string | undefined {
  if (!row || row.step === 'next') return undefined;
  const amount = amountWords(arrivable(row.parts));
  return `on the way${amount ? `, ${amount}` : ''}`;
}
const sampleHere = (holding: SampleHolding | undefined, live: TeaCompassEntry | undefined) => {
  const state = live?.sampleState ?? holding?.entry.sample_state;
  return (state === 'received' || state === 'tasted') && holding?.sample_grams !== 0;
};

/** How much to order, typed right on the tea. */
export function WayAmountField({ row }: { row: WayRow }) {
  const part = row.parts[0];
  const [typed, setTyped] = useState<string | null>(null);
  const save = () => {
    if (typed === null) return;
    const amount = typedGrams(typed);
    if (amount !== null || !typed.trim()) sayHowMuch(part, amount);
    setTyped(null);
  };
  return <label className="way-amount" onClick={event => event.stopPropagation()}>
    <input inputMode="decimal" aria-label={`How much ${row.name} to order`} placeholder="how much" value={typed ?? (part.kind === 'draft' ? part.quantity ?? '' : '')}
      onFocus={event => event.currentTarget.select()} onChange={event => setTyped(event.target.value)} onBlur={save}
      onKeyDown={event => { event.stopPropagation(); if (event.key === 'Enter') event.currentTarget.blur(); if (event.key === 'Escape') setTyped(null); }} />
    <span>{part.unit === 'g' ? 'g' : part.quantity === 1 ? 'piece' : 'pieces'}</span>
  </label>;
}

function rowProduct(row: WayRow, shelf: ReadonlyMap<string, Product>, holdings: ReadonlyMap<string, SampleHolding>, entries: ReadonlyMap<string, TeaCompassEntry>): WayProduct {
  const held = row.productId ? shelf.get(row.productId) : undefined;
  const holding = row.entryId ? holdings.get(row.entryId) : undefined;
  const live = row.entryId ? entries.get(row.entryId) : undefined;
  const base = held ?? (holding ? curateHoldingAsProduct(holding, live ?? null)
    : live ? curateHoldingAsProduct({ entry: { id: live.id }, stock_grams: 0, sample_grams: null, samples: [] } as unknown as SampleHolding, live)
      : { id: `${WAY_ROW_PREFIX}${row.id}`, productName: row.name, givenName: '', year: '', form: '', originRegion: '', originCountry: '', status: 'Draft', lowStockThreshold: 0, costPerGramUSD: 0, pricePerGramUSD: 0 } as unknown as Product);
  const { grams, pieces } = wayAmounts(row.parts);
  const { totals } = wayCosts(row.parts);
  return { ...base, type: (row.type === 'Teaware' ? 'Teaware' : base.type || row.type) as Product['type'], vendor: row.vendorName === NO_SUPPLIER ? undefined : row.vendorName, vendorId: row.vendorId ?? base.vendorId, stockGrams: grams, quantityUnits: pieces || undefined, way: row,
    wayOrdered: row.parts.map(part => part.orderedAt).filter(Boolean).sort()[0] ?? null, wayAmount: grams || pieces || null, wayCost: totals.length === 1 ? totals[0].amount : null,
    wayCostPerGram: wayCostPerGram(row), wayStep: WAY_STEPS.findIndex(option => option.value === row.step) } as WayProduct;
}

export interface OnTheWay {
  on: boolean;
  /** The rows for Stock's table, already narrowed to the chosen step. */
  products: WayProduct[];
  /** The caps row under the tabs. */
  bar: ReactNode;
  cell: (colKey: string, product: Product) => { content: ReactNode; number?: boolean } | undefined;
  mark: (product: Product) => string | undefined;
  /** The head of a supplier's box: how much is coming, what it costs, and what can be done now. */
  head: (label: string) => { summary: string[]; action: ReactNode } | null;
  /** The supplier's one next step, in the side bar. */
  line: (label: string) => { note: string } | null;
  openSupplier: (label: string) => void;
  /** A tea opened from the list: its record, or its arrival when it has none. */
  openTea: (product: Product) => void;
  /** One tea arrived: from its row, or dropped on the Tea chest tab. */
  arrived: (productId: string) => void;
  /** The side bar while a supplier or an arrival is open; null leaves it to the suppliers. */
  rail: ReactNode;
  /** The basket, the step menu, and on a phone the same panel as a sheet. */
  over: ReactNode;
  /** Said in place of the list while there is nothing to show; null when there is. */
  empty: ReactNode;
  /** The phone's whole body: the steps, then the teas by supplier. */
  phoneList: (products: readonly Product[]) => ReactNode;
}

export function useOnTheWay({ view, accountId, products, entries, holdings, teaware, phone, order, onOpenTea, say }: {
  /** On the way itself, or Samples, which only borrows the marks. */
  view: 'way' | 'samples' | null; accountId: string | null; products: readonly Product[]; entries: readonly TeaCompassEntry[]; holdings: readonly SampleHolding[] | undefined;
  teaware: boolean; phone: boolean; order: SupplierOrder; onOpenTea: (product: Product) => void; say: (message: string, type: 'success' | 'error' | 'info') => void;
}): OnTheWay {
  const on = view === 'way';
  // The draft orders are read here now that Curate has no button, so they are tidied here too.
  useReconcileReceivedSampleDrafts(on);
  const client = useQueryClient();
  const [params, setParams] = useSearchParams();
  const raw = params.get('step');
  const step = on && isStep(raw) ? raw : null;
  // What is open beside the list is a step: seller:<name>, came:<name>, tea:<row id>, add:<tea id, or nothing yet>, next:<tea id> (the same, still to order), spending or order (the basket).
  const [open, setOpen] = useStepParam('way');
  const { rows: everyRow, tracking } = useWayRows(accountId, products, entries, view !== null);
  const lately = useQuery({ queryKey: ['on-the-way-arrived', accountId], queryFn: () => api.onTheWay.arrived(), enabled: on && !!accountId, staleTime: 30_000 });
  const [menu, setMenu] = useState<{ x: number; y: number; row: WayRow } | null>(null);
  const [leaving, setLeaving] = useState<WayRow | null>(null);
  const held = useMemo(() => new Map((holdings ?? []).map(holding => [String(holding.entry.id), holding])), [holdings]);
  const known = useMemo(() => new Map(entries.map(entry => [entry.id, entry])), [entries]);
  // A cake is ordered in pieces and is still tea: pieces alone only mean teaware when no record says.
  const transactions = useLedgerStore(state => state.transactions);
  const rows = useMemo(() => everyRow.filter(row => (row.type === 'Teaware' || (known.get(row.entryId ?? '')?.category !== 'tea' && row.parts.every(part => part.unit === 'unit'))) === teaware), [everyRow, known, teaware]);
  const sampleGrams = useMemo(() => new Map([...held].map(([id, holding]) => [id, sampleHere(holding, known.get(id)) ? holding.sample_grams : null])), [held, known]);
  const shelf = useMemo(() => new Map(products.map(product => [product.id, product])), [products]);
  const coming = useMemo(() => rows.map(row => rowProduct(row, shelf, held, known)), [rows, shelf, held, known]);
  const arrivedProducts = useMemo(() => (lately.data?.arrived ?? []).flatMap(line => {
    const product = shelf.get(line.product_id);
    return product && (product.type === 'Teaware') === teaware ? [{ ...product, ...(teaware ? { quantityUnits: line.quantity } : { stockGrams: line.quantity }), arrivedAt: line.arrived_at } as WayProduct] : [];
  }), [lately.data, shelf, teaware]);
  const shown = step === 'arrived' ? arrivedProducts : step ? coming.filter(product => product.way!.step === step) : coming;
  const suppliers = useMemo(() => order.sort(waySuppliers(rows), group => group.label), [rows, order]);
  const supplierOf = useCallback((label: string): WaySupplier | undefined => suppliers.find(group => group.label === label || group.key === label), [suppliers]);

  // The cells keep one identity between renders, so what they do is read when tapped.
  const doRow = useRef<{ order: (row: WayRow) => void; off: (row: WayRow) => void }>({ order: () => {}, off: () => {} });
  const cell = useCallback<OnTheWay['cell']>((colKey, product) => {
    const { way, arrivedAt } = product as WayProduct;
    if (!colKey.startsWith('way')) return undefined;
    if (!way) {
      if (colKey === 'wayAmount') return { number: true, content: <span className="text-tea-text">{Number(product.type === 'Teaware' ? product.quantityUnits : product.stockGrams).toLocaleString('en-US')}</span> };
      if (colKey === 'wayStep') return { content: <span className="block truncate">{arrivedAt ? `Arrived ${noteDay(arrivedAt)}` : 'Arrived'}</span> };
      return { content: null };
    }
    const add = <span className="text-tea-text-dim">add</span>;
    if (colKey === 'wayOrdered') { const days = [...new Set(way.parts.flatMap(part => part.orderedAt ? [noteDay(part.orderedAt)] : []))]; return { content: days.length ? <span className="block truncate" title={days.join(', ')}>{days.join(', ')}</span> : null }; }
    if (colKey === 'wayAmount' && way.step === 'next' && way.parts[0]?.entryId) return { number: true, content: <WayAmountField row={way} /> };
    if (colKey === 'wayAmount') { const { grams, pieces } = wayAmounts(way.parts); return { number: true, content: grams || pieces ? <span className="text-tea-text">{grams && pieces ? amountWords(way.parts) : stockQuantityLabel(grams || pieces)}</span> : add }; }
    if (colKey === 'wayCost') { const cost = costWords(way.parts); return { number: true, content: cost ? <span className="text-tea-text">{cost}</span> : wayCosts(way.parts).missing ? (way.step === 'next' ? null : add) : <span className="text-tea-text">0</span> }; }
    if (colKey === 'wayCostPerGram') { const each = wayCostPerGram(way); return { number: true, content: each === null ? null : each.toFixed(2) }; }
    // Where it is, the one thing to do about it, and the way off (Adrian, 2026-12-23).
    const next = way.step === 'next';
    return { content: <span className="way-step" onClick={event => event.stopPropagation()}>
      {next ? <span className="flex-1" /> : <button type="button" className="tap-target way-step-word" aria-haspopup="menu" aria-label={`${wayStepLabel(way.step)}: change where ${way.name} is`}
        onClick={(event: MouseEvent) => setMenu({ x: event.clientX, y: event.clientY, row: way })}>{wayStepLabel(way.step)}</button>}
      <Button variant="secondary" type="button" className="way-act" aria-label={next ? `Order ${way.name}` : `${way.name} arrived`} onClick={() => next ? doRow.current.order(way) : setOpen(`tea:${way.id}`)}>{next ? 'Order' : 'It arrived'}</Button>
      <Button variant="plain" type="button" className="tap-target way-off" aria-label={`Take ${way.name} off`} title="Take off" onClick={() => next ? doRow.current.off(way) : setLeaving(way)}><X size={16} aria-hidden="true" /></Button>
    </span> };
  }, [setOpen]);

  const ofEntry = useMemo(() => new Map(everyRow.flatMap(row => row.entryId ? [[row.entryId, row] as const] : [])), [everyRow]);
  const mark = useCallback((product: Product) => {
    if (view === 'samples') return comingMark(ofEntry.get(linkedEntryId(product, entries as TeaCompassEntry[]) ?? ''));
    const way = (product as WayProduct).way;
    if (!way?.entryId || !sampleHere(held.get(way.entryId), known.get(way.entryId))) return undefined;
    const grams = sampleGrams.get(way.entryId);
    return grams ? `sample here, ${grams} g` : 'sample here';
  }, [view, ofEntry, entries, held, known, sampleGrams]);

  const placeOrder = (group: WaySupplier) => { readyTheOrder(group.rows.flatMap(row => row.parts)); setOpen('order'); };
  const head: OnTheWay['head'] = label => {
    const group = !on || step === 'arrived' ? undefined : supplierOf(label);
    if (!group) return null;
    const parts = group.rows.flatMap(row => row.parts);
    const next = parts.some(part => part.step === 'next');
    const placed = arrivable(parts).length > 0;
    // Teas still to order never hide that the ones already ordered can arrive.
    const acts = [
      ...(next && !(step && step !== 'next') ? [{ label: 'Place the order', run: () => placeOrder(group) }] : []),
      ...(placed && step !== 'next' ? [{ label: 'All arrived', run: () => setOpen(`came:${group.key}`) }] : []),
    ];
    // Two actions leave a phone's line no room for the amount; each tea says its own.
    return { summary: phone && acts.length > 1 ? [] : [amountWords(parts), costWords(parts)].filter(Boolean),
      action: acts.length ? <>{acts.map(act => <Button key={act.label} variant="secondary" type="button" className="way-act btn-words" onClick={event => { event.stopPropagation(); act.run(); }}>{act.label}</Button>)}</> : null };
  };
  const line: OnTheWay['line'] = label => {
    const group = step === 'arrived' ? undefined : supplierOf(label);
    if (!group) return null;
    return { note: supplierNote(group) };
  };

  const counts = (value: Step) => rows.filter(row => row.step === value).length;
  const choose = (next: Step | null) => setParams(current => withParam(current, 'step', next), { replace: true }); // history: refine
  const bar = on ? <div className="way-bar"><CapsTabs<Step | 'all'> ariaLabel="On the way steps" active={step ?? 'all'} onChange={id => choose(id === 'all' || id === step ? null : id)}
    tabs={[{ id: 'all', label: 'All' }, ...WAY_STEPS.map(option => ({ id: option.value, label: option.label, count: option.value === 'arrived' ? undefined : counts(option.value) }))]} />
    <Button variant="secondary" type="button" className="way-act" icon={<Plus size={14} aria-hidden="true" />} onClick={() => setOpen('add:')}><span className="max-md:sr-only">Put on the way</span></Button><span className="max-md:hidden"><ManagePageLink id="purchases" /> <ManagePageLink id="spending" to={`?${withParam(params, 'way', 'spending')}`} here={open === 'spending'} /></span></div> : null;

  const move = async (row: WayRow, to: 'ordered' | 'shipped') => {
    try { await setWayStep(arrivable(row.parts), to); await refreshOnTheWay(client, accountId); }
    catch (error) { say(error instanceof Error ? error.message : 'It could not be saved. Try again.', 'error'); }
  };
  const takeOff = async (row: WayRow) => {
    const coming = arrivable(row.parts);
    const off = row.step === 'next' ? row.parts : coming;
    const held = products.some(product => (product.id === row.productId || (!!row.entryId && linkedEntryId(product, entries) === row.entryId))
      && effectivePurpose(product) !== 'sample' && (Number(product.stockGrams) > 0 || Number(product.quantityUnits) > 0));
    try { await takeOffTheWay(off, { held, still: off.length < row.parts.length }); say(`${row.name} is off${off.length < row.parts.length ? ', and still on Next order' : ' the list'}.`, 'success'); }
    catch (error) { say(error instanceof Error ? error.message : 'It could not be saved. Try again.', 'error'); }
    // A tea bought twice can come half off, so the list is read again either way.
    finally { await refreshOnTheWay(client, accountId).catch(() => {}); }
  };
  doRow.current = { order: row => { const found = supplierOf(row.vendorName); if (found) placeOrder(found); }, off: row => { void takeOff(row); } };
  const shop = useShopOrders(on);
  /** The orders behind a supplier's teas: this device's own, else as the shop recorded it. */
  const ordersOf = (group: WaySupplier) => {
    const parts = group.rows.flatMap(row => row.parts);
    const drafts = new Set(parts.filter(part => part.kind === 'draft').map(part => part.id));
    const recorded = [...new Set(parts.flatMap(part => part.orderId ?? []))];
    return [...transactions.filter(tx => tx.status === 'draft' && tx.items.some(item => drafts.has(item.id))),
      ...recorded.flatMap(id => { const own = transactions.find(tx => tx.purchaseOrderId === id); const order = own ? undefined : shop.orders.find(found => found.id === id); return own ?? (order ? shopOrderAsTransaction(order) : []); })];
  };
  const documentsOf = (group: WaySupplier) => {
    const receipts = new Set(group.rows.flatMap(row => row.parts).flatMap(part => part.receiptId ?? []));
    const found = (tracking.data?.rows ?? []).flatMap(row => row.source_document && row.receipt && receipts.has(row.receipt.id) ? [row.source_document] : []);
    return [...new Map(found.map(document => [document.import_id, document])).values()];
  };

  const at = open.indexOf(':');
  const kind = open.slice(0, at), id = open.slice(at + 1);
  const group = on && (kind === 'seller' || kind === 'came') ? supplierOf(id) : undefined;
  const one = on && kind === 'tea' ? rows.find(row => row.id === id) : undefined;
  const close = () => setOpen(null);
  // Arriving from the supplier's card goes back to it; the list keeps its rows until it is left.
  const [held_, setHeld] = useState<{ open: string; rows: WayRow[]; title: string } | null>(null);
  const arriving = on && (kind === 'came' || kind === 'tea');
  const subject = kind === 'came' ? group && { open, rows: group.rows, title: group.label } : one && { open, rows: [one], title: one.name };
  if (arriving && subject && held_?.open !== open) setHeld(subject);
  const list = arriving ? (held_?.open === open ? held_ : subject) : undefined;
  const openTea = (product: Product) => { const row = (product as WayProduct).way; if (row && isWayOnlyRow(product.id)) setOpen(arrivable(row.parts).length ? `tea:${row.id}` : `seller:${row.vendorName}`); else onOpenTea(product); };
  const openRow = (row: WayRow) => { const product = coming.find(candidate => candidate.way === row); if (product) openTea(product); };
  const adding = on && (kind === 'add' || kind === 'next');
  const choices = useMemo(() => adding ? wayChoices(products, entries, teaware) : [], [adding, products, entries, teaware]);
  const spending = on && open === 'spending';
  const body = spending ? <WaySpending key={accountId} tracking={tracking.data?.rows} failed={tracking.isError} onRetry={() => { void tracking.refetch(); }} onSupplier={name => { const found = supplierOf(name); return found && (() => setOpen(`seller:${found.key}`)); }} say={say} />
    : adding ? <WayAdd key={id} toOrder={kind === 'next'} choices={choices} chosen={choices.find(choice => choice.id === id) ?? choices.find(choice => choice.entryId === id) ?? null} onChoose={next => setOpen(`add:${next ?? ''}`)} onDone={close} say={say} />
    : list ? <><h2 className="stock-tea-rail-name">{list.title}</h2><p className="mb-1 mt-1 text-ui-13 text-tea-text-sec">What came?</p>
      <WayArrivalList key={open} rows={list.rows} sampleGrams={sampleGrams} onDone={close} say={say} /></>
    : group ? <WaySupplierCard key={group.key} group={group} documents={documentsOf(group)} orders={ordersOf(group)} onArrived={() => setOpen(`came:${group.key}`)} onOrder={() => placeOrder(group)} onOpen={openRow} say={say} /> : null;
  const position = group ? suppliers.indexOf(group) : -1;
  const rail = body && !phone ? <WayRail back="Suppliers" onClose={close} {...(kind === 'seller' ? { onStep: (by: number) => { const next = suppliers[position + by]; if (next) setOpen(`seller:${next.key}`); }, first: position <= 0, last: position === suppliers.length - 1 } : {})}>{body}</WayRail> : null;

  const lines = { cell, mark, head, order, onOpen: openTea, onSupplier: (label: string) => { const found = supplierOf(label); if (found) setOpen(`seller:${found.key}`); } };
  const empty = !on || shown.length ? null : tracking.isError
    ? <Button variant="plain" type="button" onClick={() => { void tracking.refetch(); }} className="tap-target text-tea-text">Orders could not be read. Try again</Button>
    : tracking.isPending || (step === 'arrived' && lately.isPending) ? 'Reading the orders' : step === 'arrived' ? 'Nothing has arrived in the last 60 days.' : step ? `Nothing here is ${step === 'next' ? 'waiting to be ordered' : step}.` : 'Nothing is on the way.';

  return {
    on, products: shown, bar, cell, mark, head, line, rail, openTea, empty,
    phoneList: list => <><div className="px-3">{bar}</div>{empty ? <p className="px-3 py-10 text-center text-ui-14 text-tea-text-sec">{empty}</p>
      : <WayPhoneList products={list} {...lines} />}</>,
    openSupplier: label => { const found = supplierOf(label); if (found) setOpen(`seller:${found.key}`); },
    arrived: productId => { const row = coming.find(product => product.id === productId)?.way; if (row && arrivable(row.parts).length) setOpen(`tea:${row.id}`); else if (row) say('Place the order first, then it can arrive.', 'info'); },
    over: on ? <>
      {phone ? <BottomSheet open={!!body} onOpenChange={value => { if (!value) close(); }} title={list ? 'It arrived' : adding ? 'Put on the way' : 'On the way'} large><div className="px-4 pb-nav-gap">{body}</div></BottomSheet> : null}
      {open === 'order' ? <CartPanel mode="buying" isOpen onClose={close} /> : null}
      {leaving ? <ConfirmDialog isOpen title={`Take ${leaving.name} off?`} message={`The ${amountWords(arrivable(leaving.parts))} still coming ${leaving.parts.length > 1 ? 'are' : 'is'} cancelled. Nothing in Stock changes.`} confirmText="Take off" cancelText="Keep"
        onConfirm={() => { const row = leaving; setLeaving(null); void takeOff(row); }} onCancel={() => setLeaving(null)} /> : null}
      {menu ? <PointerMenu at={menu} label={menu.row.name} testId="way-step-menu" onClose={() => setMenu(null)} items={menu.row.step === 'next'
        ? [{ label: 'Place the order', run: () => { const found = supplierOf(menu.row.vendorName); if (found) placeOrder(found); } }]
        : [...(menu.row.step === 'shipped' ? (arrivable(menu.row.parts).some(part => part.kind === 'line' && !part.orderId) ? [] : [{ label: 'Ordered', run: () => { void move(menu.row, 'ordered'); } }]) : [{ label: 'Shipped', run: () => { void move(menu.row, 'shipped'); } }]),
          { label: 'Arrived', run: () => setOpen(`tea:${menu.row.id}`) }]} /> : null}
    </> : null,
  };
}

