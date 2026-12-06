// The invoice's tea grid (Adrian, 2026-12-06: "first the type of tea or the
// tea seller. I can toggle it... Then the teas inside of there. Then, when I
// pick it, I pick the quantity. Click add and then do it again. Doing it again
// has to be easy." He picked Fable's option 3, "One page"). Big tiles by type
// or by seller; a tile opens its teas in place, and every tea carries its
// usual amounts as buttons with their prices: one tap puts that amount on the
// invoice and the shelf stays open for the next tea.
//
// Its look follows the phone's Stock screen, where he takes tea out (Adrian,
// 2026-12-06: "make the background kind of like the thing that we use to take
// teas out, but... 3 wide. Make it very easy to navigate back"): tiles three
// a row on the plain ground, and the open shelf as Stock's raised room with
// its Stock and price columns. While a shelf is open the tiles stay above it
// as a strip, the open one marked, so another seller is one tap and All is
// always the first cell.
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft } from 'lucide-react';
import { useLocation, useSearchParams } from 'react-router-dom';
import { CapsTabs } from '../../components/shared/CapsTabs';
import { TeaSaveTile } from '../../components/shop/TeaSaveTile';
import { TeaQuantityPicker } from '../../components/shop/TeaQuantityPicker';
import { getTeaLedgerTones } from '../../designTokens';
import { useTheme } from '../../context/ThemeContext';
import { useStepParam } from '../../hooks/useStepParam';
import { wholePieceOf } from '../../lib/teaPricing';
import { fmtNum, fmtShopPrice } from '../../utils/formatNumber';
import { TEA_TYPES, inventoryTeaType } from '../../wisdom/vocabulary';
import { useAdminBack } from '../hooks/useAdminBack';
import { getThemeTextColor } from '../themeUtils';
import type { EligibleQuickInvoiceSuggestion } from './QuickInvoiceModal';
import { invoiceAmountOptions, invoiceShopItem } from './invoiceLineAmounts';

type Tea = EligibleQuickInvoiceSuggestion;
export type InvoiceGridBy = 'type' | 'seller';
const CAPS = 'text-ui-10 uppercase tracking-[0.2em]';
const CHIP = 'flex min-h-tap min-w-0 flex-col items-center justify-center rounded-md border px-1 transition-colors';

export interface InvoiceTeaGroup { id: string; by: InvoiceGridBy; title: string; kicker: string; type: string; teas: Tea[] }

const TYPE_ORDER = [...TEA_TYPES.map(inventoryTeaType), 'Teaware'];
const typeTitle = (type: string) => type.replace(/ Puer$/, '');
const sellerKey = (tea: Tea) => tea.vendorCode?.toUpperCase() || (tea.vendorName ? `n:${tea.vendorName}` : 'none');
const vendorNumber = (code: string) => Number(code.replace(/\D/g, '')) || Infinity;

/** The teas gathered by type (the shop's order) or by seller (V number order, then name). */
export function invoiceTeaGroups(teas: Tea[], by: InvoiceGridBy): InvoiceTeaGroup[] {
  const groups = new Map<string, InvoiceTeaGroup>();
  for (const tea of teas) {
    const id = by === 'type' ? tea.product.type : sellerKey(tea);
    const group = groups.get(id) ?? (by === 'type'
      ? { id, by, title: typeTitle(id), kicker: '', type: id, teas: [] }
      : { id, by, title: tea.vendorName || 'No seller', kicker: tea.vendorCode?.toUpperCase() ?? '', type: tea.product.type, teas: [] });
    group.teas.push(tea);
    groups.set(id, group);
  }
  const list = [...groups.values()];
  for (const group of list) {
    group.teas.sort((a, b) => (a.teaNumber ?? Infinity) - (b.teaNumber ?? Infinity) || a.name.localeCompare(b.name));
  }
  return by === 'type'
    ? list.sort((a, b) => (TYPE_ORDER.indexOf(a.id) + 1 || 99) - (TYPE_ORDER.indexOf(b.id) + 1 || 99) || a.id.localeCompare(b.id))
    : list.sort((a, b) => vendorNumber(a.kicker) - vendorNumber(b.kicker) || a.title.localeCompare(b.title));
}

const left = (tea: Tea) => tea.eligibility.available_quantity;
const amountWords = (quantity: number, unit: 'g' | 'pcs') => unit === 'pcs' ? `${quantity} ${quantity === 1 ? 'piece' : 'pieces'}` : `${Number(quantity.toFixed(2))} g`;
const teaCount = (count: number) => `${count} ${count === 1 ? 'tea' : 'teas'}`;
const pieceCount = (count: number) => `${count} ${count === 1 ? 'piece' : 'pieces'}`;
/** Stock's row: the name, then two figures that read straight down. */
const COLS = 'grid grid-cols-[minmax(0,1fr)_48px_44px] items-center gap-x-2';
const FIGURE = 'text-right font-mono text-ui-13 tracking-tight tabular-nums';
const shortLabel = (label?: string) => label?.replace(/^The (.)/, (_, c: string) => c.toUpperCase());

