import { useNewTeaFreight, useRates } from '../../admin/hooks/useAdminData';
import { curateShelfPreview } from './curatePricing';

const CURRENCY_SYMBOLS: Record<string, string> = {
  NT: 'NT$', USD: '$', Yuan: 'CN¥', MYR: 'RM', IDR: 'Rp', JPY: 'JP¥', HKD: 'HK$', UNK: '?',
};

/** Shelf price preview: what one gram cost, and what it would sell for.
 *  Priced by the shop's own rates, the freight a new tea travels by (the boat,
 *  when that is the shop's default) and markup (see curatePricing.ts),
 *  so the figure at the vendor's table is the figure the shelf will charge.
 *  Shelf price in USD, the admin's display unit, like every other admin price. */
export function RetailPricePreview({
  costAmount, grams, currency, form, oneLine = false,
}: {
  costAmount: number;
  grams: number;
  currency: string;
  /** The tea's shape: a cake packs smaller than loose leaf, so its boat freight differs. */
  form?: string | null;
  /** 'flow': one line, the shelf price the emphasised part, the same numbers. */
  oneLine?: boolean;
}) {
  const { data: rates } = useRates();
  const shopFreight = useNewTeaFreight(form);
  const sym = CURRENCY_SYMBOLS[currency] || currency;
  const preview = curateShelfPreview({
    costAmount, grams, currency, rates, shopFreightPerKgUsd: shopFreight.perKgUsd,
  });

  const fmtGram = (v: number) => v < 1 ? v.toFixed(2) : v < 10 ? v.toFixed(1) : Math.round(v).toString();

  if (!preview) {
    return (
      <div className="curate-support px-1 text-tea-text-dim" data-testid="curate-shelf-preview">
        No exchange rate for {sym} yet, so the shelf price can't be worked out.
      </div>
    );
  }

  if (oneLine) {
    return (
      <p className="curate-flow-cost curate-support text-tea-text-sec" data-testid="curate-shelf-preview">
        <span className="tabular-nums">{sym}{fmtGram(preview.costPerGramSource)}/g · freight {sym}{fmtGram(preview.freightPerKgSource)}/kg</span>
        <span className="tabular-nums font-medium text-tea-text">≈ ${preview.retailPerGramUsd.toFixed(2)}/g on the shelf</span>
      </p>
    );
  }

  return (
    <div className="curate-support flex flex-wrap items-center gap-x-2 px-1 text-tea-text-dim lg:gap-y-2" data-testid="curate-shelf-preview">
      <span className="tabular-nums">{sym}{fmtGram(preview.costPerGramSource)}/g cost</span>
      <span className="text-tea-border">→</span>
      <span className="tabular-nums text-tea-text-sec font-medium">≈ ${preview.retailPerGramUsd.toFixed(2)}/g on the shelf</span>
      <span className="text-tea-border">·</span>
      <span className="tabular-nums">with {sym}{fmtGram(preview.freightPerKgSource)}/kg freight</span>
    </div>
  );
}
