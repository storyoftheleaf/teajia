import { useMemo, useState } from 'react';
import { theCountry, useShipCountry } from '../../lib/countries';
import { packMoney, sellerShipsTo } from '../../lib/sellerShop';
import { useAppStore } from '../../lib/store';
import type { InventoryItem, SellerPack } from '../../types';
import type { AlcoveCommerceFooterProps } from './alcove/AlcoveCommerceFooter';

/** The size chosen of a seller's tea, and the order bar's words for it. Both undefined for the shop's own. */
export function useSellerSizes(item: InventoryItem): { chosen?: SellerPack; sizes?: AlcoveCommerceFooterProps['sellerSizes'] } {
  const [picked, pick] = useState<string | null>(null);
  const [country] = useShipCountry();
  const cart = useAppStore(state => state.sellerCart);
  return useMemo(() => {
    const { seller, packs } = item;
    if (!seller || !packs) return {};
    const onSale = packs.filter(pack => pack.available);
    const chosen = onSale.find(pack => pack.id === picked) ?? onSale[0];
    if (!chosen) return { sizes: { cells: [], label: '', total: '' } };
    return {
      chosen,
      sizes: {
        cells: onSale.map(pack => ({
          key: pack.id,
          label: pack.label,
          sub: packMoney(pack),
          subFull: packMoney(pack),
          active: pack === chosen,
          onSelect: () => pick(pack.id),
          caption: pack.grams && !pack.label.includes(String(pack.grams)) ? `${pack.grams} g` : undefined,
        })),
        label: chosen.label,
        total: packMoney(chosen),
        inOrder: cart.filter(line => line.productId === item.id).map(line => `${line.quantity} × ${line.label}`).join(' and ') || undefined,
        refused: !country || sellerShipsTo(seller, country) ? undefined : `Not shipped to ${theCountry(country)}`,
      },
    };
  }, [item, picked, country, cart]);
}
