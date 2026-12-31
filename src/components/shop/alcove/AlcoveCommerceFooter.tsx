import React, { useEffect, useRef, useState } from 'react';
import type { InventoryItem } from '../../../types';
import { Heart, Pencil, FlaskConical, Share } from 'lucide-react';
import { fmtShopPrice, fmtShopPricePerGram } from '../../../utils/formatNumber';
import { quoteGrams, sellUnitOf, wholePieceOf } from '../../../lib/teaPricing';
import { piecePortions, pieceWeightWords } from '../../../lib/oldPressedTea';
import { ORDERS_PAUSED_MESSAGE } from '../../../lib/shopPurchase';
import { useAppStore } from '../../../lib/store';
import { AmountCellList, buildTeaAmountCells, TeaAmountList, type TeaAmountCell } from './TeaAmountList';
import { Button } from '../../shared/Button';
import { CollectButton, SaveCollectionPicker } from '../SaveCollectionPicker';

/**
 * The heart is Keep, the same action as the Keep button in the tea's box
 * (Adrian, 2026-12-16: "either keeping it for yourself or keeping it for a
 * collection that shares"). A tap keeps it and shows the same note; holding
 * opens the collections.
 */
function KeepHeart({ id, name, kept, toggle, className, children }: { id: string; name: string; kept: boolean; toggle: (id: string) => void; className: string; children: React.ReactNode }) {
  return (
    <SaveCollectionPicker productId={id} name={name}>
      {hold => (
        <button
          {...hold.props}
          type="button"
          className={className}
          data-active={kept}
          onClick={() => { if (hold.swallowClick()) return; toggle(id); hold.afterTap(kept); }}
          aria-label={kept ? 'Kept' : 'Keep'}
          aria-pressed={kept}
        >
          {children}
        </button>
      )}
    </SaveCollectionPicker>
  );
}

interface StockStatus {
  label: string;
  color: string;
  level: 'out' | 'low' | 'ok';
}

export interface AlcoveCommerceFooterProps {
  item: InventoryItem;
  alcoveBg: string;
  stockStatus: StockStatus;
  isSoldOut: boolean;
  availabilityContact?: { href: string; opensNewTab: boolean };
  grams: number;
  setGrams: (g: number) => void;
  customMode: boolean;
  setCustomMode: (v: boolean) => void;
  sliderMax: number;
  presets: number[];
  pricePerGram: number;
  /** Complete display rate, including its unit (for example "$0.15/g"). */
  rateLabel?: string;
  /** Legacy unit-price fragment retained for the teaware caller. */
  perGramDisplay?: string;
  total: string;
  added: boolean;
  shareCopied: boolean;
  favorited: boolean;
  inSampleCart: boolean;
  isAdmin?: boolean;
  onEdit?: (item: InventoryItem) => void;
  onTaste?: (item: InventoryItem) => void;
  toggleFavoriteTea: (id: string) => void;
  toggleSampleCart: (e: React.MouseEvent) => void;
  handleShare: () => void;
  handleAdd: () => void;
  formatPrice?: (pricePerGram: number, grams: number) => string;
  /** Formats a rate. Separate from formatPrice because a rate keeps its cents. */
  formatPerGram?: (usdPerGram: number) => string;
  /**
   * The rate split from its unit. Needed because the unit is not always the
   * gram: a currency where a gram costs a few units is quoted per 100 g, and
   * the list sets figure and unit on two lines, so it has to be told which
   * unit it got rather than read it off the end of a formatted string.
   */
  formatRate?: (usdPerGram: number) => { value: string; unit: string };
  /** Formats a plain USD total, for figures that are already totals. */
  formatTotal?: (usd: number) => string;
  /**
   * The same total with the currency's own name taken off the front, for the
   * figures inside the price list.
   *
   * The list names its currency once, in the picker beside its heading, so the
   * six rows under it are bare numbers that can share a left edge. Absent on
   * the admin surfaces, which format against their own rate table and keep
   * quoting it on every figure.
   */
  formatPlainTotal?: (usd: number) => string;
  /**
   * Choosing an amount IS adding it, on the page bar. The row already carries
   * the amount, the rate and the total, so the tap is an informed decision and
   * asking for a second yes afterwards is asking someone to agree with
   * themselves. Passing this switches the bar out of Add-to-order and into
   * reporting what is in the order.
   */
  onChooseAmount?: (grams: number) => void;
  /** Opens the order. Only meaningful alongside onChooseAmount. */
  onOpenOrder?: () => void;
  /**
   * Commit the amount currently chosen to the order, carrying BOTH the weight
   * and the total the reader was just shown. The card used to recompute the
   * total from its own copy of the weight, and the two drifted: the bar quoted
   * $42 and the order stored $40, because one of them had lost the handling
   * the pricing curve folds in. Whatever the bar displayed is what gets added.
   */
  onAdd?: (grams: number, totalUsd: number) => void;
  /**
   * The bar's Add puts the shown amount in the order at once and opens the amounts, asking whether another is
   * wanted; choosing one there swaps the amount just added for it (Adrian, 2026-12-30: "first click and then confirm").
   */
  onSwapAmount?: (fromGrams: number, toGrams: number) => void;
  /**
   * The sizes a seller's own shop has, in place of the shop's ladder: which one
   * is chosen, what it costs in the seller's own money, and why it cannot be
   * added when it does not ship to this person.
   */
  sellerSizes?: { cells: TeaAmountCell[]; label: string; total: string; inOrder?: string; refused?: string };
  /** Said in place of the amount and Add when every piece in stock is already in the order. */
  allOrderedNote?: string;
  /**
   * 'pinned' (default) is the modal card's bottom bar: top hairline + solid
   * card bg. 'rail' is the product page's desktop order module: the enclosing
   * box owns the border, the background stays transparent, and the action row
   * stacks vertically with a full-width order button. 'docked' is the phone
   * page's bar sitting on the navigation's top edge, where the dock owns the
   * border, the blur and the background, so this draws neither.
   */
  /** ledger: the tea page's order beside the reading on a wide screen, every amount standing open. */
  variant?: 'pinned' | 'rail' | 'docked' | 'ledger';
}

