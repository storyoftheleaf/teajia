// Teas sold by other people through Teajia (worker/src/sellers/). They stand
// in the seller's own store and never in the main shop. They open, taste and
// keep like any tea here. What differs is what a buyer may take (the sizes the
// seller's own shop has, at its prices) and where the order goes: to that
// shop's checkout, one seller at a time.

import type { InventoryItem, SellerCartLine, SellerPack, TeaSeller } from '../types';
import { isoCurrencyCode } from './currency';

/** The money the seller is paid in, exactly: "$30", "A$42.50". What their checkout will say. */
export function sellerMoney(amount: number, currency: string): string {
  const cents = Number.isInteger(amount) ? { minimumFractionDigits: 0 } : {};
  return new Intl.NumberFormat('en', { style: 'currency', currency: isoCurrencyCode(currency), ...cents }).format(amount);
}
export const packMoney = (pack: Pick<SellerPack, 'amount' | 'currency'>) => sellerMoney(pack.amount, pack.currency);

/** An empty list is a shop that did not say, and its checkout decides. */
export const sellerShipsTo = (seller: Pick<TeaSeller, 'shipsTo'>, country: string | null) =>
  !country || !seller.shipsTo.length || seller.shipsTo.includes(country);

/** The size on sale nearest the weight the shop is pricing at. A piece of teaware has no weight, so its first. */
export const packNear = (item: Pick<InventoryItem, 'packs'>, grams: number): SellerPack | undefined =>
  item.packs?.filter(pack => pack.available).reduce<SellerPack | undefined>((best, pack) =>
    best && !(pack.grams && best.grams && Math.abs(pack.grams - grams) < Math.abs(best.grams - grams)) ? best : pack, undefined);

/** The tea narrowed to the one size chosen, which is how a size travels to the order. */
export const inOneSize = (item: InventoryItem, pack: SellerPack): InventoryItem => ({ ...item, packs: [pack] });

export function sellerLine(item: InventoryItem, seller: TeaSeller, pack: SellerPack): SellerCartLine {
  return {
    packId: pack.id, quantity: 1, label: pack.label, amount: pack.amount, currency: pack.currency,
    productId: item.id, slug: item.slug, name: item.name, image: item.image || undefined, category: item.category, seller,
  };
}

export interface SellerOrderLines { seller: TeaSeller; lines: SellerCartLine[] }

/** One order per seller, in the order they were started. */
export function sellerOrders(cart: readonly SellerCartLine[]): SellerOrderLines[] {
  const orders = new Map<string, SellerOrderLines>();
  for (const line of cart) {
    const order = orders.get(line.seller.slug);
    // The newest line knows best where the seller ships.
    if (order) { order.lines.push(line); order.seller = line.seller; } else orders.set(line.seller.slug, { seller: line.seller, lines: [line] });
  }
  return [...orders.values()];
}
