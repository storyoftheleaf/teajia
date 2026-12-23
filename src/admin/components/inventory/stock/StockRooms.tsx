import '../../../../styles/manage-rooms.css';
import { useEffect, useState, type MouseEvent, type ReactNode } from 'react';
import { Button } from '../../../../components/shared/Button';
import type { Product } from '../../../types';
import { isLow, isUnchecked } from '../phone/groupStock';
import { StockCorpusSwitch } from './StockRowEditing';
import { StockCountBar, teasOnScreen } from './StockCount';
import { inSavedOrder } from '../../../../components/shared/useDragReorder';
import { moveSeller, savedSellerOrder, sellerDragProps, teaDropTarget } from './teaDrag';
import { PointerMenu, type PointerMenuItem } from '../../../../components/shared/PointerMenu';
import { ConfirmDialog } from '../../../../components/shared/ConfirmDialog';
import { useCopyTeaLink } from '../teaLink';
import { requestRecordOnOpen } from '../../../../components/curate/recordOnOpen';
import { StockTeaRail } from './StockTeaRail';
import { StockSampleRail } from './StockSampleRail';
import { curateIdOfRow, isCurateRow } from '../sampleRows';
import type { TeaPageSection } from './TeaPage';
import { useStepParam } from '../../../../hooks/useStepParam';
import { ThumbImage } from '../../../../components/shared/ThumbImage';
import { Layers, Leaf, UserRound } from 'lucide-react';
import { STOCK_GROUP_SWITCH } from '../config';

// Stock as rooms (Adrian, 2026-11-25): on a laptop the groups stand in a room of
// their own on the left, the chosen group's teas fill the middle, and the open
// tea has the room on the right. "All" is the page as it was, every group in
// one list, so nothing that worked from the full list stops working.

export interface RoomGroup { key: string; label: string; items: readonly Product[] }

/** What the rooms can ask the page to do, wired to the page's own sheets. */
export interface RoomActions {
  rename: (supplier: Product) => void;
  details: (supplier: Product) => void;
  assign: (items: Product[]) => void;
  open?: (tea: Product) => void;
  recount?: (tea: Product, from: HTMLElement) => void;
  photo?: (tea: Product) => void;
  taste?: (tea: Product) => void;
  /** The writing list: the teas on it, and putting one on or taking it off (Adrian, 2026-12-22). */
  writing?: { ids: ReadonlySet<string>; toggle: (tea: Product) => void };
  /** A count was saved to the stock ledger: put the new balance on the page. */
  counted?: (id: string, after: number, unit: 'g' | 'unit') => void;
  /** A sale of this one tea (the quick invoice, filled with it). */
  sale?: (tea: Product) => void;
  /** Delete one tea, after its confirmation. */
  remove?: (tea: Product) => void;
  /** A tea was dragged onto this group's rail line (suppliers only). */
  moveTea?: (productId: string, groupKey: string) => void;
  /** The tea open beside the list: it takes the rail's place (Adrian, 2026-12-18). */
  tea?: Product | null;
  closeTea?: () => void;
  /** The quick invoice and the share sheet, each with the open tea on it. */
  share?: () => void;
  write?: (id: string, field: keyof Product, value: unknown) => Promise<void>;
  /** A supplier's V number, shown after its name on the rail. */
  supplierCode?: (group: RoomGroup) => string | null | undefined;
  /** Delete a supplier's card from People, and its teas too when asked (Adrian, 2026-12-20).
   *  The teas left behind are taken off the supplier here first. */
  dropSupplier?: (group: RoomGroup, withTeas: boolean) => Promise<void>;
  /** A supplier's face photo, at the left edge of its rail line. */
  supplierPhoto?: (group: RoomGroup) => string | null | undefined;
  /** Tea or Wares, switched at the head of the list (each has its own suppliers). */
  corpus?: { value: 'tea' | 'teaware'; onChange: (value: 'tea' | 'teaware') => void };
  /** On the way: each supplier says what is coming, opens its orders beside the list, and `rail` is what is open there. */
  way?: { line: (label: string) => { note: string; amount: string } | null; openSupplier: (label: string) => void; rail: ReactNode } | null;
}

