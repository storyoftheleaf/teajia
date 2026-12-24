
import { PageBack } from '../shared/PageBack';
import React, { useState, useMemo } from 'react';
import { Icons } from '../Icons';
import { AnimatePresence } from 'framer-motion';
import { useAppStore } from '../../lib/store';
import { useInventory } from '../../context/InventoryContext';
import type { InventoryItem } from '../../types';
import { useShopPrice } from '../shop/shopPrice';
import { collectionQuote } from '../shop/collectionQuote';
import { Button } from '../shared/Button';
import { ShimmerBar } from '../shared/ShimmerBar';
import { TastingSession, type TastingItem } from '../tasting/TastingSession';
import { ListShell } from './primitives';
import { SendAsCollection } from '../shop/SendAsCollection';
import { collectionCard } from '../shop/ShareCollection';
import { ManualCopyLink } from '../shared/ManualCopyLink';
import { siteUrl, useCardShare } from '../shared/CardShare';
import { mediaUrl } from '../../lib/mediaUrl';
import { WhatThereIs, tableDoors } from '../teaTable/WhatThereIs';

interface MyCollectionProps {
  onBack: () => void;
  onViewItem?: (item: InventoryItem) => void;
}

export const MyCollection: React.FC<MyCollectionProps> = ({ onBack, onViewItem }) => {
  const { favoriteTeas, toggleFavoriteTea, authUser } = useAppStore();
  const { inventory, isLoading, isError, refetch } = useInventory();
  const [tastingItem, setTastingItem] = useState<InventoryItem | null>(null);
  // The saved list is the shop, remembered. Same prices, same currency.
  const shopPrice = useShopPrice();

  const favoriteItems = useMemo(() => {
    return favoriteTeas
      .map(id => inventory.find(item => item.id === id))
      .filter((item): item is InventoryItem => !!item);
  }, [favoriteTeas, inventory]);

  const shareTarget = useMemo(() => ({
    card: collectionCard('Kept teas', mediaUrl(favoriteItems.find(item => item.image)?.image) || undefined,
      `${favoriteItems.length} ${favoriteItems.length === 1 ? 'tea' : 'teas'}`),
    url: siteUrl(`/collection?c=${btoa(favoriteTeas.join(','))}`),
  }), [favoriteItems, favoriteTeas]);
  const { share, copy, copiedUrl, manualUrl, sheet } = useCardShare();
  const copied = copiedUrl === shareTarget.url;
  const handleShare = () => { void share(shareTarget); };
  const handleCopyLink = () => { void copy(shareTarget.url); };

  // The catalogue can be pending or unavailable while the saved IDs are still here.
  if (favoriteItems.length === 0) {
    return (
      <div className="animate-[fadeIn_0.3s_ease-out]">
        <PageBack onBack={onBack} className="mb-4" />
        <h1 className="h1 mb-4">Kept teas</h1>
        {favoriteTeas.length === 0 ? (
          <>
            <p className="text-ui-14 text-tea-text-sec leading-relaxed">
              Tap Keep on any tea in the shop and it waits here.
            </p>
            <WhatThereIs rooms={1} doors={tableDoors()} />
          </>
        ) : isLoading ? (
          <div role="status" aria-label="Loading kept teas">
            <ShimmerBar className="h-16 w-full" />
          </div>
        ) : isError ? (
          <div className="flex flex-wrap items-center gap-3">
            <p role="alert" className="text-ui-14 text-tea-text-sec">Could not load your kept teas.</p>
            <Button type="button" variant="secondary" size="sm" onClick={() => refetch()}>Try again</Button>
          </div>
        ) : (
          <p className="text-ui-14 text-tea-text-sec">Your kept items are unavailable in this shop.</p>
        )}
      </div>
    );
  }

  return (
    <div className="animate-[fadeIn_0.3s_ease-out]">
      <PageBack onBack={onBack} className="mb-4" />

      {/* Header, narrow form chrome, title left, share right */}
      <div className="flex items-end justify-between mb-5 gap-3">
        <div className="min-w-0">
          <h1 className="h1">Kept teas</h1>
          <p className="text-ui-12 text-tea-text-dim mt-0.5">
            {favoriteItems.length} {favoriteItems.length === 1 ? 'tea' : 'teas'} kept
          </p>
        </div>
        {!authUser && <button
          onClick={handleShare}
          className="btn-secondary shrink-0"
        >
          {copied ? (
            <>
              <Icons.Check className="w-3.5 h-3.5 text-tea-green" />
              <span className="text-tea-green">Copied</span>
            </>
          ) : (
            <>
              <Icons.Share className="w-3.5 h-3.5" />
              <span>Share</span>
            </>
          )}
        </button>}
      </div>

      {authUser ? <SendAsCollection productIds={favoriteItems.map(item => item.id)} /> : (
      <button
        onClick={handleCopyLink}
        className="w-full flex items-center gap-3 px-3 py-3 mb-4 bg-tea-surface border border-tea-border hover:bg-tea-accent-sub transition-colors group"
      >
        <Icons.Link className="w-3.5 h-3.5 text-tea-text-sec group-hover:text-tea-text transition-colors" />
        <span className="text-ui-12 text-tea-text-sec truncate flex-1 text-left">
          {copied ? 'Link copied to clipboard' : 'Copy shareable link'}
        </span>
        <Icons.Copy className="w-3.5 h-3.5 text-tea-text-sec" />
      </button>
      )}

      {!authUser && manualUrl === shareTarget.url && <ManualCopyLink url={manualUrl} className="mb-4" />}
      {sheet}

      {/* Tasting Session Modal */}
      <AnimatePresence>
        {tastingItem && (
          <TastingSession
            item={tastingItem}
            onClose={() => setTastingItem(null)}
            onOrderTea={(item: TastingItem) => { setTastingItem(null); onViewItem?.(item as InventoryItem); }}
          />
        )}
      </AnimatePresence>

      <ListShell>
        {favoriteItems.map((item) => {
          const meta = [item.type, item.origin].filter(Boolean).join(' · ');
          return (
            <li key={item.id} className="flex items-center pl-2 pr-1 py-2 sm:px-4 sm:gap-3 transition-colors hover:bg-tea-accent-sub">
              <button
                type="button"
                onClick={() => onViewItem?.(item)}
                className="tap-target flex-1 min-w-0 justify-start gap-1.5 sm:gap-3 text-left"
                title={item.name}
              >
                {item.image && <img src={item.image} alt="" className="w-10 h-10 shrink-0 object-cover" loading="lazy" />}
                <span className="flex flex-1 min-w-0 flex-col sm:flex-row sm:items-center sm:justify-between sm:gap-3">
                  <span className="min-w-0">
                    <span className="line-clamp-2 break-words font-display text-ui-15 leading-tight text-tea-text">{item.name}</span>
                    {meta && <span className="block truncate text-ui-12 text-tea-text-dim">{meta}</span>}
                  </span>
                  <span className="sm:shrink-0 break-words text-ui-12 font-mono tabular-nums text-tea-text-sec">
                    {collectionQuote(item, shopPrice)}
                  </span>
                </span>
              </button>
              <div className="flex shrink-0 items-center">
                <button
                  type="button"
                  className="btn-icon"
                  onClick={() => setTastingItem(item)}
                  title="Add to your note"
                  aria-label={`Add to your note for ${item.name}`}
                >
                  <Icons.Sparkles />
                </button>
                <button
                  type="button"
                  className="btn-icon group"
                  onClick={() => toggleFavoriteTea(item.id)}
                  title="Remove from collection"
                  aria-label={`Remove ${item.name} from collection`}
                >
                  <Icons.Heart filled className="text-tea-gold group-hover:text-tea-error" />
                </button>
              </div>
            </li>
          );
        })}
      </ListShell>
    </div>
  );
};
