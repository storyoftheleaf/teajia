import { useRef, useState, type ReactNode } from 'react';
import { Camera, ChevronLeft, ChevronRight, FileText, MessageSquare, Tag, Truck, X } from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { Button } from '../../../../components/shared/Button';
import { money } from '../../../../components/shared/BuyingBasket';
import { OrderMessageSheet } from '../../../../components/curate/OrderMessageSheet';
import { parcelMessage } from '../../../../components/curate/orderMessage';
import { useOpenTagList } from '../../../../components/curate/TagListDoor';
import { OrderPhotos, useOrderPdf } from '../../../../components/curate/OrderPaper';
import { useTeaTagList } from '../../../../components/curate/teaTagList';
import { useLedgerStore, type LedgerTransaction } from '../../../../lib/ledgerStore';
import { useAppStore } from '../../../../lib/store';
import { noteDay } from '../../../../lib/teaNotes';
import { PurchaseInvoiceEvidence } from '../PurchaseInvoiceEvidence';
import { amountWords, arrivable, wayCosts, wayStepLabel, type WayPart, type WayRow, type WaySupplier } from '../onTheWay';
import { putInStock, refreshOnTheWay, setWayTracking, type CameIn } from '../onTheWayActions';

type Say = (message: string, type: 'success' | 'error' | 'info') => void;
const failure = (error: unknown) => (error instanceof Error ? error.message : 'It could not be saved. Try again.');
export const costWords = (parts: readonly WayPart[]) => wayCosts(parts).totals.map(total => money(total.amount, total.currency)).join(' + ');

/** Said about one part when its tea has more than one: which purchase it is. */
const whichPart = (part: WayPart) => part.orderedAt ? `ordered ${noteDay(part.orderedAt)}` : part.kind === 'arrival' ? 'noted by hand' : '';

/**
 * It arrived (Adrian, 2026-12-23): every tea ticked with what was ordered. Fix
 * a weight, untick what did not come, one tap. Nothing goes on sale: the teas
 * land in the Tea chest.
 */