/** "low" or "never counted": the two warnings a group carries, each a filter. */
type Flag = 'low' | 'uncounted';
const FLAG_TEST: Record<Flag, (product: Product) => boolean> = { low: isLow, uncounted: product => !isCurateRow(product.id) && isUnchecked(product) };

/** From iPad width up, the supplier list stands beside the table (Adrian, 2026-11-29). */
export const ROOMS_MIN_WIDTH = 768;
/** An iPad-wide window keeps the supplier list beside the table, so the table
 *  lets go of what the list already says (Source, when grouped by supplier) or can wait (Leaf, then Origin). */
export function colsBesideRail<T extends { key: string }>(cols: readonly T[], width: number, bySupplier: boolean): T[] {
  // Grouped by supplier, the supplier is the group's own head, so a Source
  // column would only repeat it (Adrian, 2026-12-17).
  const drop = new Set([...(bySupplier ? ['vendor'] : []), ...(width < 1280 ? ['form'] : []), ...(width < 1024 ? ['originRegion'] : [])]);
  return cols.filter(col => !drop.has(col.key));
}
/** The year reads under the tea's name with its house name (Adrian, 2026-11-30),
 *  so the table drops its Year column and the names get the width. Editing keeps
 *  the column, where the year is typed. */
export function yearUnderName<T extends { key: string }>(cols: readonly T[], editing: boolean): T[] {
  return editing ? [...cols] : cols.filter(col => col.key !== 'year');
}
/** On a laptop the tea's photo has its own narrow column right after the name
 *  (Adrian, 2026-12-18), so the names line up on the left edge. */
export const PHOTO_COLUMN = { key: 'photo', label: 'Photo', defaultWidth: 'w-[5%]' } as const;
export function photoBesideName<T extends { key: string; label: string; defaultWidth: string }>(cols: readonly T[], on: boolean): T[] {
  const at = cols.findIndex(col => col.key === 'productName');
  return on && at >= 0 ? [...cols.slice(0, at + 1), PHOTO_COLUMN as unknown as T, ...cols.slice(at + 1)] : [...cols];
}
/** The open tea's room listens for this to show one of its tabs. */
export const ROOM_TAB_EVENT = 'stock-room-tab';

