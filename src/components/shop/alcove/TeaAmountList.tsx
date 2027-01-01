import type { InventoryItem, SellerPack } from '../../../types';
import type { ShopPrice } from '../shopPrice';
import { fmtShopPrice } from '../../../utils/formatNumber';
import { piecePortions, pieceWeightWords } from '../../../lib/oldPressedTea';
import { isTwoPlaceTea } from '../../../lib/twoPlaceTea';
import { offeredSizes, quoteGrams, sellUnitOf, wholePieceOf } from '../../../lib/teaPricing';
import { ShopCurrencyPicker } from '../ShopCurrencyPicker';

export interface TeaAmountListProps {
  item: InventoryItem;
  /** The tea's name over the open list (the phone's ledge). */
  title?: string;
  pricePerGram: number;
  maxGrams: number;
  selectedGrams?: number;
  customMode?: boolean;
  formatPrice?: (pricePerGram: number, grams: number) => string;
  formatPerGram?: (usdPerGram: number) => string;
  formatRate?: (usdPerGram: number) => { value: string; unit: string };
  formatPlainTotal?: (usd: number) => string;
  inOrderLabel?: string;
  /** Just added from the bar: the list asks whether another amount is wanted, and choosing one swaps it (Adrian, 2026-12-30). */
  justAdded?: boolean;
  /** What the shop has to say about stock before an amount is chosen, as one sentence. */
  stockSentence?: string;
  onChoose: (grams: number) => void;
  onCustom: () => void;
  variant?: 'rail' | 'docked' | 'pinned' | 'picker';
  id?: string;
  /**
   * The seller's own list (an invoice): the shop's amounts plus a 5g sample,
   * half a piece, two pieces and all that is left. Never set on the public shop.
   */
  seller?: boolean;
}

export interface TeaAmountCell {
  key: string;
  label: string;
  /** The line total, bare, for the list that names its currency in its heading. */
  sub: string;
  /**
   * The same total carrying its currency, for the bar.
   *
   * The bar is on screen with the list shut, and the list's picker is what
   * names the currency, so a figure repeated out here with the name stripped
   * off is a number with nothing saying what it is.
   */
  subFull: string;
  /** The rate this amount works out to, shown beside its total in the list. */
  perGram?: string;
  /** The same rate as figure and unit, for the list's two-line cell. */
  rate?: { value: string; unit: string };
  /** The whole piece as it comes (a cake, a brick, one sealed box): boxed as the amount to buy (Adrian, 2026-12-17). */
  whole?: boolean;
  /** What the amount is for, under its weight. Omitted for unusual sizes. */
  caption?: string;
  /** The weight this cell stands for, when it stands for a fixed one. */
  chooseGrams?: number;
  active: boolean;
  ariaLabel?: string;
  onSelect: () => void;
}

/* What each amount is FOR, in the words the design file uses. A price list
   that says only "25 g" makes the reader do the arithmetic of their own
   week; this says how long it lasts, which is the actual question. Keyed by
   the standard sizes, so a tea with an unusual size simply shows no caption
   rather than a wrong one. */
const SIZE_CAPTION: Record<number, string> = {
  10: 'a few sittings',
  25: 'enough to know it',
  50: 'a fortnight of it',
  100: 'a month',
  200: 'a season',
};

/** A size from a seller's own shop as a row of the same list, at that shop's price. */
export function packCell(pack: SellerPack, price: ShopPrice, active: boolean, onSelect: () => void): TeaAmountCell {
  const { grams, label, usd } = pack;
  return {
    key: pack.id, label, active, onSelect,
    sub: price.plainTotal(usd, pack), subFull: price.total(usd, pack),
    rate: grams ? price.rate(usd / grams) : undefined,
    // A size they named at length ("100g Box Set (10 x 10g bags)") fills its line without a caption.
    caption: !grams ? undefined : !label.includes(String(grams)) ? `${grams}g` : label.length > 14 ? undefined : SIZE_CAPTION[grams],
  };
}

