import React, { useState, useMemo, useContext } from 'react';
import { ShopBar, ShopBarHeadContext, type ShopWareFilters } from './shop/ShopBar';
import type { Location } from 'react-router-dom';
import type { InventoryItem } from '../types';
import { BODY, LINK } from './shared/typeRoles';
import { TeaItem } from './TeaInventory';
import { TeaLedger } from './shop/TeaLedger';
import { useSellerInOrder, useSellerView } from '../lib/sellerCart';
import { TeawareCartControl, wareOptions } from './shop/TeawareCartControl';
import { TeawareGlyph, teawareVesselFor } from './shop/TeawareGlyph';
import { useShopPrice } from './shop/shopPrice';
import { useProductModalRoute } from '../hooks/useProductModalRoute';
import { useAppStore } from '../lib/store';
import { TEAWARE_KINDS, teawareGroupLabel, teawareKindId } from '../lib/teawareKinds';

export interface TeawareCatalogProps {
  onAddToCart?: (item: TeaItem, qty: number, total: number) => void;
  externalInventory?: TeaItem[];
  modalLocation?: Location;
  openPreview?: (item: InventoryItem) => void;
}

const SORTS = [
  { id: 'featured', label: 'Featured' },
  { id: 'price_asc', label: 'Price ↑' },
  { id: 'price_desc', label: 'Price ↓' },
] as const;

/**
 * What to print under a teaware name.
 *
 * `variant` is filled with the product name for most teaware, so printing it
 * raw repeated the title on every one of the rows. Prefer the category, which
 * says something the name does not, and fall back to the variant only when it
 * actually differs from the name.
 */
function teawareMeta(item: InventoryItem): string | null {
  const name = (item.name || '').trim().toLowerCase();
  const variant = (item.variant || '').trim();

  // What the piece is made of and how much it holds are the two things a
  // buyer weighs between two kettles, and neither is in the title.
  const facts = [
    item.material?.trim(),
    item.capacityMl ? `${item.capacityMl}\u00a0ml` : null,
  ].filter(Boolean);
  if (facts.length) return facts.join(' \u00b7 ');

  // The category is a weak third: rows are already grouped under it, so it
  // tends to restate the heading. Better than nothing, better than the name.
  // It is a stored id ('pot'), and the shop list no longer capitalises it.
  const category = item.subcategory?.trim();
  if (category) return category.charAt(0).toUpperCase() + category.slice(1);
  if (variant && variant.toLowerCase() !== name) return variant;
  return null;
}

const NONE: ReadonlyMap<string, number> = new Map();

/**
 * The shop's teaware shelf: the tea shelf's own bar and list (TeaLedger) with
 * a piece where a tea would be, so the two read as one shop (Adrian,
 * 2026-12-25: teaware "should be matching almost perfectly" the tea section).
 */