function RailEntry({ label, note, code, face, amount, share, count, on, low, uncounted, flag, onClick, onFlag, onMenu, onDropTea, place }: {
  label: string; code?: string | null;
  /** A few words under the name in place of the shelf's warnings ("3 to order, 2 ordered"). */
  note?: string;
  /** undefined: no face column. null or '': the column stays, empty, so the names line up. */
  face?: string | null;
  /** What is on the shelf ("538 g"), shown in place of the count, and its share of the biggest supplier's (0 to 1) as a quiet bar. */
  amount?: string; share?: number; count: number; on: boolean; low?: number; uncounted?: number; flag?: Flag | null;
  onClick: () => void; onFlag?: (flag: Flag) => void; onMenu?: (event: MouseEvent) => void; onDropTea?: (productId: string) => void;
  /** Its line can be dragged up or down the rail (suppliers only). */
  place?: { key: string; onPlace: (dragged: string, target: string) => void };
}) {
  // A warning is its own small button inside the line: it opens the group
  // showing only those teas, and a second click shows the whole group again.
  const warn = (kind: Flag, text: string, tone: string, name = text) => <span role="button" tabIndex={0} aria-pressed={flag === kind} aria-label={name} title={name}
    data-room-flag={kind} className={`stock-room-flag ${tone}`}
    onClick={event => { event.stopPropagation(); onFlag?.(kind); }}
    onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); event.stopPropagation(); onFlag?.(kind); } }}>{text}</span>;
  // A tea dropped here moves to this supplier; another supplier dropped here goes just above it.
  const teaDrop = onDropTea ? teaDropTarget(onDropTea) : null;
  const sellerDrag = place ? sellerDragProps(place.key, place.onPlace) : null;
  const both = <E,>(a?: (event: E) => void, b?: (event: E) => void) => (a || b ? (event: E) => { a?.(event); b?.(event); } : undefined);
  const drag = teaDrop || sellerDrag ? {
    ...(teaDrop ? { 'data-tea-drop': '' } : {}), draggable: sellerDrag?.draggable, onDragStart: sellerDrag?.onDragStart,
    onDragOver: both(teaDrop?.onDragOver, sellerDrag?.onDragOver), onDragLeave: both(teaDrop?.onDragLeave, sellerDrag?.onDragLeave), onDrop: both(teaDrop?.onDrop, sellerDrag?.onDrop),
  } : {};
  return <Button variant="plain" type="button" aria-pressed={on} onClick={onClick} onContextMenu={onMenu} data-room-entry={label} {...drag}
    className={`stock-room-entry${face !== undefined ? ' stock-room-entry--face' : ''} ${on ? 'bg-tea-surface' : 'hover:bg-tea-surface'}`}>
    {face !== undefined ? <span className="stock-room-face" aria-hidden="true">{face ? <ThumbImage src={face} size={24} alt="" /> : null}</span> : null}
    <span className="line-clamp-2 font-display text-ui-17 leading-tight text-tea-text">{label}{code ? <span className="stock-room-code"> {code}</span> : null}</span>
    <span className="stock-room-amount font-mono text-ui-12 tabular-nums text-tea-text-sec">{amount ?? count}</span>
    {note ? <span className="col-span-2 truncate text-ui-11 leading-snug text-tea-text-sec">{note}</span> : (low || uncounted) ? <span className="col-span-2 truncate text-ui-11 leading-snug text-tea-text-sec">
      {low ? warn('low', `${low} low`, 'text-tea-gold-lt') : null}
      {low && uncounted ? ' · ' : null}
      {uncounted ? warn('uncounted', `${uncounted} uncounted`, '') : null}
    </span> : null}
    {share !== undefined ? <span className="stock-room-bar" aria-hidden="true"><i style={{ inlineSize: `${Math.round(share * 100)}%` }} /></span> : null}
  </Button>;
}

type Menu = { x: number; y: number; label: string; items: readonly PointerMenuItem[] };

/** How the list is arranged, as three small icons where "All teas" stood (Adrian, 2026-12-19:
 *  "a little toggle ... the icon bar to arrange by type, which looks like a leaf"). The options
 *  are the page's own STOCK_GROUP_SWITCH; only the icons are added here. */
const ARRANGE_ICON = { vendor: UserRound, type: Leaf, stage: Layers } as const;