/** Shared amount labels and quotes, also read by the product page's closed bar. */
export function buildTeaAmountCells({
  item, pricePerGram, maxGrams, selectedGrams: grams, customMode = false,
  formatPrice, formatPerGram, formatRate, formatPlainTotal, onChoose, onCustom, seller = false,
}: TeaAmountListProps): TeaAmountCell[] {
  /* "One box", "two boxes". Sealed tea is counted, not weighed, so the strip
     says how many of the thing rather than how many grams, and the gram figure
     moves to the caption where it belongs. */
  const pluralUnit = (label: string) => {
    const word = label.toLowerCase();
    return /(s|x|z|ch|sh)$/.test(word) ? `${word}es` : `${word}s`;
  };
  const unitLabel = (count: number, label: string) => {
    const spelled = ['', 'One', 'Two', 'Three', 'Four'][count] || String(count);
    return `${spelled} ${count === 1 ? label.toLowerCase() : pluralUnit(label)}`;
  };
  const sellUnit = sellUnitOf(item.form, item.pieceWeightG, item.soldInWholeUnits);
  const wholePiece = sellUnit ?? wholePieceOf(item.form, item.pieceWeightG);
  // Every figure a reader sees comes through here, so the ladder and the
  // add-to-order total can never drift apart. An admin override formats
  // against its own rate table and keeps that job.
  const quoteAt = (g: number) => quoteGrams(pricePerGram, g, { wholePieceGrams: wholePiece?.grams });
  const priceFor = (g: number) =>
    formatPrice
      ? formatPrice(pricePerGram, g)
      : fmtShopPrice(quoteAt(g).totalUsd);

  /* The same figure, without the currency's name on the front. Same curve,
     same call: this is priceFor with the label stripped, not a second way of
     working out what a weight costs. */
  const plainPriceFor = (g: number) =>
    formatPlainTotal
      ? formatPlainTotal(quoteAt(g).totalUsd)
      : priceFor(g);

  // An old piece is sold and priced by its parts, in place of the gram sizes. The seller's list keeps both.
  const portions = piecePortions(item, maxGrams);
  const portionLabel = new Map(portions.map(portion => [portion.grams, portion.label]));
  const portionFrom = new Map(portions.map(portion => [portion.grams, portion.from]));
  // Which sizes this tea shows, and what each costs, both from one place.
  const byPiece = !seller && (portions.length > 0 || isTwoPlaceTea(item.id));
  const usualQuotes = byPiece ? [] : offeredSizes(pricePerGram, maxGrams, { wholePieceGrams: wholePiece?.grams, unitGrams: sellUnit?.grams });
  const shopQuotes = [
    ...usualQuotes,
    ...portions.filter(portion => !usualQuotes.some(q => q.grams === portion.grams)).map(portion => quoteAt(portion.grams)),
  ];
  // The seller's extra rungs, on the same quote so a figure never disagrees with the shop's.
  const SELLER_CAPTION: Record<string, string> = {};
  const sellerGrams: number[] = [];
  if (seller) {
    const add = (g: number, caption: string) => {
      const grams = Math.round(g);
      if (grams <= 0 || grams > maxGrams || shopQuotes.some(q => q.grams === grams) || sellerGrams.includes(grams)) return;
      sellerGrams.push(grams);
      SELLER_CAPTION[grams] = caption;
    };
    if (!sellUnit) add(5, 'a sample');
    if (wholePiece && !sellUnit) add(wholePiece.grams / 2, `broken from the open ${wholePiece.label.toLowerCase()}`);
    if (wholePiece) add(wholePiece.grams * 2, 'unbroken');
    if (!sellUnit) add(Math.floor(maxGrams), 'all that is left');
  }
  const sizeQuotes = [...shopQuotes, ...sellerGrams.map(quoteAt)]
    .sort((a, b) => a.grams - b.grams);
  const stripGrams = sizeQuotes.map(q => q.grams);
  const customActive = grams != null && (customMode || !stripGrams.includes(grams));

  return [
    ...sizeQuotes.map(q => {
      /* The piece's OWN cell, not merely an amount that carries no handling.
         Two cakes are whole too now, and they are not "the cake": they would
         take its key and its name, and React would be handed the same key
         twice down one strip. */
      const isWhole = wholePiece != null && q.grams === wholePiece.grams;
      const sellerCaption = SELLER_CAPTION[q.grams];
      const sellerLabel = !sellerCaption || !wholePiece ? null
        : q.grams === Math.round(wholePiece.grams / 2) ? `Half a ${wholePiece.label.toLowerCase()}`
        : q.grams === wholePiece.grams * 2 && !sellUnit ? `Two ${pluralUnit(wholePiece.label)}`
        : null;
      // How many sealed units this rung is, for the teas that come that way.
      const units = sellUnit ? Math.round(q.grams / sellUnit.grams) : 0;
      return {
        key: isWhole ? 'whole-piece' : String(q.grams),
        label: portionLabel.get(q.grams) ?? sellerLabel ?? (sellUnit
          ? unitLabel(units, sellUnit.label)
          : isWhole ? `The ${wholePiece!.label.toLowerCase()}` : `${q.grams}g`),
        sub: plainPriceFor(q.grams),
        subFull: priceFor(q.grams),
        caption: sellerCaption
          ? (sellerLabel ? `${q.grams}g, ${sellerCaption}` : sellerCaption)
          : sellUnit
          ? `${q.grams}g${units === 1 ? ', sealed' : ''}`
          : portionFrom.get(q.grams)
            ? `${pieceWeightWords(item, q.grams, 'g')}, ${portionFrom.get(q.grams)}`
          : isWhole
            ? `${pieceWeightWords(item, q.grams, 'g')}, unbroken, keeps ageing`
            : portionLabel.has(q.grams)
              ? pieceWeightWords(item, q.grams, 'g')
              : SIZE_CAPTION[q.grams],
        perGram: formatPerGram && !byPiece ? formatPerGram(q.perGramUsd) : undefined,
        rate: formatRate && !byPiece ? formatRate(q.perGramUsd) : undefined,
        chooseGrams: q.grams,
        whole: isWhole || units === 1,
        active: !customActive && grams === q.grams,
        ariaLabel: isWhole
          ? `One whole ${wholePiece!.label.toLowerCase()}, ${pieceWeightWords(item, q.grams, ' grams')}`
          : undefined,
        onSelect: () => onChoose(q.grams),
      };
    }),
    // A tea in two places sells as one whole cake or a part of the open one, nothing between.
    ...(isTwoPlaceTea(item.id) && !seller ? [] : [{
      key: 'custom',
      label: customActive ? `${grams}g` : 'Other amount',
      sub: customActive ? plainPriceFor(grams!) : '',
      subFull: customActive ? priceFor(grams!) : '',
      caption: sellUnit
        ? `in whole ${pluralUnit(sellUnit.label)}`
        : byPiece ? 'any weight' : 'any weight, same curve',
      active: customActive,
      ariaLabel: sellUnit ? 'A larger number of units' : 'Custom amount, including sample sizes',
      onSelect: onCustom,
    }]),
  ];
}

