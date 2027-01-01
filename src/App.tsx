import React, { useState, useMemo, useEffect, useRef, useCallback, Suspense } from 'react';
import { googleSignInWasStartedHere } from './lib/googleSignInNonce';
import { PageOutline, TeaOutline, ArticleOutline } from './components/shared/SectionSkeleton';
import { LessonsOutline, OfferingsOutline, ReadStoriesOutline, ShopOutline, TeaTableOutline } from './components/shared/sectionOutlines';
import { lazyPreload, lazyWithRetry } from './lib/lazyWithRetry';
import { installIntentPreload, registerRoutePreloads } from './lib/routePreload';
import { teaTableOpen } from './lib/teaTable'; import { favouritesOpen } from './lib/favouritesOpen';
import { Routes, Route, Navigate, useNavigate, type Location } from 'react-router-dom';
import { useRouteScroll } from './hooks/useRouteScroll';
import { useFrontKey } from './lib/barFront';
import { FollowRenamedPerson } from './pages/renamedPeople';
import { AnimatePresence, MotionConfig } from 'framer-motion';
import { TEA_REFERENCE_ROUTE_PATHS } from './wisdom/reference/previewMode';
import { useArticleAccess } from './pages/read/publishGate';
import { PublicationCheck } from './pages/read/PublicationCheck';
import { ArticleRouteSwitch } from './pages/read/ArticleRouteSwitch';
import { ArticleUnavailable } from './pages/read/ArticleUnavailable';
import { articleReturnLink } from './pages/read/articleReturnLink';

const LibraryPreviewAuthorize = lazyWithRetry(() => import('./pages/LibraryPreviewAuthorize'));
const AdminApp = lazyPreload(() => import('./admin/AdminApp'), PageOutline);
const MediaViewer = lazyWithRetry(() => import('./components/MediaViewer').then(m => ({ default: m.MediaViewer })));
const Reader = lazyWithRetry(() => import('./components/Reader').then(m => ({ default: m.Reader })));
const Shop = lazyPreload(() => import('./components/Shop').then(m => ({ default: m.Shop })), ShopOutline);
// The real product page for cold loads of /shop/product/:id. Grid taps open
// the same URL as a modal over the shop instead (background-location routing).
const ProductPage = lazyPreload(() => import('./pages/ProductPage'), TeaOutline);

// The publish gate for every /read/* article route. `useArticleAccess` reads
// the same ARTICLE_LIVE map ReadIndex's contents list reads, so a route not
// marked live there renders ReadNotFound instead of its children for a
// visitor, and renders normally for a signed-in owner or editor. Before this
// existed, the fourteen article page components had no gate at all: a route
// with no `live` entry was still fully public at its own URL. (JOBC-2)
//
// `children` is the lazy page element itself; React only mounts a lazy
// component when it actually renders, so a blocked route never triggers that
// chunk's fetch, it renders ReadNotFound's own (separately lazy) chunk
// instead.
//
// Since 2026-10-01 the map is the default, not the whole answer: a story can
// be published or taken down from its own page, and that state is read from
// the API on entry. While a visitor's read is in flight the route waits
// on the loader. A failed lookup cannot verify access.
const ArticleGate: React.FC<{ href: string; children: React.ReactNode }> = ({ href, children }) => {
  const allowed = useArticleAccess(href);
  if (allowed === 'pending') return <PublicationCheck checking>{null}</PublicationCheck>;
  if (allowed === 'unavailable') return <ArticleUnavailable />;
  if (!allowed) {
    return (
      <ErrorBoundary>
        <Suspense fallback={<ArticleOutline />}>
          <ReadNotFound />
        </Suspense>
      </ErrorBoundary>
    );
  }
  return <PublicationCheck checking={allowed === 'rechecking'}>{children}</PublicationCheck>;
};

const SharedCollection = lazyWithRetry(() => import('./components/SharedCollection').then(m => ({ default: m.SharedCollection })));
const EventLanding = lazyWithRetry(() => import('./components/events/EventLanding'));
const CasualSitRecapPage = lazyWithRetry(() => import('./pages/CasualSitRecapPage'));
const AfterSitPage = lazyWithRetry(() => import('./pages/AfterSitPage'));
const SitLinkPage = lazyWithRetry(() => import('./pages/SitLinkPage'));
const TableThanksPage = lazyWithRetry(() => import('./pages/TableThanksPage'));
const PrivateSubjectPhotos = lazyWithRetry(() => import('./components/events/PrivateKeptSetupPhotos').then(m => ({ default: m.PrivateSubjectPhotos })));
const MemberSitPage = lazyWithRetry(() => import('./pages/MemberSitPage').then(module => ({ default: module.MemberSitPage })));
const MemberSitInvitePage = lazyWithRetry(() => import('./pages/MemberSitPage').then(module => ({ default: module.MemberSitInvitePage })));
const EventRecapPage = lazyWithRetry(() => import('./pages/EventRecapPage'));
const TeaTablePage = lazyPreload(() => import('./pages/TeaTablePage'), TeaTableOutline);
const GuestManagement = lazyWithRetry(() => import('./components/events/GuestManagement'));
const ResetPasswordPage = lazyWithRetry(() => import('./pages/ResetPasswordPage'));
const OrderStatusPage = lazyWithRetry(() => import('./pages/OrderStatusPage'));
const JourneyPage = lazyWithRetry(() => import('./pages/JourneyPage'));
const YourSitsPage = lazyWithRetry(() => import('./pages/YourSitsPage'));
const GuestInviteClaimPage = lazyWithRetry(() => import('./pages/GuestInviteClaimPage'));
const SamplePage = lazyWithRetry(() => import('./pages/SamplePage'));
const ShareCardPage = lazyWithRetry(() => import('./pages/ShareCardPage'));
const Storefront = lazyWithRetry(() => import('./components/storefront/Storefront').then(m => ({ default: m.Storefront })));
const ArticleEditorHarness = lazyWithRetry(() => import('./pages/ArticleEditorHarness'));
const DesignSystemShowcase = lazyWithRetry(() => import('./pages/DesignSystemShowcase'));
const JournalPage = lazyWithRetry(() => import('./pages/JournalPage'));
const CollectionPage = lazyWithRetry(() => import('./pages/CollectionPage'));
const CellarPage = lazyWithRetry(() => import('./pages/CellarPage'));
const FavouritesPage = lazyWithRetry(() => import('./pages/FavouritesPage'));
const SharedCollectionsPage = lazyWithRetry(() => import('./pages/SharedCollectionsPage'));
const SignInPage = lazyWithRetry(() => import('./pages/SignInPage'));
const SignUpPage = lazyWithRetry(() => import('./pages/SignUpPage'));
const AccountSettingsPage = lazyWithRetry(() => import('./pages/AccountSettingsPage'));
const OrderHistoryPage = lazyWithRetry(() => import('./pages/OrderHistoryPage'));
const TeaCreditPage = lazyWithRetry(() => import('./pages/TeaCreditPage'));
const OrderDetailPage = lazyWithRetry(() => import('./pages/OrderDetailPage'));
const SampleHistoryPage = lazyWithRetry(() => import('./pages/SampleHistoryPage'));
// Tea Wisdom listing pilot: fixtures and stubbed API calls, development only.
const WisdomPilotPreview = import.meta.env.DEV
  ? lazyWithRetry(() => import('./pages/preview/wisdomPilot/WisdomPilotPreview'))
  : null;
// UX preview of Curate and Stock: made-up data, every API call answered in
// the page. Reachable while developing, never on the live site.
const CurateStockPreview = import.meta.env.DEV
  ? lazyWithRetry(() => import('./pages/preview/uxCurateStock/CurateStockPreview'))
  : null;
// Repository docs can contain historical external URLs and are a development
// tool, so do not ship their raw contents in the public production bundle.
const DeveloperDocsPage = import.meta.env.DEV
  ? lazyWithRetry(() => import('./pages/DeveloperDocsPage'))
  : () => (
      <div className="min-h-dvh flex items-center justify-center px-6 pb-nav text-center">
        <h1 className="font-serif text-ui-15 text-tea-text-sec">The development library is available in local development only.</h1>
      </div>
    );
const BriefingPage = lazyWithRetry(() => import('./pages/BriefingPage'));
const SiteFixesPage = lazyWithRetry(() => import('./pages/SiteFixesPage'));
// Launch 2, a few hosts: both show nothing until src/lib/fewHosts.ts opens. No link leads here yet.
const HostTablePage = lazyWithRetry(() => import('./pages/HostTablePage'));
const ConnectAssistantPage = lazyWithRetry(() => import('./pages/ConnectAssistantPage'));
const HostedTablePage = lazyWithRetry(() => import('./pages/HostedTablePage'));
const ProposalPage = lazyWithRetry(() => import('./pages/ProposalPage'));
const SellPage = lazyWithRetry(() => import('./pages/SellPage'));
const PourInvitePage = lazyWithRetry(() => import('./pages/PourInvitePage'));
const SessionPage = lazyWithRetry(() => import('./pages/SessionPage'));
const JoinPage = lazyWithRetry(() => import('./pages/JoinPage'));
const TableCardPage = lazyWithRetry(() => import('./pages/TableCardPage'));
const TeaTagScanPage = lazyWithRetry(() => import('./pages/TeaTagScanPage'));
const ShelfPage = lazyWithRetry(() => import('./pages/ShelfPage'));
const EventsPage = lazyWithRetry(() => import('./pages/EventsPage'));
const ForYourSpacePage = lazyWithRetry(() => import('./pages/ForYourSpacePage'));
const StartHerePage = lazyPreload(() => import('./pages/StartHerePage'), OfferingsOutline);
const DiscoverPage = lazyWithRetry(() => import('./pages/DiscoverPage'));
// Immersive long-reads (espresso + gold scrolling articles) for the Read section.
const ReadIndex = lazyPreload(() => import('./pages/read/ReadIndex'), ReadStoriesOutline);
const LeafToLiquor = lazyWithRetry(() => import('./pages/read/LeafToLiquor'));
const RockRemembers = lazyWithRetry(() => import('./pages/read/RockRemembers'));
const EarthWaterFire = lazyWithRetry(() => import('./pages/read/EarthWaterFire'));
const BeforeTheMist = lazyWithRetry(() => import('./pages/read/BeforeTheMist'));
// The 10 new Read templates ported from the Tea Article Redesign design project.
const AtlasMapOfMountains = lazyWithRetry(() => import('./pages/read/AtlasMapOfMountains'));
const CraftPotThatRemembers = lazyWithRetry(() => import('./pages/read/CraftPotThatRemembers'));
const EssayLongWayToCup = lazyWithRetry(() => import('./pages/read/EssayLongWayToCup'));
const FieldNotesTwoRoomsBali = lazyWithRetry(() => import('./pages/read/FieldNotesTwoRoomsBali'));
const FieldStudyWaterBeforeLeaf = lazyWithRetry(() => import('./pages/read/FieldStudyWaterBeforeLeaf'));
const HistoryTenThousandMornings = lazyWithRetry(() => import('./pages/read/HistoryTenThousandMornings'));
const LegendImmortalsCliff = lazyWithRetry(() => import('./pages/read/LegendImmortalsCliff'));
const RitualSevenSteeps = lazyWithRetry(() => import('./pages/read/RitualSevenSteeps'));
const TastingVocabularyOfTaste = lazyWithRetry(() => import('./pages/read/TastingVocabularyOfTaste'));
const TeaHouseQuietHours = lazyWithRetry(() => import('./pages/read/TeaHouseQuietHours'));
const CraftRenewalPorcelain = lazyWithRetry(() => import('./pages/read/CraftRenewalPorcelain'));
const ReadNotFound = lazyWithRetry(() => import('./pages/read/ReadNotFound'));
const PublicCollectionPage = lazyWithRetry(() => import('./pages/PublicCollectionPage'));
const ContributorProfilePage = lazyWithRetry(() => import('./pages/ContributorProfilePage'));
const ProfileFavoritesPage = lazyWithRetry(() => import('./pages/ProfileFavoritesPage'));
const ProfilePaymentPage = lazyWithRetry(() => import('./pages/ProfilePaymentPage'));
const ContributorsIndexPage = lazyWithRetry(() => import('./pages/ContributorsIndexPage'));
const StoreLaunchPlaybookPage = lazyWithRetry(() => import('./pages/StoreLaunchPlaybookPage'));
const McpPage = lazyWithRetry(() => import('./pages/McpPage'));
// The public tea reference: a page per holding, read out of src/wisdom.
const WisdomRoom = lazyPreload(() => import('./pages/wisdom/WisdomRoom'));
const WisdomHomePage = import.meta.env.MODE === 'tea-reference-preview'
  ? lazyPreload(() => import('./pages/wisdom/PreviewWisdomHomePage'))
  : lazyPreload(() => import('./pages/wisdom/WisdomHomePage'));