export { wholePieceOf };

const STOCK_DOT: React.CSSProperties = {
  width: 5,
  height: 5,
  borderRadius: '50%',
  flexShrink: 0,
};

const DIVIDER = <span aria-hidden="true" className="h-3 w-px shrink-0 bg-tea-border" />;

/**
 * Aman-style commerce footer: quiet centered stock line, one segmented
 * quantity strip with a gold inner keyline on the active cell, a bordered
 * action cluster, and exactly one solid element, the gold order button.
 */
export const AlcoveCommerceFooter: React.FC<AlcoveCommerceFooterProps> = ({
  item,
  alcoveBg,
  stockStatus,
  isSoldOut,
  availabilityContact,
  grams,
  setGrams,
  customMode,
  setCustomMode,
  sliderMax,
  presets,
  pricePerGram,
  rateLabel,
  perGramDisplay,
  total,
  added,
  shareCopied,
  favorited,
  inSampleCart,
  isAdmin,
  onEdit,
  onTaste,
  toggleFavoriteTea,
  toggleSampleCart,
  handleShare,
  handleAdd,
  formatPrice,
  formatPerGram,
  formatRate,
  formatTotal,
  formatPlainTotal,
  onChooseAmount,
  onSwapAmount,
  onOpenOrder,
  onAdd,
  allOrderedNote,
  sellerSizes,
  variant = 'pinned',
}) => {
  const isTea = item.category === 'tea';
  const isRail = variant === 'rail';
  const isDocked = variant === 'docked';
  const isLedger = variant === 'ledger';
  // No quote can also mean a missing price or less than one pack left.
  // As on the shop list, only an empty tea stock is sold out.
  const unavailable = isSoldOut && (isTea ? item.stock_g > 0 : !Number.isFinite(pricePerGram));
  const closedLabel = unavailable ? 'Unavailable' : 'Sold out';
  /* The page's order bar (docked with onChooseAmount): on a phone, one line
     of type in the bottom bar's upper storey. */
  const orderBar = isDocked && !!onChooseAmount;
  const dockedSoldOut = orderBar && isSoldOut && !unavailable;
  const reserveLow =
    item.sessionReserveGrams != null &&
    item.sessionReserveGrams > 0 &&
    item.stock_g <= item.sessionReserveGrams &&
    !isSoldOut;
  /* The order bar carries no stock line (Adrian, 2026-12-07: "You can
     remove the low stock warning"). The whole sentence about the last few
     grams is in the price list, where the amount is chosen. */
  const reserveSentence = orderBar && reserveLow
    ? `Last ~${item.stock_g}g available. We\u2019ll confirm quantity before dispatching.`
    : undefined;
  /* A whole cake / brick / tuo earns a cell of its own, but only when the tea
     itself says how heavy one is and one is worth buying whole. A 5 g tuo is
     how the tea is packed, not an amount: nobody orders one, they order 25 g
     and receive five.

     A sealed unit is the same fact from the other side: one indivisible thing
     the shop sends as it is. It takes that cell too, and it also replaces the
     ladder, because for such a tea the units ARE the sizes. */
  const sellUnit = isTea ? sellUnitOf(item.form, item.pieceWeightG, item.soldInWholeUnits) : undefined;
  const wholePiece = sellUnit ?? (isTea ? wholePieceOf(item.form, item.pieceWeightG) : undefined);
  // An old piece is priced by its parts, so its bar says the part and what it weighs, never a rate.
  const byPiece = isTea && piecePortions(item, sliderMax).length > 0;
  /* The rate beside the total is the rate you are ACTUALLY paying, not the
     shelf rate. With handling folded into the curve those two diverge: 50 g of
     a $0.15/g tea comes to $9.50, which is $0.19 a gram, and a button reading
     "$10" next to "$0.15/g" is contradicting itself in the same breath. The
     ladder above already quotes effective rates, so this quotes the same one
     for whatever amount is currently chosen. An explicit rateLabel from an
     admin override still wins. */
  const effectivePerGram =
    isTea && pricePerGram > 0 && grams > 0
      ? quoteGrams(pricePerGram, grams, { wholePieceGrams: wholePiece?.grams }).perGramUsd
      : pricePerGram;
  const completeRateLabel = rateLabel ?? (perGramDisplay
    ? isTea
      ? formatPerGram
        ? formatPerGram(effectivePerGram)
        : fmtShopPricePerGram(effectivePerGram)
      : `${formatPrice ? perGramDisplay : `$${perGramDisplay}`} each`
    : '');

  const selectWeight = (g: number) => {
    setGrams(g);
    setCustomMode(false);
  };

  const teaAmountProps = {
    item, pricePerGram, maxGrams: sliderMax, selectedGrams: grams, customMode,
    formatPrice, formatPerGram, formatRate, formatPlainTotal,
    onChoose: (amount: number) => {
      if (onChooseAmount) onChooseAmount(amount);
      else selectWeight(amount);
      setAmountsOpen(false);
    },
    onCustom: () => {
      setCustomMode(true);
      setAmountsOpen(false);
    },
  };
  const teaCells = isTea && !sellerSizes ? buildTeaAmountCells(teaAmountProps) : [];

  // Teaware / non-tea presets are whole units ("pieces"), not grams. Same
  // segmented visual grammar, with the price as each cell's sub-line.
  const teawareCells: TeaAmountCell[] = presets.map(p => ({
    key: String(p),
    label: p === 1 ? '1 piece' : `${p} pieces`,
    sub: formatPlainTotal ? formatPlainTotal(pricePerGram * p) : formatPrice ? formatPrice(pricePerGram, p) : fmtShopPrice(pricePerGram * p),
    subFull: formatPrice ? formatPrice(pricePerGram, p) : fmtShopPrice(pricePerGram * p),
    active: grams === p,
    onSelect: () => { setGrams(p); setAmountsOpen(false); },
  }));

  const cells = sellerSizes?.cells ?? (isTea ? teaCells : teawareCells);
  // Resting the amounts closed is the point: the price list appears when
  // someone goes to choose, not before. Opening is local to this footer, so
  // the card and the page rail each keep their own.
  /* A cart total is a total, not a rate times a weight. This used to call
     formatPrice(total, 1), which runs the figure through the pricing curve as
     though it were a per-gram price for one gram, and so added the handling fee
     to it a second time. */
  const resolvedTotal = (usd: number) => (formatTotal ? formatTotal(usd) : fmtShopPrice(usd));
  /* What Add commits, from the same call the list and the bar display. */
  const fixedPack = sellerSizes ? cells.length < 2 : item.exactPackPriceUsd != null;
  const addTotalUsd = item.exactPackPriceUsd ?? (isTea
    ? quoteGrams(pricePerGram, grams, { wholePieceGrams: wholePiece?.grams }).totalUsd
    : pricePerGram * grams);
  const publicCart = useAppStore(st => st.publicCart);
  /* What the order actually holds of THIS tea, which is not the same fact as
     which row is highlighted. A tea can be on the order at more than one pack
     size, so this is every line of it added up, and it is stated as packs
     because packs are what the shop is being asked to send. */
  const orderedPacks = publicCart
    .filter(line => line.id === item.id)
    .map(line => ({ grams: line.packGrams ?? line.quantityGrams, packs: line.packs ?? 1 }));
  // A personal offer is a single pack. The cart cannot take another copy.
  const solePackInOrder = fixedPack && !sellerSizes && !isAdmin && !isSoldOut && orderedPacks.some(pack => pack.grams === grams);
  const orderState = solePackInOrder || added ? 'added' : isSoldOut ? 'sold-out' : 'default';
  const inOrderGrams = orderedPacks.reduce((sum, p) => sum + p.grams * p.packs, 0);
  const inOrderLabel = sellerSizes ? sellerSizes.inOrder ?? '' : !isTea ? `${inOrderGrams} ${inOrderGrams === 1 ? 'piece' : 'pieces'}` : orderedPacks
    .map(p => (p.packs > 1 ? `${p.packs} \u00d7 ${p.grams}g` : `${p.grams}g`))
    .join(' and ');
  /* What the chosen amount works out to a gram, short enough to live on a
     phone bar: "28.8k/g". The bar used to carry the line TOTAL here, which
     said the same thing as the total two inches to its right and told the
     reader nothing about whether this rung of the ladder was a good one. The
     rate is the fact that changes as the amount changes, so it is the one
     worth the space. */
  const dockRate =
    formatRate && isTea && effectivePerGram > 0
      ? `${formatRate(effectivePerGram).value}/g`
      : completeRateLabel;
  const [amountsOpen, setAmountsOpen] = useState(false);
  const [justAdded, setJustAdded] = useState(false);
  // The amount the bar's Add just put in the order, while the amounts (or Other amount) stand open after it.
  // Once both are shut, a different chosen amount takes its place, however it was chosen.
  const [swapFrom, setSwapFrom] = useState<number | null>(null);
  useEffect(() => {
    if (swapFrom === null || amountsOpen || customMode) return;
    if (grams !== swapFrom) onSwapAmount?.(swapFrom, grams);
    setSwapFrom(null);
  }, [swapFrom, amountsOpen, customMode, grams, onSwapAmount]);
  /* A list this tall covers the page it was opened from, so the way out has to
     be the whole rest of the screen. Tapping anywhere outside the assembly
     shuts it, and so does Escape; without either, the only way back to the tea
     was to find the caret again. */
  const rootRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!amountsOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setAmountsOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      // Dismiss the amount list first. The card behind it owns the next Escape.
      event.preventDefault();
      if (rootRef.current?.contains(document.activeElement)) {
        rootRef.current.querySelector<HTMLButtonElement>('button[aria-controls][aria-expanded="true"]')?.focus({ preventScroll: true });
      }
      setAmountsOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [amountsOpen]);
  // The rail has the room, so the amounts stand open in it and the toggle is
  // only for the surfaces that do not: the phone bar and the quick-view card.
  const amountsShown = isRail || isLedger || amountsOpen;
  const amountsId = `alcove-amounts-${item.id}`;
  const activeCell = cells.find(c => c.active);
  const amountLabel = sellerSizes?.label ?? activeCell?.label ?? (isTea ? `${grams} g` : `${grams} ${grams === 1 ? 'piece' : 'pieces'}`);

  if (item.ordersPaused) {
    return <p className="px-3 py-2 text-center text-ui-13 text-tea-text-sec">
      {ORDERS_PAUSED_MESSAGE}
    </p>;
  }

  const amountToggle = (
    <button
      type="button"
      onClick={() => setAmountsOpen(open => !open)}
      aria-expanded={amountsOpen}
      aria-controls={amountsId}
      className={
        isDocked
          ? 'tap-target flex min-h-tap flex-1 items-center gap-2.5 px-1 text-left transition-colors'
          : 'tap-target flex min-h-tap w-full items-center justify-between gap-3 border border-tea-border px-3 transition-colors hover:border-tea-gold/40'
      }
    >
      <span className="flex items-baseline gap-2">
        <span className="font-display text-ui-17 tabular-nums text-tea-text">
          {activeCell ? activeCell.label : 'Amount'}
        </span>
        {activeCell?.subFull && (
          <span className="font-sans text-ui-12 tabular-nums text-tea-text-dim">{activeCell.subFull}</span>
        )}
      </span>
      <span
        aria-hidden="true"
        className="font-sans text-ui-11 text-tea-text-sec"
      >
        {amountsOpen ? '\u25B4' : '\u25BE'}
      </span>
    </button>
  );

  return (
    <div
      ref={rootRef}
      className={
        isLedger
          ? 'order-ledger'
          : isRail
          ? 'relative px-3.5 pb-3 pt-3.5'
          : isDocked
            ? 'relative z-[3] flex-shrink-0'
            : 'relative z-[3] flex-shrink-0 border-t border-tea-border px-3.5 pb-2 pt-2.5'
      }
      style={isRail || isDocked || isLedger ? undefined : { background: alcoveBg }}
    >
      {/* The ledger names the tea it orders: by the time it is read, the title has scrolled away. */}
      {isLedger && <p className="order-ledger__name">{item.name}</p>}
      {/* Stock line, only when it carries a warning. "In stock" is implied by
          an enabled order button, and the pinned bar pays for every row. */}
      {!orderBar && !isSoldOut && stockStatus.level !== 'ok' && (
        <div className="mb-2.5 flex items-center justify-center gap-[7px]">
          <span aria-hidden="true" style={{ ...STOCK_DOT, background: stockStatus.color }} />
          <span
            className="font-sans text-ui-11 uppercase tracking-[0.16em]"
            style={{ color: stockStatus.color }}
          >
            {stockStatus.label}
          </span>
        </div>
      )}

      {/* Session reserve soft warning */}
      {!orderBar && reserveLow && (
          <p className="m-0 mb-2 text-center font-sans text-ui-10 tracking-[0.04em] text-tea-gold">
            Last ~{item.stock_g}g available. We&rsquo;ll confirm quantity before dispatching.
          </p>
        )}

      {/* The amounts, behind one tap.
          Standing them open put the whole price list permanently on screen,
          which reads as a rate card rather than a shop. Resting, this is one
          line: what is currently chosen, and the way to change it. */}
      {!fixedPack && !isSoldOut && (cells.length > 0 || isDocked && isTea) && (
        <div className={isDocked || isLedger ? '' : 'mb-1.5'}>
          {isRail || isLedger || (isDocked && onChooseAmount) ? null : amountToggle}

          {amountsShown && (
            isTea && !sellerSizes ? (
              <TeaAmountList
                {...teaAmountProps}
                variant={isLedger ? 'docked' : variant}
                id={amountsId}
                title={orderBar ? item.name : undefined}
                inOrderLabel={inOrderGrams > 0 ? inOrderLabel : undefined}
                justAdded={swapFrom !== null}
                stockSentence={reserveSentence}
              />
            ) : (
              <AmountCellList
                countedPieces
                title={orderBar ? item.name : undefined}
                cells={cells}
                variant={isLedger ? 'docked' : variant}
                id={amountsId}
                showCurrency={!!formatPlainTotal && !sellerSizes}
                inOrderLabel={(sellerSizes ? inOrderLabel : inOrderGrams > 0 && inOrderLabel) || undefined}
                stockSentence={reserveSentence}
              />
            )
          )}
        </div>
      )}

      {/* The selected quantity, its total and the add action stay together. */}
      {isLedger ? (
        /* The ledger's foot (Adrian, 2026-12-17): the total for the chosen amount, keep and share
           beside it, then Add to order across the width. */
        <>
          <div className="order-ledger__foot">
            <p className="order-ledger__total">
              <span className="order-ledger__sum">{isSoldOut ? closedLabel : sellerSizes ? sellerSizes.total : formatPrice ? total : `$${total}`}</span>
              {!isSoldOut && <span className="order-ledger__rate">{sellerSizes ? sellerSizes.label : fixedPack ? `${grams} g pack` : byPiece ? pieceWeightWords(item, grams) : completeRateLabel ? `${grams} g · ${completeRateLabel}` : `${grams} g`}</span>}
            </p>
            <KeepHeart id={item.id} name={item.name} kept={favorited} toggle={toggleFavoriteTea} className="order-ledger__icon tap-target">
              <Heart size={18} color="currentColor" fill={favorited ? 'currentColor' : 'none'} strokeWidth={1.2} />
            </KeepHeart>
            <button type="button" className="order-ledger__icon tap-target" onClick={handleShare} aria-label={shareCopied ? 'Copied' : 'Share'}>
              <Share size={18} strokeWidth={1.2} />
            </button>
          </div>
          {!isSoldOut && (
            <button type="button" className="btn-primary btn-lg order-ledger__add" onClick={handleAdd} disabled={solePackInOrder || !!sellerSizes?.refused} data-state={orderState}>
              {sellerSizes?.refused ?? (solePackInOrder ? 'In your order' : added ? 'Added ✓' : 'Add to order')}
            </button>
          )}
        </>
      ) : isDocked && onChooseAmount ? (
        <div className="alcove-dock-strip" data-sold-out={dockedSoldOut || undefined}>
          {/* The bar has one Collect: keep it, put it in a collection or share it
              (Adrian, 2026-12-17; teaware the same, 2026-12-25). */}
          {!(isTea && dockedSoldOut) && (
            <CollectButton productId={item.id} name={item.name} kept={favorited} onShare={handleShare} shareCopied={shareCopied} className="alcove-dock-collect tap-target">
              <Heart size={18} strokeWidth={1.2} fill={favorited ? 'currentColor' : 'none'} aria-hidden="true" />
            </CollectButton>
          )}
          {dockedSoldOut && !isTea && (
            <div className="ml-auto flex shrink-0 items-center gap-3 pr-2.5 sm:pr-4">
              <span className="whitespace-nowrap text-ui-12 text-tea-text-sec">Sold out</span>
              {availabilityContact && (
                <a href={availabilityContact.href}
                  target={availabilityContact.opensNewTab ? '_blank' : undefined}
                  rel={availabilityContact.opensNewTab ? 'noopener noreferrer' : undefined}
                  aria-label="Notify me when it’s back in stock"
                  className="inline-flex min-h-tap min-w-tap items-center whitespace-nowrap focus-visible:outline focus-visible:outline-2 focus-visible:outline-tea-gold">
                  <span className="inline-flex h-7 items-center rounded border border-tea-border px-2.5 text-ui-11 text-tea-text-sec transition-colors hover:border-tea-gold hover:text-tea-text">Notify me</span>
                </a>
              )}
            </div>
          )}
          {dockedSoldOut && isTea && (
            <div className="tea-product-sold-out">
              <div className="tea-product-sold-out-actions">
                <strong>Sold out</strong>
                {availabilityContact && (
                  <a href={availabilityContact.href}
                    target={availabilityContact.opensNewTab ? '_blank' : undefined}
                    rel={availabilityContact.opensNewTab ? 'noopener noreferrer' : undefined}
                    className="btn-secondary btn-sm">
                    Inquire about purchasing more
                  </a>
                )}
              </div>
              <p>Tea comes in limited batches, and a sold-out tea may never return. On future sourcing trips, we can look for it again or find something similar.</p>
            </div>
          )}
          {unavailable && <span className="ml-auto self-center text-ui-13 text-tea-text-sec">{closedLabel}</span>}
          {!isSoldOut && allOrderedNote && <p role="status" className="m-0 self-center text-ui-13 text-tea-text-sec">{allOrderedNote}</p>}
          {!isSoldOut && !allOrderedNote && <div className="alcove-dock-decision" role="group" aria-label={isTea ? 'Choose and add a tea amount' : 'Choose how many and add'}>
            {/* One piece left is the whole choice, so there is nothing to open. */}
            {fixedPack || cells.length === 0 && !isTea ? <span className="alcove-dock-amount-text"><span className="font-display text-ui-17 tabular-nums text-tea-text">{amountLabel}</span></span> : <Button variant="plain"
              type="button"
              onClick={() => setAmountsOpen(open => !open)}
              aria-expanded={amountsOpen}
              aria-controls={amountsId}
              aria-label={`Change amount, currently ${amountLabel}`}
              className="alcove-dock-amount tap-target"
            >
              <span className="alcove-dock-amount-text">
                <span className="flex min-w-0 items-center gap-2">
                  <span className="min-w-0 truncate font-display text-ui-17 tabular-nums text-tea-text">{amountLabel}</span>
                  {isTea && activeCell?.rate && <span className="alcove-dock-rate">{activeCell.rate.value}<small> {activeCell.rate.unit.toLowerCase()}</small></span>}
                </span>
              </span>
              <span aria-hidden="true" className="alcove-dock-caret shrink-0 font-sans text-ui-9 text-tea-text-dim">
                {amountsOpen ? '▴' : '▾'}
              </span>
            </Button>}
            <span className="alcove-dock-cta-total shrink-0 tabular-nums" data-testid="buyer-selected-total">
              <span className="sr-only">Total </span>{sellerSizes?.total ?? resolvedTotal(addTotalUsd)}
            </span>
            <Button variant="plain"
              type="button"
              onClick={() => {
                if (navigator.vibrate) navigator.vibrate(8);
                setJustAdded(true);
                window.setTimeout(() => setJustAdded(false), 1600);
                // Ask about another amount only when the order took this one (it can refuse another shop's tea).
                const packsHeld = () => useAppStore.getState().publicCart
                  .filter(line => line.id === item.id && (line.packGrams ?? line.quantityGrams) === grams)
                  .reduce((sum, line) => sum + (line.packs ?? 1), 0);
                const before = packsHeld();
                onAdd?.(grams, addTotalUsd);
                if (onSwapAmount && isTea && !fixedPack && packsHeld() > before) { setSwapFrom(grams); setAmountsOpen(true); }
              }}
              disabled={solePackInOrder || !!sellerSizes?.refused}
              className="alcove-dock-add tap-target inline-flex items-center"
              data-state={justAdded || solePackInOrder ? 'added' : 'default'}
              aria-label={sellerSizes?.refused ?? (solePackInOrder ? 'In your order' : justAdded ? undefined : 'Add to order')}
            >
              {/* On a phone's tea ledge the total rides in the button: Add · $14 (Adrian, 2026-12-21). */}
              {justAdded || solePackInOrder ? 'Added' : 'Add'}<span aria-hidden="true" className="alcove-dock-add-total">{'\u00a0·\u00a0'}{sellerSizes?.total ?? resolvedTotal(addTotalUsd)}</span>
            </Button>
          </div>}
          {/* No order button here. With something in the order it made a
              fifth thing on the bar, dropped to a second line on a phone and
              fell behind the bottom bar (Adrian, 2026-11-27: "that doesn't
              belong there"). The page's top row carries the order once it holds a tea. */}
        </div>
      ) : (
      <div className={isRail ? 'flex flex-col gap-2' : 'flex flex-wrap gap-2'}>
        {isRail ? (
          /* Words, stacked. A heart is guessable and a conical flask is not:
             a first-time reader takes it for chemistry or for nothing. The
             sidebar and the navigation are text only, so words here are the
             house style rather than an exception to it. */
          <div className="order-2 flex flex-col items-center gap-1 pt-1">
            <button
              type="button"
              onClick={() => toggleFavoriteTea(item.id)}
              aria-pressed={favorited}
              className="tap-target min-h-[36px] font-sans text-ui-10 uppercase tracking-[0.16em] text-tea-text-sec transition-colors hover:text-tea-text"
            >
              {favorited ? 'Kept' : 'Keep it'}
            </button>
            {/* No sample of a sealed tea. A sample is a few grams off a larger
                amount, and there is no larger amount to take it off: the shop
                would have to open the box it just said it cannot open. */}
            {isTea && !sellUnit && (
              <button
                type="button"
                onClick={toggleSampleCart}
                aria-pressed={inSampleCart}
                className="tap-target min-h-[36px] font-sans text-ui-10 uppercase tracking-[0.16em] text-tea-text-sec transition-colors hover:text-tea-text"
              >
                {inSampleCart ? 'In sample list' : 'Add to sample list'}
              </button>
            )}
            <button
              type="button"
              onClick={handleShare}
              className="tap-target min-h-[36px] font-sans text-ui-10 uppercase tracking-[0.16em] text-tea-text-sec transition-colors hover:text-tea-text"
            >
              {shareCopied ? 'Copied' : 'Share'}
            </button>
          </div>
        ) : (
        <div className="flex min-h-tap shrink-0 items-center justify-center border border-tea-border px-1">
          <KeepHeart id={item.id} name={item.name} kept={favorited} toggle={toggleFavoriteTea} className="alcove-icon-btn">
            <Heart
              size={13}
              color="currentColor"
              fill={favorited ? 'currentColor' : 'none'}
              strokeWidth={1.6}
            />
          </KeepHeart>
          {isAdmin && isTea && !sellUnit && (
            <>
              {DIVIDER}
              <button
                type="button"
                className="alcove-icon-btn"
                data-active={inSampleCart}
                onClick={toggleSampleCart}
                aria-label={inSampleCart ? 'Remove from sample pack' : 'Add to sample pack'}
                aria-pressed={inSampleCart}
                title={inSampleCart ? 'In sample pack' : 'Add to sample pack'}
              >
                {/* Sample pack, not a QR code. This carried the QrCode glyph
                    for a while, which read on the public page as a stray QR
                    button; the real QR generator lives in the edit panel. */}
                <FlaskConical size={13} />
              </button>
            </>
          )}
          {DIVIDER}
          <button
            type="button"
            className="alcove-icon-btn"
            onClick={handleShare}
            aria-label="Share"
          >
            <span style={shareCopied ? { color: 'var(--tea-leaf)' } : undefined}>
              {shareCopied ? 'Copied' : 'Share'}
            </span>
          </button>
          {isAdmin && onEdit && (
            <>
              {DIVIDER}
              <button
                type="button"
                className="alcove-icon-btn"
                onClick={() => onEdit(item)}
                aria-label="Edit Product"
              >
                <Pencil size={13} />
              </button>
            </>
          )}
        </div>
        )}

        <button
          type="button"
          className={`alcove-order-btn${isRail ? ' alcove-order-btn--rail' : ''}`}
          onClick={handleAdd}
          disabled={isSoldOut || solePackInOrder || !!sellerSizes?.refused}
          data-state={orderState}
        >
          {isSoldOut ? (
            <span className="alcove-order-verb">{closedLabel}</span>
          ) : added ? (
            <span className="alcove-order-verb">Added ✓</span>
          ) : (
            <>
              <span className="alcove-order-verb">{sellerSizes?.refused ?? (solePackInOrder ? 'In your order' : isRail ? 'Add' : 'Add to order')}</span>
              {/* The total is what the reader is deciding about; the rate is a
                  footnote to it, not its equal. */}
              <span className="alcove-order-amt">
                <span className="alcove-order-total">
                  {sellerSizes?.total ?? (formatPrice ? total : `$${total}`)}
                </span>
                {sellerSizes ? <span className="text-ui-12 text-tea-text-sec">{sellerSizes.label}</span> : fixedPack ? <span className="text-ui-12 text-tea-text-sec">{grams} g pack</span> : byPiece ? <span className="text-ui-12 text-tea-text-sec">{pieceWeightWords(item, grams)}</span> : pricePerGram > 0 && completeRateLabel && (isTea || grams > 1) && (
                  <span className="alcove-order-rate">{completeRateLabel}</span>
                )}
              </span>
            </>
          )}
        </button>
      </div>
      )}
    </div>
  );
};
