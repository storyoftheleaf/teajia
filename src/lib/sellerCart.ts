import { useState } from 'react';
import type { InventoryItem } from '../types';
import { sellerLine } from './sellerShop';
import { itemsInCart, useAppStore } from './store';

/** Put a seller's tea in that seller's own order, in its first size on sale. Null for the shop's own tea. */
export function addToSellerOrder(item: InventoryItem): { itemName: string; detail: string; cartCount: number } | null {
  const pack = item.packs?.find(size => size.available);
  if (!item.seller || !pack) return null;
  useAppStore.getState().addSellerLine(sellerLine(item, item.seller, pack));
  return { itemName: item.name, detail: pack.label, cartCount: itemsInCart(useAppStore.getState()) };
}

/** "In your order · 50g and 2 × Whole cake", for a row of a seller's tea. */
export function useSellerInOrder(): (item: InventoryItem) => string | null {
  const cart = useAppStore(state => state.sellerCart);
  return item => {
    const sizes = cart.filter(line => line.productId === item.id).map(line => `${line.quantity > 1 ? `${line.quantity} × ` : ''}${line.label}`);
    return sizes.length ? `In your order · ${sizes.join(' and ')}` : null;
  };
}

/** How a seller's own store is laid out: on their photographs until the visitor picks the list. Undefined in the shop. */
export function useSellerView(items: readonly InventoryItem[]): { current: 'list' | 'squares'; set: (view: 'list' | 'squares') => void } | undefined {
  const [current, set] = useState<'list' | 'squares'>('squares');
  return items.length > 0 && items.every(item => item.seller) ? { current, set } : undefined;
}
