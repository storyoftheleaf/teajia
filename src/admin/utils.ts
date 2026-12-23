import { Currency, ExchangeRate, Product, StoredCurrency } from './types';
import type { InventoryItem } from '../types';
import { fetchWithTimeout } from '../lib/api';
import { roundPriceUp, SHOP_MARKUP_MULTIPLIER } from '../lib/markup';
import { isUnrecordedCurrency, isoCurrencyCode, rateToUsd } from '../lib/currency';

/*
 * There is no fallback rate table. An empty rate list means the shop could not
 * read its rates, and the honest response to that is to show the USD figure
 * rather than convert it through a number nobody refreshed. Both functions
 * below do exactly that.
 */

/**
 * `rate` is for a per-unit figure rather than a total.
 *
 * The IDR path below rounds up to the nearest thousand and prints "k", which
 * is right for a line total and destroys a per-gram figure: 9,215 rupiah a
 * gram becomes "10k". A rate is quoted to the nearest cent and no finer, and
 * a currency whose unit is small enough to put a rate in the thousands keeps
 * one decimal on the thousands rather than trailing digits nobody reads:
 *
 *     $0.57      under ten units, so cents
 *     NT$18      tens, where the cents are noise
 *     IDR 9.2k   thousands, abbreviated with one decimal
 */
export const formatCurrency = (amount: number | null, currency: StoredCurrency, rates: ExchangeRate[], opts?: { rate?: boolean }) => {
  // Never silently multiply by 1 for a currency we have no rate for. If the
  // live table is missing it, fall back to showing the USD amount so the number
  // stays honest instead of mis-labelled. A stored 'CNY' is the 'Yuan' row, so
  // the lookup canonicalises rather than matching the string exactly.
  if (amount === null || !Number.isFinite(amount)) return '—';
  const rate = rateToUsd(rates, currency);
  const value = rate ? amount * rate : amount;

  // The label is the ISO code for the shop key, and a currency with no rate is
  // shown in dollars because that is the number actually being printed.
  const currencyCode = rate === null ? 'USD' : isoCurrencyCode(currency);

  // No price after the decimal point, ever; always round UP. (per Adrian)
  const rounded = Math.ceil(value);

  // IDR reads large; round up to the nearest thousand and abbreviate with a K
  // (no decimals, no hundreds). e.g. 162,100 -> 162k.
  if (currencyCode === 'IDR' && !opts?.rate) {
    const thousands = Math.ceil(value / 1000);
    return `IDR ${thousands}k`;
  }

  if (opts?.rate) {
    const abs = Math.abs(value);
    // Cents only under ten units. Above that the minor unit is noise, and on
    // JPY it is a unit that does not exist.
    const digits = abs < 10 ? 2 : 0;
    const fractionDigits = abs >= 1000 ? 1 : digits;
    // Up, at whatever precision is being shown, because the shop never rounds
    // a price down. The decimal in "IDR 10.4k" is not a fraction of a rupiah,
    // it is 10,400 of them, so the figure keeps it; what gets rounded away is
    // everything finer, and that goes up. The epsilon is there so a figure
    // that is already exact at this precision does not climb a step on float
    // noise alone.
    const scaled = abs >= 1000 ? value / 1000 : value;
    const step = 10 ** fractionDigits;
    const raised = Math.ceil(scaled * step - 1e-9) / step;
    try {
      const formatted = new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: currencyCode,
        currencyDisplay: 'symbol',
        minimumFractionDigits: fractionDigits,
        maximumFractionDigits: fractionDigits,
      }).format(raised);
      // A rounded thousand reads better without its empty decimal.
      return abs >= 1000 ? `${formatted.replace(/\.0$/, '')}k` : formatted;
    } catch {
      const plain = `${currencyCode} ${raised.toFixed(fractionDigits)}`;
      return abs >= 1000 ? `${plain.replace(/\.0$/, '')}k` : plain;
    }
  }

  try {
    const formatted = new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: currencyCode,
      currencyDisplay: 'symbol',
      maximumFractionDigits: 0
    }).format(rounded);
    // Prefix with UNK~ to indicate unknown/missing source rate.
    return currency === 'UNK' ? `~${formatted}` : formatted;
  } catch (e) {
    return `${currencyCode} ${rounded}`;
  }
};