export const TeawareCatalog: React.FC<TeawareCatalogProps> = ({ onAddToCart, externalInventory = [], modalLocation, openPreview }) => {
  const [activeKind, setActiveKind] = useState('');
  const [searchText, setSearchText] = useState('');
  // Alcove modal driven by the URL (/shop/product/:id + background state).
  const { openProduct } = useProductModalRoute(externalInventory, modalLocation);
  const shopPrice = useShopPrice();
  // The sort and the List or Squares choice are the tea shelf's own, so they hold when a person changes shelf.
  const { favoriteTeas, toggleFavoriteTea, shopSort, setShopSort, shopTeaView, setShopTeaView, publicCart } = useAppStore();
  const saved = useMemo(() => new Set(favoriteTeas), [favoriteTeas]);
  const sort = SORTS.find(option => option.id === shopSort) ?? SORTS[0];

  const groups = useMemo(() => {
    const order: string[] = TEAWARE_KINDS.map(kind => kind.id);
    const place = (kind: string) => { const at = order.indexOf(kind); return at < 0 ? order.length : at; };
    const byKind = new Map<string, TeaItem[]>();
    for (const item of externalInventory) {
      const kind = teawareKindId(item.subcategory).toLowerCase(); // 'Gaiwan' and 'gaiwan' are one kind
      byKind.set(kind, [...(byKind.get(kind) ?? []), item]);
    }
    return [...byKind.entries()].sort(([a], [b]) => place(a) - place(b))
      .map(([kind, items]) => ({ kind, type: teawareGroupLabel(kind) || 'Other', short: TEAWARE_KINDS.find(known => known.id === kind)?.short ?? (kind ? undefined : ''), items }));
  }, [externalInventory]);
  const shown = useMemo(() => {
    const words = searchText.trim().toLowerCase();
    const price = (item: TeaItem) => parseFloat(item.price_50g || '0');
    return groups.filter(group => !activeKind || group.kind === activeKind).map(group => {
      const items = group.items.filter(item => !words || [item.name, item.chineseName, item.material].some(text => text?.toLowerCase().includes(words)));
      if (sort.id !== 'featured') items.sort((a, b) => sort.id === 'price_asc' ? price(a) - price(b) : price(b) - price(a));
      return { ...group, items };
    }).filter(group => group.items.length > 0);
  }, [groups, activeKind, searchText, sort.id]);
  const sellerInOrder = useSellerInOrder();
  const inOrder = useMemo(() => {
    const pieces = new Map<string, number>();
    for (const line of publicCart) if (line.category !== 'tea') pieces.set(line.id, (pieces.get(line.id) ?? 0) + (line.quantityGrams || 0));
    return pieces;
  }, [publicCart]);

  const barHead = useContext(ShopBarHeadContext);
  const sellerView = useSellerView(externalInventory);
  const shopList = Boolean(barHead || sellerView) && !openPreview;
  const barWare: ShopWareFilters = {
    category: {
      name: 'Type',
      current: activeKind,
      currentLabel: groups.find(group => group.kind === activeKind)?.type ?? 'All',
      changed: activeKind !== '',
      options: [{ id: '', label: 'All' }, ...groups.filter(group => group.kind).map(group => ({ id: group.kind, label: group.type }))],
      pick: setActiveKind,
    },
    sort: {
      name: 'Sort',
      current: sort.id,
      currentLabel: sort.label,
      changed: sort.id !== 'featured',
      options: [...SORTS],
      pick: id => setShopSort(id as typeof shopSort),
    },
    view: shopList ? {
      name: 'View',
      current: shopTeaView,
      currentLabel: shopTeaView === 'squares' ? 'Squares' : 'List',
      changed: false,
      options: [{ id: 'list', label: 'List' }, { id: 'squares', label: 'Squares' }],
      pick: id => setShopTeaView(id === 'squares' ? 'squares' : 'list'),
    } : undefined,
    search: { text: searchText, set: setSearchText },
  };

  return (
    <div className="w-full pb-32">
      <div className="max-w-full mx-auto md:px-4">
        <ShopBar head={barHead} ware={barWare} fixedPrices={externalInventory.some(item => item.seller)} />
        {shown.length === 0 ? (
          <div className="py-24 text-center">
            <p className={`${BODY} italic text-tea-text-sec mb-3`}>Nothing matched. Try different filters.</p>
            <button type="button" onClick={() => { setActiveKind(''); setSearchText(''); }} className={`${LINK} tap-target text-ui-12 text-tea-text-sec`}>
              Clear all filters
            </button>
          </div>
        ) : (
          <TeaLedger
            groups={shown}
            photoLook="leaf"
            activeType={activeKind || 'All'}
            specialFilter="None"
            tastingCounts={NONE}
            priceWeight={1}
            formatPrice={shopPrice.symbolTotal}
            favoriteIds={saved}
            onToggleFavorite={openPreview ? undefined : id => toggleFavoriteTea(id)}
            onOpenProduct={openPreview ?? openProduct}
            preview={Boolean(openPreview)}
            onAddToCart={onAddToCart}
            shopList={shopList}
            view={sellerView ?? (shopList ? { current: shopTeaView, set: setShopTeaView } : undefined)}
            inOrderFor={onAddToCart && !openPreview ? item => {
              if (item.seller) return sellerInOrder(item);
              const pieces = inOrder.get(item.id);
              return pieces ? `In your order · ${pieces} ${pieces === 1 ? 'piece' : 'pieces'}` : null;
            } : undefined}
            onEnd={shopList && barHead?.tabs.some(tab => tab.id === 'tea') ? {
              label: 'Teas to pour in them',
              go: () => { barHead.onTab('tea'); window.scrollTo({ top: 0 }); },
            } : undefined}
            ware={{
              label: teawareMeta,
              mark: item => { const vessel = teawareVesselFor(item); return vessel ? <TeawareGlyph vessel={vessel} className="h-[30px] w-[36px] text-tea-text-sec" /> : undefined; },
              price: item => wareOptions(item)[0]?.totalUsd ?? null,
              trailing: (item, addWord) => openPreview ? (
                <span className="num text-ui-12 font-medium tabular-nums text-tea-text">
                  {Number(item.price_50g) > 0 ? shopPrice.total(Number(item.price_50g)) : 'Price unset'}
                </span>
              ) : <TeawareCartControl item={item} formatPrice={shopPrice.symbolTotal} onAddToCart={onAddToCart} addWord={addWord} />,
            }}
          />
        )}
      </div>
    </div>
  );
};
