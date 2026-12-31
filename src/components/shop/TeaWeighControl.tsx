import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Check } from '@phosphor-icons/react/dist/csr/Check';
import { Link } from 'react-router-dom';
import type { InventoryItem, SellerPack } from '../../types';
import { teaPurchaseQuote } from '../../lib/shopPurchase';
import { TEA_PRICING } from '../../lib/teaPricing';
import { piecePortions } from '../../lib/oldPressedTea';
import { formatPersonalTeaMoney } from '../../lib/personalTeaMoney';
import { inOneSize } from '../../lib/sellerShop';
import { TeaCup } from '../TeaCupIcon';

export interface WeighOption {
  grams: number;
  totalUsd: number;
  /** What the amount reads as when it is not grams (an invoice's "2 pieces"). */
  label?: string;
  /** The price as the caller words it (an invoice in Rupiah, a tea with no price yet). */
  price?: string;
  /** The size of a seller's own shop this is, so the order holds that size and not one of the same weight. */
  pack?: SellerPack;
}

/**
 * The sizes a seller's own shop has on sale, each at that shop's price. A list
 * has room for the weight; the tea's page says each size in the shop's own
 * words. A piece of teaware counts as one.
 */
export const sellerOptions = (item: InventoryItem): WeighOption[] => (item.packs ?? []).filter(pack => pack.available)
  .map(pack => ({ grams: pack.grams ?? 1, totalUsd: pack.usd, label: pack.grams ? `${Math.round(pack.grams)}g` : pack.label, pack }));

/**
 * The amounts one tea can be bought in from the list, smallest first. They are
 * the shop's own sizes run through the same quote the cart and product page
 * use, so a sealed tea snaps to whole pieces and nothing past the stock is
 * offered. Sizes that snap to the same amount collapse to one. A really old
 * piece steps through its parts instead: an eighth, a quarter, a half, the whole.
 */
export function weighOptions(item: InventoryItem): WeighOption[] {
  if (item.packs) return sellerOptions(item);
  const portions = piecePortions(item, item.stock_g).flatMap(({ share, grams }) => {
    const quote = teaPurchaseQuote(item, grams);
    return quote ? [{ grams, totalUsd: quote.totalUsd, label: share }] : [];
  });
  if (portions.length) return portions;
  const seen = new Set<number>();
  const options: WeighOption[] = [];
  for (const size of TEA_PRICING.sizesG) {
    const quote = teaPurchaseQuote(item, size);
    if (!quote || seen.has(quote.grams)) continue;
    seen.add(quote.grams);
    options.push({ grams: quote.grams, totalUsd: quote.totalUsd });
  }
  return options.sort((a, b) => a.grams - b.grams);
}

/** Index of the option closest to the weight the shop header is pricing at. */
export function startingIndex(options: WeighOption[], preferredGrams: number): number {
  let best = 0;
  options.forEach((option, index) => {
    if (Math.abs(option.grams - preferredGrams) < Math.abs(options[best].grams - preferredGrams)) best = index;
  });
  return best;
}