// --- CURRENCY SERVICES ---

/*
 * There is no browser-side currency feed any more, deliberately.
 *
 * There used to be one: a commercial rate API with a free one behind it,
 * fetched on every admin and shop boot, merged under whatever `/api/rates`
 * returned. Two vendors, two schedules, and a shop where the number the
 * customer read and the number the shelf was priced at came from different
 * places. The hostnames are deliberately not written here: a guard in
 * worker/tests/exchange-rate-feed.test.ts fails on any currency-feed host
 * appearing anywhere under src, and naming the old ones would defeat it.
 *
 * The worker refreshes `exchange_rates` in D1 daily from one feed, and every
 * price the worker computes (cost basis, freight, the x3) goes through that
 * table. The browser only ever converts an already-computed USD figure for
 * display. So the browser reading a fresher or different rate than the worker
 * does not make the shop more current, it makes the displayed price disagree
 * with the price the order is actually reconciled at.
 *
 * One table, one refresh, one number: `useRates` in admin/hooks/useAdminData.ts
 * reads `/api/rates` and nothing else, and returns an empty list when it cannot.
 * There is no seeded table behind it, because the seed was wrong (IDR 16210
 * against a market of 17.5k) and a wrong price shown confidently is worse than
 * no price. Empty means every surface shows the shop's own USD instead.
 */


export const calculatePricing = (
  costAmount: number | null,
  shippingRatePerKg: number,
  quantity: number, // grams for tea, units for teaware
  currency: StoredCurrency,
  rates: ExchangeRate[],
  isTeaware = false
) => {
  /* No rate, no price, and this should now be unreachable.
     
     A missing rate used to become 1, which does not fail: it reads a yuan cost
     as dollars and hands back a figure seven times too big, which the x3 then
     triples. Returning zeros makes the surface print a dash, which is what "we
     do not know" should look like, and a dash is the one honest thing to show
     when the alternative is a wrong number.
     
     It should not happen any more, because the rate list no longer empties: a
     failed read falls back to the last rates this browser actually saw
     (admin/lastKnownRates.ts), so a bad minute leaves prices standing at
     yesterday's rate rather than blanking them. This stays as the floor under
     that, for a currency genuinely absent from the shop's table.

     "Absent" means absent, not spelled differently. A tea recorded as 'CNY' is
     a yuan tea and the table's 'Yuan' row is its rate; matching the string
     exactly made 22 real teas price at nothing at all.

     Absent is also not the same as never recorded. A cost with no currency on
     it at all converts at 1, this shop's older convention meaning dollars, and
     the worker's own pricing has always read it that way. This preview declined
     instead, so the panel showed a dash for a tea the shelf was pricing and
     selling, which is the admin disagreeing with the shop about the same tea. */
  const rateToUSD = isUnrecordedCurrency(currency) ? 1 : rateToUsd(rates, currency);
  if (costAmount == null || !rateToUSD || rateToUSD <= 0) {
    return { totalShipping: 0, costPerGramSource: 0, trueCostUSD: 0, suggestedRetailUSD: 0, rateUsed: 0, leafPerUnitUSD: 0, freightPerUnitUSD: 0 };
  }

  // 2. Calculate Total Cost in Source Currency
  // For tea: shipping is per KG, convert grams to KG. For teaware: no per-kg shipping.
  const totalShipping = isTeaware ? 0 : (shippingRatePerKg * (quantity > 0 ? quantity / 1000 : 0));
  const totalBatchCostSource = costAmount + totalShipping;

  // 3. Cost Per Unit (Source Currency): per gram for tea, per unit for teaware
  const costPerUnitSource = quantity > 0 ? totalBatchCostSource / quantity : 0;

  // 4. Convert to USD
  const trueCostUSD = (rateToUSD && rateToUSD > 0) ? costPerUnitSource / rateToUSD : 0;

  // 5. Suggested Retail: the leaf times the markup, plus freight at cost.
  // Freight is passed on, not marked up (Adrian, 2026-11-27); the worker's
  // productPricing.ts prices the shelf the same way.
  const goodsPerUnitUSD = quantity > 0 ? (costAmount / quantity) / rateToUSD : 0;
  const freightPerUnitUSD = trueCostUSD - goodsPerUnitUSD;
  // Rounded up to the cent like the shelf (productPricing.ts), never down (Adrian, 2026-11-29).
  const suggestedRetailUSD = roundPriceUp(goodsPerUnitUSD * SHOP_MARKUP_MULTIPLIER + freightPerUnitUSD);

  return {
    totalShipping,
    costPerGramSource: costPerUnitSource,
    trueCostUSD,
    suggestedRetailUSD,
    rateUsed: rateToUSD,
    /** The leaf alone a gram in USD, the part the markup multiplies. */
    leafPerUnitUSD: goodsPerUnitUSD,
    /** Freight a gram in USD, passed on at cost. */
    freightPerUnitUSD,
  };
};

