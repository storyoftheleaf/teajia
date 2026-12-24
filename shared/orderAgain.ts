/**
 * The words a buyer sends the shop to order again. Written for them and sent
 * by them, on WhatsApp or by email: an order stays a conversation the buyer
 * starts. The buy_again tool and the site write the same message.
 */
export interface AgainItem {
  name: string;
  quantity: number;
  /** Grams when 'g'; anything else is counted in pieces. */
  unit: string;
}

export function againAmount(item: Pick<AgainItem, 'quantity' | 'unit'>): string {
  if (item.unit === 'g') return `${item.quantity} g`;
  return `${item.quantity} ${item.quantity === 1 ? 'piece' : 'pieces'}`;
}

/** The whole order once more. */
export function sameOrderMessage(shop: string | null | undefined, order: string, items: readonly AgainItem[]): string {
  return [`Hi ${shop || 'Teajia'}, I'd like the same as my order ${order}:`,
    ...items.map(item => `- ${item.name}, ${againAmount(item)}`)].join('\n');
}

/** More of one tea, with the price the page showed, or a question when the shop has none left. */
export function moreOfTeaMessage(
  shop: string | null | undefined, order: string, item: AgainItem, options: { price?: string | null; soldOut?: boolean } = {},
): string {
  const hello = `Hi ${shop || 'Teajia'},`;
  if (options.soldOut) return `${hello} I bought ${item.name} on order ${order}. Do you have more of it?`;
  return `${hello} I'd like ${againAmount(item)} more of ${item.name}${options.price ? `, ${options.price}` : ''}. I had it on order ${order}.`;
}

/** What names one tea on one invoice: its product, or its written name when no product stands behind the line. */
export function orderTeaKey(line: { product_id: string | null; name: string }): string {
  return line.product_id ?? line.name;
}
