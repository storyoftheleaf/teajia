/**
 * The shop's markup, on the app side.
 *
 * The worker owns this number in `worker/src/markup.ts`; the two builds share
 * no module, so it is written twice and `worker/tests/markup.test.ts` fails if
 * the copies disagree. Same arrangement as the freight fallback, for the same
 * reason: the admin previews a price the worker will compute, and a preview
 * that disagrees with the shelf is worse than no preview.
 */

/** The leaf's cost times this, then freight added at cost (Adrian, 2026-11-27). */
export const SHOP_MARKUP_MULTIPLIER = 3;

/**
 * A worked-out price to the cent, always rounded UP (Adrian, 2026-11-29:
 * "Always round the grams up, not down."). The shop used to round to the
 * nearest cent, so a tea that worked out at $0.1925/g sold at $0.19 and the
 * shop gave away the rest on every gram. One home for both builds: the worker
 * prices the shelf with it (worker/src/productPricing.ts) and the admin's
 * preview of that price does too (src/admin/utils.ts).
 *
 * The tiny allowance keeps a price that is already whole cents (0.28 held as
 * 0.28000000000000003 after the arithmetic) from being pushed up a cent.
 */
export function roundPriceUp(usd: number): number {
  // + 0 turns the -0 that ceil gives for a zero or a hair under it into 0.
  return Math.ceil(usd * 100 - 1e-6) / 100 + 0;
}