/** The amounts shown on a row: 25 g, 50 g, 100 g and the whole piece when there is one; pieces for teaware. */
function quickAmounts(tea: Tea) {
  const options = invoiceAmountOptions(tea, tea.price ?? 0);
  if (tea.unit === 'pcs') return options.slice(0, 4);
  const piece = wholePieceOf(tea.product.form, tea.product.pieceWeightG)?.grams;
  const wanted = [25, 50, 100, piece].filter((grams): grams is number => grams != null);
  const picked = options.filter(option => wanted.includes(option.grams));
  return (picked.length >= 2 ? picked : options).slice(0, 4);
}

/** One tea as Stock's row (name, what is left, its price) with its amounts as buttons under it; a tap adds that amount. */
const QuickRow: React.FC<{ tea: Tea; onInvoice: number; onAdd: (tea: Tea, quantity: number) => void }> = ({ tea, onInvoice, onAdd }) => {
  const { theme } = useTheme();
  const tones = getTeaLedgerTones(tea.product.type, theme);
  const [flash, setFlash] = useState<number | null>(null);
  const [choosing, setChoosing] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const options = useMemo(() => quickAmounts(tea), [tea]);
  const none = left(tea) <= 0;
  const add = (quantity: number) => {
    onAdd(tea, quantity);
    setFlash(quantity);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setFlash(null), 1200);
  };
  const place = (tea.unit === 'pcs' && tea.product.teawareCategory) || tea.product.originRegion?.split(',')[0];
  return (
    <div data-testid="invoice-grid-tea" className={`border-b border-tea-border px-4 py-2.5 ${none ? 'opacity-50' : ''}`}>
      <div className={COLS}>
        <div className="flex min-w-0 items-center gap-2.5">
          <TeaSaveTile name={tea.name} saved={false} background={tones.markBg} savedColor={tones.savedBg}
            year={tea.product.year} type={tea.product.type} mark={tea.unit === 'pcs' ? 'Ware' : undefined} caption={tea.code ?? undefined} />
          <div className="min-w-0 flex-1">
            <h3 className="truncate font-display text-ui-17 font-semibold leading-tight text-tea-text">{tea.name}</h3>
            {onInvoice ? <p className="truncate text-ui-12 leading-tight text-tea-gold">On the invoice · {amountWords(onInvoice, tea.unit)}</p> : (
              <p className="flex min-w-0 items-center gap-1.5 text-ui-11 leading-tight text-tea-text-sec">
                {place && <span className="truncate first-letter:uppercase">{place}{tea.unit === 'g' && ' ·'}</span>}
                {tea.unit === 'g' && <span className="shrink-0" style={{ color: getThemeTextColor(tea.product.type) }}>{typeTitle(tea.product.type)}</span>}
              </p>
            )}
          </div>
        </div>
        <span className={`${FIGURE} ${none ? 'text-tea-text-dim' : 'text-tea-text'}`}>{Number(left(tea).toFixed(2)).toLocaleString('en-US')}</span>
        <span className={`${FIGURE} text-tea-text`}>{tea.price === null ? '—' : tea.unit === 'pcs' ? fmtNum(tea.price, 0) : fmtNum(tea.price)}</span>
      </div>
      {!none && (
        <div className="mt-2 grid grid-cols-5 gap-1.5">
          {options.map(option => (
            <button key={option.grams} type="button" onClick={() => add(option.grams)}
              aria-label={`Add ${option.label ?? `${option.grams} g`} of ${tea.name}`}
              className={`${CHIP} ${flash === option.grams ? 'border-tea-gold bg-tea-gold/10' : 'border-tea-border bg-tea-bg hover:border-tea-gold'}`}>
              {flash === option.grams ? <span className="text-ui-13 text-tea-gold-lt" aria-live="polite">Added</span> : (
                <>
                  <span className="num max-w-full truncate text-ui-13 leading-tight tabular-nums text-tea-text">{shortLabel(option.label) ?? `${option.grams} g`}</span>
                  <span className="num text-ui-12 leading-tight tabular-nums text-tea-text-dim">{tea.price === null ? '' : fmtShopPrice(option.totalUsd)}</span>
                </>
              )}
            </button>
          ))}
          {tea.unit === 'g' && (
            <button type="button" onClick={() => setChoosing(true)} aria-label={`Another amount of ${tea.name}`}
              className={`${CHIP} border-dashed border-tea-border text-ui-13 text-tea-text-sec hover:border-tea-gold`}>Other</button>
          )}
        </div>
      )}
      {choosing && (
        <TeaQuantityPicker item={invoiceShopItem(tea, tea.price ?? 0)} onClose={() => setChoosing(false)}
          onChooseGrams={grams => { setChoosing(false); add(grams); }} sentence="Choose an amount to add." />
      )}
    </div>
  );
};