interface TeaWeighControlProps {
  item: InventoryItem;
  preferredGrams: number;
  formatPrice: (usd: number, pack?: SellerPack) => string;
  onAddToCart?: (item: InventoryItem, grams: number, totalUsd: number) => void;
  /** Weigh itself is a button: it opens the full amount list, custom sizes included. */
  onChooseAmount?: (item: InventoryItem) => void;
  /**
   * Outside the shop (a profile, a session, a recap) the price box and the
   * count open the tea's own page instead of adding to the cart, and the
   * count always shows, saying "Pack" for a personal offer or "Weigh".
   */
  href?: string;
  count?: 'pack' | 'weigh';
  /** The amounts to step through, when they are not the shop's own (a collection's quoted price). */
  options?: WeighOption[];
  /** A teacup under the price that opens the tasting from the list (Adrian, 2026-11-27). */
  onTaste?: (item: InventoryItem) => void;
  /** Told the amount each step lands on, for a caller that keeps the amount itself (an invoice line). */
  onStep?: (option: WeighOption) => void;
  /** A caller's own word under the price, where Taste sits (a bought tea's Tea Chest word on its order). */
  under?: ReactNode;
  /** The Add box's word in place of "Add" and the price ("Add more", once the tea is in the order). */
  addWord?: string;
  /** Where one amount is all the stock left, the weight says so ("Last 10g"), in the steps' own place. */
  lastOfStock?: boolean;
  /**
   * Picking for an invoice or an order: the box stays lit while the tea is on
   * it and a second tap takes it off. The caller holds what is on it.
   */
  picked?: boolean;
  /** The amounts the weight opens are showing under the row. */
  amountsOpen?: boolean;
  /** What the four buttons say aloud, where "cart" and "weigh" are the wrong words. */
  spoken?: { add?: string; amount?: string; less: string; more: string };
}

/**
 * Price on top, weight underneath. With a cart the top box says Add and adds
 * exactly that price; the weight sits between minus and plus, which step
 * through the amounts while the price follows. Tapping the weight opens the
 * full amount list, for a size the steps do not reach.
 */
