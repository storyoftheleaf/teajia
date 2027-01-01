import { GENERATED_ENTRIES, useWisdomData } from '../../wisdom/reference/wisdomData';
import React, { Suspense, lazy, useState, useRef, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useScrollFade } from './alcove/hooks/useScrollFade';
import { useLocation, useNavigate } from 'react-router-dom';
import { cartLineKey, lineKeyOf, useAppStore } from '../../lib/store';
import { api } from '../../lib/api';
import { useTastingCount, useTastingEntry } from '../../hooks/useTastingCount';
import { useShopPrice } from './shopPrice';
import { useProductEvents } from '../../hooks/useProductEvents';
import { useSitsWithTea } from '../../lib/teaHousesApi';
import { useStories } from '../../context/StoryContext';
import { useAuth } from '../../hooks/useAuth';
import { LIQUOR_COLORS } from '../../data/tastingTaxonomy';
import { useSampleCartStore } from '../../samples/sampleCartStore';
import type { InventoryItem } from '../../types';
import { ContentType } from '../../types';

import { ProductDetailLayout } from './ProductDetailLayout';
import { FooterOpening } from '../shared/Footer';
import { AlcoveShell } from './alcove/AlcoveShell';
import { AlcoveGallery } from './alcove/AlcoveGallery';
import { AlcoveIdentityHeader, hasOwnGivenName } from './alcove/AlcoveIdentityHeader';
import { TeawareProductContent } from './TeawareProductContent';
import { AlcoveFactsLedger } from './alcove/AlcoveFactsLedger';
import { AlcoveCharacterBand } from './alcove/AlcoveCharacterBand';
import { AlcoveAboutSection } from './alcove/AlcoveAboutSection';
import { AlcoveTableSection } from './alcove/AlcoveTableSection';
import { AlcoveCommerceFooter, wholePieceOf } from './alcove/AlcoveCommerceFooter';
import { SampleModal, CustomAmountModal, ImageOverlayModal } from './alcove/AlcoveModals';
import { wisdomRelationsApi } from '../../admin/components/wisdom/relationsApi';
import { useTeaReferenceCatalogue } from '../../wisdom/reference/client';
import { TeaReference, type TeaReferenceProduct } from '../wisdom/TeaReference';
import { useProductImpressions } from './ProductImpressions';
import { TeaCup } from './TeaCup';
import { FavouriteButton } from './FavouriteButton';
import { Heart, Share } from 'lucide-react';
import { Button } from '../shared/Button';
import { resolveProductResearch } from '../../wisdom/productResearch';
import { buildPublicProductHref } from '../../lib/publicProductNavigation';
import { shelfOf } from '../../lib/storeHost';
import { inOneSize } from '../../lib/sellerShop';
import { entryFromWords } from './entryFromWords';
import { AlsoFrom } from './SellerPanel';
import { useSellerSizes } from './useSellerSizes';
import { siteUrl, useCardShare } from '../shared/CardShare';
import { maximumCartPackGrams, minimumOrderGrams, quoteGrams, sellUnitOf } from '../../lib/teaPricing';
import { formatPersonalTeaMoney } from '../../lib/personalTeaMoney';
import { openingPurchase, teaPurchaseQuote } from '../../lib/shopPurchase';
import { piecePortions, pieceWeightWords } from '../../lib/oldPressedTea';
import { oldPieceLine } from '../../lib/oldPieceWords';
import { resolveTermLabel } from '../../data/tastingTaxonomy';
import { AlcoveWisdomPassages, AlcoveWisdomStyleReferences, useWisdomListing } from './alcove/AlcoveWisdomPassages';
import { AlcoveComposedEntry } from './alcove/AlcoveComposedEntry';
import { entryClaimUses } from '../../wisdom/reference/composedEntry';
import { GENERATED_CLAIMS } from '../../wisdom/reference/wisdomData';
import { EMPTY_LISTING_PASSAGES, resolveListingPassages } from '../../wisdom/reference/listingPassages';
import { listingFactsFromInventoryItem } from '../../wisdom/reference/listingFacts';
import { productGallery, productIdentity, productShareCard, teaFacts, teaReading, teaRegionFields } from './productDetailFields';

/** The tea's corner of the Wisdom web (Adrian, 2026-12-23), loaded with its web only on a tea page. */
const WebCorner = lazy(() => import('../../pages/wisdom/WisdomPlate'));

