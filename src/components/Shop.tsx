import React, { useState, useEffect, useMemo, useCallback, useRef, lazy, Suspense } from 'react';
import { Helmet } from 'react-helmet-async';
import { useLocation, useSearchParams, type Location } from 'react-router-dom';
import { resolveTermLabel } from '../data/tastingTaxonomy';
import { PRODUCT_PATH_RE } from '../hooks/useProductModalRoute';
import { useQuery } from '@tanstack/react-query';

import { Check, ChevronDown } from 'lucide-react';
import { InventoryItem, Account } from '../types';
import { CollectionTab } from './shop/CollectionTab';
import { CurrencySelect } from './shop/CurrencySelect';
import { TeaInventory } from './TeaInventory';
import { NotchPreview, ShopBar, ShopBarHeadContext, readShopBarVariant, type ShopBarHead } from './shop/ShopBar';
import { TeawareCatalog } from './TeawareCatalog';
import { PageHeader } from './shared/PageHeader';
import { PageHeaderTabs } from './shared/PageHeaderTabs';
import { Icons } from './Icons';
import { STARTER_TEA_SETS, STARTER_TEAWARE_SETS } from '../constants';
import { AnchoredMenu } from './shared/AnchoredMenu';
import { SectionSkeleton } from './shared/SectionSkeleton';
import { resolvePublicSetItems } from './shop/setContents';
import { SetLedger } from './shop/SetLedger';
import { useShopPrice } from './shop/shopPrice';
import { quoteForDisplay } from '../lib/teaPricing';
import { useAdminOverlay } from '../hooks/useAdminOverlay';
import { useScrollRestoration } from '../hooks/useScrollRestoration';
import { useProducts, useRates } from '../admin/hooks/useAdminData';
import { ToastProvider } from '../admin/components/Toast';
import { selectIsOwnerTier, useAppStore } from '../lib/store';
import { fetchNetworkStores } from '../lib/storefrontApi';
import { resolveInventoryStoreSlug } from '../lib/publicProductNavigation';
import { Button } from './shared/Button';
import { productToInventoryItem } from '../admin/utils';
import { useStockGalleryCovers } from './shop/useStockGalleryPreviews';

import type { StarterSet } from '../types';
import type { Product } from '../admin/types';
import { api } from '../lib/api';
import { buildProductUpdatePayload } from '../admin/productUpdatePayload';

const UnpublishedShop = lazy(() => import('./shop/UnpublishedShop'));
const AddProductModal = lazy(() => import('../admin/components/AddProductModal').then(m => ({ default: m.AddProductModal })));
const ProductEditPanel = lazy(() => import('../admin/components/ProductEditPanel').then(m => ({ default: m.ProductEditPanel })));

type ShopTab = 'collection' | 'tea' | 'teaware' | 'sets';

interface ShopProps {
  teaInventory: InventoryItem[];
  teawareInventory: InventoryItem[];
  onAddToCart: (item: InventoryItem, qty: number, total: number) => void;
  cartItemCount?: number;
  onCartClick?: () => void;
  onAccountClick?: () => void;
  isLoading?: boolean;
  isError?: boolean;
  error?: Error | null;
  onRetry?: () => void;
  modalLocation?: Location;
}

// Text only. Four glyphs above four words said nothing the words did not, and
// the icon carried no state the active underline was not already carrying.
const ALL_TABS = [
  { id: 'tea', label: 'Tea' },
  { id: 'teaware', label: 'Teaware' },
  { id: 'sets', label: 'Sets' },
  { id: 'collection', label: 'Liked' },
];

// Teaware and Sets are paused until there is something to put in them
// (Adrian, 2026-09-28; the reminder to bring them back is in TODO.md). They
// are hidden, not deleted, and the browser test server shows them so the
// specs that cover them keep running.
const PAUSED_TABS = new Set(['teaware', 'sets']);
const SHOW_PAUSED_TABS = import.meta.env.VITE_SHOP_SHOW_PAUSED_TABS === '1';
const TABS = SHOW_PAUSED_TABS ? ALL_TABS : ALL_TABS.filter(tab => !PAUSED_TABS.has(tab.id));
const PREVIEW_TABS = ALL_TABS.filter(tab => tab.id === 'tea' || tab.id === 'teaware');
/* Round two of the top-bar preview (`?bar=4|5|6`) shows Teaware beside Tea and Liked. */
const BAR_TABS = ALL_TABS.filter(tab => tab.id !== 'sets');
const barShowsTeaware = (params: URLSearchParams) => (readShopBarVariant(params) ?? 0) >= 4;
const EMPTY_PRODUCTS: Product[] = [];

