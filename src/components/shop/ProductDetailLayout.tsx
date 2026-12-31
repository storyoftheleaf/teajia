import { useWisdomData } from '../../wisdom/reference/wisdomData';
import { ORDERS_PAUSED_MESSAGE } from '../../lib/shopPurchase';
import { cloneElement, createContext, isValidElement, useCallback, useContext, useEffect, useRef, useState, type ComponentProps, type ReactNode } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { addProductPhotograph } from '../../lib/familyApi';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { authPagePath } from '../../lib/authNavigation';
import { useAppStore } from '../../lib/store';
import { Icons } from '../Icons';
import { Button } from '../shared/Button';
import { FavouriteButton } from './FavouriteButton';
import type { Fact } from '../wisdom/FactGrid';
import { TeaFactsBox, TeaLine, type TeaFactsHead } from './TeaFactsBox';
import { definingFigure, teaArea } from './productDetailFields';
import { AlcoveGallery } from './alcove/AlcoveGallery';
import { AlcoveIdentityHeader, hasOwnGivenName } from './alcove/AlcoveIdentityHeader';
import { ImageOverlayModal } from './alcove/AlcoveModals';
import { YixingClayPanel } from '../shared/YixingClayWheel';
import { AlcoveAboutSection } from './alcove/AlcoveAboutSection';
import type { ProductReading } from './productDetailFields';
import { ProductOrderAccess } from './ProductOrderAccess';
import { GroupHead, IndexRow, SplitName } from '../people/immersive';
import type { api } from '../../lib/api';
import { useTeaFamily } from './useTeaFamily';
import { TeaPhotographRow } from './TeaFamilyStrips';
import { teaTableOpen } from '../../lib/teaTable';
import { useIsWide } from '../../hooks/useIsWide';

interface ProductPageContextValue {
  shopHref: string;
  shopName?: string;
  crumbType?: string | null;
  selectedBy: Awaited<ReturnType<typeof api.products.getSelectedBy>>['selected_by'];
  onCartClick?: () => void;
  cartItemCount: number;
  /** A tea opened over a private link goes back to the link, not to the shop. */
  onBack?: () => void;
  backLabel?: string;
  backText?: string;
  /** The line that belongs to the person the page was opened for, under the page's own bar. */
  underNav?: ReactNode;
}

export const ProductDetailPageContext = createContext<ProductPageContextValue>({
  shopHref: '/shop', selectedBy: [], cartItemCount: 0,
});

interface ProductDetailLayoutProps {
  identity: Omit<ComponentProps<typeof AlcoveIdentityHeader>, 'variant'>;
  gallery: Omit<ComponentProps<typeof AlcoveGallery>, 'layout' | 'onExpandImage'>;
  actions?: ComponentProps<typeof ProductDetailActions>;
  ownerPreviewNavigation?: ReactNode;
  privatePreview?: boolean;
  galleryCaption?: string;
  /** A leaf description, not a claim of a factory grade. */
  descriptiveGrade?: string;
  facts: Fact[];
  factsTitle: string;
  history?: ReactNode;
  styleReference?: ReactNode;
  order?: ReactNode;
  /** The same order, every amount standing open, beside the reading on a wide screen (Adrian, 2026-12-17). */
  ledger?: ReactNode;
  tasting?: ReactNode;
  /** Notes on the tea (his own, then guests'), set after the facts (Folio, Adrian 2026-12-17). */
  ownTasting?: ReactNode;
  /** The tasting place that closes the facts box (TeaCup). */
  cup?: ReactNode;
  /** Customer notes the shop promoted; set after the story, under "What people often notice". */
  journal?: ReactNode;
  reading?: ProductReading;
  related?: ReactNode;
  /** The order bar is the tea page's ledge, whose heart is also the page's Keep. */
  teaOrder?: boolean;
  modals?: ReactNode;
  soldOut?: boolean;
  /** Whose it is and where it ships, when the shop itself does not sell it. */
  seller?: ReactNode;
}

