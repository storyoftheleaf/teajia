import { useWisdomData } from '../../wisdom/reference/wisdomData';
import { useMemo, useRef, useState } from 'react';
import { AlcoveShell } from './alcove/AlcoveShell';
import { AlcoveAboutSection } from './alcove/AlcoveAboutSection';
import { AlcoveIdentityHeader } from './alcove/AlcoveIdentityHeader';
import { AlcoveGallery } from './alcove/AlcoveGallery';
import { ImageOverlayModal } from './alcove/AlcoveModals';
import { useScrollFade } from './alcove/hooks/useScrollFade';
import { TeaFactsBox } from './TeaFactsBox';
import { useLocation, useNavigate } from 'react-router-dom';
import { teawareOrderSizes, teawareRemaining, teawareUnitPrice } from '../../lib/teawareOrder';
import { buildPublicProductHref } from '../../lib/publicProductNavigation';
import { inOneSize } from '../../lib/sellerShop';
import { SellerPanel } from './SellerPanel';
import { useSellerSizes } from './useSellerSizes';
import { siteUrl, useCardShare } from '../shared/CardShare';
import { useAppStore } from '../../lib/store';
import { useIsWide } from '../../hooks/useIsWide';
import type { InventoryItem } from '../../types';
import { QUIET_LINK } from '../../pages/wisdom/frame';
import { useShopPrice } from './shopPrice';
import { ProductDetailLayout } from './ProductDetailLayout';
import { AlcoveCommerceFooter } from './alcove/AlcoveCommerceFooter';

import { productGallery, productIdentity, productShareCard, teawareFacts, teawareReading } from './productDetailFields';

interface TeawareProductContentProps {
  item: InventoryItem;
  publicHref?: string | null;
  layout?: 'page' | 'card';
  availabilityContact?: { href: string; opensNewTab: boolean };
  onAddToCart?: (item: InventoryItem, qty: number, total: number) => void;
  privatePreview?: { countKnown: boolean };
}

const keepPieceMode = () => {};