/** A type or seller as a tile, three a row: its code, its name, and how many of its teas are in stock (or on the invoice).
 *  `strip` is the short one that stays above an open shelf, drawn as Stock's rail entry with the open one marked. */
const GroupTile: React.FC<{ group: InvoiceTeaGroup; onInvoice: number; strip?: boolean; on?: boolean; onOpen: () => void }> = ({ group, onInvoice, strip, on, onOpen }) => {
  const inStock = group.teas.filter(tea => left(tea) > 0);
  const ware = group.teas.every(tea => tea.unit === 'pcs');
  const count = ware ? pieceCount(inStock.length) : teaCount(inStock.length);
  // A type's name takes the type's own colour, as the kind does on a Stock row.
  const tint = group.by === 'type' && group.type !== 'Teaware' ? { color: getThemeTextColor(group.type) } : undefined;
  if (strip) return (
    <button type="button" onClick={onOpen} aria-pressed={on} data-testid="invoice-shelf-tile"
      aria-label={`${group.kicker ? `${group.kicker} ` : ''}${group.title}, ${count}`}
      className={`flex min-h-tap min-w-0 flex-col justify-center rounded-md border px-2 text-left transition-colors ${on ? 'border-tea-border bg-tea-surface shadow-[inset_2px_0_0_var(--tea-gold-lt)]' : 'border-transparent hover:bg-tea-surface'}`}>
      <span className={`block max-w-full truncate text-ui-13 leading-tight ${on ? 'text-tea-text' : 'text-tea-text-sec'}`}>{group.title}</span>
      <span className={`block max-w-full truncate text-ui-10 leading-tight tabular-nums ${onInvoice ? 'text-tea-gold' : 'text-tea-text-dim'}`}>
        {group.kicker && `${group.kicker} · `}{onInvoice ? `${onInvoice} on` : count}
      </span>
    </button>
  );
  return (
    <button type="button" onClick={onOpen} data-testid="invoice-grid-tile" aria-label={`${group.kicker ? `${group.kicker} ` : ''}${group.title}, ${count} in stock`}
      className={`flex min-w-0 flex-col rounded-md border border-tea-border bg-tea-surface p-2.5 text-left transition-colors hover:border-tea-gold active:bg-tea-elevated ${group.kicker ? 'h-[76px] justify-between' : 'h-[64px] justify-center'}`}>
      {group.kicker && <span className={`${CAPS} text-tea-gold`}>{group.kicker}</span>}
      <span className="min-w-0">
        <span className="block truncate font-display text-ui-18 font-semibold leading-tight text-tea-text" style={tint}>{group.title}</span>
        <span className={`block truncate text-ui-11 leading-tight ${onInvoice ? 'text-tea-gold' : 'text-tea-text-sec'}`}>
          {onInvoice ? `${onInvoice} on the invoice` : count}
        </span>
      </span>
    </button>
  );
};

/** How many tiles the strip above an open shelf shows beside All: with All, three rows of three. */
const STRIP_TILES = 8;

interface Props {
  teas: Tea[];
  /** How much of a tea is on the invoice (0 when none). */
  amountOn: (productId: string) => number;
  onAdd: (tea: Tea, quantity: number) => void;
}

