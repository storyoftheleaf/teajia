import React, { useState, useEffect, useMemo, useCallback, useRef, lazy, Suspense } from 'react';
import { Helmet } from 'react-helmet-async';
import { Link, useLocation, useNavigate, useSearchParams, type Location } from 'react-router-dom';
import { normalizeTeaType } from '../wisdom/vocabulary';
import { TYPOGRAPHY_CLASSES } from '../designTokens';
import { resolveTermLabel } from '../data/tastingTaxonomy';
import { PRODUCT_PATH_RE } from '../hooks/useProductModalRoute';
import { useQuery, useQueryClient } from '@tanstack/react-query';

import { InventoryItem, Account } from '../types';
import { CollectionTab } from './shop/CollectionTab';
import { ShopBar, ShopBarHeadContext, type ShopBarHead } from './shop/ShopBar';
import { TeaInventory } from './TeaInventory';
import { Icons } from './Icons';
import { Share2 } from 'lucide-react';
import { Button } from './shared/Button';
import { ManualCopyLink } from './shared/ManualCopyLink';
import { siteUrl, useCardShare } from './shared/CardShare';
import { pageAddress, shopTagAt } from '../../shared/shopTagPath';
import { shopTagName, teaTags } from '../../shared/teaStyle';
import { sellerAtThisAddress } from '../lib/storeHost';
import { STARTER_TEA_SETS, STARTER_TEAWARE_SETS } from '../constants';
import { ShopRowsOutline } from './shared/sectionOutlines';
import { lazyWithRetry } from '../lib/lazyWithRetry';
import { resolvePublicSetItems } from './shop/setContents';
import { SetLedger } from './shop/SetLedger';
import { useShopPrice } from './shop/shopPrice';
import { quoteForDisplay } from '../lib/teaPricing';
import { useAdminOverlay } from '../hooks/useAdminOverlay';
import { useScrollRestoration } from '../hooks/useScrollRestoration';
import { MY_COLLECTIONS_KEY, useCollectionProductIds, useMyCollections } from '../hooks/useMyCollections';
import { useProducts, useRates } from '../admin/hooks/useAdminData';
import { ToastProvider } from '../admin/components/Toast';
import { selectIsOwnerTier, useAppStore } from '../lib/store';
import { fetchNetworkStores } from '../lib/storefrontApi';
import { resolveInventoryStoreSlug } from '../lib/publicProductNavigation';
import { productToInventoryItem, isUnpublished } from '../admin/utils';
import { useStockGalleryCovers } from './shop/useStockGalleryPreviews';

import type { StarterSet } from '../types';
import type { Product } from '../admin/types';
import { api } from '../lib/api';

/** Two names for the same kind of tea ("Shou Puer", "Shou") are one thread. */
function sameKind(a: string, b: string): boolean {
  const kind = (type: string) => (normalizeTeaType(type) ?? type).trim().toLowerCase();
  return kind(a) === kind(b);
}

/* The teaware shelf is drawn only on its own tab, so it stays out of the shop's first download (scripts/check-loading-budget.mjs). */
const TeawareCatalog = lazyWithRetry(() => import('./TeawareCatalog').then(m => ({ default: m.TeawareCatalog })));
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
  /**
   * The store of someone who sells their own teas here. It is this page, with
   * their teas in it, so whatever changes in the shop changes there too
   * (Adrian, 2026-12-31). Nothing is added for them: the address and the teas
   * are all that differ (Adrian, 2027-01-01).
   */
  store?: { slug: string; name: string };
}

// Text only. Four glyphs above four words said nothing the words did not, and
// the icon carried no state the active underline was not already carrying.
const ALL_TABS = [
  { id: 'tea', label: 'Tea' },
  { id: 'teaware', label: 'Teaware' },
  { id: 'sets', label: 'Sets' },
  // "Kept", the same word as the first row of the Keep sheet (Adrian, 2026-12-05).
  { id: 'collection', label: 'Kept' },
];