export function WayArrivalList({ rows, sampleGrams, onDone, say }: {
  rows: readonly WayRow[];
  /** Known grams left of each tea's sample, by its Curate id: they join the new stock. */
  sampleGrams: ReadonlyMap<string, number | null>;
  onDone: () => void; say: Say;
}) {
  const client = useQueryClient();
  const accountId = useAppStore(state => state.activeAccountId);
  // The list stays as it was opened, so a tea that goes in does not pull the rows out from under a failed one.
  const [opened] = useState(() => rows.map(row => ({ row, parts: arrivable(row.parts) })).filter(({ parts }) => parts.length));
  const [off, setOff] = useState<ReadonlySet<string>>(new Set());
  const [weights, setWeights] = useState<Record<string, string>>({});
  const [coming, setComing] = useState<ReadonlySet<string>>(new Set());
  const [inStock, setInStock] = useState<ReadonlySet<string>>(new Set());
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [progress, setProgress] = useState<number | null>(null);
  const tap = useRef(crypto.randomUUID());

  const all = opened.flatMap(({ parts }) => parts);
  const typed = (part: WayPart) => weights[part.key] ?? String(part.quantity);
  const amountOf = (part: WayPart) => { const text = typed(part).trim(); const value = Number(text); return text !== '' && Number.isFinite(value) && value > 0 && (part.unit === 'g' || Number.isInteger(value)) ? value : null; };
  const ticked = all.filter(part => !off.has(part.key) && !inStock.has(part.key));
  const unread = ticked.find(part => amountOf(part) === null);
  const flip = (set: ReadonlySet<string>, key: string) => { const next = new Set(set); if (!next.delete(key)) next.add(key); return next; };

  const put = async () => {
    const came: CameIn[] = ticked.map(part => ({ part, quantity: amountOf(part)!, rest: coming.has(part.key) && amountOf(part)! < part.quantity! ? 'coming' : 'none' }));
    setProgress(0); setErrors({});
    const result = await putInStock(came, tap.current, setProgress);
    setInStock(current => new Set([...current, ...result.done.map(part => part.key)]));
    setErrors(Object.fromEntries(result.failed.map(({ part, why }) => [part.key, why])));
    setProgress(null);
    await refreshOnTheWay(client, accountId).catch(() => {});
    if (result.done.length) say(`${result.done.length === 1 ? result.done[0].name : `${result.done.length} teas`} in the Tea chest${result.sampleGrams ? `, with ${result.sampleGrams} g left of the ${result.done.length === 1 ? 'sample' : 'samples'}` : ''}.`, 'success');
    if (!result.failed.length) onDone();
  };

  if (!all.length) return <p className="py-6 text-ui-14 text-tea-text-sec">Nothing here has been ordered yet.</p>;
  return <div data-testid="way-arrival">
    <ul>{opened.flatMap(({ row, parts }) => parts.map((part, index) => {
      const on = !off.has(part.key);
      const amount = amountOf(part);
      const short = on && amount !== null && amount < part.quantity!;
      const sample = index === 0 && part.unit === 'g' && row.entryId ? sampleGrams.get(row.entryId) : undefined;
      const notes = [parts.length > 1 ? whichPart(part) : '', sample ? `${sample} g of the sample joins it` : ''].filter(Boolean).join(' · ');
      return <li key={part.key} className="border-b border-tea-border py-2" data-testid="way-arrival-tea">
        <div className="flex items-center gap-3">
          <label className="flex min-h-tap min-w-0 flex-1 cursor-pointer items-center gap-3">
            <input type="checkbox" className="h-4 w-4 shrink-0 accent-tea-gold" checked={on && !inStock.has(part.key)} disabled={progress !== null || inStock.has(part.key)} onChange={() => setOff(current => flip(current, part.key))} />
            <span className={`min-w-0 break-words font-display text-ui-15 leading-snug ${on ? 'text-tea-text' : 'text-tea-text-sec'}`}>{row.name}
              {notes ? <span className="block font-sans text-ui-12 text-tea-text-sec">{notes}</span> : null}</span>
          </label>
          {inStock.has(part.key) ? <span className="shrink-0 text-ui-13 text-tea-text-sec">In</span> : <span className="flex shrink-0 items-baseline gap-1 text-ui-13 text-tea-text-sec">
            <input inputMode="decimal" aria-label={`How much ${row.name} came`} value={typed(part)} disabled={!on || progress !== null} onFocus={event => event.currentTarget.select()}
              onChange={event => { const value = event.currentTarget.value; setWeights(current => ({ ...current, [part.key]: value })); }}
              className="num w-20 border-b border-tea-border bg-transparent py-1 text-right text-ui-16 text-tea-text outline-none focus:border-tea-gold disabled:text-tea-text-dim" />
            {part.unit === 'g' ? 'g' : 'pc'}</span>}
        </div>
        {short && !inStock.has(part.key) ? <div role="group" aria-label={`The rest of ${row.name}`} className="flex justify-end gap-1 pb-1">
          {([['none', "That's all"], ['coming', 'Rest still coming']] as const).map(([value, label]) => <button key={value} type="button" aria-pressed={coming.has(part.key) === (value === 'coming')}
            onClick={() => setComing(current => (current.has(part.key) === (value === 'coming') ? current : flip(current, part.key)))}
            className="tap-target px-3 py-1 text-ui-12 text-tea-text-sec hover:text-tea-text aria-pressed:bg-tea-elevated aria-pressed:text-tea-text">{label}</button>)}
        </div> : null}
        {errors[part.key] ? <p role="alert" className="pb-1 text-ui-12 text-tea-error">{errors[part.key]}</p> : null}
      </li>;
    }))}</ul>
    <button type="button" className="tea-sheet-next mt-4 w-full disabled:opacity-60" disabled={progress !== null || !ticked.length || !!unread} onClick={() => { void put(); }} data-testid="way-put-in-stock">
      {progress !== null ? `Putting ${Math.min(progress + 1, ticked.length)} of ${ticked.length} in the Tea chest`
        : unread ? `Say how much ${unread.name} came` : ticked.length ? `Put ${ticked.length === 1 ? '1 tea' : `${ticked.length} teas`} in the Tea chest` : 'Tick what came'}
    </button>
  </div>;
}

/** One parcel of a supplier's: an order, or the teas noted in Curate together. */
interface Parcel { key: string; label: string; tracking: string | null; parts: WayPart[] }
function parcelsOf(rows: readonly WayRow[]): Parcel[] {
  const parcels = new Map<string, Parcel>();
  for (const row of rows) for (const part of arrivable(row.parts)) {
    const key = part.kind === 'line' ? part.orderId ?? part.receiptId! : 'noted';
    const parcel = parcels.get(key) ?? { key, label: part.kind === 'line' && part.orderedAt ? `Ordered ${noteDay(part.orderedAt)}` : 'Noted by hand', tracking: null, parts: [] };
    parcel.tracking ??= part.tracking; parcel.parts.push(part); parcels.set(key, parcel);
  }
  return [...parcels.values()];
}