export const Shop: React.FC<ShopProps> = ({
  teaInventory,
  teawareInventory,
  onAddToCart,
  cartItemCount = 0,
  onCartClick,
  onAccountClick,
  isLoading,
  isError,
  error,
  onRetry,
  modalLocation,
}) => {
  /* The tab lives in the address. It used to be local state, which was fine
     while opening a tea kept the shop mounted underneath as a modal: coming
     back restored everything because nothing had unmounted. Opening a tea is a
     real navigation now, so anyone who browsed Teaware, opened a piece and
     pressed Back landed on Tea and lost their place. Written with replace, so
     switching tabs never adds a history step of its own. */
  const [activeTab, setActiveTabState] = useState<ShopTab>(() => {
    const params = new URLSearchParams(window.location.search);
    const fromUrl = params.get('tab');
    const known = fromUrl === 'teaware' || fromUrl === 'sets' || fromUrl === 'collection';
    const tabs = params.get('visibility') === 'unpublished' ? PREVIEW_TABS : barShowsTeaware(params) ? BAR_TABS : TABS;
    return known && tabs.some(tab => tab.id === fromUrl) ? fromUrl : 'tea';
  });
  const [isAddingToCart, setIsAddingToCart] = useState<Record<string, boolean>>({});
  const [addedProductId, setAddedProductId] = useState<string | null>(null);
  const [storePickerOpen, setStorePickerOpen] = useState(false);
  // The page scrolls on the window, not on a container. The list used to sit in
  // an overflow-y-auto div that never actually scrolled (nothing capped its
  // height), which made it the scrollport for the sticky filter band: the band
  // then offset itself by the header's height INSIDE that div, never stuck,
  // and sat permanently 50px down over the first type heading ("Red"), at
  // every width. Restoring on the window is also the only mode that restored.
  useScrollRestoration('scroll-shop', { useWindow: true });

  const shopStoreSlug = useAppStore(state => state.shopStoreSlug);
  const setShopStoreSlug = useAppStore(state => state.setShopStoreSlug);

  // URL param support: ?store=slug overrides persisted selection
  const [searchParams, setSearchParams] = useSearchParams();

  const setActiveTab = useCallback((tab: ShopTab) => {
    setActiveTabState(tab);
    setSearchParams(prev => {
      const next = new URLSearchParams(prev);
      if (tab === 'tea') next.delete('tab');
      else next.set('tab', tab);
      return next;
    }, { replace: true });
  }, [setSearchParams]);
  const urlStore = searchParams.get('store');
  useEffect(() => {
    if (urlStore && urlStore !== shopStoreSlug) {
      setShopStoreSlug(urlStore);
      // Clean the param from URL after applying
      searchParams.delete('store');
      setSearchParams(searchParams, { replace: true });
    }
  }, [urlStore]); // eslint-disable-line react-hooks/exhaustive-deps

  /**
   * Threads from a product page: ?origin=, ?type=, ?flavor=, ?feel=.
   *
   * The product page has linked here with flavor and feel for a long time and
   * nothing read them, so every taste word on a tea was a link to an unfiltered
   * shop. These are exact matches against what the record holds, not a search:
   * a thread either lands on teas that share the thing or it lands nowhere, and
   * landing nowhere says so rather than quietly showing everything.
   */
  const threadOrigin = searchParams.get('origin');
  const threadType = searchParams.get('type');
  // ?type= may name several types, comma-separated (the quiz's "Teas to try").
  const threadTypes = threadType ? threadType.split(',').map(t => t.trim().toLowerCase()).filter(Boolean) : [];
  const threadFlavor = searchParams.get('flavor');
  const threadFeel = searchParams.get('feel');
  const thread = threadOrigin ?? threadType ?? threadFlavor ?? threadFeel;

  const threadLabel = threadOrigin
    ? `From ${threadOrigin}`
    : threadType
      ? `${threadType.split(',').map(t => t.trim()).filter(Boolean).join(' or ')} tea`
      : threadFlavor
        ? resolveTermLabel(threadFlavor)
        : threadFeel
          ? resolveTermLabel(threadFeel)
          : '';

  const clearThread = () => {
    const next = new URLSearchParams(searchParams);
    for (const key of ['origin', 'type', 'flavor', 'feel']) next.delete(key);
    setSearchParams(next, { replace: true });
  };

  // Product URLs are handled by real routing now: grid taps push
  // /shop/product/:id with background state (modal over this component) and
  // cold loads render the standalone ProductPage. There is no ?product= param
  // anymore. One reload edge remains: history state survives a reload, so this
  // component can mount while a product modal route is active. Make sure the
  // tab that owns the product is the one mounted, or the modal cannot open.
  const scopedLocation = useLocation();
  const pathname = modalLocation?.pathname ?? scopedLocation.pathname;
  useEffect(() => {
    const match = PRODUCT_PATH_RE.exec(pathname);
    if (!match) return;
    const productId = decodeURIComponent(match[1]);
    const inTea = teaInventory.some(i => i.id === productId);
    const inWare = teawareInventory.some(i => i.id === productId);
    const tabShowsIt =
      activeTab === 'collection' ? (inTea || inWare)
        : activeTab === 'tea' ? inTea
          : activeTab === 'teaware' ? inWare
            : false;
    if (tabShowsIt) return;
    if (inTea) setActiveTab('tea');
    else if (inWare) setActiveTab('teaware');
  }, [pathname, teaInventory, teawareInventory]); // eslint-disable-line react-hooks/exhaustive-deps

  // Fetch available stores
  const { data: networkStores = [] } = useQuery<Account[]>({
    queryKey: ['network', 'stores'],
    queryFn: fetchNetworkStores,
    staleTime: 1000 * 60 * 30,
  });

  const activeStore = networkStores.find(s => s.slug === shopStoreSlug) || networkStores[0];
  const activeStoreLabel = activeStore?.location_city || activeStore?.name || 'Bali';

  /**
   * The recently-viewed strip quotes what the grid above it quotes.
   *
   * Round seven left two dollar-only surfaces behind, and both were in this
   * file's blast radius: the tea grid's price column and this strip. A reader
   * set to Rupiah saw the same tea priced in two currencies within one scroll,
   * which reads as a bug about the tea rather than a gap in the sweep.
   */
  const shopPrice = useShopPrice();
  const { favoriteTeas, toggleFavoriteTea } = useAppStore();
  const savedSetIds = useMemo(() => new Set(favoriteTeas), [favoriteTeas]);

  // Admin overlay state
  const { isAdmin, productMap, refetchProducts } = useAdminOverlay();
  const sessionReady = useAppStore(state => state.isSessionReady && Boolean(state.authUser));
  const ownerTier = useAppStore(selectIsOwnerTier);
  const accountSlug = useAppStore(state => state.memberships.find(member => member.account_id === state.activeAccountId)?.slug
    ?? state.activeAccount?.slug);
  const canReview = sessionReady && (isAdmin || ownerTier) && accountSlug === resolveInventoryStoreSlug(searchParams, shopStoreSlug);
  const showUnpublished = canReview && searchParams.get('visibility') === 'unpublished';
  const unpublishedStock = useProducts({ enabled: showUnpublished });
  const selectedDraft = showUnpublished ? searchParams.get('draft') : null;
  const tabs = showUnpublished ? PREVIEW_TABS : barShowsTeaware(searchParams) ? BAR_TABS : TABS;
  const browseTab = tabs.some(tab => tab.id === activeTab) ? activeTab : 'tea';
  const unpublishedProducts = useMemo(() => (unpublishedStock.data ?? EMPTY_PRODUCTS).filter(product =>
    product.status !== 'Archived' && (product.status === 'Draft' || !product.isPublic || !product.shownInShop)),
  [unpublishedStock.data]);
  const coverIds = useMemo(() => unpublishedProducts
    .filter(product => (product.type === 'Teaware') === (browseTab === 'teaware'))
    .map(product => product.id), [unpublishedProducts, browseTab]);
  const covers = useStockGalleryCovers(showUnpublished, coverIds);
  const previewInventory = useMemo(() => {
    const tea: InventoryItem[] = [];
    const teaware: InventoryItem[] = [];
    for (const product of unpublishedProducts) {
      const item = {
        ...productToInventoryItem(product),
        name: product.givenName || product.productName,
        subcategory: product.teawareCategory,
        image: covers[product.id] || product.imageUrl || '',
        tastingSource: product.tastingSource,
        isCurated: product.isCurated,
        moodTags: product.moodTags,
        flavorTags: product.flavorTags,
        cost_price: '',
      };
      (item.category === 'ware' ? teaware : tea).push(item);
    }
    return { tea, teaware };
  }, [unpublishedProducts, covers]);
  const browseTea = showUnpublished ? previewInventory.tea : teaInventory;
  const browseTeaware = showUnpublished ? previewInventory.teaware : teawareInventory;
  const browseLoading = showUnpublished ? unpublishedStock.isPending : isLoading;
  const browseError = showUnpublished ? unpublishedStock.isError : isError;
  const browseRetry = showUnpublished ? () => { void unpublishedStock.refetch(); } : onRetry;
  const browseErrorMessage = showUnpublished ? unpublishedStock.error?.message : error?.message;
  const threadedTea = useMemo(() => {
    if (!thread) return browseTea;
    return browseTea.filter(item => {
      if (threadOrigin && !(item.origin ?? '').toLowerCase().includes(threadOrigin.toLowerCase())) return false;
      if (threadTypes.length && !threadTypes.includes((item.type ?? '').toLowerCase())) return false;
      if (threadFlavor && !(item.tasting?.flavor ?? []).includes(threadFlavor)) return false;
      if (threadFeel && !(item.tasting?.feeling ?? []).includes(threadFeel)) return false;
      return true;
    });
  }, [browseTea, thread, threadOrigin, threadType, threadFlavor, threadFeel]); // eslint-disable-line react-hooks/exhaustive-deps

  const browseScroll = useRef<number | null>(null);
  useEffect(() => {
    if (selectedDraft) window.scrollTo(0, 0);
    else if (showUnpublished && browseScroll.current !== null) {
      window.scrollTo(0, browseScroll.current);
      browseScroll.current = null;
    }
  }, [selectedDraft, showUnpublished]);

  const setReviewMode = (unpublished: boolean) => {
    const next = new URLSearchParams(searchParams);
    if (unpublished) next.set('visibility', 'unpublished');
    else next.delete('visibility');
    next.delete('draft');
    const nextTabs = unpublished ? PREVIEW_TABS : TABS;
    if (!nextTabs.some(tab => tab.id === activeTab)) {
      next.delete('tab');
      setActiveTabState('tea');
    }
    browseScroll.current = null;
    setSearchParams(next, { replace: true });
  };
  const openDraft = (draftId: string | null) => {
    const next = new URLSearchParams(searchParams);
    if (draftId) {
      browseScroll.current = window.scrollY;
      next.set('draft', draftId);
    } else next.delete('draft');
    setSearchParams(next, { replace: !draftId });
  };
  const openPreview = showUnpublished ? (item: InventoryItem) => openDraft(item.id) : undefined;
  const { data: rates = [] } = useRates();
  const [editing, setEditing] = useState<{ product: Product; draft: boolean } | null>(null);
  const editingProduct = editing && (editing.draft ? selectedDraft === editing.product.id : isAdmin)
    ? editing.product
    : null;
  const editDraft = (product: Product) => {
    if (selectedDraft === product.id) setEditing({ product, draft: true });
  };
  const [showCreateModal, setShowCreateModal] = useState(false);

  const handleAdminEdit = (itemId: string) => {
    const product = productMap.get(itemId);
    if (product) setEditing({ product, draft: false });
  };

  const handleAddToCart = (item: InventoryItem, qty: number, total: number) => {
    onAddToCart(item, qty, total);
    setAddedProductId(item.id);
    setTimeout(() => setAddedProductId(null), 1500);
  };

  const allInventory = useMemo(
    () => [...teaInventory, ...teawareInventory],
    [teaInventory, teawareInventory],
  );

  const collectionInventory = allInventory;

  const handleAddStarterSet = async (set: StarterSet) => {
    setIsAddingToCart(prev => ({ ...prev, [set.id]: true }));
    await new Promise(resolve => setTimeout(resolve, 300));
    set.items.forEach(({ itemId, quantity }) => {
      const item = allInventory.find(inv => inv.id === itemId);
      if (item && item.stock_g > 0) {
        if (item.category === 'tea') {
          // The same curve the ladder, the cart and the order total read,
          // for the weight this set item actually names (falling back to
          // 50g, the same default the "what's inside" list already shows).
          // Multiplying price per gram by the weight directly used to skip
          // the $2 handling fee, so a set silently undercharged for every
          // tea in it, and the "you save" comparison beside it overstated
          // the saving by the same amount.
          const pricePerGram = parseFloat(item.price_per_gram || '0');
          const quote = quoteForDisplay(pricePerGram, quantity || 50, {
            form: item.form,
            pieceWeightG: item.pieceWeightG,
            soldInWholeUnits: item.soldInWholeUnits,
            stockG: item.stock_g,
          });
          onAddToCart(item, quote.grams, Math.ceil(quote.totalUsd));
        } else {
          // price_50g is per-unit price for teaware (legacy field name).
          // Teaware carries no handling fee: it prices per piece with
          // freight already inside that price.
          const units = quantity || 1;
          const pricePerUnit = parseFloat(item.price_50g || '0');
          onAddToCart(item, units, pricePerUnit * units);
        }
      }
    });
    setIsAddingToCart(prev => ({ ...prev, [set.id]: false }));
    setAddedProductId(set.id);
    setTimeout(() => setAddedProductId(null), 1500);
  };

  // Calculate "retail" total from individual item prices. Reads through the
  // same quote the cart above now does, so the "you save" comparison names
  // an honest saving instead of a strikethrough price that leaves out what
  // buying each tea separately would actually cost.
  const calcRetailTotal = (set: StarterSet): number => {
    let total = 0;
    set.items.forEach(({ type, itemId, quantity }) => {
      const item = allInventory.find(inv => inv.id === itemId);
      if (item) {
        if (type === 'tea') {
          const pricePerGram = parseFloat(item.price_per_gram || '0');
          total += quoteForDisplay(pricePerGram, quantity || 50, {
            form: item.form,
            pieceWeightG: item.pieceWeightG,
            soldInWholeUnits: item.soldInWholeUnits,
            stockG: item.stock_g,
          }).totalUsd;
        } else {
          // price_50g is per-unit price for teaware (legacy field name)
          total += parseFloat(item.price_50g || '0') * (quantity || 1);
        }
      }
    });
    return Math.round(total);
  };

  // The sets sit on the tea shelf's row like the other two tabs. The page
  // already gives 16px on a phone, so the wrapper adds a gutter only from md.
  const renderSets = () => (
    <div className="max-w-full mx-auto pt-4 md:px-4 animate-[fadeIn_0.5s_ease-out]">
      {STARTER_TEA_SETS.length === 0 && STARTER_TEAWARE_SETS.length === 0 ? (
        <div className="flex flex-col items-center text-center max-w-sm mx-auto py-20 px-6">
          <Icons.Box className="w-7 h-7 text-tea-text-dim" strokeWidth={1.25} />
          <h3 className="font-display text-ui-17 text-tea-text mt-4">Nothing here yet</h3>
          <p className="text-ui-12 text-tea-text-sec leading-relaxed mt-2">
            Try a different filter, or explore the full catalog.
          </p>
        </div>
      ) : (
        <SetLedger
          groups={[
            { label: 'Tea Sets', sets: STARTER_TEA_SETS },
            { label: 'Teaware Sets', sets: STARTER_TEAWARE_SETS },
          ]}
          resolveItems={set => resolvePublicSetItems(set, allInventory)}
          retailTotal={calcRetailTotal}
          formatPrice={shopPrice.total}
          savedIds={savedSetIds}
          onToggleSave={toggleFavoriteTea}
          onAddSet={handleAddStarterSet}
        />
      )}
    </div>
  );

  /* The top-bar preview: `?bar=1|2|3` draws one of the three candidate bars in
     place of the header and the toolbar; with no `bar` the page is today's.
     `&owner=1` (dev server only) shows the owner's Published / Unpublished
     control without signing in, for screenshots; it changes nothing else. */
  const barVariant = readShopBarVariant(searchParams);
  const barReview = canReview || (import.meta.env.DEV && searchParams.get('owner') === '1');
  const barHead: ShopBarHead | null = barVariant && !selectedDraft ? {
    variant: barVariant,
    // Bar 7 calls the Liked shelf Saved, after the Save on each tile that fills it.
    tabs: barVariant === 7 ? tabs.map(tab => (tab.id === 'collection' ? { ...tab, label: 'Saved' } : tab)) : tabs,
    activeTab: browseTab,
    onTab: tabId => setActiveTab(tabId as ShopTab),
    review: barReview ? { unpublished: showUnpublished, set: setReviewMode } : undefined,
    cart: showUnpublished || !onCartClick ? undefined : { count: cartItemCount ?? 0, open: onCartClick },
    stores: networkStores.length > 1 ? {
      options: networkStores.map(store => ({ id: store.slug, label: store.location_city || store.name })),
      active: shopStoreSlug || 'teajia-bali',
      label: activeStoreLabel,
      pick: slug => setShopStoreSlug(slug === 'teajia-bali' ? null : slug),
    } : undefined,
  } : null;
  const teaShelfShown = !browseError && !(browseLoading && browseTea.length === 0) && browseTab === 'tea';
  const wareShelfShown = !browseError && !(browseLoading && browseTeaware.length === 0) && browseTab === 'teaware';

  // No fade in: after the loader, a page rising from nothing read as the
  // section loading again (Adrian, 2026-11-29).
  return (
    <ShopBarHeadContext.Provider value={barHead}>
      {import.meta.env.DEV && searchParams.get('notch') === '1' && <NotchPreview />}
    <div className="flex flex-col flex-1 bg-tea-bg">
      <Helmet>
        <title>Shop · Teajia</title>
        <meta name="description" content="Browse curated fine teas and teaware. Oolongs, pu-erh, greens, whites, and handmade vessels, sourced directly from farmers and artisans." />
      </Helmet>
      {!selectedDraft && !barHead && <PageHeader
        title="Shop"
        subtitle="Sourced by hand, one lot at a time."
        gutter="mx-3 md:mx-4"
        onCartClick={showUnpublished ? undefined : onCartClick}
        /* No magnifier and no table on this header. The shop's own body carries
           a search field forty pixels below this row, and the navigation at the
           foot of the screen carries both search and the table, so drawing them
           here is the same door three times and it costs the currency control
           the room to be seen. The order stays: it is the only one of the three
           the shop itself is about. */
        showSearch={false}
        cartItemCount={showUnpublished ? 0 : cartItemCount}
        rightContent={
          <div className="flex items-center gap-1">
            <CurrencySelect />
            {networkStores.length > 1 ? (
              <AnchoredMenu
                align="right"
                width={180}
                className="!bg-tea-elevated"
                role="listbox"
                open={storePickerOpen}
                onOpenChange={setStorePickerOpen}
                trigger={(props) => (
                  <button
                    {...props}
                    type="button"
                    aria-label={`Choose store, currently ${activeStoreLabel}`}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-ui-12 text-tea-text-sec hover:text-tea-text hover:bg-tea-accent-sub transition-colors"
                  >
                    <Icons.Location className="w-3.5 h-3.5 text-tea-text-sec" />
                    <span className="tracking-wide">{activeStoreLabel}</span>
                    <ChevronDown className={`w-3 h-3 transition-transform ${storePickerOpen ? 'rotate-180' : ''}`} />
                  </button>
                )}
              >
                {(close) => (
                  <>
                    {networkStores.map(store => {
                      const isActive = store.slug === (shopStoreSlug || 'teajia-bali');
                      return (
                        <button
                          type="button"
                          key={store.slug}
                          role="option"
                          aria-selected={isActive}
                          onClick={() => {
                            setShopStoreSlug(store.slug === 'teajia-bali' ? null : store.slug);
                            close();
                          }}
                          className={`w-full text-left px-3 py-2 flex items-center gap-2.5 text-ui-13 transition-colors ${
                            isActive
                              ? 'text-tea-text bg-tea-accent-sub'
                              : 'text-tea-text hover:bg-tea-accent-sub'
                          }`}
                        >
                          <Icons.Location className="w-3.5 h-3.5 shrink-0 text-tea-text-dim" />
                          <div className="flex-1 min-w-0">
                            <div className="truncate text-ui-13">{store.location_city || store.name}</div>
                            {store.location_country && (
                              <div className="text-ui-10 text-tea-text-dim truncate">{store.location_country}</div>
                            )}
                          </div>
                          {isActive && <Check className="w-3.5 h-3.5 text-tea-gold shrink-0" aria-hidden="true" />}
                        </button>
                      );
                    })}
                  </>
                )}
              </AnchoredMenu>
            ) : null}
          </div>
        }
      >
        <PageHeaderTabs
          tabs={tabs}
          activeTab={browseTab}
          onChange={(tabId) => setActiveTab(tabId as ShopTab)}
          fit
          hairlines={false}
          gutter="mx-3 md:mx-4"
        />
        {barReview && (
          <div role="group" aria-label="Shop visibility" className="mx-3 flex flex-wrap gap-1 px-4 py-2 md:mx-4 md:px-6 lg:px-10">
            <Button type="button" variant="chip" size="sm" aria-pressed={!showUnpublished} onClick={() => setReviewMode(false)}>Published</Button>
            <Button type="button" variant="chip" size="sm" aria-pressed={showUnpublished} onClick={() => setReviewMode(true)}>Unpublished</Button>
          </div>
        )}
      </PageHeader>}

      {/* Content */}
      {/*
        CartToast positioning note (#cart-toast-overlap):
        CartToast lives at src/components/shared/CartToast.tsx and is already
        positioned at bottom-[calc(52px+env(safe-area-inset-bottom,0px)+1rem)] on
        mobile and lg:bottom-8 lg:right-8 on desktop. The bottom tab bar is 56px
        (h-14) + safe area. If the tab bar height ever changes, update CartToast to:
          mobile: bottom-[calc(56px+env(safe-area-inset-bottom,0px)+12px)]
          desktop: bottom-4 right-4
      */}
      {selectedDraft && (
        <Suspense fallback={<SectionSkeleton variant="shop" />}>
          <UnpublishedShop products={unpublishedProducts}
            pending={unpublishedStock.isPending} failed={unpublishedStock.isError}
            onRetry={() => { void unpublishedStock.refetch(); }}
            draftId={selectedDraft} openDraft={openDraft} onEdit={editDraft} />
        </Suspense>
      )}
      <div className={selectedDraft ? 'hidden' : 'flex-1 max-w-[1400px] mx-auto w-full'}
        role={showUnpublished ? 'region' : undefined}
        aria-label={showUnpublished ? 'Unpublished shop preview' : undefined}>
        {/* Off the tea shelf there are no filters, so the page draws the bar itself. */}
        {barHead && !teaShelfShown && !wareShelfShown && <ShopBar head={barHead} />}
        {browseLoading && !browseError && (
          (browseTab === 'tea' && browseTea.length === 0) ||
          (browseTab === 'teaware' && browseTeaware.length === 0)
        ) && (
          <SectionSkeleton variant="shop" />
        )}

        {browseError && (
          <div className="flex flex-col items-center text-center max-w-sm mx-auto py-20 px-6 animate-[fadeIn_0.5s_ease-out]">
            <Icons.AlertCircle className="w-7 h-7 text-tea-error" strokeWidth={1.25} />
            <h3 className="font-display text-ui-17 text-tea-text mt-4">{showUnpublished ? 'Unable to load unpublished items' : 'Unable to load teas'}</h3>
            <p className="text-ui-12 text-tea-text-sec leading-relaxed mt-2 mb-6">
              {browseErrorMessage || 'We couldn\'t reach the server. Please check your connection and try again.'}
            </p>
            {browseRetry && (
              <button
                onClick={browseRetry}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-tea-border text-tea-text-sec hover:text-tea-text hover:bg-tea-accent-sub transition-colors text-xs"
              >
                Try again
              </button>
            )}
          </div>
        )}

        {!browseError && browseTab === 'collection' && (
          <CollectionTab
            inventory={collectionInventory}
            onAddToCart={onAddToCart}
            modalLocation={modalLocation}
          />
        )}

        {thread && browseTab === 'tea' && (
          <div className="mx-auto mb-4 flex w-full max-w-[1200px] items-center gap-3 px-4">
            <span className="font-sans text-ui-10 uppercase tracking-[0.2em] text-tea-text-dim">Following</span>
            <button
              type="button"
              onClick={clearThread}
              className="tap-target inline-flex min-h-[36px] items-center gap-2 bg-tea-gold/8 px-3 font-sans text-ui-12 text-tea-text transition-colors hover:bg-tea-gold/6"
              aria-label={`Stop following ${threadLabel}`}
            >
              <span>{threadLabel}</span>
              <span aria-hidden="true" className="text-tea-text-sec">&times;</span>
            </button>
            <span className="font-sans text-ui-11 tabular-nums text-tea-text-dim">
              {threadedTea.length} {threadedTea.length === 1 ? 'tea' : 'teas'}
            </span>
          </div>
        )}

        {!browseError && !(browseLoading && browseTea.length === 0) && browseTab === 'tea' && (
          <TeaInventory
            inventory={threadedTea}
            onAddToCart={showUnpublished ? undefined : onAddToCart}
            openPreview={openPreview}
            hideHeader
            showViewTabs={false}
            showShopRecommendations={!showUnpublished}
            isAdmin={!showUnpublished && isAdmin}
            adminProductMap={productMap}
            onAdminEdit={handleAdminEdit}
            modalLocation={modalLocation}
          />
        )}

        {!browseError && !(browseLoading && browseTeaware.length === 0) && browseTab === 'teaware' && (
          <TeawareCatalog
            externalInventory={browseTeaware}
            onAddToCart={showUnpublished ? undefined : onAddToCart}
            openPreview={openPreview}
            hideHeader
            isAdmin={!showUnpublished && isAdmin}
            adminProductMap={productMap}
            onAdminEdit={handleAdminEdit}
            modalLocation={modalLocation}
          />
        )}

        {!browseError && browseTab === 'sets' && renderSets()}

        {/* Recently Viewed was two strips, one here and one inside the tea
            list, both rendering at once on the tea tab. Both are gone: with no
            photography the tiles were placeholder glyphs in a row of empty
            boxes, which is the last thing a visitor saw on the shop floor.
            Worth restoring when the products carry images. */}
      </div>

      {/* Cart access is now handled by the global CartIndicator in App.tsx */}



      {/* Admin: Create Product Modal (new items only) */}
      {showCreateModal && (
        <ToastProvider>
          <Suspense fallback={null}>
            <AddProductModal
              isOpen={true}
              onClose={() => setShowCreateModal(false)}
              onSuccess={() => { setShowCreateModal(false); refetchProducts(); }}
              rates={rates}
            />
          </Suspense>
        </ToastProvider>
      )}

      {/* Admin: Edit Product, same sidebar panel used in the inventory view */}
      {editingProduct && (
        <ToastProvider>
          <Suspense fallback={null}>
            <ProductEditPanel
              product={editingProduct}
              rates={rates}
              onClose={() => {
                setEditing(null);
                refetchProducts();
                if (showUnpublished) void unpublishedStock.refetch();
              }}
              onSaveField={async (id, field, value) => {
                // Persist FIRST. The panel treats a supplied onUpdate as the
                // whole save path and does not fall back to its own writer, so
                // a handler that only touched local state silently discarded
                // every edit made from the public shop.
                const payload = buildProductUpdatePayload(field, value);
                if (payload) await api.products.updateByDomain(id, payload);
                // Then reflect it, so the field does not snap back on re-render.
                setEditing(prev => prev?.product.id === id ? { ...prev, product: { ...prev.product, [field]: value } } : prev);
              }}
            />
          </Suspense>
        </ToastProvider>
      )}
    </div>
    </ShopBarHeadContext.Provider>
  );
};