// Sets is paused until there is something to put in it (Adrian, 2026-09-28;
// the reminder to bring it back is in TODO.md). Teaware came back on
// 2026-12-04 ("also teaware needs to be shown"). Sets is hidden, not deleted,
// and the browser test server shows it so the specs that cover it keep running.
const PAUSED_TABS = new Set(['sets']);
const SHOW_PAUSED_TABS = import.meta.env.VITE_SHOP_SHOW_PAUSED_TABS === '1';
const TABS = SHOW_PAUSED_TABS ? ALL_TABS : ALL_TABS.filter(tab => !PAUSED_TABS.has(tab.id));
const PREVIEW_TABS = ALL_TABS.filter(tab => tab.id === 'tea' || tab.id === 'teaware');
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
  store,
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
    const tabs = params.get('visibility') === 'unpublished' ? PREVIEW_TABS : TABS;
    return known && tabs.some(tab => tab.id === fromUrl) ? fromUrl : 'tea';
  });
  const [isAddingToCart, setIsAddingToCart] = useState<Record<string, boolean>>({});
  const [addedProductId, setAddedProductId] = useState<string | null>(null);
  // The page scrolls on the window, not on a container. The list used to sit in
  // an overflow-y-auto div that never actually scrolled (nothing capped its
  // height), which made it the scrollport for the sticky filter band: the band
  // then offset itself by the header's height INSIDE that div, never stuck,
  // and sat permanently 50px down over the first type heading ("Red"), at
  // every width. Restoring on the window is also the only mode that restored.
  // Each tag keeps a place of its own, so picking one in the middle of the shop opens at its top.
  const scopedLocation = useLocation();
  // URL param support: ?store=slug overrides persisted selection
  const [searchParams, setSearchParams] = useSearchParams();
  // A tag's own address (/liu-bao). A store read under /store/… has no addresses of its own, so there the tag is a word in the address.
  const tag = shopTagAt(scopedLocation.pathname) ?? shopTagAt(`/${searchParams.get('tag') ?? ''}`);
  useScrollRestoration(['scroll', store?.slug ?? 'shop', tag].filter(Boolean).join('-'), { useWindow: true });

  const shopStoreSlug = useAppStore(state => state.shopStoreSlug);
  const setShopStoreSlug = useAppStore(state => state.setShopStoreSlug);

  const setActiveTab = useCallback((tab: ShopTab) => {
    setActiveTabState(tab);
    setSearchParams(prev => {
      const next = new URLSearchParams(prev);
      if (tab === 'tea') next.delete('tab');
      else next.set('tab', tab);
      return next;
    }, { replace: true });
  }, [setSearchParams]);
  // A link to a shelf from inside the shop ("Your collections" in the Save
  // picker) changes the address without remounting: follow it.
  const urlTab = searchParams.get('tab');
  useEffect(() => {
    if (urlTab === 'collection') setActiveTabState('collection');
  }, [urlTab]);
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
  const thread = tag ?? threadOrigin ?? threadType ?? threadFlavor ?? threadFeel;

  const threadLabel = tag
    ? shopTagName(tag)
    : threadOrigin
    ? `From ${threadOrigin}`
    : threadType
      ? `${threadType.split(',').map(t => t.trim()).filter(Boolean).join(' or ')} tea`
      : threadFlavor
        ? resolveTermLabel(threadFlavor)
        : threadFeel
          ? resolveTermLabel(threadFeel)
          : '';

  const withoutThread = (() => {
    const next = new URLSearchParams(searchParams);
    for (const key of ['tag', 'origin', 'type', 'flavor', 'feel']) next.delete(key);
    const rest = next.toString();
    return { pathname: shopTagAt(scopedLocation.pathname) ? '/shop' : scopedLocation.pathname, search: rest ? `?${rest}` : '' };
  })();
  const navigate = useNavigate();
  // A tea page's "Follow the thread" link says which tea it came from and the words it showed.
  const threadState = (scopedLocation.state ?? null) as { threadFrom?: { id?: string; name: string }; threadLabel?: string } | null;
  const threadFrom = threadState?.threadFrom;
  const threadHeading = threadState?.threadLabel ?? threadLabel;

  // Product URLs are handled by real routing now: grid taps push
  // /shop/product/:id with background state (modal over this component) and
  // cold loads render the standalone ProductPage. There is no ?product= param
  // anymore. One reload edge remains: history state survives a reload, so this
  // component can mount while a product modal route is active. Make sure the
  // tab that owns the product is the one mounted, or the modal cannot open.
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
    enabled: !store,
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

  // The Saved shelf's collections: the person's own shelf of them, and the one
  // they picked in the bar's drawer, which narrows Saved to that collection's teas.
  const signedIn = useAppStore(state => Boolean(state.authUser));
  const queryClient = useQueryClient();
  const myCollections = useMyCollections();
  const linkedCollections = useMemo(
    () => myCollections.filter((row): row is typeof row & { slug: string } => Boolean(row.slug)),
    [myCollections],
  );
  const [savedCollectionSlug, setSavedCollectionSlug] = useState<string | null>(null);
  const [makingCollection, setMakingCollection] = useState(false);
  const savedCollection = linkedCollections.find(row => row.slug === savedCollectionSlug) ?? null;
  const collectionProductIds = useCollectionProductIds(savedCollection?.slug ?? null);

  // Admin overlay state
  const { isAdmin, productMap, refetchProducts } = useAdminOverlay();
  const sessionReady = useAppStore(state => state.isSessionReady && Boolean(state.authUser));
  const ownerTier = useAppStore(selectIsOwnerTier);
  const accountSlug = useAppStore(state => state.memberships.find(member => member.account_id === state.activeAccountId)?.slug
    ?? state.activeAccount?.slug);
  const canReview = !store && sessionReady && (isAdmin || ownerTier) && accountSlug === resolveInventoryStoreSlug(searchParams, shopStoreSlug);
  const showUnpublished = canReview && searchParams.get('visibility') === 'unpublished';
  const unpublishedStock = useProducts({ enabled: showUnpublished });
  const selectedDraft = showUnpublished ? searchParams.get('draft') : null;
  const tabs = showUnpublished ? PREVIEW_TABS : TABS;
  const browseTab = tabs.some(tab => tab.id === activeTab) ? activeTab : 'tea';
  const unpublishedProducts = useMemo(() => (unpublishedStock.data ?? EMPTY_PRODUCTS).filter(isUnpublished),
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
  // The owner's preview keeps the server's own words. A visitor does not get
  // "Request failed (503)" or a limiter's "Too many requests" as the reason
  // the shop is empty: an answer from the server that is not the teas reads
  // as one plain sentence, and a connection fault keeps its own.
  const browseErrorMessage = showUnpublished ? unpublishedStock.error?.message
    : error && typeof (error as { status?: unknown }).status === 'number'
      ? 'The shop is not answering right now. Please try again in a moment.'
      : error?.message;
  const threadedTea = useMemo(() => {
    if (!thread) return browseTea;
    return browseTea.filter(item => {
      // "Other shou puer" means the others: the tea the reader came from is not among them.
      if (threadFrom?.id && item.id === threadFrom.id) return false;
      if (tag && !teaTags(item).includes(tag)) return false;
      if (threadOrigin && !(item.origin ?? '').toLowerCase().includes(threadOrigin.toLowerCase())) return false;
      // Compare the named kinds, so "Shou Puer" and "Shou" are the same thread (the shelf's own
      // type filter rewrites ?type= to the shorter name, which left one tea of sixteen).
      if (threadTypes.length && !threadTypes.some(type => sameKind(type, item.type ?? ''))) return false;
      if (threadFlavor && !(item.tasting?.flavor ?? []).includes(threadFlavor)) return false;
      if (threadFeel && !(item.tasting?.feeling ?? []).includes(threadFeel)) return false;
      return true;
    });
  }, [browseTea, thread, tag, threadOrigin, threadType, threadFlavor, threadFeel, threadFrom?.id]); // eslint-disable-line react-hooks/exhaustive-deps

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

  /* The one top bar (shop/ShopBar.tsx). The head is built here and the shelf
     that is showing draws the bar with its own controls; with no shelf on the
     page (Saved, loading, an error) the page draws it itself. */
  const savedTeaIds = useMemo(
    () => favoriteTeas.filter(id => teaInventory.some(item => item.id === id)),
    [favoriteTeas, teaInventory],
  );
  // Every tag the shelf has a tea for, each opening at its own address.
  const shelfTags = useMemo(() => [...new Set(browseTea.flatMap(teaTags))]
    .map(id => ({ id, label: shopTagName(id) })).sort((a, b) => a.label.localeCompare(b.label)), [browseTea]);
  const openTag = (id: string) => {
    if (!id) { navigate(withoutThread); return; }
    const inStore = store && !sellerAtThisAddress();
    // The owner looking through what is not published yet stays there.
    const search = new URLSearchParams({ ...(inStore && { tag: id }), ...(showUnpublished && { visibility: 'unpublished' }) }).toString();
    navigate({ pathname: inStore ? withoutThread.pathname : `/${id}`, search: search && `?${search}` });
  };
  const { share, copied, manualUrl, sheet: shareSheet } = useCardShare();
  const shelfUrl = siteUrl(pageAddress(scopedLocation.pathname, scopedLocation.search, store ? null : shopStoreSlug));

  const barHead: ShopBarHead | null = selectedDraft ? null : {
    tag: shelfTags.length > 0 || tag ? {
      name: 'Tag',
      current: tag ?? '',
      currentLabel: tag ? shopTagName(tag) : 'All',
      changed: Boolean(tag),
      options: [{ id: '', label: 'All' }, ...shelfTags],
      pick: openTag,
    } : undefined,
    tabs,
    activeTab: browseTab,
    onTab: tabId => setActiveTab(tabId as ShopTab),
    review: canReview ? { unpublished: showUnpublished, set: setReviewMode } : undefined,
    cart: showUnpublished || !onCartClick ? undefined : { count: cartItemCount ?? 0, open: onCartClick },
    stores: !store && networkStores.length > 1 ? {
      options: networkStores.map(store => ({ id: store.slug, label: store.location_city || store.name })),
      active: shopStoreSlug || 'teajia-bali',
      label: activeStoreLabel,
      pick: slug => setShopStoreSlug(slug === 'teajia-bali' ? null : slug),
    } : undefined,
    saved: {
      options: [{ id: '', label: 'All kept' }, ...linkedCollections.map(row => ({ id: row.slug, label: row.title }))],
      active: savedCollection?.slug ?? '',
      pick: slug => { setSavedCollectionSlug(slug || null); setMakingCollection(false); },
      make: signedIn && savedTeaIds.length > 0 ? () => { setSavedCollectionSlug(null); setMakingCollection(true); } : undefined,
    },
  };
  const teaShelfShown = !browseError && !(browseLoading && browseTea.length === 0) && browseTab === 'tea';
  const wareShelfShown = !browseError && !(browseLoading && browseTeaware.length === 0) && browseTab === 'teaware';

  // No fade in: after the loader, a page rising from nothing read as the
  // section loading again (Adrian, 2026-11-29).
  return (
    <ShopBarHeadContext.Provider value={barHead}>
    <div className="flex flex-col flex-1">
      <Helmet>
        <title>{`${[tag && shopTagName(tag), store?.name].filter(Boolean).join(' · ') || 'Shop'} · Teajia`}</title>
        {!store && <meta name="description" content="Browse curated fine teas and teaware. Oolongs, pu-erh, greens, whites, and handmade vessels, sourced directly from farmers and artisans." />}
      </Helmet>
      <h1 className="sr-only">Shop</h1>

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
        <Suspense fallback={<ShopRowsOutline />}>
          <UnpublishedShop products={unpublishedProducts}
            pending={unpublishedStock.isPending} failed={unpublishedStock.isError}
            onRetry={() => { void unpublishedStock.refetch(); }}
            draftId={selectedDraft} openDraft={openDraft} onEdit={editDraft} />
        </Suspense>
      )}
      <div className={selectedDraft ? 'hidden' : 'flex-1 max-w-[1400px] mx-auto w-full'}
        role={showUnpublished ? 'region' : undefined}
        aria-label={showUnpublished ? 'Unpublished shop preview' : undefined}>
        {barHead && !teaShelfShown && !wareShelfShown && <ShopBar head={barHead} />}
        {browseLoading && !browseError && (
          (browseTab === 'tea' && browseTea.length === 0) ||
          (browseTab === 'teaware' && browseTeaware.length === 0)
        ) && (
          <ShopRowsOutline />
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
                className="btn-secondary"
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
            collection={savedCollection ? { title: savedCollection.title, productIds: collectionProductIds } : undefined}
            newCollectionFrom={makingCollection ? savedTeaIds : undefined}
            onCollectionMade={() => { void queryClient.invalidateQueries({ queryKey: MY_COLLECTIONS_KEY }); }}
            onNewCollectionClosed={() => setMakingCollection(false)}
          />
        )}

        {thread && browseTab === 'tea' && (
          /* Following a thread from a tea page (Adrian, 2026-12-16: "I don't know how to clear out
             of there and it's too high to the top"): a plain heading for what is shown, a way back
             to the tea it came from, and a way to see every tea, all in the reading column. */
          <section aria-label={`Following ${threadHeading}`} className="mx-auto mb-6 mt-6 grid w-full max-w-[1200px] gap-3 px-4 lg:mt-8">
            {threadFrom && (
              <button type="button" onClick={() => navigate(-1)} className="btn-quiet btn-sm justify-self-start">
                <Icons.Back className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="min-w-0 truncate">Back to {threadFrom.name}</span>
              </button>
            )}
            <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2 border-b border-tea-border pb-3">
              <div className="grid gap-1">
                <span className={`${TYPOGRAPHY_CLASSES.label} text-tea-gold`}>{tag ? 'In the shop' : 'Following the thread'}</span>
                <h2 className="m-0 font-display text-ui-28 font-normal leading-tight text-tea-text">{threadHeading}</h2>
                <span className="font-sans text-ui-13 tabular-nums text-tea-text-sec">
                  {threadedTea.length} {threadedTea.length === 1 ? 'tea' : 'teas'}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button variant="secondary" size="sm" aria-label={`Share ${threadHeading}`}
                  onClick={() => void share({ url: shelfUrl, card: { title: threadHeading, kicker: 'Teajia · Shop', image: threadedTea.find(item => item.image)?.image } })}>
                  <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
                  {copied ? 'Link copied' : 'Share'}
                </Button>
                <Link to={withoutThread} className="btn-secondary btn-sm" aria-label={`Stop following ${threadHeading} and show every tea`}>
                  Show every tea
                </Link>
              </div>
            </div>
            {manualUrl && <ManualCopyLink url={manualUrl} />}
            {shareSheet}
          </section>
        )}

        {teaShelfShown && (
          <TeaInventory
            // Leaving a thread starts the shelf's own filters afresh from the address.
            key={tag ?? (thread ? 'thread' : 'all')}
            narrowed={Boolean(thread)}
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

        {/* The shelf draws the bar, so the page holds it while the shelf's code arrives. */}
        {wareShelfShown && (
          <Suspense fallback={<>{barHead && <ShopBar head={barHead} />}<ShopRowsOutline /></>}>
            <TeawareCatalog
              externalInventory={browseTeaware}
              onAddToCart={showUnpublished ? undefined : onAddToCart}
              openPreview={openPreview}
              modalLocation={modalLocation}
            />
          </Suspense>
        )}

        {!browseError && browseTab === 'sets' && renderSets()}

        {/* Recently Viewed was two strips, one here and one inside the tea
            list, both rendering at once on the tea tab. Both are gone: with no
            photography the tiles were placeholder glyphs in a row of empty
            boxes, which is the last thing a visitor saw on the shop floor.
            Worth restoring when the products carry images. */}
      </div>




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
                const { buildProductUpdatePayload } = await import('../admin/productUpdatePayload');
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