/** Convert an admin Product to the public InventoryItem shape for AlcoveCard */
export const productToInventoryItem = (product: Product): InventoryItem => {
  const isTeaware = product.type === 'Teaware';
  const retail = product.fixedRetailPriceUSD ?? product.pricePerGramUSD;
  const price = retail === null ? undefined : String(retail);
  return {
    id: product.id,
    slug: product.slug,
    category: isTeaware ? 'ware' : 'tea',
    type: product.type,
    form: product.form,
    pieceWeightG: product.pieceWeightG,
    soldInWholeUnits: product.soldInWholeUnits,
    name: product.givenName,
    variant: product.productName,
    year: product.year ? String(product.year) : '',
    origin: product.originRegion || product.originCountry || '',
    stock_g: isTeaware ? (product.quantityUnits || 0) : product.stockGrams,
    cost_price: product.costAmount == null ? '' : String(product.costAmount),
    cost_currency: undefined,
    // For tea: price_per_gram is per-gram. For teaware: price_50g is per-unit price.
    // Use fixed retail price (locked override) if set, otherwise formula-based retail
    price_per_gram: isTeaware ? undefined : price,
    price_50g: isTeaware ? price : undefined,
    pricePerUnit: isTeaware ? price : undefined, // Semantic alias for teaware per-unit price
    description: product.description,
    tags: product.tastingNotes || [],
    image: product.imageUrl,
    chineseName: product.chineseName,
    lore: product.lore,
    showWisdom: product.showWisdom,
    terroir: product.terroir,
    processingNotes: product.processingNotes,
    mood: product.mood,
    experience: product.experience,
    additionalImages: product.additionalImages,
    material: product.material,
    teawareDetails: product.teawareDetails,
    capacityMl: product.capacityMl,
    isFeatured: product.isFeatured,
    quantityUnits: product.quantityUnits,
    magazineUrl: undefined,
    tasting: product.tasting,
  };
};

/** A tea of the shop's own that the public shop does not show yet. */
export const isUnpublished = (product: Product): boolean =>
  product.status !== 'Archived' && (product.status === 'Draft' || !product.isPublic || !product.shownInShop);

/**
 * An unpublished tea as its owner's preview draws it: named even before it has
 * a given name, without its cost, with the photos still waiting in Stock.
 */
export const unpublishedTeaItem = (product: Product, stagedPhotos: readonly string[] = []): InventoryItem => ({
  ...productToInventoryItem(product),
  name: product.givenName || product.productName,
  cost_price: '',
  cost_currency: undefined,
  ...(stagedPhotos.length ? { image: stagedPhotos[0], additionalImages: stagedPhotos.slice(1) } : {}),
});