export function ProductDetailLayout({
  identity, gallery, actions, facts, factsTitle, history, order, ledger, tasting, ownTasting, cup, journal, reading, related, styleReference, teaOrder, modals, soldOut, ownerPreviewNavigation, galleryCaption, privatePreview, descriptiveGrade, seller,
}: ProductDetailLayoutProps) {
  // Wisdom data arrives after the page (wisdomData.ts); draw again when it does.
  useWisdomData();
  const { shopHref, shopName, crumbType, selectedBy, onCartClick, cartItemCount, onBack, backLabel, backText, underNav } = useContext(ProductDetailPageContext);
  const { item } = identity;
  const hasProductActions = Boolean(actions) && !ownerPreviewNavigation && !privatePreview;
  const photos = useTeaFamily(hasProductActions ? item.id : undefined);
  const [expandedImage, setExpandedImage] = useState<string | null>(null);
  const { isAuthenticated, user } = useAuth();
  const navigate = useNavigate();
  const { pathname, search, hash } = useLocation();
  const input = useRef<HTMLInputElement>(null);
  /* The bar's height, for what clears it: the fade behind the bottom bars
     and the footer's last line (card-utilities.css). A tea's order line and a
     teaware bar differ, and the price list grows it while open. */
  const measureDock = useCallback((el: HTMLDivElement | null) => {
    if (!el || typeof ResizeObserver === 'undefined') return;
    const root = document.documentElement;
    const observer = new ResizeObserver(() => root.style.setProperty('--order-dock-h', `${Math.round(el.getBoundingClientRect().height)}px`));
    observer.observe(el);
    return () => { observer.disconnect(); root.style.removeProperty('--order-dock-h'); };
  }, []);
  const queryClient = useQueryClient();
  const upload = useMutation({
    mutationFn: async (files: File[]) => {
      for (const file of files) {
        if (useAppStore.getState().authUser?.email !== user?.email) return;
        await addProductPhotograph(item.id, file);
      }
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['family', 'my-tea', item.id] }),
  });
  const hasShopPhotos = gallery.allImages.length > 0;
  const hasMemberPhotos = photos.row.length > 0;
  // Only a tea's square gallery carries the family in its thumbnail strip.
  const joinStrip = hasShopPhotos && hasMemberPhotos && Boolean(gallery.squarePage) && !gallery.featured;
  const emptyGallery = !hasShopPhotos && !hasMemberPhotos;
  // "Add picture" is for anyone, never only a buyer: someone sitting at a
  // table may be drinking a tea they do not own (Adrian, 2026-12-16).
  // On a phone the small photos sit five across. When they fill their row, a tile
  // alone on the next would leave an empty band, so the add tile becomes one line
  // of words there (Adrian, 2026-12-20: "should shrink to text"). Wider, it stays a tile.
  const leadStrip = hasShopPhotos && Boolean(gallery.squarePage) && !gallery.featured;
  const stripTiles = (gallery.allImages.length > 1 ? gallery.allImages.length : 0) + (joinStrip ? photos.row.length : 0);
  const addAsLine = leadStrip && stripTiles > 0 && stripTiles % 5 === 0;
  const addPhoto = !hasProductActions ? undefined : (
    <Button variant="secondary" size="sm" type="button" className={emptyGallery ? 'shrink-0' : `product-photo-add${addAsLine ? ' product-photo-add--line' : ''}`}
      aria-label={emptyGallery ? 'Add picture' : 'Add your photo'}
      title={emptyGallery ? undefined : 'Add your photo'} disabled={upload.isPending} onClick={() => {
        if (isAuthenticated) input.current?.click();
        // Signed out: sign in first, since the photo is kept on their own account, then come back here.
        else navigate(authPagePath('signin', pathname + search + hash));
      }}>
      {/* The tile says what it is for, so it never reads as "more photos". */}
      {emptyGallery ? '+ Add picture' : <>
        <span aria-hidden="true" className="product-photo-add__tile flex flex-col items-center gap-1 text-ui-11 font-normal normal-case tracking-normal">
          <Icons.Plus className="product-photo-add__plus" />
          <Icons.Camera className="product-photo-add__camera" />
          <span className="product-photo-add__short">Photo</span>
          <span className="product-photo-add__long">Your photo</span>
        </span>
        {addAsLine && <span aria-hidden="true" className="product-photo-add__words">+ Add your photo</span>}
      </>}
    </Button>
  );
  // The family's photographs join the shop's thumbnails in one strip, the add
  // tile last (Adrian, 2026-11-24). With no shop photo they make the row alone.
  const memberRow = (inline: boolean) => (
    <TeaPhotographRow photographs={photos.row} teaName={item.name} onChooseCover={photos.chooseCover}
      onRemove={photos.removeOwn} onShape={photos.reshapeOwn} onShare={photos.shareOwn} onCredit={teaTableOpen() ? photos.creditOwn : undefined}
      inline={inline} addPhoto={inline || hasShopPhotos ? undefined : addPhoto} />
  );
  const visibleFacts = facts.filter(fact => fact.value?.trim() || fact.content);
  const wide = useIsWide();
  // From 1024px the order stands beside the reading as the ledger, and the bar is not drawn; below, the bar alone
  // (Adrian, 2026-12-20: the in-between widths take the ledger too, a little narrower).
  const ledgerWide = useIsWide(1024);
  const showLedger = Boolean(ledger) && ledgerWide;
  // Beside the reading the ledger starts below a tea's photos, so until it comes into view the bar stands at the
  // foot of the screen with the price and Add (Adrian, 2026-12-30).
  const [ledgerEl, setLedgerEl] = useState<HTMLElement | null>(null);
  const [ledgerSeen, setLedgerSeen] = useState(false);
  useEffect(() => {
    if (!ledgerEl || typeof IntersectionObserver !== 'function') { setLedgerSeen(false); return undefined; }
    // Seen once enough of it is on screen to show its own Add; scrolled past counts as seen too.
    const observer = new IntersectionObserver(([entry]) => setLedgerSeen(entry.isIntersecting || entry.boundingClientRect.top < 0), { rootMargin: '0px 0px -40% 0px' });
    observer.observe(ledgerEl);
    return () => observer.disconnect();
  }, [ledgerEl]);
  const showDock = Boolean(order) && (!showLedger || !ledgerSeen);
  // Folio (Adrian, 2026-12-16): a tea's plate carries its names and its one
  // line; the row under the photos keeps the place, the figures and the cup.
  const isTea = item.category === 'tea';
  const factsHead: TeaFactsHead | undefined = isTea ? {
    area: teaArea(item, visibleFacts.find(fact => fact.label === 'Region')?.value ?? ''),
    plant: definingFigure(item),
  } : undefined;
  // The line sits on the plate on a laptop; on a phone the plate stays small and
  // the line follows the place and figures (Adrian, 2026-12-17).
  const teaLine = (className: string) => isTea && reading?.introduction
    ? <TeaLine facts={visibleFacts} head={factsHead} summary={reading.introduction} className={className} />
    : undefined;
  // The name read aloud sits under the title when the title is the name Adrian gave it.
  const pinyin = isTea && hasOwnGivenName(identity.givenName, identity.productName) ? identity.productName : undefined;
  // On a laptop a tea's small photos leave the large one and join Add your tasting and Keep in a
  // row under the facts, so the plate ends where the photo ends (Adrian, 2026-12-17).
  const [stripPhotos, setStripPhotos] = useState<HTMLDivElement | null>(null);
  const folioStrip = isTea && wide && hasShopPhotos && Boolean(gallery.squarePage) && !gallery.featured;
  // There the cup splits: Taste, Keep and Share go into the framed band with the small photos, the
  // words of the cup into the facts row (Adrian, 2026-12-17).
  const cupPart = (part: 'words' | 'actions') => isValidElement<{ part?: 'words' | 'actions' }>(cup) ? cloneElement(cup, { part }) : undefined;
  return (
    <>
      {ownerPreviewNavigation ?? <div className="tea-product-nav mb-1 flex w-full items-center justify-between gap-4 border-b border-tea-border px-5 max-[383px]:gap-2 max-[383px]:px-3 lg:px-10">
        {onBack ? (
          <button type="button" aria-label={backLabel} onClick={onBack} className="btn-quiet btn-sm">
            <Icons.Back className="h-3.5 w-3.5" />
            <span>{backText ?? 'Back'}</span>
          </button>
        ) : <Link
          to={shopHref}
          aria-label={shopName ? `Back to ${shopName}` : 'Back to shop'}
          className="btn-quiet btn-sm"
        >
          <Icons.Back className="h-3.5 w-3.5" />
          <span className="min-w-0 truncate">{shopName ?? 'Shop'}</span>
          {crumbType && (
            <>
              <span aria-hidden="true" className="text-tea-text-dim max-[383px]:hidden">/</span>
              <span className="max-[383px]:hidden">{crumbType}</span>
            </>
          )}
        </Link>}
        {actions && !privatePreview && <div className="tea-product-nav-end flex min-w-0 items-center gap-4 max-[383px]:gap-2">
          {hasProductActions && actions?.onEdit && <Button variant="quiet" size="sm" onClick={actions.onEdit}>Edit</Button>}
          <ProductOrderAccess onCartClick={onCartClick} cartItemCount={cartItemCount} />
        </div>}
      </div>}
      {underNav}

      <article className="tea-product-page mx-auto w-full max-w-screen-xl" data-sold-out={soldOut || undefined}>
        {/* Folio (Adrian, 2026-12-16): on a laptop the photos fill the left half and
            the plate the right; on a phone the plate comes first and the photos
            under it, where tapping a small one shows it in the large place and the row stays put. */}
        <div className="tea-product-layout" data-photos={emptyGallery ? undefined : ''}>
          <div className="tea-product-plaque">
            <AlcoveIdentityHeader {...identity} variant="plate" pinyin={pinyin} line={wide ? teaLine('tea-plate__line plate-ink-body') : undefined} />
          </div>
          <div className="tea-product-photos">
            <AlcoveGallery key={`gallery-${item.id}`} {...gallery} layout="page" onExpandImage={setExpandedImage}
              trailing={joinStrip ? memberRow(true) : undefined}
              addPhoto={hasShopPhotos ? addPhoto : undefined}
              thumbsInto={folioStrip ? stripPhotos : undefined} />
            {hasShopPhotos && galleryCaption && <p className="mx-5 mt-2 text-tea-text-sec">{galleryCaption}</p>}
            {/* Photos come first (Adrian, 2026-11-24): the shop's, then the family's
                as one row of equal thumbnails. Who took one shows only when it is
                opened. With no photos at all, the add button stands in their place. */}
            {hasMemberPhotos && !joinStrip && memberRow(false)}
            {emptyGallery && addPhoto && <div className="tea-product-photo-empty">{addPhoto}</div>}
            {hasProductActions && isAuthenticated && <input type="file" ref={input} hidden multiple accept="image/*" aria-label="Add product photos" onChange={event => {
              const files = Array.from(event.target.files ?? []);
              event.target.value = '';
              if (files.length) upload.mutate(files);
            }} />}
            {upload.isError && <span role="alert">{upload.error.message || 'The photo could not be added. Try again.'}</span>}
          </div>
        </div>
        <div className="tea-product-facts">
          {/* Laptop: the small photos and the cup sit right under the photo and plate, then the facts row. Phone:
              the line follows the place and figures, then the cup (Adrian, 2026-12-17). */}
          {folioStrip && <div className="tea-product-strip">
            <div ref={setStripPhotos} className="tea-product-strip__photos" />
            {cupPart('actions')}
          </div>}
          <TeaFactsBox facts={visibleFacts} summary={reading?.introduction} title={factsTitle} head={factsHead}
            descriptiveGrade={descriptiveGrade}
            cup={!wide ? undefined : folioStrip ? cupPart('words') : cup} />
          {!wide && teaLine('tea-facts__line')}
          {!wide && cup && <div className="tea-product-cup">{cup}</div>}
          {seller}
          {/* Notes on the tea follow its facts and the cup (Folio, 2026-12-17). */}
          {ownTasting}
          {hasProductActions && actions && !cup && !(teaOrder && order) && <ProductDetailActions {...actions} key={`actions-${item.id}`} />}
          {item.ordersPaused && <p className="mx-5 my-2 text-ui-13 text-tea-text-sec">{ORDERS_PAUSED_MESSAGE}</p>}
        </div>
        <div className="tea-product-reading" data-ledger={showLedger ? '' : undefined}>
          {showLedger && <aside ref={setLedgerEl} className="tea-product-ledger" aria-label="Order" inert={privatePreview || undefined}>{ledger}</aside>}
          {reading?.yixing && <YixingClayPanel teapot={reading.yixing} photo={gallery.allImages[0]} />}
          {reading?.clay && <AlcoveAboutSection reading={{ label: reading.clay.label, sections: [reading.clay] }} variant="page" />}
          {tasting}
          {showDock && <div ref={measureDock} inert={privatePreview || undefined} data-page-order data-tea-product-order={teaOrder || undefined} className="commerce-dock nav-storey commerce-price-surface paper-surface dark z-nav">{order}</div>}
          {/* One reading, in order (Adrian, 2026-12-15): the tea's own words, then what Wisdom knows of
              its kind, then what people notice in that kind, and only then the threads away. */}
          {reading && <AlcoveAboutSection reading={reading} variant="page" />}
          {history}
          {styleReference}
          {journal}
          {related}
          {selectedBy.length > 0 && (
            <section aria-label="Selected by" className="mx-5 mt-4" data-testid="product-selected-by">
              {/* The profile page's own row (2026-09-21): the spaced-caps divider,
                  the name with its italic gold surname, the tea master's own note
                  as the dek, a hairline under. It reads as the person's voice on
                  the tea, which is the whole point of the line. */}
              <GroupHead label="Selected by" />
              {selectedBy.map(creator => (
                <IndexRow
                  key={creator.slug}
                  to={`/people/${encodeURIComponent(creator.slug)}`}
                  title={<SplitName name={creator.display_name} />}
                  dek={creator.why ?? (creator.business_name ? `At ${creator.business_name}.` : undefined)}
                  testId="product-selected-by-row"
                  ariaLabel={`${creator.display_name}, who selected this item`}
                />
              ))}
            </section>
          )}
        </div>
        <div aria-hidden="true" className="h-2 lg:h-8" />
        <ImageOverlayModal open={Boolean(expandedImage)} expandedImageUrl={expandedImage} itemName={item.name} onClose={() => setExpandedImage(null)} />
        {modals}
      </article>
    </>
  );
}

/**
 * The quiet ribbon (Adrian's pick, 2026-11-24): Add your tasting and Add to
 * collection as spaced capitals between two hairlines, straight after the facts.
 */
function ProductDetailActions({
  productId, name, label, onTaste,
}: {
  productId: string;
  /** The tea's name, for the sign-in page a signed-out person meets from Keep. */
  name?: string;
  label: string;
  onTaste?: () => void;
  onEdit?: () => void;
}) {
  return (
    <div className="tea-product-ribbon" role="group" aria-label={label}>
      {onTaste && <Button variant="quiet" onClick={onTaste}>Add your tasting</Button>}
      <FavouriteButton productId={productId} name={name} />
    </div>
  );
}