/** The left room: every group by name, with its count and what needs attention. */
export function StockRoomsRail({ groups, value, flag, onChange, onFlag, total, allLabel, groupBy, onGroupBy, onMenu, onCount, onMoveTea, onPlace, codeOf, photoOf, corpus, way }: {
  groups: readonly RoomGroup[]; value: string | null; flag: Flag | null; total: number; allLabel: string;
  onChange: (key: string | null) => void; onFlag: (key: string, flag: Flag) => void;
  groupBy: string; onGroupBy?: (value: string) => void; onMenu?: (event: MouseEvent, group: RoomGroup) => void; onCount?: () => void;
  onMoveTea?: (productId: string, groupKey: string) => void;
  /** A supplier dragged onto another goes just above it. */
  onPlace?: (dragged: string, target: string) => void;
  codeOf?: (group: RoomGroup) => string | null | undefined;
  photoOf?: (group: RoomGroup) => string | null | undefined;
  corpus?: RoomActions['corpus'];
  way?: RoomActions['way'];
}) {
  // Side bar 5 (Adrian, 2026-12-19): each supplier's small face, name and what is
  // on its shelf, with a quiet bar for its share of the biggest supplier's.
  const faces = groupBy === 'vendor' && !!photoOf;
  const onShelf = (items: readonly Product[]) => items.reduce((sum, product) => sum + (product.type === 'Teaware' ? Number(product.quantityUnits) || 0 : Number(product.stockGrams) || 0), 0);
  const wares = groups.length > 0 && groups.every(group => group.items.every(product => product.type === 'Teaware'));
  const shelfText = (n: number) => `${Math.round(n).toLocaleString('en-US')}${wares ? '' : ' g'}`;
  const biggest = faces ? Math.max(1, ...groups.map(group => onShelf(group.items))) : 1;
  // The path (Samples, Private, Shop, Published) sits in the top row and
  // grouping lives in View (Adrian, 2026-12-19: "I wanna be getting into the
  // supplier sooner"), so the list starts with Tea | Wares and the suppliers.
  return <nav aria-label="Groups" data-testid="stock-rooms-rail" className="stock-rooms-rail custom-scrollbar">
    {corpus ? <StockCorpusSwitch value={corpus.value} onChange={corpus.onChange} /> : null}
    {onGroupBy ? <div role="group" aria-label="Arrange by" className="stock-room-arrange" data-testid="stock-room-arrange">
      {STOCK_GROUP_SWITCH.map(({ value: by, label }) => { const Icon = ARRANGE_ICON[by]; return <Button key={by} variant="plain" type="button" aria-pressed={groupBy === by} aria-label={`By ${label.toLowerCase()}`} title={`By ${label.toLowerCase()}`}
        onClick={() => { onChange(null); if (groupBy !== by) onGroupBy(by); }}><Icon size={16} aria-hidden="true" /></Button>; })}
      {/* The whole list again, when one group is chosen: the count of everything, as a button. */}
      <Button variant="plain" type="button" aria-pressed={value === null} onClick={() => onChange(null)} className="stock-room-arrange-all" title={allLabel}>
        {way && groupBy === 'vendor' ? `${groups.length} ${groups.length === 1 ? 'supplier' : 'suppliers'}` : faces ? shelfText(onShelf(groups.flatMap(group => group.items))) : total}</Button>
    </div>
    : <RailEntry label={allLabel} face={faces ? null : undefined} amount={faces ? shelfText(onShelf(groups.flatMap(group => group.items))) : undefined} count={total} on={value === null} onClick={() => onChange(null)} />}
    {groups.map(group => { const coming = groupBy === 'vendor' ? way?.line(group.key) : null; return <RailEntry key={group.key} label={group.label} note={coming?.note} code={groupBy === 'vendor' ? codeOf?.(group) : null} face={faces ? photoOf?.(group) ?? null : undefined}
      amount={coming ? coming.amount : faces ? shelfText(onShelf(group.items)) : undefined} share={faces ? onShelf(group.items) / biggest : undefined} count={group.items.length} on={value === group.key}
      low={way ? 0 : group.items.filter(FLAG_TEST.low).length} uncounted={way ? 0 : group.items.filter(FLAG_TEST.uncounted).length}
      flag={value === group.key ? flag : null}
      onClick={() => (coming ? way!.openSupplier(group.key) : onChange(value === group.key && !flag ? null : group.key))}
      onFlag={kind => onFlag(group.key, kind)}
      onMenu={onMenu ? event => onMenu(event, group) : undefined}
      onDropTea={onMoveTea && groupBy === 'vendor' ? productId => onMoveTea(productId, group.key) : undefined}
      place={onPlace && groupBy === 'vendor' ? { key: group.key, onPlace } : undefined} />; })}
    {/* The one action here sits under the list it acts on, framed so it reads as a button. */}
    {onCount ? <Button variant="plain" type="button" onClick={onCount} data-testid="stock-count-start" title="Type what is on the shelf, press Enter, and the next tea is ready"
      className="stock-room-count text-ui-12">Count these teas</Button> : null}
  </nav>;
}

