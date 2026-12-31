import type { CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import { getTeaLedgerTones } from '../../designTokens';
import { useTheme } from '../../context/ThemeContext';
import { teaPurchaseQuote } from '../../lib/shopPurchase';
import { tinyPhoto } from '../../lib/smallShopPhoto';
import type { InventoryItem } from '../../types';
import { starterTeasFrom } from './starterTeas';

interface StarterTeasProps {
  inventory: readonly InventoryItem[];
  priceWeight: number;
  formatPrice: (price: number) => string;
  onOpen: (item: InventoryItem) => void;
  onAdd?: (item: InventoryItem, grams: number, totalUsd: number) => void;
}

/**
 * "New to tea? Start with these three": the shop's own answer for someone who
 * does not know where to begin, above the list, with the tea finder beside it.
 * Each tea opens its own page; Add puts the shown amount in the order.
 */
export function StarterTeas({ inventory, priceWeight, formatPrice, onOpen, onAdd }: StarterTeasProps) {
  const { theme } = useTheme();
  const teas = starterTeasFrom(inventory)
    .map(({ item, kind }) => ({ item, kind, quote: teaPurchaseQuote(item, priceWeight) }))
    .filter(tea => tea.quote);
  if (teas.length < 2) return null;
  return (
    <section data-starter-teas aria-label="New to tea" className="mt-4 mb-2">
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 className="font-serif italic text-ui-15 text-tea-text-sec">New to tea? Start with these {teas.length === 3 ? 'three' : 'two'}</h2>
        <Link to="/discover" className="tap-target font-serif italic text-ui-14 text-tea-gold-lt transition-colors hover:text-tea-gold">
          or get a recommendation ›
        </Link>
      </div>
      <ul className="flex flex-wrap gap-2.5">
        {teas.map(({ item, kind, quote }) => {
          const tones = getTeaLedgerTones(item.type, theme);
          return (
            <li
              key={item.id}
              className="starter-tea relative flex min-w-full flex-1 items-center gap-3.5 border border-tea-border p-2.5 pr-3.5 lg:min-w-0"
              style={{ backgroundImage: `linear-gradient(to right, ${tones.wash}, transparent 70%)` } as CSSProperties}
            >
              {item.image
                ? <img src={tinyPhoto(item.image)} alt="" loading="lazy" decoding="async" className="h-16 w-16 flex-none object-cover" />
                : <span aria-hidden className="h-16 w-16 flex-none" style={{ background: tones.markBg }} />}
              <span className="min-w-0 flex-1">
                <span className="block font-serif italic text-ui-13 text-tea-text-sec">{kind}</span>
                <button
                  type="button"
                  onClick={() => onOpen(item)}
                  className="mt-0.5 block max-w-full text-left font-display text-ui-20 leading-[1.25] text-tea-text transition-colors after:absolute after:inset-0 after:content-[''] hover:text-tea-gold-lt focus-visible:outline-none focus-visible:after:ring-1 focus-visible:after:ring-tea-gold"
                >
                  {item.name}
                </button>
              </span>
              <span className="flex flex-none flex-col items-end">
                <span className="font-display text-ui-18 text-tea-text figures-tab">{formatPrice(quote!.totalUsd)}</span>
                {onAdd && (
                  <button
                    type="button"
                    onClick={() => onAdd(item, quote!.grams, quote!.totalUsd)}
                    aria-label={`Add ${item.name} to your order`}
                    className="tap-target relative z-[1] mt-1 font-sans text-ui-11 uppercase tracking-[0.14em] text-tea-gold-lt transition-colors hover:text-tea-gold"
                  >
                    Add
                  </button>
                )}
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
