import { useMemo, useState } from 'react';
import { theCountry, useShipCountry } from '../../lib/countries';
import { packNear, sellerShipsTo } from '../../lib/sellerShop';
import { sizesHeld } from '../../lib/sellerCart';
import { useAppStore } from '../../lib/store';
import type { InventoryItem, SellerPack } from '../../types';
import type { AlcoveCommerceFooterProps } from './alcove/AlcoveCommerceFooter';
import { packCell } from './alcove/TeaAmountList';
import { useShopPrice } from './shopPrice';

/** The size chosen of a seller's tea, and the order bar's words for it. Both undefined for the shop's own. */
export function useSellerSizes(item: InventoryItem): { chosen?: SellerPack; sizes?: AlcoveCommerceFooterProps['sellerSizes'] } {
  const [picked, pick] = useState<string | null>(null);
  const [country] = useShipCountry();
  const cart = useAppStore(state => state.sellerCart);
  const price = useShopPrice();
  return useMemo(() => {
    const { seller, packs } = item;
    if (!seller || !packs) return {};
    const onSale = packs.filter(pack => pack.available);
    const chosen = onSale.find(pack => pack.id === picked) ?? packNear(item, 50);
    if (!chosen) return { sizes: { cells: [], label: '', total: '' } };
    return {
      chosen,
      sizes: {
        cells: onSale.map(pack => packCell(pack, price, pack === chosen, () => pick(pack.id))),
        label: chosen.label,
        total: price.total(chosen.usd, chosen),
        inOrder: sizesHeld(cart, item) || undefined,
        refused: !country || sellerShipsTo(seller, country) ? undefined : `Not shipped to ${theCountry(country)}`,
      },
    };
  }, [item, picked, country, cart, price]);
}