export const InvoiceTeaGrid: React.FC<Props> = ({ teas, amountOn, onAdd }) => {
  const [byParam] = useStepParam('invoice_by', 'type');
  const [shelf, setShelf] = useStepParam('invoice_shelf');
  const [, setParams] = useSearchParams();
  const location = useLocation();
  const stepBack = useAdminBack();
  const by: InvoiceGridBy = byParam === 'seller' ? 'seller' : 'type';
  const groups = useMemo(() => invoiceTeaGroups(teas, by), [teas, by]);
  const group = shelf ? groups.find(item => item.id === shelf) : undefined;
  const onInvoiceIn = (item: InvoiceTeaGroup) => item.teas.filter(tea => amountOn(tea.productId) > 0).length;

  // Opening a shelf from the tiles is a step, so the browser's Back returns to
  // the tiles. Going from one open shelf to the next stays on that step: Back
  // is then one press from any shelf, however many he has looked through.
  const fromTiles = (location.state as { invoiceShelfFromTiles?: boolean } | null)?.invoiceShelfFromTiles === true;
  const openShelf = (id: string) => setShelf(id, shelf ? { refine: true, state: location.state } : { state: { invoiceShelfFromTiles: true } }); // history: refine
  const backToTiles = () => { if (fromTiles) stepBack(); else setShelf(null); };
  /** Type or Seller: the tiles of that kind, from the tiles or from an open shelf. */
  const showBy = (next: InvoiceGridBy) => {
    if (next === by && shelf) { backToTiles(); return; }
    setParams(current => {
      const out = new URLSearchParams(current);
      if (next === 'type') out.delete('invoice_by'); else out.set('invoice_by', next);
      out.delete('invoice_shelf');
      return out;
    // history: refine
    }, { replace: true, state: null });
  };

  // A new shelf starts at its top: when the page is scrolled past it, bring its head back under the strip.
  const stripRef = useRef<HTMLElement>(null);
  const roomRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const strip = stripRef.current;
    const room = roomRef.current;
    if (!strip || !room) return;
    const under = strip.getBoundingClientRect().bottom;
    if (room.getBoundingClientRect().top < under - 1) {
      room.style.scrollMarginTop = `${strip.offsetHeight}px`;
      room.scrollIntoView({ block: 'start' });
    }
  }, [group?.id]);

  const open = groups.findIndex(item => item.id === group?.id);
  const page = Math.max(0, Math.floor(open / STRIP_TILES)) * STRIP_TILES;
  const stripGroups = groups.length <= STRIP_TILES ? groups : groups.slice(page, page + STRIP_TILES);
  const all = by === 'seller' ? 'sellers' : 'types';
  const ware = group?.teas.every(tea => tea.unit === 'pcs');
  const mixed = !ware && group?.teas.some(tea => tea.unit === 'pcs');

  return (
    <section className="stock-phone-tone pt-1" data-testid={group ? 'invoice-grid-shelf' : 'invoice-grid'}>
      <CapsTabs
        ariaLabel="Show teas by"
        tabs={[{ id: 'type', label: 'Type' }, { id: 'seller', label: 'Seller' }]}
        active={by}
        onChange={showBy}
      />
      {!group && (
        <div className="mt-2 grid grid-cols-3 gap-1.5">
          {groups.map(item => <GroupTile key={item.id} group={item} onInvoice={onInvoiceIn(item)} onOpen={() => openShelf(item.id)} />)}
        </div>
      )}
      {group && (
        <>
          <nav ref={stripRef} aria-label={by === 'seller' ? 'Sellers' : 'Types'} data-testid="invoice-shelf-switch"
            className="sticky top-0 z-sticky -mx-4 grid grid-cols-3 gap-1.5 bg-tea-bg px-4 pb-2 pt-1">
            <button type="button" onClick={backToTiles} aria-label={`Back to all ${all}`} data-testid="invoice-shelf-back"
              className="flex min-h-tap min-w-0 items-center gap-1 rounded-md border border-tea-border px-2 text-left text-tea-text transition-colors hover:border-tea-gold">
              <ChevronLeft size={16} aria-hidden className="shrink-0 text-tea-gold" />
              <span className="min-w-0">
                <span className="block truncate text-ui-13 leading-tight">All {all}</span>
                <span className="block truncate text-ui-10 leading-tight tabular-nums text-tea-text-dim">{groups.length}</span>
              </span>
            </button>
            {stripGroups.map(item => (
              <GroupTile key={item.id} strip group={item} on={item.id === group.id} onInvoice={onInvoiceIn(item)} onOpen={() => openShelf(item.id)} />
            ))}
          </nav>
          <div ref={roomRef} className="-mx-4 rounded-t-xl bg-tea-surface" data-testid="invoice-shelf-room">
            <div className={`${COLS} border-b border-tea-border px-4 pb-1.5 pt-2.5`}>
              <h2 className="flex min-w-0 items-baseline gap-2">
                <span className="min-w-0 truncate font-display text-ui-20 font-semibold leading-tight text-tea-text">{group.title}</span>
                {group.kicker && <span className="supplier-line-code shrink-0">{group.kicker}</span>}
              </h2>
              <span className="self-end text-right text-ui-10 uppercase tracking-[0.06em] text-tea-text-dim">{ware ? 'Pc' : 'Stock'}</span>
              <span className="self-end text-right text-ui-10 uppercase tracking-[0.06em] text-tea-text-dim">{ware ? '$ ea' : mixed ? '$' : '$/g'}</span>
            </div>
            {group.teas.map(tea => <QuickRow key={tea.productId} tea={tea} onInvoice={amountOn(tea.productId)} onAdd={onAdd} />)}
          </div>
        </>
      )}
    </section>
  );
};