export function TeawareProductContent({
  item, publicHref, availabilityContact, onAddToCart, privatePreview, layout = 'page',
}: TeawareProductContentProps) {
  // Wisdom data arrives after the page (wisdomData.ts); draw again when it does.
  useWisdomData();
  const navigate = useNavigate();
  const { search } = useLocation();
  const { favoriteTeas, toggleFavoriteTea, shopStoreSlug } = useAppStore();
  const shopPrice = useShopPrice();

  const [chosenUnits, setChosenUnits] = useState(1);
  const remaining = useAppStore(state => teawareRemaining(item, state.publicCart));
  const count = Math.min(chosenUnits, remaining);
  const store = new URLSearchParams(search).get('store')?.trim() || shopStoreSlug;
  const units = Math.max(0, Math.floor(item.stock_g));
  const unitPrice = teawareUnitPrice(item);
  const shareTarget = useMemo(() => ({ card: productShareCard(item), url: siteUrl(publicHref ?? buildPublicProductHref(item)) }), [item, publicHref]);
  const { copied: shareCopied, share, sheet: shareSheet } = useCardShare();
  const handleShare = () => { void share(shareTarget); };

  const { chosen: sellerPack, sizes: sellerSizes } = useSellerSizes(item);

  function handleAdd() {
    if (sellerPack) { onAddToCart?.(inOneSize(item, sellerPack), 1, sellerPack.usd); return; }
    if (unitPrice == null || !onAddToCart || count < 1 || count > teawareRemaining(item, useAppStore.getState().publicCart)) return;
    onAddToCart(item, count, count * unitPrice);
  }

  const card = layout === 'card';
  const noPrice = unitPrice == null;
  // Below the laptop width the order bar is the tea page's own (Adrian, 2026-12-25). With no price or
  // ordering paused there is no order to make, so the page keeps its Keep and its plain line.
  const ledge = !useIsWide(1024) && !card && !noPrice && !item.ordersPaused;
  const allOrderedNote = unitPrice != null && units > 0 && remaining === 0
    ? units === 1 ? 'This piece is in your order.' : 'All available pieces are in your order.' : undefined;
  const order = card || !noPrice || availabilityContact && units === 0 ? (
    <section aria-label="Teaware order" className={`shrink-0 ${ledge ? '' : 'bg-tea-bg'}`}>
      {allOrderedNote && !ledge && <p role="status" className="p-3 text-center text-tea-text-sec">{allOrderedNote}</p>}
      {(card || !noPrice) && (ledge || !allOrderedNote) && <AlcoveCommerceFooter item={item} alcoveBg="var(--tea-bg)"
        stockStatus={{label: units ? 'In Stock' : 'Sold Out', color: 'var(--tea-text-sec)', level: units ? 'ok' : 'out'}}
        isSoldOut={noPrice || !units} grams={count} setGrams={setChosenUnits} customMode={false}
        setCustomMode={keepPieceMode} sliderMax={remaining} presets={!noPrice && remaining > 1 ? teawareOrderSizes(remaining) : []}
        pricePerGram={unitPrice ?? Number.NaN} total={noPrice ? '' : shopPrice.total(count * unitPrice)}
        formatPrice={(price, count) => shopPrice.total(price * count)} formatTotal={shopPrice.total}
        added={false} shareCopied={shareCopied} favorited={favoriteTeas.includes(item.id)} inSampleCart={false}
        variant={card ? 'pinned' : 'docked'} toggleFavoriteTea={toggleFavoriteTea} toggleSampleCart={() => {}}
        handleShare={handleShare} handleAdd={handleAdd} sellerSizes={sellerSizes}
        {...(ledge && { onChooseAmount: setChosenUnits, onAdd: handleAdd, allOrderedNote, availabilityContact, formatPlainTotal: shopPrice.plainTotal })} />}
      {!units && availabilityContact && !ledge && (
        <div className="px-4 pb-3 text-center">
          <a className={QUIET_LINK} href={availabilityContact.href} target={availabilityContact.opensNewTab ? '_blank' : undefined}
            rel={availabilityContact.opensNewTab ? 'noreferrer' : undefined}>Ask about availability</a>
        </div>
      )}
    </section>
  ) : null;

  const identity = { ...productIdentity(item),
    ...(privatePreview && item.teawareDetails?.is_yixing === true ? { typeLabel: 'Yixing' } : {}),
    onNavigateSource: () => navigate(`/admin/people?tab=sources&search=${encodeURIComponent(item.supplier ?? '')}`) };
  const reading = teawareReading(item, store);
  if (card) {
    return <TeawareCard identity={identity} store={store} shareSheet={shareSheet} order={order} />;
  }

  return (
    <ProductDetailLayout
      identity={identity}
      gallery={productGallery(item, 'page')}
      actions={{ productId: item.id, label: 'Your teaware actions' }}
      // The clay panel names the clay on this page, so the row does not say it twice.
      facts={teawareFacts(item).filter(fact => fact.label !== 'Clay type' || !reading.yixing?.clay)}
      factsTitle="The Piece"
      order={publicHref === null || (privatePreview && !privatePreview.countKnown) ? undefined : order}
      privatePreview={Boolean(privatePreview)}
      seller={publicHref !== null && item.seller && <SellerPanel item={item} />}
      reading={reading}
      teaOrder={ledge}
      soldOut={!units && (!privatePreview || privatePreview.countKnown)}
      modals={shareSheet}
    />
  );
}

// The compact preview shares the piece count and order controls with the full listing.
function TeawareCard({ identity, store, order, shareSheet }: {
  identity: React.ComponentProps<typeof AlcoveIdentityHeader>;
  store: string | null;
  order: React.ReactNode;
  shareSheet: React.ReactNode;
}) {
  const { item } = identity;
  const scrollRef = useRef<HTMLDivElement>(null);
  const showFade = useScrollFade(scrollRef as React.RefObject<HTMLElement>);
  const [photo, setPhoto] = useState<string | null>(null);
  const facts = teawareFacts(item).filter(fact => fact.value?.trim() || fact.content);
  const full = teawareReading(item, store);
  // The card draws no wheel, so a Yixing pot's clay history reads as a passage here.
  const history = full.yixing?.history;
  const reading = history ? { ...full, sections: [...full.sections, { label: 'Clay', paragraphs: [history] }] } : full;
  return (
    <AlcoveShell chineseCharacters="" scrollRef={scrollRef} showFade={showFade} commerceFooter={order}
      modals={<>{shareSheet}<ImageOverlayModal open={!!photo} expandedImageUrl={photo} itemName={item.name} onClose={() => setPhoto(null)} /></>}>
      <AlcoveIdentityHeader {...identity} variant="plain" />
      <AlcoveGallery {...productGallery(item, 'card')} onExpandImage={setPhoto} />
      {facts.length > 0 && <div className="mt-4 px-5"><TeaFactsBox title="The Piece" facts={facts} /></div>}
      <AlcoveAboutSection reading={reading} />
      <div aria-hidden="true" className="h-6" />
    </AlcoveShell>
  );
}
