import React, { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { TeawareGlyph, teawareVesselFor } from './shop/TeawareGlyph';
import { smallShopPhoto } from '../lib/smallShopPhoto';
import { useInventory } from '../context/InventoryContext';
import { AlcoveModal } from './shop/AlcoveModal';
import type { InventoryItem } from '../types';
import { useShopPrice } from './shop/shopPrice';
import { collectionQuote } from './shop/collectionQuote';

function CollectionPhoto({ item }: { item: InventoryItem }) {
  const [failed, setFailed] = useState<string>();
  const photo = item.image && smallShopPhoto(item.image);
  const vessel = item.category === 'ware' ? teawareVesselFor(item) : null;
  return (
    <div className="tea-square-photo w-full" aria-hidden="true">
      <div className="tea-square-open px-2">
        {photo && failed !== photo
          ? <img src={photo} alt="" className="absolute inset-0" loading="lazy" decoding="async" onError={() => setFailed(photo)} />
          : vessel ? <TeawareGlyph vessel={vessel} className="h-12 w-14 text-tea-text-sec" />
          : <span className="tea-square-word break-words text-center">{item.chineseName || item.type}</span>}
      </div>
    </div>
  );
}

export const SharedCollection: React.FC<{
  onAddToCart: (item: InventoryItem, quantity: number, total: number) => void;
}> = ({ onAddToCart }) => {
  const [searchParams] = useSearchParams();
  const { inventory, isLoading, isError, refetch } = useInventory();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  // A shared collection is a shop page someone else built. It quoted dollars
  // while the shop it links into quoted the reader's own currency.
  const shopPrice = useShopPrice();

  const collectionIds = useMemo(() => {
    const encoded = searchParams.get('c');
    if (!encoded) return [];
    try {
      return [...new Set(atob(encoded.replace(/ /g, '+')).split(',').filter(Boolean))];
    } catch {
      return [];
    }
  }, [searchParams]);

  const collectionItems = useMemo(() => {
    return collectionIds
      .map(id => inventory.find(item => item.id === id))
      .filter((item): item is InventoryItem => !!item);
  }, [collectionIds, inventory]);

  // ── Empty / invalid state ───────────────────────────────────────────────────
  if (collectionIds.length === 0 || (!isLoading && !isError && collectionItems.length === 0)) {
    return (
      <div className="max-w-3xl mx-auto px-4 md:px-6 pt-6 pb-3 pb-nav-gap">
        <div className="flex flex-col items-center text-center max-w-sm mx-auto py-20 px-6">
          <h1 className="font-display text-ui-17 text-tea-text mt-4">Collection not found</h1>
          <p className="text-ui-12 text-tea-text-sec mt-1 leading-relaxed">
            This collection link appears to be invalid or expired.
          </p>
          <a
            href="/shop"
            className="btn-primary mt-6"
          >
            Browse shop
          </a>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto px-4 md:px-6 pt-6 pb-nav-gap">
      <AlcoveModal
        item={collectionItems.find(item => item.id === selectedId) ?? null}
        items={collectionItems}
        onClose={() => setSelectedId(null)}
        onItemChange={item => setSelectedId(item.id)}
        onAddToCart={(item, quantity, total) => {
          onAddToCart(item, quantity, total);
          setSelectedId(null);
        }}
      />

      <div className="py-6 text-center">
        <h1 className="h1">Shared collection</h1>
        {collectionItems.length > 0 && <p className="subtitle mt-2">
          {collectionItems.length} {collectionItems.length === 1 ? 'selection' : 'selections'} chosen for you
        </p>}
      </div>

      {!collectionItems.length && (isError ? (
        <div className="flex flex-col items-center gap-2">
          <p role="alert" className="text-ui-14 text-tea-text-sec">The collection couldn’t load.</p>
          <button type="button" className="btn-quiet" onClick={() => refetch()}>Try again</button>
        </div>
      ) : <p role="status" className="text-center text-ui-14 text-tea-text-sec">Loading collection…</p>)}

      {/* Tea card grid, §20 */}
      <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
        {collectionItems.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setSelectedId(item.id)}
            className="group flex min-w-0 flex-col text-left bg-tea-surface border border-tea-border overflow-hidden transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tea-gold/50"
          >
            <CollectionPhoto item={item} />
            <div className="flex w-full flex-1 flex-col px-3 py-3">
              <h4 className="font-display text-ui-15 text-tea-text group-hover:text-tea-readgold transition-colors line-clamp-2">
                {item.name}
              </h4>
              <p className="mt-auto truncate pt-1 text-ui-11 text-tea-text-sec">
                {[item.origin, item.year, (item.image || item.chineseName || item.category === 'ware') && item.type].filter(Boolean).join(' · ')}
              </p>
              <p className="font-mono text-ui-13 text-tea-text-sec mt-1.5 tabular-nums">
                {collectionQuote(item, shopPrice)}
              </p>
            </div>
          </button>
        ))}
      </div>

      {/* Footer CTA */}
      <div className="text-center pt-10 pb-2">
        <a
          href="/shop"
          className="btn-primary"
        >
          Browse full shop
        </a>
      </div>
    </div>
  );
};
