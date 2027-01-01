import React, { useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { CartItem as PublicCartItemType } from '../../types';
import { pieceWeightWords, portionsOf } from '../../lib/oldPressedTea';
import { isTwoPlaceTea } from '../../lib/twoPlaceTea';
import { maximumCartPackGrams, minimumOrderGrams, offeredSizes, quoteGrams } from '../../lib/teaPricing';
import { mediaUrl } from '../../lib/mediaUrl';
import { useShopPrice } from '../shop/shopPrice';
import { lineKeyOf, normalizeCartPackGrams } from '../../lib/store';
import { buildPublicProductHref, DEFAULT_PUBLIC_STORE_SLUG } from '../../lib/publicProductNavigation';
import { formatPersonalTeaMoney } from '../../lib/personalTeaMoney';
import { sameTeaName } from '../../../shared/catalog/teaIdentity';
import { tileFill } from './tileFill';

export type CartRowFocus = 'selected' | 'other' | 'firstStep' | 'lastStep';

interface CartItemProps {
  item: PublicCartItemType;
  onRemove: (lineKey: string, byKeyboard: boolean) => void;
  /** Sets the PACK size. How many packs is its own control. */
  onUpdateQuantity: (lineKey: string, grams: number, focus?: CartRowFocus) => void;
  onUpdatePacks: (lineKey: string, packs: number) => void;
  /** Closes the cart panel when the row navigates to the product page. */
  onNavigate?: () => void;
  /** The shop's price for this tea moved after it was added; the line shows today's. */
  priceChanged?: boolean;
  /** What the shop has of this tea now, once the catalogue is read; the order offers no more than that. */
  stockGrams?: number;
  /** Bali orders show the full local price irrespective of the shop's browsing currency. */
  formatLocalPrice?: (usd: number) => string;
}

/**
 * One tea in the order panel, drawn as the Gallery direction (chosen
 * 2026-09-29 from four stylings of the Apothecary cart).
 *
 * The photo leads, but only when the tea has one. Most teas on the shelf have
 * no photograph yet, and an empty plate would be a picture of nothing, so a
 * tea without one starts at its name. A photo that fails to load is treated
 * the same as no photo.
 *
 * The pack sizes are on the row, not behind a tap, each with its own price:
 * the old drawer hid the one decision a reader most often came back to make.
 *
 * Every figure is set in the numeral face and every line that holds a figure
 * aligns on the baseline, so a price never sits lower than the name beside it.
 */
export const CartItemRow: React.FC<CartItemProps> = ({ item, onRemove, onUpdateQuantity, onUpdatePacks, onNavigate, priceChanged, stockGrams, formatLocalPrice }) => {
  const { total, plainTotal, symbol, perGramExact } = useShopPrice();
  const fixedPack = item.exactPackPriceUsd != null;
  const displayPrice = fixedPack ? (usd: number) => formatPersonalTeaMoney(usd, 'USD') : formatLocalPrice ?? total;
  /* The size tiles carry the bare mark of the money, "¥142" or "$15", not the
     country-qualified one ("CN¥", "NT$") the rest of the panel uses: the
     picker above already says which yuan or dollar it is, and six tiles in a
     row repeating "CN" was the clutter Adrian asked to remove. */
  const tileMark = symbol.replace(/^[A-Z]+(?=[^A-Za-z])/, '');
  const tilePrice = (usd: number) => {
    if (formatLocalPrice) return formatLocalPrice(usd);
    const plain = plainTotal(usd);
    const lead = /^[~-]/.test(plain) ? plain[0] : '';
    return lead + tileMark + plain.slice(lead.length);
  };
  const moreRef = useRef<HTMLButtonElement>(null);
  const [showOther, setShowOther] = useState(false);
  const [photoFailed, setPhotoFailed] = useState(false);

  const isTea = item.category === 'tea';
  /* The weight of one pack and how many, with a line saved before packing
     reading as the single pack it has always been. */
  const packGrams = item.packGrams ?? item.quantityGrams;
  const packs = item.packs ?? 1;
  const weight = packs > 1 ? `${packs} × ${packGrams} g` : `${packGrams} g`;
  const [customGrams, setCustomGrams] = useState(String(packGrams));
  const packLimit = maximumCartPackGrams(isTea ? item.unitGrams : undefined);
  /* A tea with less than its smallest amount left keeps the plain limit: the
     line under its name says so, and the shop answers the request. */
  const inStock = isTea && !fixedPack && stockGrams != null && stockGrams >= minimumOrderGrams(item.unitGrams)
    ? Math.floor(stockGrams / (item.unitGrams ?? 1)) * (item.unitGrams ?? 1) : null;
  const maximumGrams = inStock == null ? packLimit : Math.min(packLimit, inStock);
  // A tea in two places has its own rule for what an order can hold, said once under Receiving.
  const twoPlaces = isTea && isTwoPlaceTea(item.id);
  const tooMuch = !twoPlaces && inStock != null && packGrams * packs > inStock;
  const lineKey = lineKeyOf(item);
  const photo = photoFailed ? undefined : mediaUrl(item.image);
  const productPath = buildPublicProductHref({ id: item.id }, item.storeSlug === DEFAULT_PUBLIC_STORE_SLUG ? null : item.storeSlug);

  // Suppress the variant when it only repeats the product name.
  const showVariant = !!item.variant?.trim() && !sameTeaName(item.variant, item.name);

  /**
   * What this amount actually works out to a gram, not the catalogue rate.
   *
   * A line carries a flat handling amount that a whole pressed piece skips, so
   * the real rate falls as the amount rises. `totalPrice` is the
   * curve-applied line total the store computes.
   */
  const effectivePerGram =
    item.quantityGrams > 0 ? item.totalPrice / item.quantityGrams : item.pricePerGram;

  /**
   * The amounts the shelf offers this tea in, with what one pack of each costs.
   *
   * `offeredSizes` is the same function the product page's buy footer calls,
   * so the rungs, the whole piece and the minimum-order rule stay in step by
   * construction. The cart knows the pack limit even without a stock count.
   */
  const portions = useMemo(() => (isTea ? item.unitGrams ? [] : portionsOf(item.id, item.wholePieceGrams, twoPlaces ? stockGrams : maximumGrams) : []), [isTea, item.id, item.wholePieceGrams, item.unitGrams, maximumGrams, twoPlaces, stockGrams]);
  const quotes = useMemo(
    () =>
      portions.length
        ? portions.map(portion => quoteGrams(item.pricePerGram, portion.grams, { wholePieceGrams: item.wholePieceGrams }))
        : isTea && !twoPlaces
        ? offeredSizes(item.pricePerGram, maximumGrams, {
            wholePieceGrams: item.wholePieceGrams,
            unitGrams: item.unitGrams,
          })
        : [],
    [isTea, item.pricePerGram, item.wholePieceGrams, item.unitGrams, maximumGrams, portions, twoPlaces],
  );
  // An old piece's part goes by its name ("Half"), with no price a gram.
  const shareOf = (grams: number) => portions.find(portion => portion.grams === grams)?.share;
  const amountWords = portions.length
    ? `${packs > 1 ? `${packs} × ` : ''}${[shareOf(packGrams), pieceWeightWords(item, packGrams)].filter(Boolean).join(', ')}` : weight;

  const onPresetList = quotes.some(q => q.grams === packGrams);
  const otherIsLive = !twoPlaces && (showOther || (isTea && !onPresetList));

  const minimumGrams = isTea ? minimumOrderGrams(item.unitGrams) : 1;
  const entered = Number(customGrams);
  const validWeight = Number.isInteger(entered) && entered >= minimumGrams && entered <= maximumGrams;
  const setGrams = (grams: number, focus?: CartRowFocus) =>
    onUpdateQuantity(lineKey, Math.min(maximumGrams, Math.max(minimumGrams, grams)), focus);
  const setPacks = (next: number) => onUpdatePacks(lineKey, Math.min(99, Math.max(1, next)));

  // Confirm and blur must show the same normalized pack. Clearing the
  // field or leaving a fractional value keeps the saved amount.
  const nextWeight = validWeight ? normalizeCartPackGrams(item, entered) : packGrams;
  const commitWeight = (focus?: CartRowFocus) => {
    setCustomGrams(String(nextWeight));
    if (nextWeight !== packGrams) setGrams(nextWeight, focus);
  };

  const meta = showVariant ? item.variant : item.type;

  return (
    <article className="flex flex-col gap-3" aria-label={item.name} data-cart-line={lineKey}>
      {/* The photo sits small beside the name, so the whole order reads at a glance (Adrian, 2026-12-23). */}
      <div className="flex items-center gap-3.5">
        {photo && (
          <Link to={productPath} onClick={onNavigate} tabIndex={-1} aria-hidden="true" className="block shrink-0">
            <img
              src={photo}
              alt=""
              loading="lazy"
              decoding="async"
              onError={() => setPhotoFailed(true)}
              className="block h-[72px] w-[72px] object-cover bg-tea-elevated"
            />
          </Link>
        )}
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <div className="flex items-baseline justify-between gap-3">
            <h3 className="min-w-0">
              <Link
                to={productPath}
                onClick={onNavigate}
                className="font-display text-ui-26 leading-[1.1] text-tea-text hover:text-tea-gold-lt transition-colors"
              >
                {item.name}
              </Link>
            </h3>
            {!formatLocalPrice && <span className="num text-ui-20 leading-none text-tea-text shrink-0">{displayPrice(item.totalPrice)}</span>}
          </div>
          {formatLocalPrice ? <p className="flex flex-wrap items-baseline gap-x-2 num text-ui-15 text-tea-text-sec">
            {showVariant && <span>{item.variant}</span>}
            <span>{isTea && `${amountWords} · `}{displayPrice(item.totalPrice)}</span>
          </p> : <p className="font-body text-ui-13 text-tea-text-sec">
            {meta && <span>{meta}</span>}
            {meta && isTea && <span aria-hidden="true">{' · '}</span>}
            {isTea && <span className="num whitespace-nowrap">{fixedPack ? `${packGrams} g pack` : portions.length ? amountWords : `${perGramExact(effectivePerGram)} per gram`}</span>}
          </p>}
          {priceChanged && <p role="status" className="font-body text-ui-13 text-tea-text">The price changed since you added this.</p>}
          {tooMuch && <p role="status" className="font-body text-ui-13 text-tea-text">{inStock} g left. Choose a smaller amount.</p>}
        </div>
      </div>

      {isTea && !fixedPack && (
        <div
          role="group"
          aria-label={`Pack size for ${item.name}`}
          className="flex flex-wrap gap-1"
        >
          {quotes.map(q => {
            const on = q.grams === packGrams && !otherIsLive;
            // The ladder quotes an unrounded pack. Bali converts the whole
            // dollar price of that pack, just as the catalogue does.
            const packUsd = formatLocalPrice ? Math.ceil(q.totalUsd) : q.totalUsd;
            return (
              <button
                type="button"
                key={q.grams}
                onClick={event => { setShowOther(false); setGrams(q.grams, event.detail === 0 ? 'selected' : undefined); }}
                aria-pressed={on}
                aria-label={`${q.whole ? 'Whole piece, ' : shareOf(q.grams) ? `${shareOf(q.grams)} piece, ` : ''}${q.grams}g pack, ${displayPrice(packUsd)}`}
                className={`flex grow shrink-0 flex-col items-center justify-center gap-0.5 min-h-tap min-w-tap whitespace-nowrap px-1 py-2 transition-colors ${tileFill(on)}`}
              >
                <span className="num text-ui-13 leading-none">{shareOf(q.grams) ?? (q.whole ? `Whole ${q.grams}g` : `${q.grams}g`)}</span>
                <span className="num text-ui-12 leading-none text-tea-text-sec">{tilePrice(packUsd)}</span>
              </button>
            );
          })}
          {!twoPlaces && <button
            type="button"
            onClick={() => { setCustomGrams(String(packGrams)); setShowOther(v => !v); }}
            aria-expanded={otherIsLive}
            aria-label="A different weight"
            className={`flex grow shrink-0 items-center justify-center min-h-tap min-w-tap whitespace-nowrap px-1 py-2 transition-colors ${tileFill(otherIsLive)}`}
          >
            <span className="font-body text-ui-13 leading-none">Other weight</span>
          </button>}
        </div>
      )}

      {isTea && !fixedPack && otherIsLive && (
        <div className="flex flex-wrap items-baseline gap-x-3">
            <span className="flex items-baseline gap-2">
              <label htmlFor={`grams-${lineKey}`} className="font-body text-ui-13 text-tea-text-sec">Grams per pack</label>
              <input
                id={`grams-${lineKey}`}
                type="number"
                inputMode="numeric"
                min={minimumGrams}
                step={item.unitGrams ?? 1}
                max={maximumGrams}
                aria-invalid={!validWeight}
                aria-describedby={!validWeight ? `weight-guide-${lineKey}` : undefined}
                value={customGrams}
                onChange={(e) => setCustomGrams(e.target.value)}
                onKeyDown={e => {
                  if (e.nativeEvent.isComposing) return;
                  if (e.key === 'Escape' && customGrams !== String(packGrams)) {
                    e.preventDefault();
                    e.stopPropagation();
                    setCustomGrams(String(packGrams));
                  } else if (e.key === 'Enter') {
                    e.preventDefault();
                    commitWeight('selected');
                  } else if (e.key === 'Tab' && nextWeight !== packGrams) {
                    // Tab would land in the old row just as it is removed.
                    e.preventDefault();
                    commitWeight(e.shiftKey ? 'other' : 'firstStep');
                  }
                }}
                onBlur={() => commitWeight()}
                className="num w-[72px] bg-transparent border border-tea-border text-ui-15 text-tea-text text-center py-1.5 focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
              />
            </span>
            {!validWeight && (
              <span role="status" id={`weight-guide-${lineKey}`} className="font-body text-ui-13 text-tea-text-sec">
                Enter {minimumGrams}–{maximumGrams} g in whole grams
              </span>
            )}
        </div>
      )}

      <div className="flex items-center gap-3">
        {!fixedPack && <div className="checkout-stepper">
          <button
            type="button"
            onClick={event => {
              if (!isTea) return setGrams(item.quantityGrams - 1, event.detail === 0 ? 'firstStep' : undefined);
              // The minus button becomes disabled at the last pack.
              if (packs === 2 && event.detail === 0) moreRef.current?.focus();
              setPacks(packs - 1);
            }}
            disabled={isTea && packs <= 1}
            className="w-11 h-11 flex items-center justify-center num text-ui-16 text-tea-text-sec hover:text-tea-text disabled:text-tea-text-dim transition-colors"
            aria-label={isTea ? `One fewer pack of ${item.name}` : 'Decrease quantity'}
          >
            &minus;
          </button>
          <span className="num text-ui-15 text-tea-text min-w-[64px] text-center" aria-live="polite">
            {isTea ? `${packs} ${packs === 1 ? 'pack' : 'packs'}` : item.quantityGrams}
          </span>
          <button
            type="button"
            ref={moreRef}
            onClick={event => (isTea ? setPacks(packs + 1) : setGrams(item.quantityGrams + 1, event.detail === 0 ? 'lastStep' : undefined))}
            disabled={twoPlaces && packGrams === item.wholePieceGrams}
            className="w-11 h-11 flex items-center justify-center num text-ui-16 text-tea-text-sec hover:text-tea-text disabled:text-tea-text-dim transition-colors"
            aria-label={isTea ? `One more pack of ${item.name}` : 'Increase quantity'}
          >
            +
          </button>
        </div>}
        <span className="flex-1 num text-ui-13 text-tea-text-sec">
          {isTea && packs > 1 ? `${packGrams * packs}g in all` : ''}
        </span>
        <button
          type="button"
          onClick={event => onRemove(lineKey, event.detail === 0)}
          className="checkout-text-action text-ui-13"
          aria-label={`Remove ${item.name} from cart`}
        >
          Remove
        </button>
      </div>
    </article>
  );
};