export function TeaWeighControl({ item, preferredGrams, formatPrice, onAddToCart, onChooseAmount, href, count, options: given, onTaste, onStep, under, addWord, lastOfStock, picked, amountsOpen, spoken }: TeaWeighControlProps) {
  const options = useMemo(() => given ?? weighOptions(item), [given, item]);
  const [ownIndex, setIndex] = useState(() => startingIndex(options, preferredGrams));
  // A caller that keeps the amount itself (onStep) is the amount: read it each
  // render, so a changed price never shows the last amount for a frame.
  const index = onStep ? startingIndex(options, preferredGrams) : ownIndex;
  const [added, setAdded] = useState(false);
  const addedTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => setIndex(startingIndex(options, preferredGrams)), [options, preferredGrams]);
  useEffect(() => () => clearTimeout(addedTimer.current), []);

  const current = options[Math.min(index, options.length - 1)];
  if (!current) return null;

  const atMin = index <= 0;
  const atMax = index >= options.length - 1;
  const step = (delta: number) => (event: React.MouseEvent) => {
    event.stopPropagation();
    const next = Math.max(0, Math.min(options.length - 1, index + delta));
    setIndex(next);
    if (onStep && options[next]) onStep(options[next]);
  };
  const stopKeys = (event: React.KeyboardEvent) => {
    if (event.key === 'Enter' || event.key === ' ') event.stopPropagation();
  };
  // A linked “Weigh” is wider than the shop's numeric amount. Give all three
  // actions real tap targets so the word cannot squeeze either step.
  const linkedSteps = href && options.length > 1;
  const stepTarget = linkedSteps
    ? 'tap-target shrink-0'
    : 'relative inline-flex h-6 w-6 before:absolute before:-inset-y-2.5 before:-inset-x-1.5 before:content-[\'\']';
  const stepClass = `${stepTarget} items-center justify-center text-ui-14 leading-none transition-colors disabled:cursor-default disabled:opacity-40 focus-visible:outline focus-visible:outline-tea-gold`;

  // Outside the shop every price box reads the same way, in the visitor's chosen currency.
  const priceText = current.price ?? (current.pack || item.exactPackPriceUsd == null || href ? formatPrice(current.totalUsd, current.pack) : formatPersonalTeaMoney(current.totalUsd, 'USD'));
  // The fixed line on an invoice shows both its weight and its full currency amount.
  const invoiceAmount = current.price != null && options.length === 1 && !onAddToCart && !onChooseAmount && !href;
  const priceBox = 'tea-weigh-price flex h-9 items-baseline justify-center gap-2 whitespace-nowrap px-1 pt-[10px]';
  const countClass = `rounded ${linkedSteps ? 'tap-target flex-1' : 'px-1.5 py-2 -my-1'} focus-visible:outline focus-visible:outline-tea-gold`;
  const countWord = (count ?? (item.exactPackPriceUsd == null ? 'weigh' : 'pack')) === 'pack' ? 'Pack' : 'Weigh';
  const weightText = current.label ?? `${current.grams}g`;
  // The steps show between them the weight they change, so the box above
  // carries only the price (and, with a cart, the word that says it adds).
  const oneSize = item.exactPackPriceUsd != null && !item.packs;
  const stepsShown = !href && !oneSize && (options.length > 1 || !!onChooseAmount || !!lastOfStock);
  // With one amount neither step can move: they stand aside, the weight stays.
  const stepsIdle = atMin && atMax;
  // A picker that keeps the amount (onStep) says "Last" of a tea only; its pieces keep their count.
  const lastOfIt = lastOfStock && !item.packs && stepsIdle && !href && (item.category === 'tea' || !onStep) && (item.stock_g ?? 0) <= current.grams;

  return (
    // `tea-weigh-price` draws the box; `tea-weigh` and `tea-weigh-steps` are
    // the names a row's photo look reseats the price by (card-utilities.css).
    <div className={`tea-weigh flex flex-col items-stretch gap-0.5 sm:gap-1.5 ${invoiceAmount ? 'w-max' : linkedSteps ? 'w-[116px]' : 'w-[92px] sm:w-[116px]'}`}>
      {href ? (
        <Link to={href} onClick={event => event.stopPropagation()} onKeyDown={stopKeys}
          aria-label={`${item.name}, ${current.label ?? `${current.grams}g`} for ${priceText}`} className={priceBox}>
          <span className="num text-ui-12 tabular-nums text-tea-text-dim">{current.label ?? `${current.grams}g`}</span>
          <span className="num text-ui-12 font-medium tabular-nums text-tea-text">{priceText}</span>
        </Link>
      ) : <button
        type="button"
        disabled={!onAddToCart && !onChooseAmount}
        aria-pressed={picked}
        aria-label={spoken?.add ?? (onAddToCart ? `${addWord ? 'Add another' : 'Add'} ${current.label ?? `${current.grams}g`} of ${item.name} to cart${addWord ? `, ${priceText}` : ''}` : `${item.name}, ${current.label ?? `${current.grams}g`} for ${priceText}`)}
        aria-haspopup={!onAddToCart && onChooseAmount ? 'dialog' : undefined}
        title={onAddToCart && !spoken?.add ? 'Add to cart' : undefined}
        onClick={event => {
          event.stopPropagation();
          // Without a cart the price box opens the full list, as Weigh does.
          if (!onAddToCart) { onChooseAmount?.(item); return; }
          onAddToCart(current.pack ? inOneSize(item, current.pack) : item, current.grams, current.totalUsd);
          // A lit box already says it is on.
          if (picked !== undefined) return;
          setAdded(true);
          clearTimeout(addedTimer.current);
          addedTimer.current = setTimeout(() => setAdded(false), 1500);
        }}
        onKeyDown={stopKeys}
        className={priceBox}
      >
        {added ? (
          <span className="text-ui-12 text-tea-gold-lt" aria-live="polite">Added</span>
        ) : addWord && onAddToCart ? (
          /* The tea is already in the order: the box says so, and the price returns once it leaves. */
          <span className="text-ui-12 text-tea-gold-lt">{addWord}</span>
        ) : stepsShown ? (
          <>
            {onAddToCart && (picked ? <Check size={14} weight="bold" aria-hidden="true" className="self-center" /> : <span>{priceText.length > 4 && (current.price || current.pack) ? '+' : 'Add'}</span>)}
            <span data-testid="grid-price" className="num text-ui-12 font-medium tabular-nums text-tea-text">
              {priceText}
            </span>
          </>
        ) : (
          <>
            {/* Weight first, then what it costs: minus and plus change the
                grams and the price answers, so the line reads in that order.
                Contrast separates them, the weight dim and the price bright. */}
            <span className="num text-ui-12 tabular-nums text-tea-text-dim">{current.label ?? `${current.grams}g`}</span>
            <span data-testid="grid-price" className="num text-ui-12 font-medium tabular-nums text-tea-text">
              {priceText}
            </span>
          </>
        )}
      </button>}

      {(href || (!oneSize && (options.length > 1 || onChooseAmount || lastOfStock))) && (
        <div className={`tea-weigh-steps flex items-center justify-between${linkedSteps ? ' -mx-2 min-h-tap' : ''}`}>
          <button type="button" aria-label={spoken?.less ?? 'Weigh less'} disabled={atMin} onClick={step(-1)} onKeyDown={stopKeys} className={`${stepClass} text-tea-text-dim enabled:hover:bg-tea-gold/8 enabled:hover:text-tea-text ${stepsIdle ? 'invisible' : ''}`}>
            &minus;
          </button>
          {href ? (
            <Link to={href} onClick={event => event.stopPropagation()} onKeyDown={stopKeys} className={countClass}>
              <span className={`text-ui-11 uppercase text-tea-text-dim ${linkedSteps ? 'tracking-normal' : 'tracking-[0.1em]'}`}>{countWord}</span>
            </Link>
          ) : <button
            type="button"
            disabled={!onChooseAmount}
            aria-label={spoken && !spoken.amount ? undefined : spoken?.amount ?? `Choose amount for ${item.name}`}
            aria-haspopup={amountsOpen === undefined && onChooseAmount ? 'dialog' : undefined}
            aria-expanded={amountsOpen}
            title={onChooseAmount ? 'All amounts' : undefined}
            onClick={event => {
              event.stopPropagation();
              onChooseAmount?.(item);
            }}
            onKeyDown={stopKeys}
            className={`group ${countClass}`}
          >
            <span className={`num ${item.packs && item.category !== 'tea' ? 'block max-w-[4.5rem] truncate leading-normal' : 'whitespace-nowrap'} text-ui-12 tabular-nums text-tea-text-sec underline decoration-tea-border underline-offset-4 transition-colors group-enabled:group-hover:text-tea-gold-lt${lastOfIt ? ' tea-weigh-last' : ''}`}>{lastOfIt ? (item.category === 'tea' ? `Last ${weightText}` : 'Last one') : weightText}</span>
          </button>}
          <button type="button" aria-label={spoken?.more ?? 'Weigh more'} disabled={atMax} onClick={step(1)} onKeyDown={stopKeys} className={`${stepClass} text-tea-gold-lt enabled:hover:bg-tea-gold/8 enabled:hover:text-tea-text ${stepsIdle ? 'invisible' : ''}`}>
            +
          </button>
        </div>
      )}
      {onTaste && (
        <button type="button" aria-label={`Taste ${item.name}`} data-testid="row-taste"
          onClick={event => { event.stopPropagation(); onTaste(item); }} onKeyDown={stopKeys}
          className="relative inline-flex h-6 items-center justify-center gap-1.5 text-tea-text-sec transition-colors before:absolute before:-inset-y-2.5 before:inset-x-0 before:content-[''] hover:text-tea-gold-lt focus-visible:outline focus-visible:outline-tea-gold">
          <TeaCup size={14} strokeWidth={1.5} aria-hidden="true" />
          <span className="text-ui-11 uppercase tracking-[0.1em]">Taste</span>
        </button>
      )}
      {under}
    </div>
  );
}

/** A word under a row's price, set as Taste is: small capitals, one line, a full tap height. */
export const WEIGH_UNDER_WORD = "relative inline-flex h-6 items-center justify-center whitespace-nowrap rounded text-ui-11 uppercase tracking-[0.1em] text-tea-text-sec transition-colors before:absolute before:-inset-y-2.5 before:inset-x-0 before:content-[''] hover:text-tea-gold-lt focus-visible:outline focus-visible:outline-tea-gold disabled:opacity-50";
