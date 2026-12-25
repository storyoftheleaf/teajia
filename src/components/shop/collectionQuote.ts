import type { InventoryItem } from '../../types';
import type { ShopPrice } from './shopPrice';
import { teaPurchaseQuote } from '../../lib/shopPurchase';
import { teawareUnitPrice } from '../../lib/teawareOrder';
import { formatPersonalTeaMoney } from '../../lib/personalTeaMoney';

// Use the opening amount on the tea's card, including the last of a lot or a sealed pack.
export function collectionQuote(item: InventoryItem, price: ShopPrice): string {
  if (item.ordersPaused) return 'Ordering paused';
  if (item.stock_g <= 0) return 'Sold out';
  if (item.category === 'ware') {
    const unit = teawareUnitPrice(item);
    return unit == null ? 'Unavailable' : `${price.total(unit)} each`;
  }
  const quote = teaPurchaseQuote(item);
  if (!quote) return 'Unavailable';
  const total = item.exactPackPriceUsd == null ? price.total(quote.totalUsd) : formatPersonalTeaMoney(quote.totalUsd, 'USD');
  return `${quote.grams}g ${total}`;
}