/** The existing list layout also renders the footer's counted teaware cells. */
export function AmountCellList({
  cells, wholePiece, variant = 'pinned', id, showCurrency, inOrderLabel, justAdded, stockSentence, countedPieces, byPiece, title,
}: {
  /** Just added from the bar: the list asks whether another amount is wanted. */
  justAdded?: boolean;
  /** The tea's name, set over the open list like its plaque (Adrian, 2026-12-17). */
  title?: string;
  cells: TeaAmountCell[];
  wholePiece?: { label: string };
  variant?: TeaAmountListProps['variant'];
  id?: string;
  showCurrency?: boolean;
  inOrderLabel?: string;
  /** What the shop has to say about stock before an amount is chosen, as one sentence. */
  stockSentence?: string;
  countedPieces?: boolean;
  /** An old piece's list: each row is a part of it with its own price. */
  byPiece?: boolean;
}) {
  const isRail = variant === 'rail';
  const isDocked = variant === 'docked';
  const priceType = `font-sans tabular-nums lining-nums ${isRail ? 'text-ui-12' : 'text-ui-13'}`;
  const rateCol = `shrink-0 text-right ${isRail ? 'w-[70px]' : 'w-[72px]'}`;
  const totalCol = `shrink-0 text-right ${isRail ? 'w-[58px]' : 'w-[64px]'}`;
  const rateUnit = cells.find(cell => cell.rate)?.rate?.unit;
  return (
    <div
      id={id}
      role="group"
      aria-label="Amount"
      /* Closed at the top, open at the bottom. The list grows upward
         out of the bar, so its top edge is the top edge of the whole
         assembly and a square one there reads as a panel that got cut
         off by the screen. The bottom stays square because the bar is
         immediately under it. */
      className={
        isRail || variant === 'picker'
          ? 'overflow-hidden rounded-t-[12px] border border-tea-border'
          : isDocked
            ? 'border-b border-tea-border px-3.5 pb-1 pt-1'
            : 'mt-1.5 overflow-hidden rounded-t-[12px] border border-tea-border'
      }
    >
      {/* What the list is telling you, and the currency it tells it
          in. The sentence leads because it is the reason to read the
          rows; the currency is a control, so it sits at the trailing
          edge where the other controls on this page sit. Said once
          here rather than on each of the eleven figures below: said
          eleven times it is noise holding the columns apart.

          "How much" is gone from this row. The sentence under it named
          the same thing in words a reader can act on, so the caps
          label was a heading over a heading. */}
      {/* The phone's ledge: one quiet heading row over the columns, the tea's name
          where a caption would be (Adrian, 2026-12-17, the Hairline ledge mockup). */}
      {title && (
        <div className="tea-amounts__head">
          <p className="tea-amounts__title">{title}</p>
          <span className="tea-amounts__col">{rateUnit ?? ''}</span>
          {showCurrency ? <ShopCurrencyPicker /> : <span />}
        </div>
      )}
      {!title && (!countedPieces || showCurrency) && <div className={`flex items-center px-3.5 pb-2 pt-3 ${isRail ? 'gap-2' : 'gap-3'}`}>
        {/* Wraps rather than truncates. Cut off at "a lower pri..."
            the sentence loses the only word that says what happens. */}
        {/* True for loose leaf all the way up. For a tea that comes
            as a piece the rate stops falling at one of them, because
            nothing is opened to send it, so the sentence says where
            the bottom is rather than promising a discount that no
            longer arrives. */}
        {!countedPieces && <span className="min-w-0 flex-1 font-sans text-ui-10 leading-[1.35] tracking-[0.02em] text-tea-text-dim">
          {byPiece ? 'Priced by the piece. Its weight is approximate.' : wholePiece
            ? `Quantity provides a lower price, down to one ${wholePiece.label.toLowerCase()}.`
            : 'Quantity provides a lower price.'}
        </span>}
        {/* The columns' own heads: the unit once over the rates, the currency once over the totals. */}
        {rateUnit && <span className={`${rateCol} whitespace-nowrap font-sans text-ui-9 uppercase tracking-[0.1em] text-tea-text-dim`}>{rateUnit}</span>}
        {(showCurrency || rateUnit) && (
          <span className={rateUnit ? `flex justify-end ${totalCol}` : 'ml-auto'}>{showCurrency && <ShopCurrencyPicker />}</span>
        )}
      </div>}
      {/* Said once, where it is true. Adding the same tea again puts
          the weight onto the line already there rather than starting a
          second one, so this is a running total and the reader can
          watch it move when they press Add. */}
      {stockSentence && (
        <p className="m-0 px-3.5 pb-2 font-sans text-ui-12 leading-[1.4] text-tea-text-sec">{stockSentence}</p>
      )}
      {justAdded ? (
        <p role="status" className="m-0 px-3.5 pb-2 font-sans text-ui-12 leading-[1.4] text-tea-gold-lt">
          {inOrderLabel ? `${inOrderLabel} is in your order.` : 'Added to your order.'} Pick another amount to change it.
        </p>
      ) : inOrderLabel && (
        <p className="m-0 px-3.5 pb-2 font-sans text-ui-10 tracking-[0.02em] text-tea-gold-lt">
          {inOrderLabel} of this already in your order
        </p>
      )}
      {cells.map(cell => (
        <button
          key={cell.key}
          type="button"
          data-active={cell.active}
          data-whole={cell.whole || undefined}
          aria-pressed={cell.active}
          aria-label={cell.ariaLabel}
          onClick={() => {
            if (navigator.vibrate) navigator.vibrate(8);
            cell.onSelect();
          }}
          className={`tap-target flex w-full items-baseline border-t border-tea-border text-left transition-colors ${
            isRail ? 'min-h-[40px] gap-2 px-3.5' : 'min-h-tap gap-3 px-3.5'
          } ${cell.active ? 'bg-[color:var(--wash-chosen)]' : 'hover:bg-[color:var(--wash)]'}`}
        >
          <span className="min-w-0 flex-1 text-left">
            <span
              className={`block ${cell.label.length > 14 ? 'text-balance pb-2' : 'whitespace-nowrap'} font-display tabular-nums ${
                isRail ? 'text-ui-14' : 'text-ui-15'
              } ${cell.active ? 'text-tea-text' : 'text-tea-text-sec'}`}
            >
              {cell.label}
            </span>
            {cell.active ? (
              /* The highlighted row is the amount CHOSEN. It used to
                 say "in your order", which was true only in an earlier
                 design where choosing was adding; a separate Add came
                 in afterwards and the words stayed behind, so the list
                 claimed an order existed the moment a size was tapped,
                 with an empty basket underneath. What is really in the
                 order is stated once, above, where it can be true. */
              <span className="mt-px block font-sans text-ui-9 uppercase tracking-[0.16em] text-tea-text-sec">
                {'\u2713'} your amount
              </span>
            ) : (
              cell.caption && (
                <span className="mt-px block font-body text-ui-11 leading-[1.3] text-tea-text-dim">
                  {cell.caption}
                </span>
              )
            )}
          </span>
          {/* Two columns of numbers read down like a menu's: every figure ends
              on its column's right edge, under a head that names the unit once
              (Adrian, 2026-12-23). */}
          {cell.rate && (
            <span className={rateCol}>
              <span
                className={`block whitespace-nowrap ${priceType} ${cell.active ? 'text-tea-text' : 'text-tea-text-dim'}`}
              >
                {cell.rate.value}
              </span>
            </span>
          )}
          <span
            data-testid={`amount-total-${cell.key}`}
            className={`${totalCol} whitespace-nowrap ${priceType} ${cell.active ? 'text-tea-text' : 'text-tea-text-sec'}`}
          >
            {cell.sub || '\u203A'}
          </span>
        </button>
      ))}
    </div>
  );
}

export function TeaAmountList(props: TeaAmountListProps) {
  const { item } = props;
  const wholePiece = sellUnitOf(item.form, item.pieceWeightG, item.soldInWholeUnits)
    ?? wholePieceOf(item.form, item.pieceWeightG);
  return <AmountCellList
    cells={buildTeaAmountCells(props)}
    wholePiece={wholePiece}
    byPiece={!props.seller && piecePortions(item, props.maxGrams).length > 0}
    variant={props.variant}
    id={props.id}
    showCurrency={!!props.formatPlainTotal}
    inOrderLabel={props.inOrderLabel}
    justAdded={props.justAdded}
    stockSentence={props.stockSentence}
    title={props.title}
  />;
}