interface AlcoveCardProps {
  item: InventoryItem;
  onAddToCart?: (item: InventoryItem, qty: number, total: number) => void;
  onClose?: () => void;
  /** Admin mode: shows edit button */
  isAdmin?: boolean;
  /** Called when admin clicks edit */
  onEdit?: (item: InventoryItem) => void;
  /** Called when user clicks a tasting note for cross-reference filtering */
  onTermClick?: (termId: string, categoryId: string) => void;
  /** Custom price formatter (admin uses formatCurrency with rates) */
  formatPrice?: (pricePerGram: number, grams: number) => string;
  /** Called when user wants to start a tasting session */
  onTaste?: (item: InventoryItem, intent?: 'edit' | 'notes') => void;
  /** Admin-only: called to open the product tasting editor (writes to the product's own tasting field). */
  onEditProductTasting?: (item: InventoryItem) => void;
  /** Canonical public route, including store context on standalone pages. */
  publicHref?: string | null;
  availabilityContact?: { href: string; opensNewTab: boolean };
  /** Opens the order. The page bar's tan block is the only caller. */
  onOpenOrder?: () => void;
  /**
   * 'card' (default) is the modal quiet card inside AlcoveShell (internal
   * scroll, pinned commerce bar). 'page' is the standalone product-page
   * composition: identity + facts + order module as a 340px left rail on lg+,
   * reading content right, single column with a fixed commerce bar below lg.
   * Both layouts share the exact same state, handlers, and section blocks.
   */
  layout?: 'card' | 'page';
  /**
   * A private link (a /c/ collection, an invoice's pay page) opens this same
   * card. It brings its own footer, so choosing happens on the link and never
   * in the shop's cart (null shows no footer), and a little writing of its own
   * under About. The shop never passes either.
   */
  linkFooter?: React.ReactNode;
  privatePreview?: { countKnown: boolean };
}

/** Returns stock status info for display */
function getStockStatus(stockG: number, status?: string) {
  if (status === 'Sold Out' || stockG <= 0) {
    return { label: 'Sold out', color: '#a65d4e', level: 'out' as const };
  }
  if (stockG < 100) {
    return { label: 'Low Stock', color: '#c09a51', level: 'low' as const };
  }
  return { label: 'In Stock', color: 'var(--tea-leaf)', level: 'ok' as const };
}

/**
 * Converts "#rrggbb" to an "r g b" string for CSS custom properties.
 *
 * Space-separated to match `--tea-gold-rgb`, because the value lands inside
 * `rgb(<channels> / <alpha>)` in card-utilities.css. A comma form parses as a
 * legacy three-argument rgb() and silently kills the whole declaration.
 */
function hexToRgbString(hex: string): string | undefined {
  const match = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!match) return undefined;
  const int = parseInt(match[1], 16);
  return `${(int >> 16) & 255} ${(int >> 8) & 255} ${int & 255}`;
}

// The approved arrangement is for this listing, not for quick views or other teas.
const FINE_LEAF_FOLIO_ID = 'fd0a7d2f-7218-48a2-82c9-08cfd185f58d';

export function ProductDetailContent(props: AlcoveCardProps) {
  if (props.item.category === 'ware') {
    return <TeawareProductContent key={props.item.id} item={props.item} publicHref={props.publicHref}
      availabilityContact={props.availabilityContact} onAddToCart={props.onAddToCart} privatePreview={props.privatePreview} />;
  }
  return <AlcoveCard {...props} layout="page" />;
}