function TrackingLine({ parcel, alone, say }: { parcel: Parcel; alone: boolean; say: Say }) {
  const client = useQueryClient();
  const accountId = useAppStore(state => state.activeAccountId);
  const [value, setValue] = useState(parcel.tracking ?? '');
  const [busy, setBusy] = useState(false);
  const save = async () => {
    if (value.trim() === (parcel.tracking ?? '')) return;
    setBusy(true);
    try { await setWayTracking(parcel.parts, value); await refreshOnTheWay(client, accountId); say(value.trim() ? 'Tracking saved. Marked shipped.' : 'Tracking taken off.', 'success'); }
    catch (error) { say(failure(error), 'error'); }
    finally { setBusy(false); }
  };
  return <label className="block border-b border-tea-border py-2">
    {alone ? null : <span className="block text-ui-12 text-tea-text-sec">{parcel.label} · {parcel.parts.length === 1 ? '1 tea' : `${parcel.parts.length} teas`}</span>}
    <input aria-label={`Tracking number, ${parcel.label}`} placeholder="Paste a tracking number" value={value} disabled={busy} onChange={event => setValue(event.target.value)} onBlur={() => { void save(); }}
      onKeyDown={event => { if (event.key === 'Enter') event.currentTarget.blur(); }}
      className="num min-h-tap w-full bg-transparent text-ui-15 text-tea-text outline-none placeholder:text-tea-text-dim" />
  </label>;
}

/** One order as a PDF, to send or keep. The day tells two orders apart. */
function OrderPdf({ order, alone }: { order: LedgerTransaction; alone: boolean }) {
  const { busy, share } = useOrderPdf(order);
  return <Button variant="plain" type="button" className="stock-tea-rail-act" disabled={busy} aria-label={`Order as PDF, ${noteDay(order.createdAt)}`} onClick={() => { void share(); }}><FileText size={16} aria-hidden="true" /><span>{alone ? 'PDF' : `PDF ${noteDay(order.createdAt)}`}</span></Button>;
}

/** Everything coming from one supplier: message them, the parcel's number, the
 *  invoice, the order as a PDF and its photos, each tea with its amount, and It arrived. */
