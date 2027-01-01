import { useMemo } from 'react';
import type { InventoryItem, SellerPack } from '../../types';
import { sellerOptions, TeaWeighControl, type WeighOption } from './TeaWeighControl';

interface TeawareCartControlProps {
  item: InventoryItem;
  formatPrice: (usd: number, pack?: SellerPack) => string;
  onAddToCart?: (item: InventoryItem, units: number, totalUsd: number) => void;
  /** "Add more", once the piece is in the order. */
  addWord?: string;
}

/** What a buyer can take of a piece: one, two, up to all there are. None when it cannot be bought. */
export function wareOptions(item: InventoryItem): WeighOption[] {
  if (item.packs) return sellerOptions(item);
  // Teaware stock is held in stock_g as whole pieces (legacy field name),
  // and price_50g is the price of one piece, the same reading as its page.
  const unit = parseFloat(item.price_50g || '0');
  const stock = Math.max(0, Math.floor(item.stock_g || 0));
  if (!(unit > 0)) return [];
  return Array.from({ length: item.isOneOfAKind ? Math.min(1, stock) : stock }, (_, index) => ({
    grams: index + 1,
    totalUsd: Math.ceil(unit * (index + 1)),
    label: index === 0 ? '1 piece' : `${index + 1} pieces`,
  }));
}

/** Teaware's price rail: the tea row's own control, stepping through pieces where a tea steps through grams. */
export function TeawareCartControl({ item, formatPrice, onAddToCart, addWord }: TeawareCartControlProps) {
  const options = useMemo(() => wareOptions(item), [item]);
  if (options.length === 0) {
    return <span className="tea-ledger-closed text-ui-11 uppercase tracking-[0.1em] text-tea-text-dim">Sold out</span>;
  }
  return <TeaWeighControl item={item} preferredGrams={1} options={options} formatPrice={formatPrice} onAddToCart={onAddToCart}
    addWord={addWord} lastOfStock spoken={{ less: 'One fewer', more: 'One more' }} />;
}
