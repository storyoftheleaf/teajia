/**
 * What a saved order request shows: the shop's own lines at the shop's prices.
 *
 * The basket is kept in the browser, so the lines it sends carry the price of
 * the day each tea was added and a name the caller wrote. The order is priced
 * by the worker (pricedRequestLines), and until 2026-12-16 only the invoice
 * got those prices: the saved request, the Draft order page that reads it and
 * the two emails repeated the browser's figures beside the worker's total.
 * These lines are the request as the shop priced it.
 */

export interface PricedRequestLine {
  product_id: string | null;
  /** The catalogue's own name for the tea; null for a line the shop does not list. */
  name?: string | null;
  quantity: number;
  price_at_sale: number;
}

const cents = (usd: number) => Math.round(usd * 100) / 100;

/**
 * The basket's lines with the worker's name and price written over the
 * browser's. `lines` is pricedRequestLines' answer for these same items, in
 * the same order. A custom line keeps the name it was asked for by, at no
 * price, as its invoice line does.
 */
export function serverPricedItems(
  items: Array<Record<string, unknown>>,
  lines: PricedRequestLine[],
): Array<Record<string, unknown>> {
  return items.map((item, index) => {
    const line = lines[index];
    if (!line) return item;
    return {
      ...item,
      ...(line.product_id && line.name ? { name: line.name } : {}),
      pricePerGram: line.price_at_sale,
      totalPrice: cents(line.quantity * line.price_at_sale),
    };
  });
}

/**
 * The lines a mail to the buyer's address may carry: only teas the shop lists,
 * under the shop's names, at the shop's prices. The address is whatever the
 * caller typed, so nothing the caller wrote (a custom line, a name of their
 * own) is repeated to it.
 */
export function catalogueItemsOnly(
  items: Array<Record<string, unknown>>,
  lines: PricedRequestLine[],
): Array<Record<string, unknown>> {
  return serverPricedItems(items, lines).filter((_, index) => Boolean(lines[index]?.product_id && lines[index]?.name));
}

export function itemsTotalUsd(items: Array<Record<string, unknown>>): number {
  return cents(items.reduce<number>((sum, item) => sum + (typeof item.totalPrice === 'number' ? item.totalPrice : 0), 0));
}