export function WaySupplierCard({ group, documents, orders, onArrived, onOrder, onOpen, say }: {
  group: WaySupplier; documents: readonly { import_id: string; title: string | null }[];
  /** The orders these teas are on, the draft included. */
  orders: readonly LedgerTransaction[];
  onArrived: () => void; onOrder: () => void; onOpen: (row: WayRow) => void; say: Say;
}) {
  const [tracking, setTracking] = useState(false);
  const [photos, setPhotos] = useState(false);
  // Photos are kept with the order on the device it was made on.
  const kept = useLedgerStore(state => state.transactions).filter(tx => orders.some(order => order.id === tx.id));
  const account = useAppStore(state => state.activeAccountId) || 'guest';
  const openTags = useOpenTagList();
  const tagged = [...new Set(group.rows.flatMap(row => row.entryId ?? []))];
  const [messaging, setMessaging] = useState<LedgerTransaction | null>(null);
  const parts = group.rows.flatMap(row => row.parts);
  const placed = arrivable(parts);
  // A delivery with no order behind it has nowhere to keep a number.
  const parcels = parcelsOf(group.rows).filter(parcel => parcel.parts.some(part => part.kind === 'arrival' || part.orderId));
  const steps = [...new Set(group.rows.map(row => row.step))];
  const shipped = placed.length > 0 && placed.every(part => part.step === 'shipped');
  const listed = placed.length ? placed : parts;
  // The sheet reads who it is for from the order's shape; the words are ours.
  const message = () => setMessaging({ id: group.key, direction: 'purchase', counterpartyName: group.label, counterpartyId: group.vendorId ?? undefined, items: [], photos: [], status: 'confirmed', currency: 'USD', createdAt: '', updatedAt: '' } as unknown as LedgerTransaction);
  const line = (label: string, value: ReactNode) => <div className="stock-tea-rail-line"><span className="stock-switch-label">{label}</span><span className="stock-tea-rail-right"><span className="stock-tea-rail-value">{value}</span></span></div>;
  const cost = costWords(parts);
  const missing = wayCosts(placed).missing;
  return <div data-testid="way-supplier">
    <h2 className="stock-tea-rail-name">{group.label}</h2>
    {placed.length > 0 || tagged.length > 0 || orders.length > 0 ? <div className="stock-tea-rail-acts">
      {placed.length > 0 ? <Button variant="plain" type="button" className="stock-tea-rail-act" onClick={message}><MessageSquare size={16} aria-hidden="true" /><span>Message</span></Button> : null}
      {placed.length > 0 && parcels.length ? <Button variant="plain" type="button" className="stock-tea-rail-act" aria-expanded={tracking} onClick={() => setTracking(open => !open)}><Truck size={16} aria-hidden="true" /><span>Tracking</span></Button> : null}
      {tagged.length ? <Button variant="plain" type="button" className="stock-tea-rail-act" onClick={() => { const { lists, add } = useTeaTagList.getState(); add(account, tagged.filter(id => !lists[account]?.some(row => row.id === id))); openTags(); }}><Tag size={16} aria-hidden="true" /><span>Tags</span></Button> : null}
      {orders.map(order => <OrderPdf key={order.id} order={order} alone={orders.length === 1} />)}
      {kept.length ? <Button variant="plain" type="button" className="stock-tea-rail-act" aria-expanded={photos} onClick={() => setPhotos(open => !open)}><Camera size={16} aria-hidden="true" /><span>Photos</span></Button> : null}
      {documents.map(document => <PurchaseInvoiceEvidence key={document.import_id} look="square" importId={document.import_id} title={document.title} />)}
    </div> : null}
    {tracking ? parcels.map(parcel => <TrackingLine key={parcel.key} parcel={parcel} alone={parcels.length === 1} say={say} />) : null}
    {photos ? kept.map(order => <OrderPhotos key={order.id} txId={order.id} photos={order.photos} />) : null}
    <div className="stock-tea-rail-lines">
      {line('Step', steps.map(wayStepLabel).join(', '))}
      {!tracking && parcels.length === 1 && parcels[0].tracking ? line('Tracking', parcels[0].tracking) : null}
      {cost ? line('Cost', missing ? `${cost}, ${missing} not known` : cost) : null}
      {group.rows.map(row => <div key={row.id} className="stock-tea-rail-line">
        <button type="button" className="min-h-tap min-w-0 flex-1 break-words py-2 text-left font-display text-ui-15 leading-snug text-tea-text hover:text-tea-gold-lt" onClick={() => onOpen(row)}>{row.name}</button>
        <span className="stock-tea-rail-right shrink-0"><span className="stock-tea-rail-value">{amountWords(row.parts)}</span></span>
      </div>)}
    </div>
    {placed.length ? <button type="button" className="tea-sheet-next mt-4 w-full" onClick={onArrived}>It arrived, put in Stock</button>
      : <button type="button" className="tea-sheet-next mt-4 w-full" onClick={onOrder}>Place the order</button>}
    <OrderMessageSheet tx={messaging} words={parcelMessage(group.label, listed.map(part => `${part.name}${amountWords([part]) ? `, ${amountWords([part])}` : ''}`), shipped)} onOpenChange={open => { if (!open) setMessaging(null); }} />
  </div>;
}

/** The side bar's own frame, as an opened tea has it: back, the ones either side, close. */
export function WayRail({ back, onClose, onStep, first, last, children }: { back: string; onClose: () => void; onStep?: (by: number) => void; first?: boolean; last?: boolean; children: ReactNode }) {
  return <aside aria-label="On the way" data-testid="stock-way-rail" className="stock-rooms-rail stock-tea-rail custom-scrollbar">
    <div className="stock-tea-rail-top">
      <Button variant="plain" type="button" className="tap-target mr-auto inline-flex items-center gap-1 text-ui-13 text-tea-text-sec hover:text-tea-text" onClick={onClose}><ChevronLeft size={14} aria-hidden="true" />{back}</Button>
      {onStep ? <>
        <Button variant="plain" type="button" className="tap-target text-tea-text-sec hover:text-tea-text" aria-label="Previous supplier" disabled={first} onClick={() => onStep(-1)}><ChevronLeft size={16} aria-hidden="true" /></Button>
        <Button variant="plain" type="button" className="tap-target text-tea-text-sec hover:text-tea-text" aria-label="Next supplier" disabled={last} onClick={() => onStep(1)}><ChevronRight size={16} aria-hidden="true" /></Button>
      </> : null}
      <Button variant="plain" type="button" className="tap-target text-tea-text-sec hover:text-tea-text" aria-label="Close" onClick={onClose}><X size={16} aria-hidden="true" /></Button>
    </div>
    {children}
  </aside>;
}