export const AlcoveCard: React.FC<AlcoveCardProps> = ({ item, onAddToCart, onClose, isAdmin, onEdit, formatPrice, onTermClick, onTaste, onEditProductTasting, publicHref, availabilityContact, onOpenOrder, layout = 'card', linkFooter, privatePreview }) => {
  // Wisdom data arrives after the page (wisdomData.ts); draw again when it does.
  useWisdomData();
  const navigate = useNavigate();
  const { search } = useLocation();
  const { favoriteTeas, toggleFavoriteTea, activeAccountId } = useAppStore();

  // Local sample cart (flask / sample list)
  const inSampleCart = useSampleCartStore(s => s.items.some(i => i.id === item.id));
  const addToSampleCart = useSampleCartStore(s => s.addItem);
  const removeFromSampleCart = useSampleCartStore(s => s.removeItem);
  const toggleSampleCart = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (inSampleCart) {
      removeFromSampleCart(item.id);
    } else {
      addToSampleCart({
        id: item.id,
        name: item.name,
        chineseName: item.chineseName,
        type: item.type,
        vendorName: item.supplier || undefined,
        productId: item.id,
      });
    }
  };

  // Sample request modal state
  const [sampleModalOpen, setSampleModalOpen] = useState(false);
  const [sampleGrams, setSampleGrams] = useState<5 | 10 | 15>(5);
  const [sampleNote, setSampleNote] = useState('');
  const [sampleSubmitting, setSampleSubmitting] = useState(false);
  const [sampleDone, setSampleDone] = useState(false);
  const [sampleError, setSampleError] = useState<string | null>(null);

  const { isAuthenticated: isLoggedIn } = useAuth();

  const wisdomListing = useWisdomListing();
  const wisdomPilot = wisdomListing.pilot;

  const handleSampleClick = () => {
    setSampleModalOpen(true);
    setSampleGrams(10);
    setSampleDone(false);
    setSampleError(null);
    setSampleNote('');
  };

  const handleSampleSubmit = async () => {
    setSampleSubmitting(true);
    setSampleError(null);
    try {
      await api.samples.request({
        product_id: item.id,
        quantity_grams: sampleGrams,
        note: sampleNote || undefined,
        account_id: activeAccountId ?? undefined,
      });
      setSampleDone(true);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to submit request.';
      setSampleError(msg);
    } finally {
      setSampleSubmitting(false);
    }
  };

  const pricePerGram = parseFloat(item.price_per_gram ?? '');

  const favorited = favoriteTeas.includes(item.id);
  const tastingCount = useTastingCount(item.id);
  const tastingEntry = useTastingEntry(item.id);
  const [chosenGrams, setGrams] = useState(() => openingPurchase(item)?.grams ?? 50);
  const [customMode, setCustomMode] = useState(false);
  const [added, setAdded] = useState(false);
  const [imageExpanded, setImageExpanded] = useState(false);
  const [expandedImageUrl, setExpandedImageUrl] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const showFade = useScrollFade(scrollRef as React.RefObject<HTMLElement>);

  // Fetch events that featured this product
  const { data: productEvents } = useProductEvents(privatePreview ? undefined : item.id);
  // The sits it was poured at, as the Tea table shows them: on the tea's own page only, never the quick card.
  const { data: teaSits } = useSitsWithTea(layout === 'page' && item.category === 'tea' && !privatePreview ? item.id : undefined);
  const { data: impressions = [] } = useProductImpressions(privatePreview ? undefined : item.id);
  const { data: xrefArticleResponse } = useQuery({
    queryKey: ['public-xref', 'product-articles', item.id],
    queryFn: () => api.publicXref.productArticles(item.id),
    enabled: !privatePreview,
    staleTime: 5 * 60 * 1000,
  });

  // Related journal articles (stories with matching teaId, published articles only)
  const { stories } = useStories();
  const relatedArticles = useMemo(() => {
    if (xrefArticleResponse) return xrefArticleResponse.articles;
    return stories
      .filter(s => s.teaId === item.id && s.status === 'published' && s.type === ContentType.Article)
      .map(story => ({ id: story.id, slug: story.slug || story.id, title: story.title }));
  }, [xrefArticleResponse, stories, item.id]);

  // A tea sold in sealed units has no amount below one unit, so that is where
  // its slider starts. Everything else starts at the shop's ordinary floor.
  const sellUnit = item.category === 'tea'
    ? sellUnitOf(item.form, item.pieceWeightG, item.soldInWholeUnits)
    : undefined;
  const unitGrams = sellUnit?.grams;
  const sliderMin = minimumOrderGrams(unitGrams);
  const availableGrams = Math.max(sliderMin, Math.floor(item.stock_g || 0));
  const sliderMax = isAdmin ? availableGrams : Math.min(availableGrams, maximumCartPackGrams(unitGrams));
  // One whole pressed piece ships as it is, so it is the one amount that
  // carries no handling. A sealed unit is the same fact, so it reads the same
  // way. Everything priced below reads this.
  const wholePiece = item.category === 'tea'
    ? (sellUnit ?? wholePieceOf(item.form, item.pieceWeightG))
    : undefined;
  const wholePieceGrams = wholePiece?.grams;
  // The amount actually on offer. A sealed tea rounds whatever was chosen up
  // to the next whole unit here, once, so every price, label and button below
  // reads an amount the shop can send rather than each guarding for itself.
  const purchase = teaPurchaseQuote(item, chosenGrams);
  const grams = purchase?.grams ?? sliderMin;
  // Numeric total (base currency), passed to onAddToCart. Display strings
  // are formatted separately; never parse a formatted string back to a number.
  const numericTotal = purchase?.totalUsd ?? 0;

  /**
   * Every figure on this card, in the currency the reader chose.
   *
   * The card quoted dollars unconditionally while the cart had honoured the
   * currency selector for a long time, so a reader set to Rupiah met dollars on
   * the card and Rupiah the moment they added the tea. `formatPrice` stays the
   * override the admin surfaces pass (they format against their own rate
   * table); when nobody overrides it, the shared shop hook fills the gap
   * instead of a bare `$`. Downstream blocks read `resolvedFormatPrice` and so
   * no longer carry a dollar-only fallback branch of their own.
   */
  const shopPrice = useShopPrice();
  // The shop's own formatter is where the pricing curve is applied, because
  // every surface reads its total through here. An admin override formats
  // against its own rate table and keeps that job untouched.
  const formatTotal = item.exactPackPriceUsd == null ? shopPrice.total : (usd: number) => formatPersonalTeaMoney(usd, 'USD');
  const resolvedFormatPrice = formatPrice
    ?? ((usdPerGram: number, g: number) =>
      formatTotal(item.exactPackPriceUsd ?? quoteGrams(usdPerGram, g, { wholePieceGrams }).totalUsd));
  const total = resolvedFormatPrice(pricePerGram, grams);
  // A rate is a complete display value. Public prices use the rate formatter;
  // admin overrides add their unit here, at the card boundary, exactly once.
  // The public rate is the EFFECTIVE one for the amount currently chosen, not
  // the shelf rate: handling is folded into the curve, so 50 g of a $0.15/g
  // tea costs $0.19 a gram, and quoting $0.15 beside a $10 total would have
  // the same button disagreeing with itself. The ladder quotes effective
  // rates too, so both read off the same curve.
  const rateLabel = formatPrice
    ? `${formatPrice(pricePerGram, 1)}/g`
    : shopPrice.perGram(quoteGrams(pricePerGram, grams, { wholePieceGrams }).perGramUsd);

  const stockStatus = { ...getStockStatus(purchase ? item.stock_g : 0), ...(item.stock_g > 0 && !Number.isFinite(pricePerGram) ? { label: 'Unavailable' } : {}) };
  const isSoldOut = !purchase;

  const presets = [25, 50, 100, 250].filter(p => p <= sliderMax);

  // Alcove uses the main Espresso+Gold palette (see designTokens.ts)
  const alcoveBg = 'var(--tea-bg)';
  const identity = {
    ...productIdentity(item), isAdmin,
    footNote: layout === 'page' && wholePieceGrams && !item.seller
      ? `One whole ${(wholePiece?.label ?? '').toLowerCase()} · ${pieceWeightWords(item, wholePieceGrams, 'g')}`
      : undefined,
    onNavigateSource: () => navigate(`/admin/people?tab=sources&search=${encodeURIComponent(item.supplier ?? '')}`),
  };
  const teaType = identity.teaType;
  const notes = item.tags || [];

  // Liquor color (first liquor-color term): ledger row + shell warmth tint
  const liquorTermId = item.tasting?.['liquor-color']?.[0];
  const liquorHex = liquorTermId ? LIQUOR_COLORS[liquorTermId] : undefined;
  const warmthRGB = liquorHex ? hexToRgbString(liquorHex) : undefined;

  /**
   * Choosing an amount on the page bar puts it straight in the order.
   * It takes the grams explicitly rather than reading state, because the
   * state set a line earlier has not landed by the time this runs.
   */
  /* Choosing an amount CHOOSES it. It used to add to the order as well, on the
     argument that picking is the same act as adding, and the result was that
     changing your mind from 50 g to 100 g left both in the order: every
     adjustment bought another bag. Selection and purchase are two acts now,
     and the bar carries one control for each. */
  const handleChooseAmount = (g: number) => {
    if (isSoldOut) return;
    setGrams(g);
    setCustomMode(false);
  };

  /* Adds exactly what the bar was showing: the bar passes both the weight and
     the total it displayed, so the order can never store a different figure
     from the one the reader agreed to. */
  const handleAddAmount = (g: number, _totalUsd: number) => {
    if (isSoldOut) return;
    const chosen = teaPurchaseQuote(item, g);
    if (onAddToCart && chosen) onAddToCart(item, chosen.grams, chosen.totalUsd);
  };

  /* Right after the bar's Add, another amount chosen in the open list takes the place of the one just
     added: one pack of it comes out and the new amount goes in (Adrian, 2026-12-30). */
  const handleSwapAmount = (fromGrams: number, toGrams: number) => {
    const from = teaPurchaseQuote(item, fromGrams);
    const to = teaPurchaseQuote(item, toGrams);
    if (isSoldOut || !from || !to || !onAddToCart) return;
    const store = useAppStore.getState();
    const key = cartLineKey(item.id, from.grams);
    const line = store.publicCart.find(entry => lineKeyOf(entry) === key);
    if (line) {
      const packs = line.packs ?? 1;
      if (packs > 1) store.updatePublicCartPacks(key, packs - 1);
      else store.removeFromPublicCart(key);
    }
    onAddToCart(item, to.grams, to.totalUsd);
  };

  const { chosen: sellerPack, sizes: sellerSizes } = useSellerSizes(item);
  const handleAdd = () => {
    if (isSoldOut) return;
    setAdded(true);
    setTimeout(() => setAdded(false), 1800);
    if (onAddToCart) {
      if (sellerPack) onAddToCart(inOneSize(item, sellerPack), sellerPack.grams ?? 1, sellerPack.usd);
      else onAddToCart(item, grams, numericTotal);
    }
  };

  // The tea's own card with its link, the share used across the site (CardShare).
  const shareTarget = useMemo(() => ({
    card: productShareCard(item),
    url: siteUrl(publicHref || buildPublicProductHref({ id: item.id, slug: item.slug })),
  }), [item, publicHref]);
  const { copied: shareCopied, share, sheet: shareSheet } = useCardShare();
  const handleShare = () => { void share(shareTarget); };

  void onClose;

  // ── Shared blocks: one composition, two layouts ──────────────────────────

  const commerceFooter = (variant: 'pinned' | 'rail' | 'docked' | 'ledger') => (
    <AlcoveCommerceFooter
      item={item}
      alcoveBg={alcoveBg}
      stockStatus={stockStatus}
      isSoldOut={isSoldOut}
      availabilityContact={availabilityContact}
      grams={grams}
      setGrams={setGrams}
      customMode={customMode}
      setCustomMode={setCustomMode}
      sliderMax={sliderMax}
      presets={presets}
      pricePerGram={pricePerGram}
      rateLabel={rateLabel}
      total={total}
      added={added}
      shareCopied={shareCopied}
      favorited={favorited}
      inSampleCart={inSampleCart}
      isAdmin={isAdmin}
      onEdit={onEdit}
      onTaste={onTaste}
      toggleFavoriteTea={toggleFavoriteTea}
      toggleSampleCart={toggleSampleCart}
      handleShare={handleShare}
      handleAdd={handleAdd}
      formatPrice={resolvedFormatPrice}
      formatPerGram={shopPrice.perGram}
      formatRate={shopPrice.rate}
      formatTotal={formatTotal}
      /* Only on the public path. An admin override formats against its own
         rate table and keeps naming its currency on every figure; the price
         list strips the name only when it is the one naming it, once, in the
         picker beside its heading. */
      formatPlainTotal={formatPrice ? undefined : shopPrice.plainTotal}
      onChooseAmount={variant === 'docked' ? handleChooseAmount : undefined}
      onAdd={variant === 'docked' ? (sellerPack ? handleAdd : handleAddAmount) : undefined}
      onSwapAmount={variant === 'docked' && !sellerPack ? handleSwapAmount : undefined}
      sellerSizes={sellerSizes}
      onOpenOrder={variant === 'docked' ? onOpenOrder : undefined}
      variant={variant}
    />
  );

  const modals = (
    <>
      {shareSheet}
      <SampleModal
        item={item}
        open={sampleModalOpen}
        onClose={() => { if (!sampleSubmitting) setSampleModalOpen(false); }}
        sampleGrams={sampleGrams}
        setSampleGrams={setSampleGrams}
        sampleNote={sampleNote}
        setSampleNote={setSampleNote}
        sampleSubmitting={sampleSubmitting}
        sampleDone={sampleDone}
        sampleError={sampleError}
        onSubmit={handleSampleSubmit}
        isLoggedIn={isLoggedIn}
        pricePerGram={pricePerGram}
        formatTotal={(usd) => resolvedFormatPrice(usd, 1)}
      />
      {customMode && <CustomAmountModal
        onClose={() => setCustomMode(false)}
        sliderMax={sliderMax}
        onConfirm={handleChooseAmount}
        pricePerGram={pricePerGram}
        formatTotal={(g) => resolvedFormatPrice(pricePerGram, g)}
        wholePiece={wholePiece}
        unitGrams={unitGrams}
        byPiece={piecePortions(item, sliderMax).length > 0}
      />}
      {layout === 'card' && <ImageOverlayModal
        open={imageExpanded}
        expandedImageUrl={expandedImageUrl}
        itemName={item.name}
        onClose={() => { setImageExpanded(false); setExpandedImageUrl(null); }}
      />}
    </>
  );

  // 1. Identity: centered serif header, hanzi as real text
  const identityHeader = (
    <div className="relative">
      {isAdmin && onEditProductTasting && (
        <button
          type="button"
          onClick={(e) => { e.stopPropagation(); onEditProductTasting(item); }}
          className="tap-target absolute right-3 top-3 z-10 font-sans text-ui-9 uppercase tracking-[0.15em] text-tea-text-dim transition-colors hover:text-tea-gold"
          aria-label="Edit this tea"
        >
          Edit
        </button>
      )}
      <AlcoveIdentityHeader {...identity} variant="plain" />
    </div>
  );

  // 2. Facts ledger: what the shop and the wisdom base together know.
  //
  // One row read as an accident rather than as restraint: a tea with no
  // recorded year and no liquor colour showed Origin alone under a heading.
  // The wisdom base already holds the elevation of the place this tea comes
  // from, written once and improving on every tea the day it is corrected, so
  // the ledger asks it rather than leaving the space empty. Its own label
  // comes through with it, because a county elevation and a tea-growing
  // elevation are not the same claim and the base is careful about which it
  // is offering.
  const regionFields = teaRegionFields(item);
  const { region: ledgerRegion, elevation: ledgerElevation } = regionFields;

  const factsLedger = (
    <AlcoveFactsLedger
      origin={item.origin}
      harvest={item.year}
      liquorTermId={liquorTermId}
      elevation={ledgerElevation}
      forestCover={ledgerRegion?.forestCover}
      treeCharacter={ledgerRegion?.treeCharacter}
    />
  );

  // 3. Gallery band
  const gallery = productGallery(item, layout);

  // What the wisdom base can resolve from this product's own fields.
  const referenceProduct: TeaReferenceProduct = {
    name: item.name,
    variant: item.variant,
    chineseName: item.chineseName,
    origin: item.origin,
    cultivar: item.cultivar,
    type: item.type,
    year: item.year,
  };
  const { catalogue: referenceCatalogue } = useTeaReferenceCatalogue(layout === 'page' && item.category === 'tea');
  // Background research belongs to the admin card. Public cup terms require an authored lot tasting.
  const potentialResearch = item.category === 'tea' && layout === 'card' && isAdmin && !wisdomPilot
    ? resolveProductResearch(referenceProduct)
    : null;
  const listingFacts = wisdomListing.facts ?? listingFactsFromInventoryItem(item);
  const namedTeaId = listingFacts.namedTeaId;
  const namedTeaState = useQuery({
    queryKey: ['wisdom-public-state', 'named_tea', namedTeaId],
    queryFn: () => wisdomRelationsApi.publicState({ nodeType: 'named_tea', nodeId: namedTeaId! }),
    enabled: layout === 'page' && item.category === 'tea' && Boolean(namedTeaId),
    staleTime: 0,
    refetchOnMount: 'always',
    gcTime: 0,
  });
  const publicFacts = namedTeaState.isSuccess && !namedTeaState.isFetching && namedTeaState.data.is_public
    ? listingFacts : { ...listingFacts, namedTeaId: undefined };
  // The tea's one composed entry: the preview supplies a draft; the live shop shows
  // an approved entry, except on a confirmed named tea, whose sourced history leads.
  // A named tea's history stays hidden until its Wisdom page is known to be public.
  // An entry that carries that history therefore shows only once that is confirmed;
  // an entry without it gives way to the sourced history passages when they can show.
  const approvedEntry = GENERATED_ENTRIES[item.id];
  const entryCarriesNamedHistory = Boolean(namedTeaId && approvedEntry
    && entryClaimUses(approvedEntry).some(id => id.startsWith(`${namedTeaId}:`)));
  const approvedForPage = entryCarriesNamedHistory
    ? (publicFacts.namedTeaId ? approvedEntry : undefined)
    : (publicFacts.namedTeaId ? undefined : approvedEntry);
  const teaPage = layout === 'page' && item.category === 'tea';
  const written = teaPage ? wisdomListing.composed ?? approvedForPage : undefined;
  const entryClaims = wisdomListing.composed ? wisdomListing.claims : GENERATED_CLAIMS;
  const wisdomPassages = teaPage && !written
    ? resolveListingPassages(publicFacts, wisdomListing.claims, wisdomListing.publicPages)
    : EMPTY_LISTING_PASSAGES;
  const composed = written ?? (teaPage ? entryFromWords(item, wisdomPassages.passages.map(passage => passage.claim.claimId)) : undefined);

  // 4. Character: exact product tasting and cited shared potential remain separate.
  const characterBand = (
    <AlcoveCharacterBand
      item={item}
      legacyNotes={notes}
      onTermClick={onTermClick}
      potentialResearch={wisdomPassages.styleReferences.length ? null : potentialResearch}
      onTaste={layout === 'page' ? (tastingEntry ? onTaste : undefined) : onTaste}
      tastingEntry={tastingEntry}
      impressions={impressions}
      verifiedOnly={layout === 'page' || !isAdmin}
      journalElsewhere={layout === 'page'}
      part={layout === 'page' ? 'rest' : undefined}
    />
  );
  const fineLeafFolio = layout === 'page' && item.id === FINE_LEAF_FOLIO_ID
    && !privatePreview && linkFooter === undefined && publicHref !== null;
  // Notes on the page: his own, then the guests' quotes he approved, above the facts (Adrian, 2026-12-11).
  const ownTasting = layout === 'page' ? (
    <AlcoveCharacterBand item={item} legacyNotes={notes} onTermClick={onTermClick} impressions={impressions}
      journalElsewhere part="lot" framedByline={fineLeafFolio} />
  ) : undefined;

  // 5. About this tea: story + terroir + craft as one reading chapter
  // A composed entry speaks for the introduction, lore, terroir and processing.
  const reading = teaReading(composed ? { ...item, description: '', lore: '', terroir: '', processingNotes: '' } : item, layout);

  /**
   * 6. The plant and the maker: what the wisdom base knows.
   *
   * Not the shop's voice. Every fact here is written once in the wisdom base
   * and improves on every product the day it is corrected, which is why it sits
   * apart from Adrian's own words in the About chapter above.
   *
   * The card and the page render the same block, because a quick view that
   * omits the plant is not a quicker view of the page, it is a poorer document
   * about the same tea. Both render nothing when the base knows nothing, which
   * is the common case for a garden tea sold under the shop's own name and is
   * correct.
   *
   * No brewing table: the old one came from a per-tea-TYPE lookup, so every
   * oolong in the shop claimed the same water, steep, leaf, vessel and
   * infusion count regardless of what the leaf actually wanted. A number that
   * is not about this tea does not belong on this tea's page.
   */
  const referenceSection = (
    <div className="alcove-body-section mt-7">
      <TeaReference product={referenceProduct} />
    </div>
  );

  /**
   * Follow the thread.
   *
   * The page used to stop dead at the end of the last chapter. These are the
   * threads this tea is actually on, each one a real filter on the shop rather
   * than a decorative tag: where it comes from, what it is, and the one taste
   * word the reader is most likely to be chasing. Nothing here is invented, so
   * a tea with no recorded taste simply shows fewer threads.
   */
  const shopStoreSlug = new URLSearchParams(search).get('store')?.trim() || useAppStore.getState().shopStoreSlug;
  const shelf = shelfOf(item, shopStoreSlug);
  const threadBase = `${shelf}${shelf.includes('?') ? '&' : '?'}`;
  const threadOriginName = (item.origin ?? '').split(',')[0]?.trim();
  const firstFlavor = item.tastingSource === 'owner' ? item.tasting?.flavor?.[0] : undefined;
  const threads = [
    ...(threadOriginName ? [{ key: 'origin', label: `More from ${threadOriginName}`, href: `${threadBase}origin=${encodeURIComponent(threadOriginName)}` }] : []),
    ...(teaType && !identity.ownKind ? [{ key: 'type', label: `Other ${teaType.toLowerCase()}`, href: `${threadBase}type=${encodeURIComponent(teaType)}` }] : []),
    ...(firstFlavor ? [{ key: 'flavor', label: resolveTermLabel(firstFlavor), href: `${threadBase}flavor=${encodeURIComponent(firstFlavor)}` }] : []),
  ];

  /* The threads open the footer, in the footer's own type (FooterOpening). */
  const threadSection = threads.length > 0
    // Each link tells the shop where it came from, so the shelf can say what it shows and lead back (Adrian, 2026-12-16).
    ? <FooterOpening label="Follow the thread" links={threads.map(t => ({ label: t.label, to: t.href, state: { threadFrom: { id: item.id, name: hasOwnGivenName(identity.givenName, identity.productName) ? identity.givenName : identity.productName }, threadLabel: t.label } }))} />
    : null;

  // 7. From the table: impression, events, journal, tasting count
  const tableSection = (
    <AlcoveTableSection
      events={productEvents ?? []}
      sits={teaSits?.sits}
      relatedArticles={relatedArticles}
      tastingCount={tastingCount}
    />
  );

  // ── Page layout: the "quiet page" at /shop/product/:id on cold loads ─────
  if (layout === 'page') {
    return (
      <ProductDetailLayout
        identity={identity}
        gallery={gallery}
        descriptiveGrade={fineLeafFolio ? 'Fine Leaf' : undefined}
        actions={wisdomPilot?.externalReference ? undefined : { productId: item.id, name: item.category === 'tea' ? item.name : undefined, label: 'Your tea actions',
          // A tea's tasting lives in its facts box (TeaCup); other pieces keep it in the ribbon.
          onTaste: item.category === 'tea' ? undefined : onTaste && (() => onTaste(item, 'notes')),
          onEdit: isAdmin && onEditProductTasting ? () => onEditProductTasting(item) : undefined }}
        facts={teaFacts(item, referenceCatalogue, regionFields, shopStoreSlug, {
          passages: wisdomPassages.passages, grade: publicFacts.grade, namedTeaId: publicFacts.namedTeaId, search,
        })}
        factsTitle="Provenance"
        history={<>
          {composed
            ? <AlcoveComposedEntry entry={composed} claims={entryClaims} pieceLine={oldPieceLine(item)} />
            : <AlcoveWisdomPassages listing={wisdomPassages} />}
        </>}
        order={privatePreview && !privatePreview.countKnown ? undefined
          : linkFooter !== undefined ? linkFooter ?? undefined
          : wisdomPilot?.externalReference || item.ordersPaused ? undefined : commerceFooter('docked')}
        ledger={privatePreview || linkFooter !== undefined || wisdomPilot?.externalReference || item.ordersPaused ? undefined : commerceFooter('ledger')}
        privatePreview={Boolean(privatePreview)}
        teaOrder
        tasting={characterBand}
        ownTasting={ownTasting}
        cup={item.category === 'tea' ? <TeaCup item={item} written={Boolean(tastingEntry)}
          onTaste={wisdomPilot?.externalReference || !onTaste ? undefined : () => onTaste(item, 'notes')}
          favourite={wisdomPilot?.externalReference || privatePreview ? undefined : <FavouriteButton productId={item.id} name={item.name} icon={<Heart aria-hidden="true" className="tea-cup__icon" size={18} strokeWidth={1.1} />} />}
          share={wisdomPilot?.externalReference || privatePreview || publicHref === null ? undefined : <Button variant="quiet" onClick={handleShare}><Share aria-hidden="true" className="tea-cup__icon" size={18} strokeWidth={1.1} />{shareCopied ? 'Copied' : 'Share'}</Button>} /> : undefined}
        reading={reading}
        related={<>
          {composed && !privatePreview && (
            <Suspense fallback={null}><WebCorner at={`t:${item.id}`} className="alcove-body-section mt-7" /></Suspense>
          )}
          {!privatePreview && linkFooter === undefined && publicHref !== null && item.seller && <AlsoFrom item={item} />}
          {tableSection}{threadSection}
        </>}
        styleReference={<AlcoveWisdomStyleReferences listing={wisdomPassages} />}
        soldOut={isSoldOut && !item.ordersPaused && (!privatePreview || privatePreview.countKnown)}
        modals={privatePreview ? shareSheet : modals}
      />
    );
  }

  // ── Card layout: the modal quiet card ────────────────────────────────────
  return (
    <AlcoveShell
      alcoveBg={alcoveBg}
      chineseCharacters=""
      warmthRGB={warmthRGB}
      scrollRef={scrollRef}
      showFade={showFade}
      commerceFooter={linkFooter !== undefined ? linkFooter : commerceFooter('pinned')}
      modals={modals}
    >
      {identityHeader}
      {factsLedger}
      <AlcoveGallery {...gallery} layout="card" onExpandImage={url => { setExpandedImageUrl(url); setImageExpanded(true); }} />
      {characterBand}
      <AlcoveAboutSection reading={reading} />
      {referenceSection}
      {tableSection}

      {/* Breathing room above the pinned commerce footer */}
      <div aria-hidden="true" className="h-6" />
    </AlcoveShell>
  );
};