const GlossaryPage = lazyWithRetry(() => import('./pages/wisdom/GlossaryPage'));
const ChipKindPage = lazyWithRetry(() => import('./pages/wisdom/ChipKindPage'));
const YixingPotsPage = lazyWithRetry(() => import('./pages/wisdom/YixingPotsPage'));
const YixingClayPage = lazyWithRetry(() => import('./pages/wisdom/YixingClayPage'));
const WisdomMapPage = lazyWithRetry(() => import('./pages/wisdom/WisdomMapPage'));
const CraftMoved = lazyWithRetry(() => import('./pages/CraftMoved'));
const LessonsHub = lazyPreload(() => import('./pages/lessons/LessonsHub'), LessonsOutline);
const CultivarIndexPage = lazyWithRetry(() => import('./pages/wisdom/CultivarIndexPage'));
const CultivarPage = lazyWithRetry(() => import('./pages/wisdom/CultivarPage'));
const ProducerIndexPage = lazyWithRetry(() => import('./pages/wisdom/ProducerIndexPage'));
const ProducerPage = lazyWithRetry(() => import('./pages/wisdom/ProducerPage'));
const MarkIndexPage = lazyWithRetry(() => import('./pages/wisdom/MarkIndexPage'));
const MarkPage = lazyWithRetry(() => import('./pages/wisdom/MarkPage'));
// Tea Wisdom pilot: a leaf grade built from claims. Preview-only until a grade page is public.
const GradePage = lazyWithRetry(() => import('./pages/wisdom/GradePage'));
const StyleIndexPage = lazyWithRetry(() => import('./pages/wisdom/StyleIndexPage'));
const StylePage = lazyWithRetry(() => import('./pages/wisdom/StylePage'));
const RegionIndexPage = lazyWithRetry(() => import('./pages/wisdom/RegionIndexPage'));
const RegionPage = lazyWithRetry(() => import('./pages/wisdom/RegionPage'));
const NamedTeaIndexPage = lazyWithRetry(() => import('./pages/wisdom/NamedTeaIndexPage'));
const NamedTeaPage = lazyWithRetry(() => import('./pages/wisdom/NamedTeaPage'));
const TeaTypeIndexPage = lazyWithRetry(() => import('./pages/wisdom/TeaTypeIndexPage'));
const TeaFamilyPage = lazyWithRetry(() => import('./pages/wisdom/TeaFamilyPage'));
const TeaTypePage = lazyWithRetry(() => import('./pages/wisdom/TeaTypePage'));

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { fetchStore } from './lib/storefrontApi';
import { Story, ContentType, ViewState, Person, InventoryItem, Section } from './types';
import type { Account } from './types';
import { itemsInCart, useAppStore } from './lib/store';
import { addToSellerOrder } from './lib/sellerCart';
import { api } from './lib/api';
import { authPagePath } from './lib/authNavigation';
import { classifyIncident } from './lib/incidents';
import { currentHostStoreSlug, sellerAtThisAddress, useLocationHere } from './lib/storeHost';
import {
  canAddToStoreCart,
  resolveCartContactStoreSlug,
  resolveCheckoutStoreSlug,
  shouldFetchCheckoutStore,
} from './lib/publicCartDomain';
import { useAuth, useSharedAuthSession } from './hooks/useAuth';
import { useFavoritesSync } from './hooks/useFavoritesSync';
import { useTastingJournalSync } from './hooks/useTastingJournalSync';
import { useTeaDiscoverySync } from './hooks/useTeaDiscoverySync';
const CompassSync = lazyPreload(() => import('./hooks/CompassSync'));
import { useNotesSync } from './hooks/useNotesSync';
import { hasSiteFooter, OFFERINGS_PATH, pathToSection, sectionToPath } from './lib/routes';
import { useSectionKeys } from './hooks/useSectionKeys';
import { useShortcutList } from './lib/shortcuts';
import { ShortcutSheet } from './components/shared/ShortcutSheet';
const ContributorProfile = lazyWithRetry(() => import('./components/ContributorProfile').then(m => ({ default: m.ContributorProfile })));
const ShareModal = lazyWithRetry(() => import('./components/ShareModal').then(m => ({ default: m.ShareModal })));
import { Icons } from './components/Icons';
import { CartPanel } from './components/shared/CartPanel';
import { StoryProvider, useStories } from './context/StoryContext';
import { InventoryProvider, useInventory } from './context/InventoryContext';
import { ThemeProvider } from './context/ThemeContext';
import { ImagePreloaderProvider } from './context/ImagePreloaderContext';
// Your table and Advise load on demand, out of every visitor's first download.
const AccountPanel = lazyPreload(() => import('./components/AccountPanel').then(m => ({ default: m.AccountPanel })), PageOutline);
import type { PanelView } from './components/AccountPanel/types';
import { useYourTablePage, YOUR_TABLE_PATHS } from './components/AccountPanel/useYourTablePage';
const GlobalSearch = lazyPreload(() => import('./components/shared/GlobalSearch').then(m => ({ default: m.GlobalSearch })));
import { useFindStep } from './hooks/useFindStep';
import { LeftSidebar } from './components/LeftSidebar';
import { BottomTabBar } from './components/BottomTabBar';
import { SiteMenu } from './components/SiteMenu';
import { cartPricingOf } from './lib/cartPricing';
const AdvisePage = lazyPreload(() => import('./pages/advise/AdvisePage').then(m => ({ default: m.AdvisePage })), PageOutline);
const AboutPage = lazyPreload(() => import('./pages/AboutPage'), PageOutline);
// Loaded like Contact: a page drawn with the app itself has its tab title written over by Home's on a cold open.
const PrivacyPage = lazyPreload(() => import('./pages/PrivacyPage'), PageOutline);
const ContactPage = lazyPreload(() => import('./pages/ContactPage'), PageOutline);
import PhotographsPage from './pages/PhotographsPage';
// The home page. Imported statically, as the page it replaced was: it is the
// route most visitors land on, and behind lazy() the first paint is the shell
// with the page a round trip behind it. On a phone that is long enough for the
// smoke test to find 38 characters of text where it expects 50.
import HomePage from './pages/home/HomePage';
import Footer from './components/shared/Footer';
import { ErrorBoundary } from './admin/components/ErrorBoundary';
// Draws nothing when its part fails (fallback={null}); the admin one above reloads the page.
import { ErrorBoundary as QuietBoundary } from './components/shared/ErrorBoundary';
import { teaHouseRoutes, TeaHousesOverviewPage } from './pages/teaHouses/teaHouseRoutes';
import { WisdomFallback } from './pages/wisdom/frame';
import { PullToRefreshIndicator } from './components/shared/PullToRefreshIndicator';
import { NetworkStatus } from './components/shared/NetworkStatus';
import { SessionExpiredNotice } from './components/shared/SessionExpiredNotice';
import { NetworkErrorNotice } from './components/shared/NetworkErrorNotice';
import { PreloadIndicator } from './components/shared/PreloadIndicator';
import { CartFlyAnimation } from './components/shared/CartFlyAnimation';
import { CartToast, type CartToastTone } from './components/shared/CartToast';
import { addOpensOrder } from './lib/orderVia';
import { flyOrigin } from './lib/flyOrigin';
import { WalkthroughDock } from './components/shared/WalkthroughDock';
import { ScrollProgressBar, shouldShowGlobalScrollProgress } from './components/shared/ScrollProgressBar';
import { AnimatedRoutes } from './components/shared/AnimatedRoutes';
import { SiteNotFound } from './components/SiteNotFound';
import AtlasGate from './atlas/AtlasGate';
import OldAtlasRedirect from './atlas/OldAtlasRedirect';
import { usePullToRefresh } from './hooks/usePullToRefresh';
import { hostCreditOpen } from './lib/hostCredit';
import { INSTAGRAM_HANDLE, INSTAGRAM_URL } from './lib/siteMeta';
import { tabTitle } from './lib/tabTitle';
import { MovedTo } from './components/shared/MovedTo';

const AccountRouteBridge: React.FC<{ onOpen: () => void }> = ({ onOpen }) => {
  const openedRef = useRef(false);
  useEffect(() => {
    if (openedRef.current) return;
    openedRef.current = true;
    onOpen();
  }, [onOpen]);

  return <div className="min-h-[60vh]" aria-hidden="true" />;
};

