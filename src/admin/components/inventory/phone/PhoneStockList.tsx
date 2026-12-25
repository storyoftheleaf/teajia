import '../../../../styles/manage-rooms.css';
import { NotesWaitingMark } from '../../../../components/tea/TeaNotes';
import { notesKeyOfRow } from '../sampleRows';
import { WrittenMark } from '../WrittenMark';
import { CountFreshness, unknownAmount } from '../CountFreshness';
import { teawareKindLabel } from '../../../../lib/teawareKinds';
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Button } from '../../../../components/shared/Button';
import { SupplierLine } from '../../../../components/shared/SupplierLine';
import { inSavedOrder, useDragReorder } from '../../../../components/shared/useDragReorder';
import { ChevronDown, ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import type { Product } from '../../../types';
import type { IncomingInventorySummary } from '../domain';
import { fmtNum } from '../../../../utils/formatNumber';
import { PhoneTeaSheet, type PhoneTeaSheetProps } from './PhoneTeaSheet';
import { getThemeTextColor } from '../../../themeUtils';
import { teaNumberOnly } from '../../../../lib/shortCodes';
import { supplierCodeOf } from '../stock/StockHeadParts';
import {
  PHONE_GROUP_LABELS, groupStock, isLow, isTeaware, onHand, sellingPricePerGram,
  type PhoneGroupBy,
} from './groupStock';
import type { SupplierOrder } from '../supplierOrder';

// The phone's stock list (design "2b", todo/plans/stock-phone-by-supplier.md).
// Grouped by who the tea was bought from; a tap on a tea opens a panel under
// the list instead of the full edit page, so the operator can look and move on
// without losing their place. Every action still reaches the same handlers the
// laptop table uses: InventoryView passes them in.

const GROUP_KEY = 'teajia.stockPhone.groupBy';
const OPEN_KEY = 'teajia.stockPhone.openGroups';
const RAIL_KEY = 'teajia.stockPhone.railClosed';

// The groups' rail folds away (Adrian, 2026-11-29): on a group he is happy
// looking at, one tap hides the rail and the table takes the width; the same
// button, still at the top left, brings it back. A preference on this phone,
// not a place, so it is kept on the device rather than in the address.
// The rail's order is his to set (Adrian, 2026-11-29): hold a supplier and drag
// it up or down. Suppliers have one order across Stock, kept by `supplierOrder`;
// the other ways of grouping are kept on this phone here.
const ORDER_KEY = 'teajia.stockPhone.order.';
/** Longest supplier name that fits the rail at its usual size (about 11 letters in 76px of Lora at 12px). */
const RAIL_FIT_CHARS = 11;
function readOrder(by: PhoneGroupBy): string[] | null {
  try {
    const saved = JSON.parse(localStorage.getItem(ORDER_KEY + by) ?? 'null');
    return Array.isArray(saved) && saved.every(key => typeof key === 'string') ? saved : null;
  } catch { return null; }
}
function writeOrder(by: PhoneGroupBy, keys: string[]): void {
  try { localStorage.setItem(ORDER_KEY + by, JSON.stringify(keys)); } catch { /* storage blocked */ }
}

function readRailClosed(): boolean {
  try { return localStorage.getItem(RAIL_KEY) === '1'; } catch { return false; }
}

export function readPhoneGroupBy(): PhoneGroupBy {
  try {
    const v = localStorage.getItem(GROUP_KEY);
    return v === 'type' || v === 'none' || v === 'vendor' || v === 'stage' ? v : 'vendor';
  } catch { return 'vendor'; }
}

export function writePhoneGroupBy(by: PhoneGroupBy): void {
  try { localStorage.setItem(GROUP_KEY, by); } catch { /* storage blocked */ }
}

/** The compact Supplier · Kind · None switch. It lives in the page header so
 *  the phone's top is two short lines, not four. */
export const PhoneGroupSwitch: React.FC<{ value: PhoneGroupBy; onChange: (by: PhoneGroupBy) => void }> = ({ value, onChange }) => (
  // Three words, a fine underline under the chosen one; each a full tap area.
  <div role="group" aria-label="Group teas by" className="flex shrink-0 items-center sm:gap-1">
    {/* None stays in the Adjust sheet: four choices do not fit beside the view name at 375px. */}
    {(['vendor', 'type', 'stage'] as PhoneGroupBy[]).map(by => (
      <button
        key={by}
        type="button"
        aria-pressed={value === by}
        onClick={() => onChange(by)}
        className="flex h-11 min-w-11 -my-2 items-center justify-center sm:px-1.5"
      >
        <span className={`relative text-ui-13 max-sm:!px-1 ${value === by ? 'text-tea-text after:absolute after:inset-x-0 after:-bottom-1.5 after:h-px after:bg-tea-gold' : 'text-tea-text-dim'}`}>{PHONE_GROUP_LABELS[by]}</span>
      </button>
    ))}
  </div>
);

function readOpen(): Set<string> {
  try {
    const raw = sessionStorage.getItem(OPEN_KEY);
    return new Set(raw ? (JSON.parse(raw) as string[]) : []);
  } catch { return new Set(); }
}

export interface PhoneStockListProps {
  products: Product[];
  /** What to say when nothing matches; null says nothing (another list follows). */
  emptyText?: string | null;
  groupBy: PhoneGroupBy;
  /** The one order of suppliers, the same on every tab and on the laptop. */
  supplierOrder: SupplierOrder;
  priceMode: 'retail' | 'cost';
  searchActive: boolean;
  selectedIds: ReadonlySet<string>;
  incomingByProductId: Readonly<Record<string, IncomingInventorySummary>>;
  onToggleSelect: (id: string) => void;
  onOpenEditor: (product: Product) => void;
  /** The same save the full tea page uses: optimistic, then the product row. */
  onUpdate: (id: string, field: keyof Product, value: unknown) => void;
  /** Puts a stock-ledger balance into the list after the sheet records a movement. */
  onMovementRecorded: (productId: string, afterBalance: number, unit: 'g' | 'unit') => void;
  onOpenSource: (product: Product) => void;
  /** The column the list is sorted by, and which way. Groups keep this order inside them. */
  sortKey?: PhoneSortKey | null;
  sortDir?: 'asc' | 'desc';
  onSort?: (key: PhoneSortKey) => void;
  /** The Samples view: headings read Tea, Quote, $/g, and there is no Select. */
  samples?: boolean;
  /** The tea panel's tool row for the tea it shows. */
  tools?: (product: Product) => React.ReactNode;
  /** What a person puts into the tea by hand, the sheet's second side. */
  yours?: (product: Product) => React.ReactNode;
  /** The supplier menu for a group, in place of the plain details arrow. */
  groupActions?: (label: string, products: Product[]) => React.ReactNode;
  /** The supplier's card for a group (Adrian, 2026-11-29: every tea shop shows its
   *  vendor number): its page, its V code and its face, found by the group's
   *  linked card or, for teas that only carry the name, by that name. */
  supplierCard?: (name: string, vendorId: string | undefined) => { id: string; code?: string; photo?: string } | null;
  /** Optional: the tea's short code (V1T3), small under its name. */
  codeOf?: (product: Product) => string | null | undefined;
  /** Optional: a small square before each tea, its photo or a plus to add one. */
  onPhoto?: (product: Product) => void;
  /** Optional: the open tea sheet held by the caller (a step in the address). Left out, the list keeps it. */
  sheet?: { id: string | null; onChange: (id: string | null) => void };
  /** Optional, passed to the tea sheet: how its On the shelf line reads what is typed, and the line as a step. */
  sheetCount?: Pick<PhoneTeaSheetProps, 'readCount' | 'countStep'>;
  /** Optional: a group's teas drawn as cards in place of its rows; `open` shows a tea's sheet, as its row does. */
  cards?: (teas: Product[], open: (product: Product) => void) => React.ReactNode;
}

export type PhoneSortKey = 'productName' | 'year' | 'stockGrams' | 'pricePerGramUSD' | 'costPerGramUSD';

function money(n: number): string {
  return `$${Math.round(n).toLocaleString('en-US')}`;
}

export const PhoneStockList: React.FC<PhoneStockListProps> = ({
  products, emptyText = 'Nothing matches this view.', groupBy, supplierOrder, priceMode, searchActive, selectedIds, incomingByProductId,
  onToggleSelect, onOpenEditor, onUpdate, onMovementRecorded, onOpenSource,
  sortKey, sortDir = 'asc', onSort, samples = false, tools, yours, groupActions, supplierCard, codeOf, onPhoto, sheet, sheetCount, cards,
}) => {
  const [open, setOpen] = useState<Set<string>>(readOpen);
  const [ownFocusedId, setOwnFocusedId] = useState<string | null>(null);
  const focusedId = sheet ? sheet.id : ownFocusedId;
  const setFocusedId = sheet ? sheet.onChange : setOwnFocusedId;

  useEffect(() => { try { sessionStorage.setItem(OPEN_KEY, JSON.stringify([...open])); } catch { /* storage blocked */ } }, [open]);

  const [order, setOrder] = useState(() => ({ by: groupBy, keys: readOrder(groupBy) }));
  const savedOrder = useMemo(() => (order.by === groupBy ? order.keys : readOrder(groupBy)), [order, groupBy]);
  const groups = useMemo(() => {
    const found = groupStock(products, groupBy, incomingByProductId);
    return groupBy === 'vendor' ? supplierOrder.sort(found, group => group.key) : inSavedOrder(found, group => group.key, savedOrder);
  }, [products, groupBy, incomingByProductId, savedOrder, supplierOrder]);
  const reorder = useDragReorder(groups.map(group => group.key), keys => { if (groupBy === 'vendor') { supplierOrder.keep(keys); return; } writeOrder(groupBy, keys); setOrder({ by: groupBy, keys }); });
  // A search, or a short list, shows every match without a second tap.
  const expandAll = groupBy === 'none' || searchActive || products.length <= 25;
  const focused = focusedId ? products.find(p => p.id === focusedId) ?? null : null;
  // Stock as rooms on a phone (Adrian, 2026-11-25): the groups stand in a slim
  // strip down the left and the chosen one fills the rest, so no name is on the
  // screen twice. It opens on the first group; "All" is every tea in one run with
  // no group lines. A search, the Samples view and a single group need no strip.
  const [room, setRoom] = useState<string | null | undefined>(undefined);
  const [railClosed, setRailClosed] = useState(readRailClosed);
  const toggleRail = () => setRailClosed(closed => {
    try { localStorage.setItem(RAIL_KEY, closed ? '0' : '1'); } catch { /* storage blocked */ }
    return !closed;
  });
  const rooms = !samples && groupBy !== 'none' && !searchActive && groups.length > 1;
  const strip = rooms && !railClosed;
  const activeRoom = !rooms || room === null ? null : room !== undefined && groups.some(group => group.key === room) ? room : groups[0].key;
  const everyTea = rooms && activeRoom === null;
  const shownGroups = activeRoom ? groups.filter(group => group.key === activeRoom)
    : everyTea ? [{ ...groups[0], key: 'all', label: 'All', products: groups.flatMap(group => group.products), count: products.length }]
    : groups;
  const rootRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    // The strip scrolls on its own, so it is as tall as the list's scroll area.
    const root = rootRef.current;
    const scroller = root?.closest<HTMLElement>('[data-testid="inventory-scroll"]');
    if (!root || !scroller || !rooms) return;
    const fit = () => root.style.setProperty('--stock-strip-h', `${scroller.clientHeight}px`);
    fit();
    const watcher = new ResizeObserver(fit);
    watcher.observe(scroller);
    return () => watcher.disconnect();
  }, [rooms]);
  const selecting = selectedIds.size > 0;
  // The tick circles stay hidden until asked for, like iPhone's edit marks: tap
  // Select, or hold a tea. That gives the names the room, and ticking is one
  // deliberate step away rather than a column on every row.
  const [editMode, setEditMode] = useState(false);
  const selectMode = editMode || selecting;
  const holdTimer = React.useRef<number | null>(null);
  const heldId = React.useRef<string | null>(null);
  const cancelHold = () => { if (holdTimer.current != null) { window.clearTimeout(holdTimer.current); holdTimer.current = null; } };
  const startHold = (id: string) => {
    cancelHold();
    holdTimer.current = window.setTimeout(() => {
      holdTimer.current = null;
      heldId.current = id;
      setEditMode(true);
      setFocusedId(null);
      if (!selectedIds.has(id)) onToggleSelect(id);
    }, 450);
  };

  const toggleGroup = (key: string) => setOpen(prev => {
    const next = new Set(prev);
    if (next.has(key)) next.delete(key); else next.add(key);
    return next;
  });

  const priceOf = (p: Product): number | null => (priceMode === 'cost' ? (Number.isFinite(p.costPerGramUSD) ? p.costPerGramUSD : null) : sellingPricePerGram(p));

  const priceKey: PhoneSortKey = priceMode === 'cost' ? 'costPerGramUSD' : 'pricePerGramUSD';
  const ware = products.length > 0 && products.every(isTeaware);
  // Name, year, stock and price as four columns that read straight down; tap a
  // heading to sort by it, tap again to reverse (todo/plans/stock-phone-by-supplier.md).
  // The three number columns are fenced by hairlines: a grid you can read down,
  // drawn in the quiet border tone so it separates without adding noise.
  // In Samples the columns are the sample row's (SampleDecide.tsx SAMPLE_COLS): the quote replaces year and stock.
  const COLS = samples ? 'grid grid-cols-[minmax(0,1fr)_64px_44px] gap-x-2.5 items-stretch' : ware ? 'grid grid-cols-[minmax(0,1fr)_32px_48px] gap-x-2 items-stretch' : 'grid grid-cols-[minmax(0,1fr)_40px_36px] gap-x-2 items-stretch';
  const NUM = 'flex items-center justify-end';
  const heads: Array<[PhoneSortKey, string, string]> = samples ? [
    ['productName', 'Tea', 'text-left'],
    ['stockGrams', 'Quote', 'text-right'],
    ['costPerGramUSD', '$/g', 'text-right'],
  ] : [
    ['productName', ware ? 'Piece' : 'Tea', 'text-left'],
    ['stockGrams', ware ? 'Pc' : 'Stock', 'text-right'],
    [priceKey, ware ? '$ ea' : '$/g', 'text-right'],
  ];

  // A name too long for the rail at the usual size is set in the narrower
  // display face, a little smaller and over two lines, so the whole name shows
  // (Adrian, 2026-12-01: "different font for large words ... so name fits").
  // Folding the rail (Adrian, 2026-11-29): open, a quiet "Hide" heads it;
  // folded, a flat strip runs the whole height of the list's left edge, with an
  // arrow and the grouping's name written down it; the whole strip opens the rail.
  // The Wares side counts pieces, the Tea side teas.
  const countWord = (n: number) => ware ? (n === 1 ? 'piece' : 'pieces') : (n === 1 ? 'tea' : 'teas');
  const railCode = (group: { label: string; products: readonly { vendorId?: string }[] }) => supplierCodeOf(group.label, group.products, supplierCard);
  const railWord = groupBy === 'vendor' ? 'suppliers' : groupBy === 'type' ? 'kinds' : 'stages';
  const railToggle = rooms ? <button type="button" onClick={toggleRail} aria-expanded={!railClosed}
    aria-label={railClosed ? `Show ${railWord}` : `Hide ${railWord}`} title={railClosed ? `Show ${railWord}` : `Hide ${railWord}`}
    data-testid="stock-phone-rail-toggle" className={railClosed ? 'stock-phone-rail-strip' : 'stock-phone-rail-toggle'}>
    {railClosed ? <><ChevronRight size={16} aria-hidden="true" /><span className="stock-phone-rail-word">{railWord.charAt(0).toUpperCase() + railWord.slice(1)}</span></> : <><ChevronLeft size={15} aria-hidden="true" /><span>Hide</span></>}
  </button> : null;

  return (
    <div ref={rootRef} data-testid="stock-phone" className={`stock-phone-tone ${samples ? '' : 'stock-phone-quiet'} ${rooms ? 'stock-phone-rooms' : ''} ${rooms && railClosed ? 'stock-phone-folded' : ''} ${focused && !selecting ? 'pb-[300px]' : selecting ? 'pb-[170px]' : ''}`}>
      {rooms && railClosed && railToggle}
      {strip && <nav aria-label="Groups" data-testid="stock-phone-strip" className="stock-phone-strip hide-scrollbar-always">
        {railToggle}
        <Button variant="plain" type="button" aria-pressed={everyTea} aria-label={`All, ${products.length} ${countWord(products.length)}`} onClick={() => { setRoom(null); setFocusedId(null); }}><span>All</span><span>{products.length} {countWord(products.length)}</span></Button>
        {groups.map(group => <Button key={group.key} variant="plain" type="button" aria-pressed={activeRoom === group.key} {...reorder.itemProps(group.key)}
          aria-label={`${group.label}, ${group.count} ${countWord(group.count)}${group.low > 0 ? `, ${group.low} low` : ''}`}
          onClick={() => { setRoom(group.key); setFocusedId(null); }}>
          <span data-long={group.label.length > RAIL_FIT_CHARS ? '' : undefined}>{group.label}{groupBy === 'vendor' && railCode(group) ? <span className="stock-room-code"> {railCode(group)}</span> : null}</span><span>{group.count} {countWord(group.count)}{group.low > 0 && <> · <em>{group.low} low</em></>}</span>
        </Button>)}
      </nav>}
      <div className="stock-phone-room">
      {!cards && <div role="group" aria-label="Sort stock" data-stock-sort
        className={`sticky top-0 z-sticky flex items-center bg-tea-bg ${onPhoto && !selectMode && (!rooms || railClosed) ? 'pl-14' : 'pl-4'} pr-3 border-b border-tea-border`}>
        <div className={`${samples ? COLS : 'flex items-center gap-1'} min-w-0 flex-1`}>
          {heads.map(([key, label, align]) => {
            const on = sortKey === key;
            return (
              <React.Fragment key={key}>
                <button
                  type="button"
                  aria-pressed={on}
                  aria-label={`Sort by ${label}${on ? (sortDir === 'asc' ? ', ascending' : ', descending') : ''}`}
                  onClick={() => onSort?.(key)}
                  className={`tap-target whitespace-nowrap ${align === 'text-right' ? 'justify-end' : 'flex-1 justify-start'} text-ui-10 uppercase ${on ? 'text-tea-gold' : 'text-tea-text-dim'}`}
                >
                  {label}{on ? (sortDir === 'asc' ? ' ↑' : ' ↓') : ''}
                </button>
                {key === 'productName' && !samples && <button
                  type="button"
                  onClick={() => { if (selectMode) { setEditMode(false); selectedIds.forEach(id => onToggleSelect(id)); } else { setEditMode(true); setFocusedId(null); } }}
                  className="tap-target shrink-0 text-ui-12 text-tea-gold"
                >{selectMode ? 'Done' : 'Select'}</button>}
              </React.Fragment>
            );
          })}
        </div>
      </div>}

      {groups.length === 0 && emptyText && (
        <p className="px-4 py-10 text-center text-ui-14 text-tea-text-sec">{emptyText}</p>
      )}

      {shownGroups.map(group => {
        const isOpen = expandAll || everyTea || activeRoom === group.key || open.has(group.key);
        return (
          <section key={group.key} aria-label={group.label}>
            {groupBy !== 'none' && !everyTea && (() => {
              // What needs him, labelled, on the name's line (Adrian, 2026-11-29).
              const needs = (group.low > 0 || group.unchecked > 0) ? <span className="tabular-nums">
                {group.low > 0 && <span className="text-tea-gold-lt">{group.low} low</span>}
                {group.low > 0 && group.unchecked > 0 && ' · '}
                {group.unchecked > 0 && <span>{group.unchecked} uncounted</span>}
              </span> : null;
              const facts = <>{group.count} {group.count === 1 ? (isTeaware(group.products[0]) ? 'piece' : 'tea') : (isTeaware(group.products[0]) ? 'pieces' : 'teas')} · {isTeaware(group.products[0]) ? `${group.onHand} pc` : `${group.onHand.toLocaleString('en-US')} g`} · {money(group.retailValueUsd)}</>;
              const supplierAction = groupBy === 'vendor' && groupActions ? groupActions(group.label, group.products) : groupBy === 'vendor' && group.products[0]?.vendor ? (
                <button
                  type="button"
                  onClick={() => onOpenSource(group.products[0])}
                  aria-label={`Supplier details for ${group.label}`}
                  className="tap-target w-11 flex items-center justify-center text-tea-gold"
                ><ChevronRight size={16} aria-hidden="true" /></button>
              ) : null;
              // A supplier is the shared supplier line Curate uses, with the
              // group's facts in a quiet line under it.
              if (groupBy === 'vendor') {
                const card = supplierCard?.(group.label, group.products.find(product => product.vendorId)?.vendorId) ?? null;
                const vendorId = card?.id ?? group.products.find(product => product.vendorId)?.vendorId;
                return <div className="stock-phone-supplier bg-tea-surface border-b border-tea-border mb-1.5">
                  <SupplierLine plain name={group.label} code={card?.code} href={vendorId ? `/admin/vendors/${encodeURIComponent(vendorId)}` : null}
                    expanded={isOpen} onToggle={activeRoom ? undefined : () => toggleGroup(group.key)} actions={supplierAction} />
                  {/* The name keeps the whole first line; grams and value, then what
                      needs him, share the second. The rail already says how many teas. */}
                  <p className="stock-phone-supplier-facts text-ui-11 text-tea-text-sec tabular-nums">
                    <span>{strip ? <>{isTeaware(group.products[0]) ? `${group.onHand} pc` : `${group.onHand.toLocaleString('en-US')} g`} · {money(group.retailValueUsd)}</> : facts}</span>
                    {needs}
                  </p>
                </div>;
              }
              return <div className="flex items-stretch bg-tea-surface border-b border-tea-border mb-1.5">
                <button
                  type="button"
                  onClick={() => toggleGroup(group.key)}
                  aria-expanded={isOpen}
                  className="flex-1 min-w-0 pl-4 pr-3 pt-2 pb-2.5 text-left"
                >
                  <span className="flex items-baseline gap-2 min-w-0">
                    <span className="min-w-0 truncate font-display text-ui-20 font-semibold leading-tight text-tea-text">{group.label}</span>
                    {!activeRoom && (isOpen ? <ChevronDown size={13} className="shrink-0 self-center text-tea-text-dim" aria-hidden="true" /> : <ChevronRight size={13} className="shrink-0 self-center text-tea-text-dim" aria-hidden="true" />)}
                    {needs && <span className="ml-auto shrink-0 whitespace-nowrap text-ui-11 text-tea-text-sec">{needs}</span>}
                  </span>
                  <span className="block mt-0.5 text-ui-11 text-tea-text-sec tabular-nums">{facts}</span>
                </button>
              </div>;
            })()}
            {isOpen && cards?.(group.products, product => setFocusedId(product.id))}
            {isOpen && !cards && group.products.map(p => {
              const isSel = selectedIds.has(p.id);
              const isFocused = focusedId === p.id;
              const price = priceOf(p);
              const coming = incomingByProductId[p.id];
              const comingQty = coming?.hasOpenIncoming ? coming.remainingQuantity : 0;
              const qty = onHand(p);
              const qtyTone = qty <= 0 ? 'text-tea-text-dim' : isLow(p) ? 'text-tea-gold-lt' : 'text-tea-text';
              return (
                <div key={p.id} data-product-id={p.id} className={`relative flex items-center ${isSel || isFocused ? 'bg-tea-surface' : ''} after:absolute after:left-0 after:right-0 after:bottom-0 after:h-px after:bg-tea-border`}>
                  {/* Its photo, or a plus to add one (Adrian, 2026-12-18). */}
                  {onPhoto && !selectMode && <button type="button" data-testid="row-photo" onClick={() => onPhoto(p)}
                    aria-label={p.imageUrl ? `Photos of ${p.productName}` : `Add a photo of ${p.productName}`}
                    className="tap-target ml-2 shrink-0 justify-center">
                    <span className={`inline-flex h-8 w-8 items-center justify-center overflow-hidden rounded-md border border-tea-border ${p.imageUrl ? '' : 'border-dashed text-tea-text-dim'}`}>
                      {p.imageUrl ? <img src={p.imageUrl} alt="" className="h-full w-full object-cover" loading="lazy" /> : <Plus size={12} aria-hidden="true" />}
                    </span>
                  </button>}
                  {/* No tick circle (Adrian, 2026-11-28): in select mode a tap ticks the
                      row, a ticked row is lit with its name in gold, and the name keeps
                      the room. The supplier line still counts the teas never counted. */}
                  <button
                    type="button"
                    onPointerDown={() => startHold(p.id)}
                    onPointerUp={cancelHold}
                    onPointerLeave={cancelHold}
                    onPointerCancel={cancelHold}
                    onContextMenu={e => e.preventDefault()}
                    onClick={() => {
                      if (heldId.current === p.id) { heldId.current = null; return; }
                      if (selectMode) onToggleSelect(p.id); else setFocusedId(isFocused ? null : p.id);
                    }}
                    aria-expanded={selectMode ? undefined : isFocused}
                    aria-pressed={selectMode ? isSel : undefined}
                    className={`${COLS} flex-1 min-w-0 ${onPhoto && !selectMode ? "pl-1" : "pl-4"} pr-3 text-left min-h-[46px] select-none [-webkit-touch-callout:none]`}
                  >
                    <span className="min-w-0 py-1.5 pr-2">
                      <span className="flex min-w-0 items-baseline gap-1.5"><span className={`line-clamp-2 font-display text-ui-17 font-semibold leading-tight ${isFocused || isSel ? 'text-tea-gold' : 'text-tea-text'}`}>{p.productName}</span><span className="inline-flex shrink-0 items-center text-ui-11"><WrittenMark product={p} /><NotesWaitingMark teaId={notesKeyOfRow(p.id)} /></span></span>
                      <span className="flex items-center gap-1.5 text-ui-11 leading-tight text-tea-text-sec min-w-0">
                        {String(p.year ?? '').trim() && <span className="shrink-0 font-mono tabular-nums text-tea-text">{String(p.year).trim()} ·</span>}
                        {(() => {
                          // The second line is the name Adrian gives the tea, then its kind
                          // in the kind's own colour (Adrian, 2026-11-28). No given name, just the kind.
                          // The year leads it (Adrian, 2026-11-30: the dates are one of the most
                          // important parts), so the list needs no Year column and the name has the width.
                          const given = (p.givenName || '').trim();
                          const own = given && given.toLowerCase() !== 'unnamed' && given !== p.productName ? given : '';
                          if (groupBy === 'type') return <span className="truncate">{own || p.vendor || p.type}</span>;
                          if (isTeaware(p)) return <span className="truncate">{own || teawareKindLabel(p.teawareCategory) || 'Teaware'}</span>;
                          return <>
                            {own && <span className="truncate">{own} ·</span>}
                            <span className="shrink-0" style={{ color: getThemeTextColor(p.type) }}>{p.type}</span>
                          </>;
                        })()}
                        {comingQty > 0 && <span className="shrink-0 text-tea-gold-lt">· +{fmtNum(comingQty)}</span>}
                        {/* The code trails the other name, never before it (Adrian, 2026-12-18). */}
                        {codeOf?.(p) && <span className="shrink-0 text-ui-10 tracking-[0.04em] tabular-nums text-tea-text-dim" data-testid="stock-row-code">{groupBy === 'vendor' && !everyTea ? teaNumberOnly(codeOf(p)!) : codeOf(p)}</span>}
                      </span>
                    </span>
                    <span className={`${NUM} font-mono text-ui-13 tracking-tight tabular-nums ${qtyTone}`}><span className="inline-flex items-center justify-end gap-1">{isTeaware(p) && unknownAmount(p) ? '?' : qty.toLocaleString('en-US')}<CountFreshness product={p} /></span></span>
                    <span className={`${NUM} font-mono text-ui-13 tracking-tight text-tea-text tabular-nums`}>{price != null ? fmtNum(price) : '—'}</span>
                  </button>
                </div>
              );
            })}
          </section>
        );
      })}

      </div>
      {focused && !selecting && (
        <PhoneTeaSheet
          product={focused}
          onClose={() => setFocusedId(null)}
          onOpenEditor={onOpenEditor}
          onOpenSource={onOpenSource}
          onUpdate={onUpdate}
          onMovementRecorded={onMovementRecorded}
          tools={tools?.(focused)}
          yours={yours?.(focused)}
          {...sheetCount}
        />
      )}
    </div>
  );
};