/** Which room is open, the rail to choose it from, and the right-click menus.
 *  `active` is null when the rooms are off or the chosen group has left the page;
 *  `only` narrows the open group to its low or never-counted teas. */
export function useStockRooms(on: boolean, groups: readonly RoomGroup[] | null, total: number, allLabel: string, groupBy: string, onGroupBy: (value: string) => void, actions?: RoomActions): {
  active: string | null; rail: ReactNode; only: ((product: Product) => boolean) | null;
  onMenu?: (event: MouseEvent) => void; menu: ReactNode;
  /** The full details are open over the list ("Everything else"). */
  full: boolean;
  /** Close Everything else and return to the tea's short view beside the list. */
  closeFull?: () => void;
  /** Open them for the tea being opened: its listing review lives there, not in the rail. */
  openFull?: (teaId: string) => void;
} {
  const copyLink = useCopyTeaLink();
  const [room, setRoom] = useState<string | null>(null);
  const [flag, setFlag] = useState<Flag | null>(null);
  const [menu, setMenu] = useState<Menu | null>(null);
  const [count, setCount] = useState<{ ids: string[]; from: number } | null>(null);
  // A supplier deleted (Adrian, 2026-12-19: "I might want to do that with some of the vendors";
  // 2026-12-20: its card goes too, "or potentially I can remove the T's as well").
  const [dropping, setDropping] = useState<RoomGroup | null>(null);
  const [sellerOrder, setSellerOrder] = useState(savedSellerOrder);
  const [withTeas, setWithTeas] = useState(false);
  // "Everything else" is a step of its own: Back returns to the short view.
  const [fullParam, setFull] = useStepParam('details');
  // A link from elsewhere (Sales, the Library, the command menu) came for the record itself: it opens whole.
  const [arrivedFor, setArrivedFor] = useState(() => new URLSearchParams(window.location.search).get('panel'));
  const open = on && !!groups && !!actions?.tea;
  useEffect(() => { if (!open && fullParam) setFull(null, { refine: true }); }, [open, fullParam, setFull]); // history: refine
  if (!on || !groups) return { active: null, rail: null, only: null, menu: null, full: false };
  const full = open && (!!fullParam || actions?.tea?.id === arrivedFor);
  const active = room !== null && groups.some(group => group.key === room) ? room : null;
  const only = active && flag ? FLAG_TEST[flag] : null;
  // Suppliers read biggest first, as on the phone and in the drawing; types and
  // stages keep the order the list itself uses.
  // Adrian can drag them into his own order, which stays (2026-12-20); the rest follow, biggest first.
  const listed = groupBy === 'vendor' ? inSavedOrder([...groups].sort((a, b) => b.items.length - a.items.length || a.label.localeCompare(b.label)), group => group.key, sellerOrder) : groups;
  const placeSeller = (dragged: string, target: string) => setSellerOrder(moveSeller(listed.map(group => group.key), dragged, target));

  const supplierMenu = groupBy === 'vendor' && actions ? (event: MouseEvent, group: RoomGroup) => {
    event.preventDefault();
    event.stopPropagation();
    // Curate-only samples are not Stock teas: these actions leave them alone.
    const teas = group.items.filter(product => !isCurateRow(product.id));
    if (!teas.length) return;
    const supplier = teas.find(product => product.vendor?.trim());
    setMenu({ x: event.clientX, y: event.clientY, label: group.label, items: supplier
      ? [{ label: 'Rename', run: () => actions.rename(supplier) }, { label: 'Supplier details', run: () => actions.details(supplier) },
        ...(actions.write && actions.dropSupplier ? [{ label: 'Delete supplier…', danger: true, run: () => setDropping({ ...group, items: teas }) }] : [])]
      : [{ label: 'Assign a supplier', run: () => actions.assign(teas) }] });
  } : undefined;
  const dropSupplier = async (group: RoomGroup, teasToo: boolean) => {
    setDropping(null);
    setWithTeas(false);
    if (room === group.key) setRoom(null);
    if (!teasToo) for (const tea of group.items) {
      await actions?.write?.(tea.id, 'vendorId', null);
      await actions?.write?.(tea.id, 'vendor', null);
    }
    await actions?.dropSupplier?.(group, teasToo);
  };

  /** A right-click on a tea's line: the things done to one tea, without opening it first. */
  const teaMenu = actions?.open ? (event: MouseEvent) => {
    // A supplier's band in the list answers a right-click as its rail line does.
    const head = (event.target as Element).closest<HTMLElement>('[data-stock-group]>.stock-group-head');
    const band = head ? groups.find(group => group.label === head.parentElement?.getAttribute('data-stock-group')) : undefined;
    if (band && supplierMenu) { supplierMenu(event, band); return; }
    const line = (event.target as Element).closest<HTMLElement>('[data-product-id], [data-tea-rail-head]');
    const id = line?.getAttribute('data-product-id') ?? (line?.hasAttribute('data-tea-rail-head') ? actions.tea?.id : undefined);
    const tea = id ? groups.flatMap(group => group.items).find(product => product.id === id) : undefined;
    if (!line || !tea) return;
    event.preventDefault();
    const showTab = (tab: string) => window.setTimeout(() => window.dispatchEvent(new CustomEvent(ROOM_TAB_EVENT, { detail: tab })), 0);
    // Everything done to one tea, in one place (Adrian, 2026-12-18): open and
    // rename, move it to another supplier, its photo, a sale, and delete last.
    const items: PointerMenuItem[] = [
      { label: 'Open', hint: '↵', run: () => actions.open?.(tea) },
      { label: 'Copy link', run: () => { void copyLink(tea); } },
      { label: 'Rename', run: () => { actions.open?.(tea); showTab('details'); } },
    ];
    if (actions.writing && tea.type !== 'Teaware') items.push({ label: actions.writing.ids.has(tea.id) ? 'Take off the writing list' : 'Rewrite', run: () => actions.writing?.toggle(tea) });
    const others = groupBy === 'vendor' && actions.moveTea && !actions.way ? groups.filter(group => !group.items.some(item => item.id === tea.id)) : [];
    if (others.length) items.push({ label: 'Move to', items: [...others].sort((a, b) => a.label.localeCompare(b.label)).map(group => ({ label: group.label, run: () => actions.moveTea?.(tea.id, group.key) })) });
    if (actions.photo) items.push({ label: 'Photo', run: () => actions.photo?.(tea) });
    if (actions.open) items.push({ label: 'Leave a voice note', run: () => { actions.open?.(tea); requestRecordOnOpen(tea.id); } });
    if (actions.taste) items.push({ label: 'Taste', run: () => actions.taste?.(tea) });
    if (actions.sale) items.push({ label: 'Quick sale', hint: 'S', run: () => actions.sale?.(tea) });
    if (actions.recount) items.push({ label: 'Recount', run: () => actions.recount?.(tea, line) });
    if (actions.counted) items.push({ label: 'Count from here', run: () => { const ids = teasOnScreen().filter(shown => !isCurateRow(shown)); setCount({ ids, from: Math.max(0, ids.indexOf(tea.id)) }); } });
    if (actions.remove) items.push({ label: 'Delete…', hint: '⌫', danger: true, run: () => actions.remove?.(tea) });
    if (isCurateRow(tea.id) || !tea.id || tea.id.startsWith('way:')) items.splice(1); // a Curate sample only opens
    setMenu({ x: event.clientX, y: event.clientY, label: tea.productName || 'Tea', items });
  } : undefined;

  // The teas on screen, or with every supplier folded on a laptop, the teas of
  // the groups the rail lists, in the list's own order.
  const countOrder = () => {
    const shown = teasOnScreen();
    return (shown.length > 0 ? shown : (active ? groups.filter(group => group.key === active) : groups).flatMap(group => group.items.map(item => item.id))).filter(id => !isCurateRow(id));
  };
  const tea = actions?.tea ? groups.flatMap(group => group.items).find(product => product.id === actions.tea!.id) ?? actions.tea : null;
  const teaGroup = tea ? groups.find(group => group.items.some(product => product.id === tea.id)) : undefined;
  const all = (tab?: TeaPageSection) => { setFull('1'); if (tab) window.setTimeout(() => window.dispatchEvent(new CustomEvent(ROOM_TAB_EVENT, { detail: tab })), 60); };
  return {
    active, only, onMenu: teaMenu, full,
    openFull: setArrivedFor,
    closeFull: () => { setArrivedFor(null); if (fullParam) setFull(null); },
    menu: <>{dropping ? <ConfirmDialog isOpen title={`Delete ${dropping.label}?`} confirmText={withTeas ? 'Delete supplier and teas' : 'Delete supplier'} confirmVariant="danger"
        message={withTeas ? `Their card in People and their ${dropping.items.length === 1 ? 'tea are' : `${dropping.items.length} teas are`} deleted for good.`
          : `Their card in People is deleted. Their ${dropping.items.length === 1 ? 'tea stays' : `${dropping.items.length} teas stay`} in Stock with no supplier.`}
        preview={<label className="flex min-h-tap items-center gap-2 text-ui-14 text-tea-text"><input type="checkbox" checked={withTeas} onChange={event => setWithTeas(event.target.checked)} />
          Delete their {dropping.items.length === 1 ? 'tea' : `${dropping.items.length} teas`} too</label>}
        onConfirm={() => { void dropSupplier(dropping, withTeas); }} onCancel={() => { setDropping(null); setWithTeas(false); }} /> : null}
      {menu && <PointerMenu at={menu} label={menu.label} items={menu.items} onClose={() => setMenu(null)} testId="stock-room-menu" />}
      {count && actions?.counted ? <StockCountBar key={count.ids[count.from] ?? 'count'} ids={count.ids} from={count.from} onCounted={actions.counted} onOpenTea={actions.open}
        find={id => groups.flatMap(group => group.items).find(product => product.id === id)} onClose={() => setCount(null)} /> : null}</>,
    rail: tea && isCurateRow(tea.id) ? <StockSampleRail entryId={curateIdOfRow(tea.id)} back={groupBy === 'vendor' ? 'Suppliers' : groupBy === 'type' ? 'Kinds' : 'Stages'} onClose={() => actions?.closeTea?.()} />
    : tea && actions?.open && actions.write ? <StockTeaRail tea={tea} back={groupBy === 'vendor' ? 'Suppliers' : groupBy === 'type' ? 'Kinds' : 'Stages'} order={(active ? groups.filter(group => group.key === active) : groups).flatMap(group => group.items)} onOpen={actions.open} onClose={() => actions.closeTea?.()}
      supplierCode={teaGroup && groupBy === 'vendor' ? actions.supplierCode?.(teaGroup) : null} onAll={all} onPhoto={actions.photo} onRecount={actions.recount} onTaste={actions.taste} onShare={actions.share} onWrite={actions.write} onRemove={actions.remove} />
    : actions?.way?.rail ? actions.way.rail
    : <StockRoomsRail way={actions?.way} groups={listed} value={active} flag={active ? flag : null} total={total} allLabel={allLabel} onPlace={placeSeller}
      onChange={key => { setRoom(key); setFlag(null); setCount(null); }}
      onCount={actions?.counted && !actions.way ? () => setCount({ ids: countOrder(), from: 0 }) : undefined}
      onFlag={(key, kind) => { setFlag(active === key && flag === kind ? null : kind); setRoom(key); setCount(null); }}
      groupBy={groupBy} onGroupBy={onGroupBy} onMenu={supplierMenu} onMoveTea={actions?.way ? undefined : actions?.moveTea} codeOf={actions?.supplierCode} photoOf={actions?.supplierPhoto} corpus={actions?.corpus} />,
  };
}