// Create an inner component to use the context
const AppContent = () => {
  // When the site is reached on a store-dedicated subdomain (e.g. au.teajia.com),
  // the root URL opens straight onto that store's shop instead of the homepage.
  // Computed once, the host doesn't change within a session.
  const hostStoreSlug = currentHostStoreSlug();

  // Track click/tap position for cart fly animation (activeElement unreliable on mobile)
  useEffect(() => {
    const handler = (e: MouseEvent | TouchEvent) => {
      const point = 'touches' in e ? e.touches[0] : e;
      if (point) {
        (window as any).__teajia_last_click = { x: point.clientX, y: point.clientY };
      }
    };
    window.addEventListener('pointerdown', handler as EventListener, { passive: true });
    return () => window.removeEventListener('pointerdown', handler as EventListener);
  }, []);

  const location = useLocationHere();
  const restoreReadingOffset = /^\/(?:article|read)\//.test(location.pathname)
    && articleReturnLink(location.key)?.scrollY !== undefined;
  // Grid taps keep Shop mounted behind AlcoveModal, preserving scroll and
  // filters. Direct product links have no background and render ProductPage.
  const backgroundLocation = (location.state as { background?: Location } | null)?.background;
  const displayLocation = backgroundLocation ?? location;

  const { stories } = useStories();
  const { inventory, isLoading: inventoryLoading, isError: inventoryError, error: inventoryErrorObj, refetch: refetchInventory } = useInventory(/^\/shop\/*$/i.test(displayLocation.pathname));
  const {
    publicCart: cart,
    isPublicCartOpen: isCartOpen,
    addToPublicCart,
    updatePublicCartPacks,
    removeFromPublicCart,
    updatePublicCartQuantity,
    setIsPublicCartOpen: setIsCartOpen,
    shopStoreSlug,
  } = useAppStore();
  const cartCount = useAppStore(itemsInCart);
  const { isAdmin, isAuthenticated, isSessionReady, completeSignIn } = useAuth();
  const syncEnabled = isAuthenticated && isSessionReady;
  // Start a download on intent. An idle main thread can still have a busy
  // network, especially on phones loading the first page's images and data.
  useEffect(() => {
    const off = registerRoutePreloads([
      ['/shop', Shop, true], ['/shop/product', ProductPage], ['/read', ReadIndex, true],
      ['/read/lessons', LessonsHub], ['/wisdom', WisdomHomePage, true], ['/tea-houses', TeaHousesOverviewPage, true],
      ['/tea-table', TeaTablePage, true], [OFFERINGS_PATH, StartHerePage, true], ...YOUR_TABLE_PATHS.map(path => [path, AccountPanel, true] as const), ['/advise', AdvisePage], ['/admin', AdminApp],
    ]);
    const stop = installIntentPreload();
    return () => { off(); stop(); };
  }, []);
  useFavoritesSync(syncEnabled);
  useTastingJournalSync(syncEnabled);
  useTeaDiscoverySync(syncEnabled);
  useNotesSync(syncEnabled);

  const queryClient = useQueryClient();
  const clearPrivateQueries = useCallback(() => queryClient.clear(), [queryClient]);
  useSharedAuthSession(clearPrivateQueries);
  // The immersive Read long-reads (/read and /read/*) scroll the document
  // normally; pull-to-refresh must stay OFF there or a downward read-scroll
  // from the top gets mistaken for a pull gesture (the page refreshes and the
  // article won't scroll). Computed before the hook so it can gate the listeners.
  //
  // The Advise landing (/advise with no ?v= sub-view) is built in the same
  // frame (AdviseIndex), for the same reason: its own sticky nav, its own
  // document scroll. A bare /advise?v= is the owner's unbuilt portfolio
  // sub-view, still the app shell, so the same no-?v= check applies.
  // The Lessons landing (/read/lessons) and every lesson on it
  // (/read/lessons?v=course etc.) are immersive like the rest of Read: each
  // lesson is a Read page in Read's own frame (src/pages/lessons/lessonFrame.tsx).
  const isImmersiveReadRoute =
    location.pathname === '/read' || location.pathname.startsWith('/read/') || location.pathname === '/wisdom' || location.pathname.startsWith('/wisdom/') ||
    (location.pathname === '/advise' && !new URLSearchParams(location.search).has('v'));
  // Invalidation already refreshes the active catalogue. A second explicit
  // refetch cancels/restarts that read and also fetches it on unrelated pages.
  const { pullDistance, isRefreshing, progress } = usePullToRefresh(async () => {
    await queryClient.invalidateQueries();
  }, { enabled: !isImmersiveReadRoute });

  const navigate = useNavigate();
  const activeSection = pathToSection(location.pathname);

  // Detect active storefront from pathname to route checkout to that store's
  // WhatsApp number. Shares the react-query cache with <Storefront /> itself.
  const storefrontSlug = useMemo(() => {
    const m = location.pathname.match(/^\/store\/([^/?#]+)/);
    return m ? decodeURIComponent(m[1]) : null;
  }, [location.pathname]);

  const isShopRoute = location.pathname === '/shop' || location.pathname.startsWith('/shop/');
  const querySelectedStoreSlug = useMemo(() => {
    if (!isShopRoute) return null;
    return new URLSearchParams(location.search).get('store')?.trim() || null;
  }, [isShopRoute, location.search]);
  const browsingStoreSlug = resolveCheckoutStoreSlug({
    hostedSlug: hostStoreSlug,
    storefrontSlug,
    querySelectedSlug: querySelectedStoreSlug,
    selectedSlug: shopStoreSlug,
  });
  const contactStoreSlug = resolveCartContactStoreSlug(cart, browsingStoreSlug);
  const isCommerceRoute = isShopRoute || !!storefrontSlug;
  const shouldFetchStore = shouldFetchCheckoutStore({
    hasCart: cart.length > 0,
    isCommerceRoute,
    hostedSlug: hostStoreSlug,
    contactStoreSlug,
  });

  const { data: activeStore, isPending: checkoutStorePending, isError: checkoutStoreError, refetch: retryCheckoutStore } = useQuery<Account>({
    queryKey: ['storefront', 'store', contactStoreSlug],
    queryFn: () => fetchStore(contactStoreSlug as string),
    enabled: shouldFetchStore,
    staleTime: 1000 * 60 * 5,
  });
  const checkoutContactStore = activeStore?.slug === contactStoreSlug ? activeStore : undefined;

  // Every page, not only the shop: the first page opened must not decide the currency.
  useEffect(() => { useAppStore.getState().initializeShopCurrency(browsingStoreSlug); }, [browsingStoreSlug]);

  const [magazineDefaultTab, setMagazineDefaultTab] = useState<'articles' | 'visual' | 'tea-inspire'>('articles');

  // Scroll position memory for each section
  const scrollPositions = useRef<Record<Section, number>>({
    HOME: 0, MAGAZINE: 0, SHOP: 0, OFFERINGS: 0, EVENTS: 0, YOUR_TABLE: 0, ABOUT: 0
  });
  const prevSection = useRef<Section>(activeSection);
  // Track whether the navigation was a deliberate link click (scroll to top)
  // vs browser back/forward (restore saved position)
  const isNavClick = useRef(false);

  useEffect(() => {
    if (prevSection.current !== activeSection) {
      scrollPositions.current[prevSection.current] = window.scrollY;
      if (isNavClick.current) {
        // Deliberate link click, go to top
        window.scrollTo(0, 0);
        isNavClick.current = false;
      } else if (!restoreReadingOffset) {
        // Browser back/forward, restore saved position
        requestAnimationFrame(() => {
          window.scrollTo(0, scrollPositions.current[activeSection]);
        });
      }
      prevSection.current = activeSection;
    }
  }, [activeSection, restoreReadingOffset]);

  // Reset scroll on any pathname change. The activeSection effect above only
  // fires for Section-tracked routes; pages like /signin, /signup, /account/*
  // are not in that enum, so without this they inherit the previous scrollY.
  // Back and Forward restore the entry's place instead (src/hooks/useRouteScroll.ts).
  useRouteScroll(location, !!backgroundLocation, restoreReadingOffset);
  // The bar's Shop opens the shop fresh, filters cleared (barFront.ts).
  const shopOpening = useFrontKey('/shop');

  // Magazine editions set their own title, including on cached Back navigation.
  const tab = location.pathname.startsWith('/article/') ? null : tabTitle(location.pathname, location.search, activeSection);
  useEffect(() => { if (tab) document.title = tab; }, [activeSection, tab]);

  const setActiveSection = useCallback((section: Section) => {
    // A store is a page of the shop, and the shop's own word still leads to the shop.
    if (section === activeSection && !window.location.pathname.startsWith('/store/')) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    isNavClick.current = true;
    setShowAccountModal(false);
    navigate(sectionToPath(section));
    setViewState('BROWSE');
    setSelectedStory(null);
  }, [activeSection, navigate]);

  const [viewState, setViewState] = useState<ViewState>('BROWSE');
  const [selectedStory, setSelectedStory] = useState<Story | null>(null);

  // Track where user came from for back navigation
  const [returnToSection, setReturnToSection] = useState<Section>('MAGAZINE');

  const [selectedPerson, setSelectedPerson] = useState<Person | null>(null);
  const [sharingStory, setSharingStory] = useState<Story | null>(null);

  // User State, persisted to localStorage (#77, #78)
  const [savedStoryIds, setSavedStoryIds] = useState<Record<string, boolean>>(() => {
    try { return JSON.parse(localStorage.getItem('teajia_saved_stories') || '{}'); } catch { return {}; }
  });
  const [watchedStoryIds, setWatchedStoryIds] = useState<Record<string, boolean>>(() => {
    try { return JSON.parse(localStorage.getItem('teajia_watched_stories') || '{}'); } catch { return {}; }
  });

  // Persist saved/watched stories to localStorage
  useEffect(() => { localStorage.setItem('teajia_saved_stories', JSON.stringify(savedStoryIds)); }, [savedStoryIds]);
  useEffect(() => { localStorage.setItem('teajia_watched_stories', JSON.stringify(watchedStoryIds)); }, [watchedStoryIds]);

  // Cart state managed by Zustand store (publicCart)

  // Modal State
  const [showContact, setShowContact] = useState(false);
  const [showAccountModal, setShowAccountModal] = useState(false);
  const [accountInitialView, setAccountInitialView] = useState<PanelView | undefined>(undefined);
  const [showGlobalSearch, setShowGlobalSearch] = useState(false);
  const { findOpen, closeFind } = useFindStep();
  // The phone's site panel, opened from the left end of the bottom bar.
  const [showSiteMenu, setShowSiteMenu] = useState(false);

  // UI Feedback State
  const [toast, setToast] = useState<{ show: boolean; message: string }>({ show: false, message: '' });
  const [cartToast, setCartToast] = useState<{ itemName: string; detail?: string; tone?: CartToastTone; cartCount: number } | null>(null);
  useEffect(() => {
    if (isCartOpen) setCartToast(null);
  }, [isCartOpen]);
  const [flyAnimation, setFlyAnimation] = useState<{ x: number; y: number; image?: string } | null>(null);

  // Listen for cart open event from Account section
  useEffect(() => {
    const onOpenCartEvent = () => setIsCartOpen(true);
    window.addEventListener('openCart', onOpenCartEvent);
    return () => window.removeEventListener('openCart', onOpenCartEvent);
  }, []);

  // Listen for openArticle CustomEvent dispatched from product detail cards
  useEffect(() => {
    const handler = (e: Event) => {
      const story = (e as CustomEvent).detail?.story as Story | undefined;
      if (!story) return;
      setReturnToSection(activeSection);
      setSelectedStory(story);
      setWatchedStoryIds(prev => ({ ...prev, [story.id]: true }));
      if (story.type === ContentType.Article) {
        const slug = story.slug || story.id;
        navigate(`/article/${encodeURIComponent(slug)}`);
        return;
      } else {
        setViewState('STORY_VIEW');
      }
    };
    window.addEventListener('openArticle', handler);
    return () => window.removeEventListener('openArticle', handler);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeSection, navigate]);

  // Cart persistence handled by Zustand persist middleware

  // Open search when navigating here from admin with state { openSearch: true }
  useEffect(() => {
    if ((location.state as { openSearch?: boolean } | null)?.openSearch) {
      setShowGlobalSearch(true);
      // Clear the state so back-navigation doesn't re-trigger it
      window.history.replaceState({}, '');
    }
  }, [location.state]);

  // Global search keyboard shortcut (Cmd/Ctrl+K)
  useEffect(() => {
    const handleSearchShortcut = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        if (!showGlobalSearch) window.dispatchEvent(new CustomEvent('dismiss-tasting-overlay'));
        setShowGlobalSearch(prev => !prev);
      }
    };
    window.addEventListener('keydown', handleSearchShortcut);
    return () => window.removeEventListener('keydown', handleSearchShortcut);
  }, []);

  // Desktop keyboard shortcuts, keys 1 to 5 (src/hooks/useSectionKeys.ts).
  useSectionKeys(setActiveSection);
  useShortcutList('Everywhere', [
    { keys: ['⌘', 'K'], label: 'Search everything' },
    { keys: ['1', '–', '5'], label: 'Open a section' },
    { keys: ['?'], label: 'This list of keys' },
  ]);

  // Separate Inventory into Tea and Ware
  const teaInventory = useMemo(() => inventory.filter(i => i.category === 'tea'), [inventory]);
  const teawareInventory = useMemo(() => inventory.filter(i => i.category === 'ware'), [inventory]);

  // `link` is set when the tea is added from a collection link: the line belongs
  // to that link's store and carries the link, so the order keeps its price.
  const handleAddToCart = (item: InventoryItem, qty: number, total: number, link?: { storeSlug: string; storeName: string; collectionSlug?: string; quoted?: boolean }) => {
    // A tea someone else sells goes to that seller's own order, in the size chosen.
    const sellerToast = addToSellerOrder(item);
    if (sellerToast) {
      setFlyAnimation({ ...flyOrigin(), image: item.image });
      return setCartToast(sellerToast);
    }
    if (item.stock_g !== undefined && item.stock_g <= 0) {
      /* Reported, not confirmed. The band carries its own label per tone, so
         the name stays the name and the state stops being smuggled into it. */
      setCartToast({ itemName: item.name, tone: 'unavailable', cartCount: itemsInCart(useAppStore.getState()) });
      return;
    }

    const lineStoreSlug = link?.storeSlug ?? browsingStoreSlug;
    const browsingStoreName = link ? link.storeName : activeStore?.slug === browsingStoreSlug
      ? activeStore.name
      : cart[0]?.storeSlug === browsingStoreSlug
        ? cart[0].storeName
        : browsingStoreSlug;
    const cartItem = {
      id: item.id,
      name: item.name,
      variant: item.variant,
      category: item.category,
      storeSlug: lineStoreSlug,
      storeName: browsingStoreName,
      ...(link?.collectionSlug ? { collectionSlug: link.collectionSlug, linkQuoted: link.quoted } : {}),
      quantityGrams: qty,
      /* One pack of this weight. The store adds a second pack rather than a
         heavier one when the same size is added again. */
      packGrams: qty,
      packs: 1,
      ...cartPricingOf(item),
      totalPrice: item.exactPackPriceUsd ?? total,
      type: item.type,
      image: item.image,
    };
    const currentCart = useAppStore.getState().publicCart;
    if (!canAddToStoreCart(currentCart, cartItem).allowed) {
      setCartToast(null);
      setIsCartOpen(true);
      showToast(`Your cart already contains items from ${currentCart[0].storeName}. One order can contain items from one store only.`, 5000);
      return;
    }

    // The fly starts from the last tap, the focused control, or the screen centre.
    setFlyAnimation({ ...flyOrigin(), image: item.image });

    addToPublicCart(cartItem);
    // Came from a thank-you: she chose this tea there, so the order opens at once, not a toast to tap (U1-8).
    if (addOpensOrder()) {
      setCartToast(null);
      setIsCartOpen(true);
      return;
    }
    // Show cart toast, read fresh count from store (Zustand updates synchronously)
    setCartToast({
      itemName: item.name,
      /* The size that was actually added. Two 50g packs of the same tea are
         the commonest thing a reader does here, and a confirmation that only
         names the tea cannot tell them apart. Teaware is sold by the piece,
         so it has no weight to state. */
      detail: item.category === 'tea' ? `${qty} g` : undefined,
      cartCount: itemsInCart(useAppStore.getState()),
    });
  };

  const handleRemoveFromCart = (lineKey: string) => {
    removeFromPublicCart(lineKey);
  };

  const handleUpdateCartQuantity = (lineKey: string, grams: number) => {
    updatePublicCartQuantity(lineKey, grams);
  };

  const handleUpdateCartPacks = (lineKey: string, packs: number) => {
    updatePublicCartPacks(lineKey, packs);
  };

  const handleCardClick = (story: Story) => {
    // Save current location before navigating
    setReturnToSection(activeSection);
    setSelectedStory(story);
    if (!watchedStoryIds[story.id]) {
       setWatchedStoryIds(prev => ({ ...prev, [story.id]: true }));
    }

    if (story.type === ContentType.Article) {
      const slug = story.slug || story.id;
      navigate(`/article/${encodeURIComponent(slug)}`);
      return;
    }

    setViewState('STORY_VIEW');
  };

  const handleBackToBrowse = () => {
    setViewState('BROWSE');
    setSelectedStory(null);
    setSelectedPerson(null);
  };

  const showToast = (message: string, duration = 2000) => {
    setToast({ show: true, message });
    setTimeout(() => setToast({ show: false, message: '' }), duration);
  };

  /**
   * The public products query fails: who should hear about it.
   *
   * `useInventory` is provided at the app root, so this effect used to announce
   * one failed fetch on every route in the app. A reader on `/wisdom/regions`,
   * which renders its growing places out of a static module and issues no
   * product request at all, got a five-second "Something prevented this from
   * loading" laid over a page that had loaded perfectly. The reference pages,
   * the read pages and the craft pages are all in that position.
   *
   * Scoped by route rather than by moving the effect down into the components
   * that call `useInventory`, for three reasons. The question the effect has to
   * answer is "is the reader looking at something made of products right now",
   * and the route is exactly that fact, known here, where the effect already
   * lives. The two surfaces that are made of products (`Shop` and the product
   * loader behind it) are already handed `isError` and `onRetry` and render an
   * inline failure with a retry button, which is a better treatment than a
   * toast, so pushing the toast down means writing it into the places that need
   * it least. And the remaining callers, the search overlay, the account
   * panel's collection, the article product references, are incidental strips
   * that should degrade to nothing rather than interrupt.
   *
   * The message names the shop as well. `/collection` is a shared collection
   * rather than the shop itself, so on that route the reader needs to be told
   * which dependency failed, and "the shop could not load" is a sentence they
   * can act on where "something" is not.
   *
   * The incident record is deliberately outside the gate. An authenticated
   * session leaves one record per failure wherever the reader happened to be:
   * it is the interruption that was misplaced, not the diagnosis.
   */
  const isProductSurface = location.pathname === '/shop'
    || location.pathname.startsWith('/shop/')
    || location.pathname === '/collection';

  // Classify the actual failure rather than describing every HTTP/API error as
  // a connection problem. Authenticated sessions also leave one deduplicated,
  // sanitized incident record for later diagnosis.
  //
  // Two refs, not one, and the split is the point. A single "already handled"
  // flag would let the reader's location at the moment of failure decide
  // whether they ever see the message: fail while they are on a reference page,
  // flag set, and walking to the shop afterwards would find a silent one. The
  // report fires once per failure wherever they are; the toast fires once per
  // failure, once they are somewhere it means something.
  const incidentReportedRef = useRef(false);
  const inventoryToastShownRef = useRef(false);
  useEffect(() => {
    if (!inventoryError) {
      incidentReportedRef.current = false;
      inventoryToastShownRef.current = false;
      return;
    }
    if (incidentReportedRef.current && (inventoryToastShownRef.current || !isProductSurface)) return;

    const incident = classifyIncident(inventoryErrorObj, { route: '/api/products/public', method: 'GET' });

    if (isProductSurface && !inventoryToastShownRef.current) {
      inventoryToastShownRef.current = true;
      showToast(`The shop could not load. ${incident.userMessage}`, 5000);
    }

    if (!incidentReportedRef.current) {
      incidentReportedRef.current = true;
      if (isAuthenticated) {
        const { userMessage: _userMessage, ...report } = incident;
        void api.incidents.report(report).catch(() => { /* reporting must never block the user */ });
      }
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inventoryError, inventoryErrorObj, isAuthenticated, isProductSurface]);

  const toggleSave = (id: string) => {
    const isCurrentlySaved = savedStoryIds[id];
    setSavedStoryIds(prev => ({
      ...prev,
      [id]: !prev[id]
    }));

    if (!isCurrentlySaved) {
      showToast("Collected");
    } else {
      showToast("Removed from collection");
    }
  };

  const handleShare = (story: Story) => {
    setSharingStory(story);
  };

  const handleOpenCart = () => {
    setIsCartOpen(true);
  };

  const dismissCartToast = useCallback(() => setCartToast(null), []);

  const handleViewCartFromToast = useCallback(() => {
    setCartToast(null);
    setIsCartOpen(true);
  }, []);

  const tablePage = useYourTablePage(); // Your Table as a page (YOUR_TABLE_PAGE_OPEN); closed, nothing below changes
  const handleOpenAccount = (view?: PanelView) => {
    window.dispatchEvent(new CustomEvent('dismiss-tasting-overlay'));
    setShowGlobalSearch(false);
    if (tablePage.open) return tablePage.openPage(view);
    setAccountInitialView(view);
    setShowAccountModal(true);
  };

  const handleToggleAccount = () => {
    if (tablePage.open) { window.dispatchEvent(new CustomEvent('dismiss-tasting-overlay')); setShowGlobalSearch(false); return tablePage.toggle(); }
    setShowAccountModal(prev => {
      if (!prev) {
        window.dispatchEvent(new CustomEvent('dismiss-tasting-overlay'));
        setShowGlobalSearch(false);
      } else {
        setAccountInitialView(undefined);
      }
      return !prev;
    });
  };

  const handleNavSection = (section: Section) => {
    window.dispatchEvent(new CustomEvent('dismiss-tasting-overlay'));
    setShowGlobalSearch(false);
    setShowAccountModal(false);
    setAccountInitialView(undefined);
    setActiveSection(section);
  };


  // Allow any component to open the account panel via a custom event. A
  // `detail.view` opens it on that view (the sample alcove asks for signup).
  useEffect(() => {
    const handler = (event: Event) => {
      window.dispatchEvent(new CustomEvent('dismiss-tasting-overlay'));
      const view = (event as CustomEvent<{ view?: PanelView } | null>).detail?.view;
      if (tablePage.ref.current.open) return tablePage.ref.current.openPage(view);
      setAccountInitialView(view);
      setShowAccountModal(true);
    };
    window.addEventListener('open-account-panel', handler);
    return () => window.removeEventListener('open-account-panel', handler);
  }, []);

  // Google returns to /signin with the final destination in returnTo and
  // its token in the fragment. The canonical page completes navigation after
  // this shared session boundary; legacy ?account=1 links still reopen the panel.
  useEffect(() => {
    const hash = window.location.hash;
    const params = new URLSearchParams(window.location.search);

    if (hash.includes('oauth_token=')) {
      const fragment = new URLSearchParams(hash.slice(1));
      const oauthToken = fragment.get('oauth_token');
      if (oauthToken && !googleSignInWasStartedHere(fragment.get('oauth_nonce'))) {
        // A token from a Google sign-in this tab did not start (a crafted link) is dropped unused.
        window.history.replaceState(null, '', window.location.pathname + window.location.search);
        showToast('Google sign-in did not finish here. Please try again.', 5000);
        return;
      }
      if (oauthToken) {
        completeSignIn(oauthToken);
        const backToTable = params.get('account') === '1';
        if (backToTable && !tablePage.ref.current.open) setShowAccountModal(true);
        // Strip the token from the URL so it isn't left in history/shareable.
        params.delete('account');
        const search = params.toString();
        window.history.replaceState(null, '', window.location.pathname + (search ? `?${search}` : ''));
        if (backToTable && tablePage.ref.current.open) navigate('/account', { replace: true });
        return;
      }
    }

    const oauthError = params.get('oauth_error');
    if (oauthError) {
      const messages: Record<string, string> = {
        access_denied: 'Google sign-in was cancelled.',
        invalid_state: 'Sign-in session expired. Please try again.',
        token_exchange_failed: 'Could not complete Google sign-in. Please try again.',
        userinfo_failed: 'Could not retrieve your Google profile.',
        account_error: 'Could not create or link your account.',
      };
      showToast(messages[oauthError] || 'Google sign-in failed. Please try again.', 5000);
      setShowAccountModal(false);
      params.delete('oauth_error');
      params.delete('account');
      const search = params.toString();
      const cleanedPath = window.location.pathname + (search ? `?${search}` : '');
      navigate(window.location.pathname === '/signin' ? cleanedPath : authPagePath('signin', cleanedPath), { replace: true });
      return;
    }

    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Returning from the shared form is client-side navigation too. Consume
  // the panel request on route changes, retaining the page's own anchor.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('account') !== '1') return;
    if (tablePage.ref.current.open) return void navigate('/account', { replace: true }); // the page is its address now
    setAccountInitialView(undefined);
    setShowAccountModal(true);
    params.delete('account');
    const search = params.toString();
    navigate(window.location.pathname + (search ? `?${search}` : '') + window.location.hash, { replace: true });
  }, [location.pathname, location.search, navigate]);

  const handleCloseCart = () => {
    setIsCartOpen(false);
  };

  const handleCloseAccount = () => {
    setShowAccountModal(false);
    setAccountInitialView(undefined);
    if (location.pathname === '/account' && !tablePage.open) {
      navigate('/', { replace: true });
    }
  };

  const getSectionIcon = (section: Section, active: boolean) => {
    const className = `w-5 h-5 transition-all duration-300 ${active ? 'opacity-100 scale-110' : 'opacity-40 hover:opacity-80'}`;
    switch (section) {
        case 'HOME': return <Icons.Home className={className} />;
        case 'MAGAZINE': return <Icons.Book className={className} />;
        case 'SHOP': return <Icons.Bag className={className} />;
        case 'OFFERINGS': return <Icons.Sparkles className={className} />;
        case 'EVENTS': return <Icons.Sparkles className={className} />;
        case 'YOUR_TABLE': return <Icons.User className={className} />;
        default: return null;
    }
  };

  const isAdminRoute = location.pathname.startsWith('/admin');
  // Focused, standalone pages with no app chrome (nav, footer, bottom bar), link
  // recipients who aren't logged in. A collection link (/c/:slug) is not one of
  // them: it is part of the shop and carries the shop's rail and bottom bar
  // (Adrian, 2026-11-27: "It's not a separate thing. It's integrated into
  // everything."). It owns its gutter, as the creator pages do.
  const isFocusedShareRoute = location.pathname.startsWith('/share/') || location.pathname.startsWith('/ux-preview/');
  const isCollectionLink = location.pathname.startsWith('/c/');
  // The hand-built Read long-reads (/read and /read/*) and the Advise landing
  // (/advise), built in the same frame,
  // are full-bleed editorial experiences with their own sticky nav and
  // reading-progress bar. They escape the app's content padding; see
  // isImmersiveReadRoute above for exactly which routes qualify.
  //
  // The DB-driven immersive reader at /article/:slug intentionally KEEPS the
  // bottom tab bar: it's where authored articles open and a reader there should
  // be able to navigate the rest of the app. (It carries no corner accent
  // controls, so there's nothing for the bar to overlap.)
  const isImmersiveRead = isImmersiveReadRoute;

  // The product page owns its own gutter, so the shell must not add a second
  // one. Its reading used to sit 40px in from the edge of a phone, the
  // shell's 16px plus the alcove's own 24px, which is nine per cent of the
  // screen given away on each side of a column of prose that needs every
  // character it can get. The page's blocks are inset 20px from their own
  // edge; with the shell flush below lg that is the whole gutter, half what it
  // was. On lg the shell's px-10 stays: there the reading is a centred column
  // with room to spare and the outer margin is doing real work.
  const isProductPage = /^\/shop\/product\//.test(location.pathname);
  // The creator pages (/people, /people/:slug and its pay sheet) are built
  // edge to edge: the masthead, the photo grid and the tea rows reach the
  // screen's sides, and every block of words carries its own gutter inside.
  const isPeopleRoute = /^\/people(\/|$)/.test(location.pathname);
  // The three ways in beside Open a tea space are built from the same tea
  // space bands (src/components/teaSpace/): a full-bleed cover and edge to
  // edge bands, so the shell adds no gutter. The shop's setup steps
  // (/store-launch-playbook?v=steps) keep the shell's padding.
  // The Tea spaces front page and each space's own page too, and Host a table's card (2026-12-04); Offerings' cover (2026-12-07).
  const isTeaSpaceBandRoute = location.pathname === '/for-your-space' ||
    location.pathname === '/tea-houses' || location.pathname.startsWith('/tea-houses/space/') || location.pathname.startsWith('/proposal/') || location.pathname.startsWith('/sell/') || location.pathname === '/tea-table' ||
    location.pathname === '/account/host' || location.pathname === OFFERINGS_PATH ||
    (location.pathname === '/store-launch-playbook' && new URLSearchParams(location.search).get('v') !== 'steps');

  // The sidebar sets --teajia-sidebar-w while it is mounted, and it now mounts
  // on public routes too. This only has to zero the variable where the sidebar
  // genuinely is not there, which is the focused share route: zeroing it on
  // every non-admin route would leave sidebar-inset overlays flush to the
  // window edge and sitting under the sidebar.
  useEffect(() => {
    if (isFocusedShareRoute) {
      document.documentElement.style.setProperty('--teajia-sidebar-w', '0px');
    }
  }, [isFocusedShareRoute]);

  return (
    <div className={`${isAdminRoute ? 'h-dvh overflow-hidden' : 'min-h-dvh overflow-x-clip site-wall'} bg-tea-bg text-tea-text relative selection:bg-tea-gold selection:text-tea-bg font-serif flex flex-col lg:flex-row transition-colors duration-300 pt-[var(--status-strip-h)]`}>

      <div className="texture-overlay"></div>
      <ShortcutSheet />
      <div className="fixed inset-0 bg-gradient-radial from-transparent via-tea-bg/40 to-tea-surface/90 pointer-events-none z-0"></div>

      {/* Admin Toolbar, visible only for admin users */}

      {/* Scroll Progress Bar */}
      {!isFocusedShareRoute && shouldShowGlobalScrollProgress(location.pathname) && <ScrollProgressBar />}


      {/* Pull to Refresh Indicator */}
      {!isFocusedShareRoute && !isImmersiveRead && <PullToRefreshIndicator pullDistance={pullDistance} isRefreshing={isRefreshing} progress={progress} />}

      {/* Desktop navigation is the sidebar, on every route rather than only on
          admin. The floating bar used to carry the desk as well, on the argument
          that one bar across every width is one mental model; in practice it
          put navigation along the bottom edge of a desk screen, which is not
          where the design puts it. The bar is now what it was drawn as: the
          phone's navigation. */}
      {!isFocusedShareRoute && (
        <LeftSidebar activeSection={activeSection} onNavigate={setActiveSection} onAccountClick={handleOpenAccount} onCartClick={handleOpenCart} onSearchClick={() => { window.dispatchEvent(new CustomEvent('dismiss-tasting-overlay')); setShowAccountModal(false); setAccountInitialView(undefined); setShowGlobalSearch(true); }} cartItemCount={cartCount} />
      )}

      {/* Main Content Area. Every route clears the sidebar on the desk, public
          included. Below lg the bar is there instead, which pb-nav-gap-lg on main is for. */}
      <div className={`flex-1 min-w-0 min-h-0 flex flex-col relative ${
        isFocusedShareRoute
          ? 'lg:ml-0 lg:max-w-none'
          : 'lg:ml-[var(--teajia-sidebar-w)] lg:max-w-[calc(100vw-var(--teajia-sidebar-w))]'
      } lg:transition-[margin,max-width] lg:duration-300`}>

      {isAdminRoute ? (
        <Suspense fallback={<PageOutline />}>
          <Routes>
            <Route path="/admin/*" element={
              <AdminApp
                onAccountClick={handleOpenAccount}
                onSearchClick={() => { setShowAccountModal(false); setAccountInitialView(undefined); setShowGlobalSearch(true); }}
                onCartClick={handleOpenCart}
              />
            } />
          </Routes>
        </Suspense>
      ) : (
      <>
      <main id="main-content" className={`${isFocusedShareRoute || isImmersiveRead || isTeaSpaceBandRoute ? 'px-0 pb-0' : `${isCollectionLink ? 'px-0' : isProductPage || isPeopleRoute ? 'main-pad-desk' : 'main-pad'} ${isProductPage ? 'pb-0' : 'pb-nav-gap-lg'} lg:pb-8`} pt-0 lg:pt-0 min-h-screen w-full flex-1 transition-opacity duration-300`}>
          <AnimatePresence mode="wait">
          {viewState === 'BROWSE' && (
            <AnimatedRoutes location={displayLocation}>
            <Routes location={displayLocation}>
                <Route path="/" element={
                  hostStoreSlug ? (
                    <ErrorBoundary>
                      <Suspense fallback={<PageOutline />}>
                        <Storefront
                          slug={hostStoreSlug}
                          onAddToCart={handleAddToCart}
                          onCartClick={handleOpenCart}
                          onAccountClick={handleOpenAccount}
                          cartItemCount={cartCount}
                        />
                      </Suspense>
                    </ErrorBoundary>
                  ) : (
                  <ErrorBoundary>
                    <HomePage onAddToCart={handleAddToCart} />
                  </ErrorBoundary>
                  )
                } />
                <Route path="/article/:slug" element={
                  <ErrorBoundary>
                    <Suspense fallback={<ArticleOutline />}>
                      <ArticleRouteSwitch />
                    </Suspense>
                  </ErrorBoundary>
                } />
                {/* Immersive long-reads, espresso + gold scrolling articles for the Read section. */}
                <Route path="/read" element={
                  <ErrorBoundary><Suspense fallback={<ReadStoriesOutline />}><ReadIndex /></Suspense></ErrorBoundary>
                } />
                <Route path="/read/leaf-to-liquor" element={
                  <ErrorBoundary><Suspense fallback={<ArticleOutline />}><LeafToLiquor /></Suspense></ErrorBoundary>
                } />
                <Route path="/read/leaf-to-liquor/:template" element={
                  <ErrorBoundary><Suspense fallback={<ArticleOutline />}><LeafToLiquor /></Suspense></ErrorBoundary>
                } />
                {/* Every route below is gated: a draft renders ReadNotFound for a
                    visitor and the article for a signed-in owner or editor. See
                    ArticleGate above and src/pages/read/publishGate.ts. (JOBC-2) */}
                <Route path="/read/rock-remembers" element={
                  <ArticleGate href="/read/rock-remembers">
                    <ErrorBoundary><Suspense fallback={<ArticleOutline />}><RockRemembers /></Suspense></ErrorBoundary>
                  </ArticleGate>
                } />
                <Route path="/read/earth-water-fire" element={
                  <ArticleGate href="/read/earth-water-fire">
                    <ErrorBoundary><Suspense fallback={<ArticleOutline />}><EarthWaterFire /></Suspense></ErrorBoundary>
                  </ArticleGate>
                } />
                <Route path="/read/before-the-mist" element={
                  <ArticleGate href="/read/before-the-mist">
                    <ErrorBoundary><Suspense fallback={<ArticleOutline />}><BeforeTheMist /></Suspense></ErrorBoundary>
                  </ArticleGate>
                } />
                {/* The 10 templates ported from the Tea Article Redesign design project. */}
                <Route path="/read/atlas" element={
                  <ArticleGate href="/read/atlas">
                    <ErrorBoundary><Suspense fallback={<ArticleOutline />}><AtlasMapOfMountains /></Suspense></ErrorBoundary>
                  </ArticleGate>
                } />
                <Route path="/read/craft" element={
                  <ArticleGate href="/read/craft">
                    <ErrorBoundary><Suspense fallback={<ArticleOutline />}><CraftPotThatRemembers /></Suspense></ErrorBoundary>
                  </ArticleGate>
                } />
                <Route path="/read/porcelain-and-tea" element={
                  <ArticleGate href="/read/porcelain-and-tea">
                    <ErrorBoundary><Suspense fallback={<ArticleOutline />}><CraftRenewalPorcelain /></Suspense></ErrorBoundary>
                  </ArticleGate>
                } />
                <Route path="/read/essay" element={
                  <ArticleGate href="/read/essay">
                    <ErrorBoundary><Suspense fallback={<ArticleOutline />}><EssayLongWayToCup /></Suspense></ErrorBoundary>
                  </ArticleGate>
                } />
                <Route path="/read/field-notes" element={
                  <ArticleGate href="/read/field-notes">
                    <ErrorBoundary><Suspense fallback={<ArticleOutline />}><FieldNotesTwoRoomsBali /></Suspense></ErrorBoundary>
                  </ArticleGate>
                } />
                <Route path="/read/field-study" element={
                  <ArticleGate href="/read/field-study">
                    <ErrorBoundary><Suspense fallback={<ArticleOutline />}><FieldStudyWaterBeforeLeaf /></Suspense></ErrorBoundary>
                  </ArticleGate>
                } />
                <Route path="/read/history" element={
                  <ArticleGate href="/read/history">
                    <ErrorBoundary><Suspense fallback={<ArticleOutline />}><HistoryTenThousandMornings /></Suspense></ErrorBoundary>
                  </ArticleGate>
                } />
                <Route path="/read/legend" element={
                  <ArticleGate href="/read/legend">
                    <ErrorBoundary><Suspense fallback={<ArticleOutline />}><LegendImmortalsCliff /></Suspense></ErrorBoundary>
                  </ArticleGate>
                } />
                <Route path="/read/ritual" element={
                  <ArticleGate href="/read/ritual">
                    <ErrorBoundary><Suspense fallback={<ArticleOutline />}><RitualSevenSteeps /></Suspense></ErrorBoundary>
                  </ArticleGate>
                } />
                <Route path="/read/tasting" element={
                  <ArticleGate href="/read/tasting">
                    <ErrorBoundary><Suspense fallback={<ArticleOutline />}><TastingVocabularyOfTaste /></Suspense></ErrorBoundary>
                  </ArticleGate>
                } />
                <Route path="/read/tea-house" element={
                  <ArticleGate href="/read/tea-house">
                    <ErrorBoundary><Suspense fallback={<ArticleOutline />}><TeaHouseQuietHours /></Suspense></ErrorBoundary>
                  </ArticleGate>
                } />
                {/* Read's Lessons shelf: what Craft became when it left the bar
                    (Adrian, 2026-11-27). Old Craft addresses land where each
                    piece went (src/pages/CraftMoved.tsx). */}
                <Route path="/read/lessons" element={
                  <ErrorBoundary><Suspense fallback={<LessonsOutline />}>
                    <LessonsHub />
                  </Suspense></ErrorBoundary>
                } />
                <Route path="/craft" element={<Suspense fallback={<PageOutline />}><CraftMoved /></Suspense>} />
                <Route path="/craft/*" element={<Navigate to="/read/lessons" replace />} />
                <Route path="/learn" element={<Navigate to="/read/lessons" replace />} />
                <Route path="/shop" element={
                  <ErrorBoundary>
                    <Suspense fallback={<ShopOutline />}>
                      {sellerAtThisAddress() ? <Storefront key={shopOpening} slug={sellerAtThisAddress()!} onAddToCart={handleAddToCart} onCartClick={handleOpenCart} onAccountClick={handleOpenAccount} cartItemCount={cartCount} /> : <div className="w-full">
                        <Shop key={shopOpening} teaInventory={teaInventory} teawareInventory={teawareInventory} onAddToCart={handleAddToCart} cartItemCount={cartCount} onCartClick={handleOpenCart} onAccountClick={handleOpenAccount} isLoading={inventoryLoading} isError={inventoryError} error={inventoryErrorObj} onRetry={refetchInventory} modalLocation={location} />
                      </div>}
                    </Suspense>
                  </ErrorBoundary>
                } />
                {/* Cold loads only. Grid taps carry a background location, so
                    this route stays on the shop and the modal opens instead. */}
                <Route path="/shop/product/:id" element={
                  <ErrorBoundary>
                    <Suspense fallback={<TeaOutline />}>
                      <ProductPage
                        onAddToCart={handleAddToCart}
                        onCartClick={handleOpenCart}
                        cartItemCount={cartCount}
                      />
                    </Suspense>
                  </ErrorBoundary>
                } />
                <Route path="/advise" element={
                  <ErrorBoundary>
                    <Suspense fallback={<PageOutline />}><AdvisePage onCartClick={handleOpenCart} onAccountClick={handleOpenAccount} cartItemCount={cartCount} /></Suspense>
                  </ErrorBoundary>
                } />
                {/* Legacy route, old links to /consult keep working. */}
                <Route path="/consult" element={<Navigate to="/advise" replace />} />
                <Route path="/for-your-space" element={
                  <ErrorBoundary>
                    <Suspense fallback={<PageOutline />}>
                      <ForYourSpacePage />
                    </Suspense>
                  </ErrorBoundary>
                } />
                <Route path="/spaces" element={<Navigate to="/tea-houses" replace />} />
                <Route path="/start" element={<Navigate to={{ pathname: OFFERINGS_PATH, search: location.search }} replace />} />
                <Route path={OFFERINGS_PATH} element={
                  <ErrorBoundary>
                    <Suspense fallback={<OfferingsOutline />}>
                      <StartHerePage />
                    </Suspense>
                  </ErrorBoundary>
                } />
                <Route path="/discover" element={
                  <ErrorBoundary>
                    <Suspense fallback={<PageOutline />}>
                      <DiscoverPage />
                    </Suspense>
                  </ErrorBoundary>
                } />
                {/* The new home page was built at /v2 before it became home; the old address still lands. */}
                <Route path="/store-launch-playbook" element={
                  <ErrorBoundary>
                    <Suspense fallback={<PageOutline />}>
                      <StoreLaunchPlaybookPage />
                    </Suspense>
                  </ErrorBoundary>
                } />
                <Route path="/collection" element={
                  <ErrorBoundary>
                    <Suspense fallback={<PageOutline />}>
                      <SharedCollection onAddToCart={handleAddToCart} />
                    </Suspense>
                  </ErrorBoundary>
                } />
                {/* The public tea reference, in Read's room (WisdomRoom: Read's bar and shelves). */}
                <Route element={<ErrorBoundary><Suspense fallback={<WisdomFallback />}><WisdomRoom /></Suspense></ErrorBoundary>}>
                <Route path="/wisdom" element={
                  <ErrorBoundary><Suspense fallback={<WisdomFallback />}><WisdomHomePage /></Suspense></ErrorBoundary>
                } />
                <Route path="/wisdom/glossary" element={
                  <ErrorBoundary><Suspense fallback={<WisdomFallback />}><GlossaryPage /></Suspense></ErrorBoundary>
                } />
                <Route path="/wisdom/kind/:kind" element={<ErrorBoundary><Suspense fallback={<WisdomFallback />}><ChipKindPage /></Suspense></ErrorBoundary>} />
                <Route path="/wisdom/yixing-pots" element={<ErrorBoundary><Suspense fallback={<WisdomFallback />}><YixingPotsPage /></Suspense></ErrorBoundary>} />
                <Route path="/wisdom/yixing-pots/:id" element={<ErrorBoundary><Suspense fallback={<WisdomFallback />}><YixingPotsPage /></Suspense></ErrorBoundary>} />
                <Route path="/wisdom/yixing-clay" element={<ErrorBoundary><Suspense fallback={<WisdomFallback />}><YixingClayPage /></Suspense></ErrorBoundary>} />
                <Route path="/wisdom/map" element={<ErrorBoundary><Suspense fallback={<WisdomFallback />}><WisdomMapPage /></Suspense></ErrorBoundary>} />
                <Route path="/wisdom/cultivars" element={
                  <ErrorBoundary><Suspense fallback={<WisdomFallback />}><CultivarIndexPage /></Suspense></ErrorBoundary>
                } />
                <Route path="/wisdom/cultivar/:id" element={
                  <ErrorBoundary><Suspense fallback={<WisdomFallback />}><CultivarPage /></Suspense></ErrorBoundary>
                } />
                <Route path="/wisdom/regions" element={
                  <ErrorBoundary><Suspense fallback={<WisdomFallback />}><RegionIndexPage /></Suspense></ErrorBoundary>
                } />
                <Route path="/wisdom/region/:id" element={
                  <ErrorBoundary><Suspense fallback={<WisdomFallback />}><RegionPage /></Suspense></ErrorBoundary>
                } />
                <Route path="/wisdom/producers" element={
                  <ErrorBoundary><Suspense fallback={<WisdomFallback />}><ProducerIndexPage /></Suspense></ErrorBoundary>
                } />
                <Route path="/wisdom/producer/:id" element={
                  <ErrorBoundary><Suspense fallback={<WisdomFallback />}><ProducerPage /></Suspense></ErrorBoundary>
                } />
                <Route path="/wisdom/marks" element={
                  <ErrorBoundary><Suspense fallback={<WisdomFallback />}><MarkIndexPage /></Suspense></ErrorBoundary>
                } />
                <Route path="/wisdom/mark/:id" element={
                  <ErrorBoundary><Suspense fallback={<WisdomFallback />}><MarkPage /></Suspense></ErrorBoundary>
                } />
                <Route path="/wisdom/grade/:id" element={
                  <ErrorBoundary><Suspense fallback={<WisdomFallback />}><GradePage /></Suspense></ErrorBoundary>
                } />
                <Route path="/wisdom/styles" element={
                  <ErrorBoundary><Suspense fallback={<WisdomFallback />}><StyleIndexPage /></Suspense></ErrorBoundary>
                } />
                <Route path="/wisdom/style/:id" element={
                  <ErrorBoundary><Suspense fallback={<WisdomFallback />}><StylePage /></Suspense></ErrorBoundary>
                } />
                <Route path="/wisdom/named" element={
                  <ErrorBoundary><Suspense fallback={<WisdomFallback />}><NamedTeaIndexPage /></Suspense></ErrorBoundary>
                } />
                <Route path="/wisdom/named/:id" element={
                  <ErrorBoundary><Suspense fallback={<WisdomFallback />}><NamedTeaPage /></Suspense></ErrorBoundary>
                } />
                <Route path={TEA_REFERENCE_ROUTE_PATHS.index} element={
                  <ErrorBoundary><Suspense fallback={<WisdomFallback />}><TeaTypeIndexPage /></Suspense></ErrorBoundary>
                } />
                <Route path={TEA_REFERENCE_ROUTE_PATHS.family} element={
                  <ErrorBoundary><Suspense fallback={<WisdomFallback />}><TeaFamilyPage /></Suspense></ErrorBoundary>
                } />
                <Route path={TEA_REFERENCE_ROUTE_PATHS.type} element={
                  <ErrorBoundary><Suspense fallback={<WisdomFallback />}><TeaTypePage /></Suspense></ErrorBoundary>
                } />
                </Route>
                <Route path="/about" element={<ErrorBoundary><AboutPage /></ErrorBoundary>} />
                <Route path="/privacy" element={<ErrorBoundary><PrivacyPage /></ErrorBoundary>} />
                <Route path="/contact" element={<ErrorBoundary><ContactPage /></ErrorBoundary>} />
                <Route path="/photographs" element={<ErrorBoundary><PhotographsPage /></ErrorBoundary>} />
                <Route path="/mcp" element={<ErrorBoundary><Suspense fallback={<PageOutline />}><McpPage /></Suspense></ErrorBoundary>} />
                {/* /compass is admin-only at /admin/compass, public route removed.
                    Members use /account/journal for tasting; Compass is sourcing + ledger only. */}
                {tablePage.open
                  ? YOUR_TABLE_PATHS.map(path => <Route key={path} path={path} element={<ErrorBoundary><Suspense fallback={<PageOutline />}><AccountPanel asPage onClose={tablePage.leave} /></Suspense></ErrorBoundary>} />)
                  : <Route path="/account" element={<AccountRouteBridge onOpen={() => handleOpenAccount()} />} />}
                <Route path="/account/journal" element={<ErrorBoundary><Suspense fallback={<PageOutline />}><JournalPage /></Suspense></ErrorBoundary>} />
                <Route path="/account/collection" element={<ErrorBoundary><Suspense fallback={<PageOutline />}><CollectionPage /></Suspense></ErrorBoundary>} />
                <Route path="/account/cellar" element={<ErrorBoundary><Suspense fallback={<PageOutline />}><CellarPage /></Suspense></ErrorBoundary>} />
                {favouritesOpen() && <Route path="/account/favourites" element={<ErrorBoundary><Suspense fallback={<PageOutline />}><FavouritesPage /></Suspense></ErrorBoundary>} />}
                <Route path="/account/collections" element={<ErrorBoundary><Suspense fallback={<PageOutline />}><SharedCollectionsPage /></Suspense></ErrorBoundary>} />
                <Route path="/account/sits" element={<ErrorBoundary><Suspense fallback={<PageOutline />}><YourSitsPage /></Suspense></ErrorBoundary>} />
                <Route path="/account/sits/invite" element={<ErrorBoundary><Suspense fallback={<PageOutline />}><MemberSitInvitePage /></Suspense></ErrorBoundary>} />
                <Route path="/account/sits/:id" element={<ErrorBoundary><Suspense fallback={<PageOutline />}>
                  <MemberSitPage renderPhotos={sit => <PrivateSubjectPhotos subject="member-sit" subjectId={sit.id} />} />
                </Suspense></ErrorBoundary>} />
                {/* Journey became Your sits (Adrian, 2026-12-02). */}
                <Route path="/account/journey" element={<MovedTo to="/account/sits" />} />
                <Route path="/account/journey/sit-invite" element={<MovedTo to="/account/sits/invite" />} />
                <Route path="/account/journey/sits/:id" element={<MovedTo to={({ id }) => `/account/sits/${encodeURIComponent(id ?? '')}`} />} />
                <Route path="/dev/library-preview/authorize" element={<ErrorBoundary><Suspense fallback={<PageOutline />}><LibraryPreviewAuthorize /></Suspense></ErrorBoundary>} />
                <Route path="/signin" element={<ErrorBoundary><Suspense fallback={<PageOutline />}><SignInPage /></Suspense></ErrorBoundary>} />
                <Route path="/signup" element={<ErrorBoundary><Suspense fallback={<PageOutline />}><SignUpPage /></Suspense></ErrorBoundary>} />
                <Route path="/account/settings" element={<ErrorBoundary><Suspense fallback={<PageOutline />}><AccountSettingsPage /></Suspense></ErrorBoundary>} />
                {/* Your page lives in Settings, in the You step. */}
                <Route path="/account/profile" element={<MovedTo to="/account/settings" hash="#your-page" />} />
                <Route path="/account/orders" element={<ErrorBoundary><Suspense fallback={<PageOutline />}><OrderHistoryPage /></Suspense></ErrorBoundary>} />
                {hostCreditOpen() && <Route path="/account/tea-credit" element={<ErrorBoundary><Suspense fallback={<PageOutline />}><TeaCreditPage /></Suspense></ErrorBoundary>} />}
                <Route path="/account/orders/:id" element={<ErrorBoundary><Suspense fallback={<PageOutline />}><OrderDetailPage /></Suspense></ErrorBoundary>} />
                <Route path="/account/samples" element={<ErrorBoundary><Suspense fallback={<PageOutline />}><SampleHistoryPage /></Suspense></ErrorBoundary>} />
                <Route path="/account/docs" element={<ErrorBoundary><Suspense fallback={<PageOutline />}><DeveloperDocsPage /></Suspense></ErrorBoundary>} />
                <Route path="/account/fixes" element={<ErrorBoundary><Suspense fallback={<PageOutline />}><SiteFixesPage /></Suspense></ErrorBoundary>} />
                {/* The short address (home board, host-1). */}
                <Route path="/host" element={<Navigate to="/account/host" replace />} />
                <Route path="/account/host" element={<ErrorBoundary><Suspense fallback={null}><HostTablePage /></Suspense></ErrorBoundary>} />
                {/* A host connects ChatGPT or Claude by signing in (OAuth), outside Manage. */}
                <Route path="/connect/:requestId" element={<ErrorBoundary><Suspense fallback={null}><ConnectAssistantPage /></Suspense></ErrorBoundary>} />
                <Route path="/account/host/:id" element={<ErrorBoundary><Suspense fallback={null}><HostedTablePage /></Suspense></ErrorBoundary>} />
                <Route path="/proposal/:token" element={<ErrorBoundary><Suspense fallback={<PageOutline />}><ProposalPage /></Suspense></ErrorBoundary>} />
                <Route path="/sell/:token" element={<ErrorBoundary><Suspense fallback={<PageOutline />}><SellPage /></Suspense></ErrorBoundary>} />
                <Route path="/pour/:token" element={<ErrorBoundary><Suspense fallback={<PageOutline />}><PourInvitePage /></Suspense></ErrorBoundary>} />
                <Route path="/account/briefing"element={<ErrorBoundary><Suspense fallback={<PageOutline />}><BriefingPage /></Suspense></ErrorBoundary>} />
                {CurateStockPreview && <Route path="/ux-preview/curate-stock/*" element={<ErrorBoundary><Suspense fallback={null}><CurateStockPreview /></Suspense></ErrorBoundary>} />}
                {/* Design harnesses: reachable while developing (and by the browser
                    suite, which runs the dev server), never on the live site. */}
                {import.meta.env.DEV && (<>
                  <Route path="/design/article-editor" element={<ErrorBoundary><Suspense fallback={null}><ArticleEditorHarness /></Suspense></ErrorBoundary>} />
                  <Route path="/design/system" element={<ErrorBoundary><Suspense fallback={null}><DesignSystemShowcase /></Suspense></ErrorBoundary>} />
                  {WisdomPilotPreview && <Route path="/preview/wisdom-pilot/*" element={<ErrorBoundary><Suspense fallback={null}><WisdomPilotPreview /></Suspense></ErrorBoundary>} />}
                </>)}
                <Route path="/events" element={<ErrorBoundary><Suspense fallback={<PageOutline />}><EventsPage /></Suspense></ErrorBoundary>} />
                {teaTableOpen() && <Route path="/tea-table" element={<ErrorBoundary><Suspense fallback={<TeaTableOutline />}><TeaTablePage /></Suspense></ErrorBoundary>} />}
                <Route path="/tea-feed" element={<Navigate to={teaTableOpen() ? '/tea-table' : '/'} replace />} />
                <Route path="/event/:slug" element={<ErrorBoundary><Suspense fallback={<PageOutline />}><EventLanding onAddToCart={handleAddToCart} /></Suspense></ErrorBoundary>} />
                <Route path="/sits/casual/:slug" element={<ErrorBoundary><Suspense fallback={<PageOutline />}><CasualSitRecapPage /></Suspense></ErrorBoundary>} />
                <Route path="/sit/:code" element={<ErrorBoundary><Suspense fallback={<PageOutline />}><SitLinkPage onAddToCart={handleAddToCart} /></Suspense></ErrorBoundary>} />
                <Route path="/thanks/:code" element={<ErrorBoundary><Suspense fallback={<PageOutline />}><TableThanksPage onAddToCart={handleAddToCart} /></Suspense></ErrorBoundary>} />
                <Route path="/after-sit" element={<ErrorBoundary><Suspense fallback={<PageOutline />}><AfterSitPage onAddToCart={handleAddToCart} /></Suspense></ErrorBoundary>} />
                <Route path="/event/:slug/recap" element={<ErrorBoundary><Suspense fallback={<PageOutline />}><EventRecapPage /></Suspense></ErrorBoundary>} />
                <Route path="/m/:magicToken" element={<ErrorBoundary><Suspense fallback={<PageOutline />}><GuestManagement onAddToCart={handleAddToCart} /></Suspense></ErrorBoundary>} />
                <Route path="/order/:ref" element={<ErrorBoundary><Suspense fallback={<PageOutline />}><OrderStatusPage /></Suspense></ErrorBoundary>} />
                <Route path="/reset-password" element={<ErrorBoundary><Suspense fallback={<PageOutline />}><ResetPasswordPage /></Suspense></ErrorBoundary>} />
                <Route path="/journey" element={<ErrorBoundary><Suspense fallback={<PageOutline />}><JourneyPage /></Suspense></ErrorBoundary>} />
                <Route path="/passport/:token" element={<Navigate to="/account/sits" replace />} />
                <Route path="/invite/:token" element={<ErrorBoundary><Suspense fallback={<PageOutline />}><GuestInviteClaimPage /></Suspense></ErrorBoundary>} />
                <Route path="/s/:sampleId" element={<ErrorBoundary><Suspense fallback={<PageOutline />}><SamplePage /></Suspense></ErrorBoundary>} />
                <Route path="/share/:token" element={<ErrorBoundary><Suspense fallback={<PageOutline />}><ShareCardPage /></Suspense></ErrorBoundary>} />
                <Route path="/c/:slug" element={<ErrorBoundary><Suspense fallback={<PageOutline />}><PublicCollectionPage onAddToCart={handleAddToCart} onOpenCart={handleOpenCart} /></Suspense></ErrorBoundary>} />
                <Route path="/session/:id" element={<ErrorBoundary><Suspense fallback={<PageOutline />}><SessionPage /></Suspense></ErrorBoundary>} />
                <Route path="/join" element={<ErrorBoundary><Suspense fallback={<PageOutline />}><JoinPage /></Suspense></ErrorBoundary>} />
                <Route path="/join/:code" element={<ErrorBoundary><Suspense fallback={<PageOutline />}><JoinPage /></Suspense></ErrorBoundary>} />
                <Route path="/t/:token" element={<ErrorBoundary><Suspense fallback={<PageOutline />}><TableCardPage /></Suspense></ErrorBoundary>} />
                {/* A printed tea tag's QR (HTTPS://TEAJIA.COM/Q/V1T10): opens the tea in Curate. */}
                <Route path="/q/:code" element={<ErrorBoundary><Suspense fallback={<PageOutline />}><TeaTagScanPage /></Suspense></ErrorBoundary>} />
                {/* Stock spine step 5: standalone public shelf. /u/ avoids the /t/:token collision. */}
                <Route path="/u/:slug" element={<ErrorBoundary><Suspense fallback={<PageOutline />}><ShelfPage /></Suspense></ErrorBoundary>} />
                <Route path="/find-a-table" element={<Navigate to="/tea-houses" replace />} />
                {teaHouseRoutes()}
                {/* Legacy community URL now points to the network directory. */}
                <Route path="/community" element={<Navigate to="/tea-houses" replace />} />
                <Route path="/store/:slug" element={
                  <ErrorBoundary>
                    <Suspense fallback={<ShopOutline />}>
                      <Storefront
                        onAddToCart={handleAddToCart}
                        onCartClick={handleOpenCart}
                        onAccountClick={handleOpenAccount}
                        cartItemCount={cartCount}
                      />
                    </Suspense>
                  </ErrorBoundary>
                } />
                <Route path="/people/:slug" element={
                  <ErrorBoundary>
                    <Suspense fallback={<PageOutline />}>
                      <FollowRenamedPerson><ContributorProfilePage /></FollowRenamedPerson>
                    </Suspense>
                  </ErrorBoundary>
                } />
                <Route path="/people/:slug/favorites" element={
                  <ErrorBoundary><Suspense fallback={<PageOutline />}><FollowRenamedPerson><ProfileFavoritesPage /></FollowRenamedPerson></Suspense></ErrorBoundary>
                } />
                <Route path="/people/:slug/pay" element={
                  <ErrorBoundary><Suspense fallback={<PageOutline />}><FollowRenamedPerson><ProfilePaymentPage onAddToCart={handleAddToCart} /></FollowRenamedPerson></Suspense></ErrorBoundary>
                } />
                <Route path="/people" element={
                  <ErrorBoundary>
                    <Suspense fallback={<PageOutline />}>
                      <ContributorsIndexPage />
                    </Suspense>
                  </ErrorBoundary>
                } />
                {/* Tea Atlas: private library. The gate asks the server and shows
                    the same 404 below to anyone without access (docs/TEA_ATLAS.md). */}
                <Route path="/atlas/*" element={<AtlasGate />} />
                <Route path="/tea-atlas/*" element={<OldAtlasRedirect />} />
                {/* 404 Page */}
                <Route path="*" element={<SiteNotFound onReturnHome={() => setActiveSection('HOME')} />} />
              </Routes>
            </AnimatedRoutes>
          )}
          </AnimatePresence>
      </main>

      {/* Global Footer, hidden on Home. Full-bleed; clearance lives inside Footer. */}
      {viewState === 'BROWSE' && hasSiteFooter(location.pathname) && (
        <Footer />
      )}
      </>
      )}

      {/* --- Full Screen Views --- */}

      {/* Legacy article overlay removed, articles route through /article/:slug. */}

      {viewState === 'READER' && selectedStory && (
         <ImagePreloaderProvider>
           <Suspense fallback={<ArticleOutline />}>
             <Reader
               story={selectedStory}
               onBack={handleBackToBrowse}
               onNavigate={(s) => { setSelectedStory(s); setWatchedStoryIds(prev => ({ ...prev, [s.id]: true })); }}
               onPersonClick={setSelectedPerson}
               isSaved={savedStoryIds[selectedStory.id]}
               onToggleSave={() => toggleSave(selectedStory.id)}
               onShare={handleShare}
               watchedStories={watchedStoryIds}
               recommendations={stories.filter(s => s.id !== selectedStory.id && s.type === ContentType.Article).slice(0, 3)}
             />
           </Suspense>
           <PreloadIndicator />
         </ImagePreloaderProvider>
      )}

      {viewState === 'STORY_VIEW' && selectedStory && (
         <Suspense fallback={<ArticleOutline />}>
           <MediaViewer
              story={selectedStory}
              onBack={handleBackToBrowse}
              isSaved={savedStoryIds[selectedStory.id]}
              onToggleSave={() => toggleSave(selectedStory.id)}
              onShare={handleShare}
           />
         </Suspense>
      )}

      {selectedPerson && (
         <Suspense fallback={null}><ContributorProfile person={selectedPerson} onClose={() => setSelectedPerson(null)} /></Suspense>
      )}

      {sharingStory && (
         <Suspense fallback={null}><ShareModal story={sharingStory} onClose={() => setSharingStory(null)} /></Suspense>
      )}

      {/* --- GLOBAL SEARCH --- */}
      <QuietBoundary fallback={null}><Suspense fallback={null}><CompassSync enabled={syncEnabled} /></Suspense></QuietBoundary> <QuietBoundary fallback={null}><Suspense fallback={null}><GlobalSearch isOpen={showGlobalSearch || findOpen} onClose={() => { setShowGlobalSearch(false); closeFind(); }} /></Suspense></QuietBoundary>

      {/* --- YOUR TABLE MODAL --- */}
      {showAccountModal && !tablePage.open && (
        <Suspense fallback={null}><AccountPanel onClose={handleCloseAccount} initialView={accountInitialView} /></Suspense>
      )}

      {/* --- CONTACT MODAL --- */}
      {showContact && (
        <div className="fixed inset-0 z-modal bg-black/80 backdrop-blur-sm flex items-center justify-center p-6 animate-[fadeIn_0.3s_ease-out]" role="dialog" aria-modal="true" aria-label="Contact Us" onClick={() => setShowContact(false)} onKeyDown={(e) => { if (e.key === 'Escape') setShowContact(false); }}>
            <div className="bg-tea-surface max-w-md w-full p-10 text-center relative shadow-2xl animate-[scaleIn_0.3s_ease-out]" onClick={e => e.stopPropagation()}>
                <button onClick={() => setShowContact(false)} className="absolute top-4 right-4 p-2 text-tea-text-sec hover:text-tea-text transition-colors duration-300" aria-label="Close contact dialog"><Icons.Close className="w-5 h-5" /></button>
                <h2 className="text-2xl font-serif text-tea-text mb-8 animate-[fadeIn_0.5s_ease-out]" style={{ animationDelay: '150ms' }}>Contact us</h2>

                <div className="space-y-6 animate-[fadeIn_0.5s_ease-out]" style={{ animationDelay: '200ms' }}>
                    <div className="flex flex-col items-center">
                        <Icons.Mail className="w-6 h-6 text-tea-gold mb-2 opacity-80 transition-transform duration-300" />
                        <span className="text-sm uppercase tracking-widest text-tea-text-sec mb-1">General inquiries</span>
                        <a href="mailto:hello@teajia.com" className="font-serif text-xl text-tea-text hover:text-tea-gold transition-colors duration-300">hello@teajia.com</a>
                    </div>

                    <div className="w-full h-[1px] bg-tea-border"></div>

                    <div className="flex flex-col items-center">
                        <Icons.Instagram className="w-6 h-6 text-tea-gold mb-2 opacity-80 transition-transform duration-300" />
                        <span className="text-sm uppercase tracking-widest text-tea-text-sec mb-1">Follow us</span>
                        <a href={INSTAGRAM_URL} target="_blank" rel="noopener noreferrer" className="font-serif text-xl text-tea-text hover:text-tea-gold transition-colors duration-300">@{INSTAGRAM_HANDLE}</a>
                    </div>
                </div>
            </div>
        </div>
      )}

      {/* Cart fly animation */}
      {flyAnimation && (
        <CartFlyAnimation
          startX={flyAnimation.x}
          startY={flyAnimation.y}
          imageUrl={flyAnimation.image}
          onComplete={() => setFlyAnimation(null)}
        />
      )}

      {/* Preload indicator moved to Reader's ImagePreloaderProvider scope */}

      {/* The add-to-cart confirmation band */}
      {!isCartOpen && <CartToast
        itemName={cartToast?.itemName ?? ''}
        detail={cartToast?.detail}
        tone={cartToast?.tone}
        cartCount={cartToast?.cartCount ?? 0}
        isVisible={!!cartToast}
        onViewCart={handleViewCartFromToast}
        onDismiss={dismissCartToast}
      />}

      {/* Walk-through companion, follows the owner across pages while they
          run and test a flow from the guide. Renders nothing unless active. */}
      <WalkthroughDock />

      <div role="status" aria-live="polite" className={`fixed bottom-nav-gap lg:bottom-8 left-1/2 -translate-x-1/2 bg-tea-surface text-tea-text px-6 py-3 rounded-md shadow-2xl transition-all duration-500 z-toast flex items-center gap-3 ${toast.show ? 'translate-y-0 opacity-100 pointer-events-auto' : 'translate-y-10 opacity-0 pointer-events-none'}`}>
          <Icons.Seal className="w-4 h-4 text-tea-gold" />
          <span className="text-xs uppercase tracking-widest font-medium">{toast.message}</span>
      </div>


      {/* The strip behind the clock on an iPhone: the page's own colour, solid,
          so nothing scrolls under the time and battery and Safari draws no
          fade there (Adrian, 2026-11-30). Zero tall where there is no notch. */}
      <div aria-hidden="true" className="status-strip" />

      {/* Bottom Tab Bar for Mobile, kept visible on the Read section too, so the
          reader can always navigate. The Read long-reads stay full-bleed (the
          px-0 layout still keys off isImmersiveRead); their bottom-right accent
          swatches sit above the bar's height so they don't collide. */}
      {/* The page's own ground rising behind the bottom bars on a phone, so
          text scrolling under them stops reading through (card-utilities.css). */}
      {!isFocusedShareRoute && <div aria-hidden="true" className="edge-fade z-edge-fade" />}
      {!isFocusedShareRoute && (
        <BottomTabBar activeSection={activeSection} onNavigate={handleNavSection} hidden={isCartOpen} onAccountClick={() => { setShowSiteMenu(false); handleToggleAccount(); }} onAccountClose={handleCloseAccount} isAccountOpen={tablePage.open ? tablePage.onPage : showAccountModal} onMenuClick={() => { if (showSiteMenu) { setShowSiteMenu(false); return; } window.dispatchEvent(new CustomEvent('dismiss-tasting-overlay')); setShowAccountModal(false); setAccountInitialView(undefined); setShowGlobalSearch(false); setShowSiteMenu(true); }} onMenuClose={() => setShowSiteMenu(false)} isMenuOpen={showSiteMenu} />
      )}
      {!isFocusedShareRoute && (
        <SiteMenu
          isOpen={showSiteMenu}
          onClose={() => setShowSiteMenu(false)}
          onSearchClick={() => { window.dispatchEvent(new CustomEvent('dismiss-tasting-overlay')); setShowAccountModal(false); setAccountInitialView(undefined); setShowGlobalSearch(true); }}
          onCartClick={handleOpenCart}
          cartItemCount={cartCount}
        />
      )}

      </div>

      <CartPanel
         mode="public"
         storeSlug={contactStoreSlug || browsingStoreSlug}
         storeName={checkoutContactStore?.name || cart[0]?.storeName || browsingStoreSlug}
         isOpen={isCartOpen}
         onClose={handleCloseCart}
         cart={cart}
         onRemoveItem={handleRemoveFromCart}
         onUpdateQuantity={handleUpdateCartQuantity}
         onUpdatePacks={handleUpdateCartPacks}
         onAddItem={addToPublicCart}
         whatsappNumber={checkoutContactStore?.whatsapp_number}
         contactEmail={checkoutContactStore?.contact_email}
         canBePaid={checkoutContactStore?.can_be_paid}
         checkoutState={checkoutStorePending ? 'loading' : checkoutStoreError || !checkoutContactStore ? 'error' : 'ready'}
         onRetryStore={() => { void retryCheckoutStore(); }}
      />
    </div>
  );
};

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <ErrorBoundary>
        <ThemeProvider>
          <StoryProvider>
            <InventoryProvider>
                <NetworkStatus />
                <SessionExpiredNotice />
                <NetworkErrorNotice />
                <AppContent />
            </InventoryProvider>
          </StoryProvider>
        </ThemeProvider>
      </ErrorBoundary>
    </MotionConfig>
  );
}
