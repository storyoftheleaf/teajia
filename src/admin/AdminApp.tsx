import '../styles/manage-rooms.css';
import React, { useState, useEffect, useCallback, Suspense } from 'react';
import { TagListDoor } from '../components/curate/TagListDoor';
import { ArCreateDoor } from '../components/curate/ArCreateDoor';
import { lazyPreload } from '../lib/lazyWithRetry';
import { registerRoutePreloads } from '../lib/routePreload';
import { tableCardOpen } from '../lib/tableCard';
import { Routes, Route, Navigate, useNavigate, useLocation, useParams, useSearchParams } from 'react-router-dom';
import { AlertTriangle } from 'lucide-react';
import { usePullToRefresh } from '../hooks/usePullToRefresh';
import { useStepParam } from '../hooks/useStepParam';
import { INVENTORY_FOLD_ALL_OPEN, INVENTORY_FOLD_PARAM } from './components/inventory/helpers';
import { PullToRefreshIndicator } from '../components/shared/PullToRefreshIndicator';
import { PageOutline } from '../components/shared/SectionSkeleton';
import { useQueryClient } from '@tanstack/react-query';
import {
  isConfigured,
  hasToken,
  clearToken,
  getTokenClaims,
  isTokenExpired,
  SESSION_EXPIRED_EVENT,
  AUTH_TOKEN_CHANGED_EVENT,
  hydrateAccountStateFromToken,
  ensureTokenRefreshed,
  shouldProactivelyRefreshToken,
} from '../lib/api';
import { adminListDemand } from './adminListDemand';
import { authPagePath } from '../lib/authNavigation';
import { adminShellNeedsProducts } from './productQueries';
import { adminAuthReturnTo } from './authNavigation';
import { salesPathFromCollections, salesPathFromSent } from '../lib/sentPaths';
import { stockPathFromCurate } from '../lib/curatePaths';
import { carryQuery } from './carryQuery';
import { curateV2Target } from './curateV2Address';
import { useAdminBack } from './hooks/useAdminBack';
import { AdminHistoryBar } from './components/AdminHistoryBar';
import { ManageRoomTabs } from '../components/ManageRoomTabs';

import { customersQueryOptions, useProducts, useRates } from './hooks/useAdminData';
import { eventsListQueryOptions } from './hooks/useEventData';
import { usePrivateQueryScope } from './hooks/usePrivateQueryScope';
import { useAppStore } from './store';
import { selectHasBundle, selectIsOwnerTier } from '../lib/store';

// Suspense fallback for lazy route views. MUST carry `h-full`, it sits inside
// the InventoryView height chain (CLAUDE.md), and a fallback without a definite
// height collapses the inventory scroll container to 0px during the load frame.
// The room shows in outline while its code arrives (PageOutline), the same
// wait the app shell shows before it, so the two read as one.
const ViewFallback = () => (
  <div className="h-full">
    <PageOutline />
  </div>
);

// Import Components
// Code-split (Wave 1): the three heaviest admin surfaces load on demand so the
// admin shell isn't gated on a single ~1.8 MB download. Their route elements
// are wrapped in Suspense via AdminPage below. Dashboard going lazy also
// evicts recharts from the shell chunk. Further splitting depends on measured bundle cost.
const InventoryView = lazyPreload(() => import('./components/InventoryView').then((m) => ({ default: m.InventoryView })), ViewFallback);
import { CartPanel } from '../components/shared/CartPanel';
import { ToastProvider, useToast } from './components/Toast';
import { CommandPalette } from './components/CommandPalette';
import { UndoKey } from '../components/shared/UndoKey';
import { ErrorBoundary } from './components/ErrorBoundary';
import { NoMembershipGate } from './components/NoMembershipGate';
import { shouldShowNoMembershipGate } from './membershipGate';
const ShelfWalkView = lazyPreload(() => import('./components/inventory/walk/ShelfWalkView').then((m) => ({ default: m.ShelfWalkView })), ViewFallback);
const YourWordsView = lazyPreload(() => import('./components/words/YourWordsView').then((m) => ({ default: m.YourWordsView })), ViewFallback);
const AccountSettingsView = lazyPreload(() => import('./views/AccountSettingsView').then((m) => ({ default: m.AccountSettingsView })), ViewFallback);
const PlatformAdminView = lazyPreload(() => import('./views/PlatformAdminView').then((m) => ({ default: m.PlatformAdminView })));
const AccessView = lazyPreload(() => import('./views/AccessView').then((m) => ({ default: m.AccessView })));
const PlatformAccessView = lazyPreload(() => import('./views/PlatformAccessView').then((m) => ({ default: m.PlatformAccessView })));
const CurrencyRatesView = lazyPreload(() => import('./views/CurrencyRatesView').then((m) => ({ default: m.CurrencyRatesView })));
const MCPTokensView = lazyPreload(() => import('./views/MCPTokensView').then((m) => ({ default: m.MCPTokensView })));
const OAuthConsentView = lazyPreload(() => import('./views/OAuthConsentView').then((m) => ({ default: m.OAuthConsentView })));
const WisdomView = lazyPreload(() => import('./views/WisdomView').then((m) => ({ default: m.WisdomView })));
const CustomerNotesView = lazyPreload(() => import('./views/CustomerNotesView'));
import { TEA_REFERENCE_PREVIEW_ENABLED } from '../wisdom/reference/previewMode';
const EventsManager = lazyPreload(() => import('./components/EventsManager').then((m) => ({ default: m.EventsManager })), ViewFallback);
const EventDetail = lazyPreload(() => import('./components/EventDetail').then((m) => ({ default: m.EventDetail })));
const TastingEventForm = lazyPreload(() => import('./components/tasting/TastingEventForm').then((m) => ({ default: m.TastingEventForm })));
const TastingControlRoom = lazyPreload(() => import('./components/tasting/TastingControlRoom').then((m) => ({ default: m.TastingControlRoom })));
const VenueManager = lazyPreload(() => import('./components/VenueManager').then((m) => ({ default: m.VenueManager })));
const PeopleView = lazyPreload(() => import('./components/PeopleView').then((m) => ({ default: m.PeopleView })), ViewFallback);
const CustomerProfilePage = lazyPreload(() => import('./components/CustomerProfilePage').then((m) => ({ default: m.CustomerProfilePage })), ViewFallback);
const ActivityView = lazyPreload(() => import('./components/ActivityView').then((m) => ({ default: m.ActivityView })), ViewFallback);
// DraftsView (capture route) statically imports InventoryView, so it must also
// be lazy, otherwise InventoryView is pulled back into the shell chunk through
// it. Both then share a single on-demand InventoryView chunk.
const CatalogTeaReading = lazyPreload(() => import('./views/CatalogTeaReading'));
const StockGalleryProposal = lazyPreload(() => import('./views/StockGalleryProposal'));
const PourView = lazyPreload(() => import('./views/PourView'));
const SessionCardPage = lazyPreload(() => import('../pages/SessionCardPage'));
const OwnerYixing = lazyPreload(() => import('./views/yixing/OwnerYixing'));
const DraftsView = lazyPreload(() => import('./components/DraftsView').then((m) => ({ default: m.DraftsView })));
const IntakeWorkspace = lazyPreload(() => import('./views/IntakeWorkspace').then((m) => ({ default: m.IntakeWorkspace })));
const CatalogView = lazyPreload(() => import('./views/CatalogView').then((m) => ({ default: m.CatalogView })));
const PurchaseOrdersPage = lazyPreload(() => import('./views/PurchaseOrdersPage').then((m) => ({ default: m.PurchaseOrdersPage })));
const LogisticsMapPage = lazyPreload(() => import('./views/LogisticsMapPage').then((m) => ({ default: m.LogisticsMapPage })));
const PeopleAuditView = lazyPreload(() => import('./components/PeopleAuditView'));
const FairCapture = lazyPreload(() => import('../components/curate/fair/FairCapture'));
const StockBringIn = React.lazy(() => import('./components/inventory/stock/StockBringIn'));
const TeaCompass = lazyPreload(() => import('../components/TeaCompass'), ViewFallback);
import type { CompassMode } from '../components/TeaCompass';
import { CurateRedesignProvider, NEW_CURATE } from '../components/curate/curateRedesign';
import { sharedStockRecordHref } from '../lib/sharedTeaRecord';
import { withParam } from './components/inventory/helpers';
const VendorProfileView = lazyPreload(() => import('./views/VendorProfileView').then((m) => ({ default: m.VendorProfileView })));
const ProductStoryView = lazyPreload(() => import('./views/ProductStoryView').then((m) => ({ default: m.ProductStoryView })));
const PlatformAuditLogPage = lazyPreload(() => import('./views/PlatformAuditLogPage').then((m) => ({ default: m.PlatformAuditLogPage })));
const MovementStockView = lazyPreload(() => import('./views/MovementStockView').then((m) => ({ default: m.MovementStockView })));
const MagazineView = lazyPreload(() => import('./views/MagazineView').then((m) => ({ default: m.MagazineView })), ViewFallback);
const CollectionsView = lazyPreload(() => import('./views/CollectionsView').then((m) => ({ default: m.CollectionsView })));
const CollectionEditView = lazyPreload(() => import('./views/CollectionEditView').then((m) => ({ default: m.CollectionEditView })));
const InboundCollectionView = lazyPreload(() => import('./views/InboundCollectionView').then((m) => ({ default: m.InboundCollectionView })));
const NetworkLanding = lazyPreload(() => import('./views/NetworkLanding').then((m) => ({ default: m.NetworkLanding })));
const PartnerListingEdit = lazyPreload(() => import('./views/PartnerListingEdit').then((m) => ({ default: m.PartnerListingEdit })));
const WholesaleOrderDraft = lazyPreload(() => import('./views/WholesaleOrderDraft').then((m) => ({ default: m.WholesaleOrderDraft })));
const StockWholesaleOrders = lazyPreload(() => import('./views/WholesaleOrdersList').then((m) => ({ default: m.WholesaleOrdersList })));
const WholesaleOrderTimeline = lazyPreload(() => import('./views/WholesaleOrderTimeline').then((m) => ({ default: m.WholesaleOrderTimeline })));

// Only Stock and Capture can open the CSV importer. Keep its parser off the
// critical path for every Manage room, including Stock until Import is tapped.
const CsvImportModal = lazyPreload(() => import('./components/CsvImportModal').then(m => ({ default: m.CsvImportModal })));

/** Stock's Bring in, loaded the first time + is tapped and kept, since a tea's seller is picked between its two steps. */
const BringInDoor: React.FC<{ onStockSheet: () => void }> = ({ onStockSheet }) => {
  const asked = useSearchParams()[0].has('bring');
  const [used, setUsed] = useState(asked);
  if (asked && !used) setUsed(true);
  return used ? <React.Suspense fallback={null}><StockBringIn onStockSheet={onStockSheet} /></React.Suspense> : null;
};

/** Reads ?tab= and ?entry= query params and passes them to TeaCompass */
const CompassWithMode: React.FC<{ onBack: () => void }> = ({ onBack }) => {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const location = useLocation();
  const tab = params.get('tab');
  const entryId = params.get('entry');
  const capture = params.get('capture');
  const sampleOrder = params.get('sampleOrder');
  const sampleSetId = params.get('set');
  const developProductId = params.get('developProduct');
  const developTea = developProductId ? sharedStockRecordHref(developProductId, 'tea') : null;
  const initialMode: CompassMode | undefined =
    tab === 'buying' || tab === 'ledger' || tab === 'orders' ? 'buying' :
    tab === 'sourcing' ? 'sourcing' : tab === 'capture' ? 'sourcing' :
    tab === 'samples' ? 'sourcing' :
    // 'tasting' kept as a back-compat alias for the old query param.
    // The internal name is now 'library' since this view is the Library of
    // past compass captures, not the Tasting surface (that lives at
    // /account/journal).
    tab === 'tasting' ? 'library' : tab === 'browse' ? 'library' :
    tab === 'library' ? 'library' :
    undefined;
  const initialCaptureOption: 'tea' | 'teaware' | undefined =
    capture === 'teaware' ? 'teaware' :
    capture === 'tea' ? 'tea' :
    undefined;
  // A link followed here (from AR Create, or an old one) opens in Stock. Asked once, on
  // arrival: a record opened inside the Library writes the same address and stays.
  const [arrival] = useState(() => stockPathFromCurate(location.search));
  if (arrival) return <Navigate to={arrival} replace />;
  // Develop this tea starts from the tea itself in Stock.
  if (developTea) return <Navigate to={carryQuery(developTea, location.search)} replace />;
  // Curate wears the redesign Adrian picked (2026-12-01): look B, the tinted
  // card with its line of figures, and Waiting as the Library, guided.
  return (
    <CurateRedesignProvider value={NEW_CURATE}>
    <TeaCompass
      onBack={onBack}
      initialMode={initialMode}
      initialEntryId={entryId || undefined}
      initialCaptureOption={initialCaptureOption}
      initialBringIn={params.get('bring') === '1'}
      initialSampleOrder={sampleOrder === 'manage' ? 'manage' : sampleOrder === 'open' ? 'open' : undefined}
      initialSampleSetId={sampleSetId || undefined}
      // A screen change inside Curate is its own history entry, so browser back
      // and forward step between Source, Library and Buying. Only the screen is
      // carried: an entry or capture param would re-open that record on arrival.
      onModeChange={(mode) => navigate({ pathname: location.pathname, search: `?tab=${mode}` })}
      onSampleOrderRouteClose={() => {
        const next = new URLSearchParams(params);
        next.delete('sampleOrder');
        next.delete('set');
        navigate({ pathname: '/admin/compass', search: next.toString() ? `?${next}` : '' }, { replace: true });
      }}
    />
    </CurateRedesignProvider>
  );
};

// Start loading a room when someone reaches for its link (routePreload.ts).
// An idle browser can still have a busy connection loading the current room.
const ADMIN_ROOM_PAGES: Array<[string, { preload: () => Promise<unknown> }]> = [
  ['/admin/compass', TeaCompass], ['/admin/stock', InventoryView], ['/admin/stock/words', YourWordsView], ['/admin/stock/walk', ShelfWalkView], ['/admin/capture', DraftsView],
  ['/admin/activity', ActivityView], ['/admin/people', PeopleView], ['/admin/people/', CustomerProfilePage],
  ['/admin/events', EventsManager], ['/admin/events/', EventDetail], ['/admin/pour', PourView],
  ['/admin/venues', VenueManager], ['/admin/magazine', MagazineView],
  ['/admin/collections', CollectionsView], ['/admin/collections/', CollectionEditView], ['/admin/tasting-notes', CustomerNotesView],
  ['/admin/wisdom', WisdomView], ['/admin/account-settings', AccountSettingsView],
  ['/admin/access', AccessView], ['/admin/audit', PeopleAuditView],
  ['/admin/purchase-orders', PurchaseOrdersPage], ['/admin/intake', IntakeWorkspace], ['/admin/network', NetworkLanding],
  ['/admin/vendors', VendorProfileView], ['/admin/catalog', CatalogView], ['/admin/mcp-tokens', MCPTokensView],
];

// Every admin page sits in this box. It does not fade or slide in: a page that
// started invisible and slid up after its loader read on a phone as the
// section loading a second time (Adrian, 2026-11-29), and a transform here
// would also make fixed children (the Stock action rail, the loader) resolve
// against this box instead of the screen.
const AdminPage = ({ children }: { children: React.ReactNode }) => (
  <div className="h-full">
    <Suspense fallback={<ViewFallback />}>{children}</Suspense>
  </div>
);

const ProtectedRoute = ({ hasAccess, isLoggingIn, children }: { hasAccess: boolean; isLoggingIn?: boolean; children: React.ReactNode }) => {
  if (!hasAccess) {
    if (isLoggingIn) return null;
    return <div className="p-12 text-center text-tea-text-sec font-serif">Access restricted</div>;
  }
  return <>{children}</>;
};

interface AdminContentProps {
  onAccountClick?: () => void;
  onSearchClick?: () => void;
  onCartClick?: () => void;
}

const AdminContent = ({ onAccountClick, onSearchClick }: AdminContentProps) => {
  const { showToast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  // Curate's header back leaves Curate. Opened straight in, there is no earlier
  // admin page, so it goes to the shop rather than off the site.
  const curateBack = useAdminBack('/');

  // Zustand Store
  const {
    cart, isCartOpen, isDevAdmin,
    clearCart, setIsCartOpen, toggleDevAdmin, setCart,
    memberships, activeAccountId, clearAccountState, platformRole,
  } = useAppStore();

  const [isAuthenticated, setIsAuthenticated] = useState(hasToken);

  // The app shell completes OAuth; stay in sync when it installs the token
  // after this admin component's first render, and when a session is cleared.
  useEffect(() => {
    const syncAuthentication = () => setIsAuthenticated(hasToken());
    window.addEventListener(AUTH_TOKEN_CHANGED_EVENT, syncAuthentication);
    syncAuthentication();
    return () => window.removeEventListener(AUTH_TOKEN_CHANGED_EVENT, syncAuthentication);
  }, []);
  // currencyOpen state removed, currency selector moved to InventoryView options menu

  const claims = getTokenClaims();
  const userRole = claims?.role || (isDevAdmin ? 'owner' : null);
  // Role tiers, each tier is a superset of the one below
  const isMember = (isAuthenticated && !!userRole) || isDevAdmin;
  const isStaff  = (isAuthenticated && (userRole === 'staff' || userRole === 'admin' || userRole === 'owner')) || isDevAdmin;
  const isAdmin  = (isAuthenticated && (userRole === 'admin' || userRole === 'owner')) || isDevAdmin;
  const bundleState = { memberships, activeAccountId, platformRole };
  const hasCatalogBundle = isAdmin || selectHasBundle(bundleState, 'catalog');
  const hasStockBundle = isAdmin || selectHasBundle(bundleState, 'stock');
  const hasPublishBundle = isAdmin || selectHasBundle(bundleState, 'publish');
  const hasGatherBundle = isAdmin || selectHasBundle(bundleState, 'gather');
  const hasSellBundle = isAdmin || selectHasBundle(bundleState, 'sell');
  const hasMembersBundle = isAdmin || selectHasBundle(bundleState, 'members');
  const isOwnerTier = isAdmin || selectIsOwnerTier(bundleState);
  const salesTab = new URLSearchParams(location.search).get('tab');
  const canOpenActivity = hasSellBundle || (hasStockBundle && salesTab === 'wholesale');
  const canManageInventory = hasCatalogBundle || hasStockBundle;
  const canUseNetwork = hasCatalogBundle || hasSellBundle || !!platformRole;
  const canUsePeople = hasSellBundle || hasGatherBundle || hasMembersBundle || hasStockBundle || hasPublishBundle;

  // Start the destination's private list alongside its JS. The screen uses
  // the same query, so a cold visit joins this read and a warm visit reuses it.
  const queryClient = useQueryClient();
  const privateScope = usePrivateQueryScope();
  const [scopeAccount, scopeUser, scopeRevision] = privateScope.key;
  const list = adminListDemand(location.pathname, location.search);
  useEffect(() => {
    if (!isMember || !privateScope.ready) return;
    if (list === 'events' && hasGatherBundle) {
      void queryClient.prefetchQuery(eventsListQueryOptions([scopeAccount, scopeUser, scopeRevision]));
    } else if (list === 'customers' && canUsePeople) {
      void queryClient.prefetchQuery(customersQueryOptions(scopeAccount, scopeUser));
    }
  }, [list, isMember, hasGatherBundle, canUsePeople, privateScope.ready, scopeAccount, scopeUser, scopeRevision, queryClient]);

  // Every room's code is its own download, so Manage opens on the shell alone.
  useEffect(() => registerRoutePreloads(ADMIN_ROOM_PAGES), []);

  // Listen for session expiry (401 responses clear the token in api.ts)
  useEffect(() => {
    const handleSessionExpired = () => {
      clearAccountState();
      setIsAuthenticated(false);
    };
    window.addEventListener(SESSION_EXPIRED_EVENT, handleSessionExpired);
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, handleSessionExpired);
  }, [clearAccountState]);

  // Hydrate account state from JWT on mount (and whenever auth changes)
  useEffect(() => {
    if (isAuthenticated) {
      hydrateAccountStateFromToken();
    }
  }, [isAuthenticated]);

  // Silent refresh on mount: if the token is either already expired (past
  // the client-side buffer) or within the refresh threshold, try to swap it
  // for a fresh one *before* the admin views start firing API calls. This
  // stops the 401 → SESSION_EXPIRED cascade that used to boot active users
  // right at the 30-day boundary.
  useEffect(() => {
    if (!hasToken()) return;
    let cancelled = false;
    (async () => {
      if (isTokenExpired() || shouldProactivelyRefreshToken()) {
        const refreshResult = await ensureTokenRefreshed();
        if (refreshResult === 'rejected' && isTokenExpired()) {
          // Truly dead, clear and prompt login. This is the graceful
          // fallback for someone who hasn't opened the app in over a month.
          clearToken();
          clearAccountState();
          if (!cancelled) {
            setIsAuthenticated(false);
          }
        } else if (!cancelled) {
          hydrateAccountStateFromToken();
          setIsAuthenticated(true);
        }
      }
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keep the session alive when the tab returns from background on mobile.
  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState !== 'visible') return;
      if (!hasToken()) return;
      if (shouldProactivelyRefreshToken()) {
        void ensureTokenRefreshed();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  // Modals
  const [isImportOpen, setIsImportOpen] = useState(false);
  const [inventoryOptionsOpen, setInventoryOptionsOpen] = useState(false);
  const [isCommandPaletteOpen, setIsCommandPaletteOpen] = useState(false);

  // Inventory category/search state is shared with the unified inventory header.
  const [shelf, setShelf] = useStepParam('shelf');
  const inventoryCategory = shelf === 'wares' ? 'teaware' : 'tea';
  const [inventorySearchQuery, setInventorySearchQuery] = useState('');
  const isOnInventory = location.pathname.includes('/admin/stock') || location.pathname.includes('/admin/inventory');
  // A link such as /admin/stock?search=<name> seeds the Stock search box.
  useEffect(() => {
    if (!location.pathname.includes('/admin/stock')) return;
    const seeded = new URLSearchParams(location.search).get('search');
    if (seeded) setInventorySearchQuery(seeded);
  }, [location.pathname, location.search]);
  const isOnCapture = location.pathname.includes('/admin/capture');
  const isOnIntake = location.pathname.includes('/admin/intake');
  const isOnHome = location.pathname === '/admin/' || location.pathname === '/admin/compass';
  const isLocalTeaReferenceReview = TEA_REFERENCE_PREVIEW_ENABLED && location.pathname === '/admin/wisdom';

  // React Query Hooks, only fetch when authenticated to avoid 401 errors on initial load
  const isLoggedIn = isAuthenticated || isDevAdmin;
  const needsProducts = adminShellNeedsProducts(location.pathname, {
    registry: isCartOpen, commandPalette: isCommandPaletteOpen,
    importProducts: isImportOpen,
    quickInvoice: hasSellBundle && hasCatalogBundle && /^\/admin\/products\/[^/]+\/story\/?$/.test(location.pathname)
      && new URLSearchParams(location.search).get('qi') === '1',
  });
  const { data: products = [], isLoading: productsLoading, isError: productsError, error: productsErrorObj,
    refetch: refetchProducts, refreshProducts, removeProduct } = useProducts({ enabled: isLoggedIn && needsProducts });
  const reconcileProducts = useCallback((ids: readonly string[]) => {
    void refreshProducts(ids).then(ready => {
      if (!ready) showToast('Could not reload the latest product details. Refresh Stock to check them.', 'info');
    });
  }, [refreshProducts, showToast]);
  const { data: rates = [], refetch: refetchRates } = useRates();

  // Pull-to-refresh (mobile)
  const { pullDistance, isRefreshing, progress } = usePullToRefresh(async () => {
    await Promise.all([...(needsProducts ? [refetchProducts()] : []), refetchRates()]);
  });

  const loading = productsLoading;
  const activeMembership = memberships.find((m) => m.account_id === activeAccountId);

  // Every admin entry and expired session uses the same sign-in page. Keep
  // filters, anchors, and pending consent requests attached to the return trip.
  useEffect(() => {
    const timer = setTimeout(() => {
      if (isLocalTeaReferenceReview) return;
      if (isLoggedIn && (location.pathname === '/admin' || location.pathname === '/admin/')) {
        const returnTo = adminAuthReturnTo(location);
        navigate(returnTo === location.pathname + location.search + location.hash ? '/admin/stock' : returnTo, { replace: true });
      } else if (!isLoggedIn && location.pathname.startsWith('/admin')) {
        navigate(authPagePath('signin', adminAuthReturnTo(location)), { replace: true });
      }
    }, 0);
    return () => clearTimeout(timer);
  }, [isLocalTeaReferenceReview, isLoggedIn, navigate, location.pathname, location.search, location.hash]);

  // Close registry drawer when navigating to a different route
  useEffect(() => {
    setIsCartOpen(false);
  }, [location.pathname]);

  // Gate: authenticated user with no memberships yet, show waiting screen
  const isPlatformTier = platformRole === 'platform_owner' || platformRole === 'platform_admin';
  const needsMembershipGate = shouldShowNoMembershipGate({
    isAuthenticated, isDevAdmin, platformRole, membershipCount: memberships.length,
  });

  // The editorial receiver is a local preview-only surface with no database,
  // mutation, or persistence. Let it render against its local GET endpoints
  // without requiring production API credentials or an admin session.
  if (isLocalTeaReferenceReview) {
    return (
      <div className="h-full min-h-0 flex flex-col bg-tea-bg">
        <main id="main-content" tabIndex={-1} className="flex-1 min-h-0 overflow-auto">
          <Suspense fallback={<ViewFallback />}><WisdomView /></Suspense>
        </main>
      </div>
    );
  }

  // Early return for missing configuration (after all hooks)
  if (!isConfigured) {
    return (
      <div className="flex min-h-[100dvh] bg-tea-bg text-tea-text items-center justify-center p-6">
        <div className="bg-tea-surface border border-tea-border p-8 rounded-xl max-w-md w-full shadow-2xl text-center relative overflow-hidden">
            <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-tea-gold to-tea-gold/50"></div>
            <div className="mb-6 flex justify-center">
              <div className="p-4 bg-tea-gold/10 rounded-full border border-tea-accent-sub">
                <AlertTriangle className="text-tea-gold" size={32} />
              </div>
            </div>
            <h2 className="text-xl font-serif text-tea-text mb-2">Setup required</h2>
            <p className="text-tea-text-sec text-sm mb-6 leading-relaxed">
                The application cannot connect to the database. Please configure your API credentials to continue.
            </p>
            <div className="text-left bg-tea-bg/50 p-4 rounded-xl text-xs font-mono text-tea-text-sec mb-6 border border-tea-border space-y-2">
                <p>1. Open <span className="text-tea-text bg-tea-surface px-1 rounded">.env</span> file</p>
                <p>2. Find <span className="text-tea-gold">VITE_API_URL</span></p>
                <p>3. Set it to your Worker API URL</p>
            </div>
            <button onClick={() => window.location.reload()} className="btn-primary btn-primary-lg w-full">
                I've Updated It, Reload App
            </button>
        </div>
      </div>
    );
  }

  if (needsMembershipGate) {
    return (
      <NoMembershipGate
        onLogout={() => {
          clearToken();
          clearAccountState();
          setIsAuthenticated(false);
          navigate('/');
        }}
      />
    );
  }

  const handleLogout = () => {
    clearToken();
    clearAccountState();
    setIsAuthenticated(false);
    if (isDevAdmin) toggleDevAdmin();
    navigate('/');
  };

  const handleRefresh = () => {
    if (needsProducts) refetchProducts();
    refetchRates();
    showToast("Data refreshed", 'info');
  };

  const handleInventoryCategoryChange = (category: 'tea' | 'teaware') => {
    // What was open or searched for on one side is not on the other; the tab, the view and "all open" stay.
    const folds = new URLSearchParams(location.search).get(INVENTORY_FOLD_PARAM) === INVENTORY_FOLD_ALL_OPEN ? [] : [INVENTORY_FOLD_PARAM];
    setShelf(category === 'teaware' ? 'wares' : null, { drop: ['panel', 'details', 'side', 'triage', 'search', ...folds] });
    setInventorySearchQuery('');
  };

  return (
    <div className="flex flex-col flex-1 min-h-0 h-full bg-tea-bg text-tea-text font-sans selection:bg-tea-gold/30">
      <PullToRefreshIndicator pullDistance={pullDistance} isRefreshing={isRefreshing} progress={progress} />


      {/* Account / location switching lives inside Your Table (AccountPanel),
          not in a sticky admin bar. See AccountSwitcherChip there. The old
          top switcher bar was removed so no admin screen carries it. */}

      <main id="main-content" tabIndex={-1} className="flex-1 relative flex flex-col min-w-0 overflow-hidden">

        <AdminHistoryBar />
        <ManageRoomTabs />

        <div className={`flex-1 relative min-h-0 ${isOnInventory || isOnCapture || isOnIntake ? 'overflow-hidden' : 'overflow-y-auto pb-nav scroll-pb-nav'}`}>
          <Routes>
              <Route path="/" element={null} />
              <Route path="home" element={<Navigate to={carryQuery("../compass", location.search)} replace />} />

              {/* Member tools, all authenticated members */}
              <Route path="compass" element={
                <ProtectedRoute hasAccess={hasCatalogBundle} isLoggingIn={!isLoggedIn}>
                  <AdminPage>
                    <CompassWithMode onBack={curateBack} />
                  </AdminPage>
                </ProtectedRoute>
              } />
              {/* Fair capture: a maker's card and bags, one tap each, sent to Curate imports. */}
              <Route path="compass/fair" element={
                <ProtectedRoute hasAccess={hasCatalogBundle} isLoggingIn={!isLoggedIn}>
                  <FairCapture />
                </ProtectedRoute>
              } />
              {/* Curate version 2 is gone; its old addresses land on the live Curate. */}
              <Route path="compass/v2" element={<Navigate to={carryQuery(curateV2Target(location.search), location.search)} replace />} />
              <Route path="curate/v2" element={<Navigate to={carryQuery(curateV2Target(location.search), location.search)} replace />} />
              <Route path="compass-playbook" element={
                <ProtectedRoute hasAccess={hasCatalogBundle} isLoggingIn={!isLoggedIn}>
                  <AdminPage>
                    <CompassWithMode onBack={curateBack} />
                  </AdminPage>
                </ProtectedRoute>
              } />
              <Route path="compass-current" element={
                <ProtectedRoute hasAccess={hasCatalogBundle} isLoggingIn={!isLoggedIn}>
                  <AdminPage>
                    <CompassWithMode onBack={curateBack} />
                  </AdminPage>
                </ProtectedRoute>
              } />
              <Route path="capture" element={
                <ProtectedRoute hasAccess={hasCatalogBundle} isLoggingIn={!isLoggedIn}>
                  <AdminPage>
                    <DraftsView
                      showTeaReading={isOwnerTier}
                      products={products}
                      isLoading={loading}
                      isError={productsError}
                      onDraftCreated={refetchProducts}
                      onAddClick={() => navigate('/admin/stock?bring=1')}
                      rates={rates}
                    />
                  </AdminPage>
                </ProtectedRoute>
              } />

              {/* Member tools, events + samples open to all members */}
              <Route path="pour" element={<ProtectedRoute hasAccess={hasGatherBundle} isLoggingIn={!isLoggedIn}><AdminPage><PourView /></AdminPage></ProtectedRoute>} />
              <Route path="events" element={<ProtectedRoute hasAccess={hasGatherBundle} isLoggingIn={!isLoggedIn}><AdminPage><EventsManager /></AdminPage></ProtectedRoute>} />
              <Route path="events/:id" element={<ProtectedRoute hasAccess={hasGatherBundle} isLoggingIn={!isLoggedIn}><AdminPage><EventDetail /></AdminPage></ProtectedRoute>} />
              {tableCardOpen() && <Route path="events/:slug/card" element={<ProtectedRoute hasAccess={hasGatherBundle} isLoggingIn={!isLoggedIn}><AdminPage><SessionCardPage /></AdminPage></ProtectedRoute>} />}
              <Route path="tasting-events" element={<Navigate to={carryQuery("/admin/events", location.search)} replace />} />
              <Route path="tasting-events/new" element={<ProtectedRoute hasAccess={hasGatherBundle} isLoggingIn={!isLoggedIn}><AdminPage><TastingEventForm /></AdminPage></ProtectedRoute>} />
              <Route path="tasting-events/:sessionId" element={<ProtectedRoute hasAccess={hasGatherBundle} isLoggingIn={!isLoggedIn}><AdminPage><TastingControlRoom /></AdminPage></ProtectedRoute>} />
              <Route path="tasting-events/:sessionId/live" element={<ProtectedRoute hasAccess={hasGatherBundle} isLoggingIn={!isLoggedIn}><AdminPage><TastingControlRoom /></AdminPage></ProtectedRoute>} />
              <Route path="venues" element={<ProtectedRoute hasAccess={hasGatherBundle} isLoggingIn={!isLoggedIn}><AdminPage><VenueManager /></AdminPage></ProtectedRoute>} />
              <Route path="samples" element={<Navigate to={carryQuery("/admin/compass?sampleOrder=manage", location.search)} replace />} />

              {/* Operations: staff, admin, owner */}
              <Route path="sent" element={<Navigate to={salesPathFromSent(location.search)} replace />} />
              <Route path="activity" element={!hasSellBundle && hasPublishBundle && salesTab === 'collections' ? <Navigate to={carryQuery('/admin/collections', location.search)} replace /> : <ProtectedRoute hasAccess={canOpenActivity} isLoggingIn={!isLoggedIn}><AdminPage>{hasSellBundle ? <ActivityView products={products} canManageInventory={canManageInventory} canUseCollections={hasPublishBundle} /> : <StockWholesaleOrders />}</AdminPage></ProtectedRoute>} />
              <Route path="activity-logs" element={<Navigate to={carryQuery("/admin/activity?tab=log", location.search)} replace />} />
              <Route path="people" element={<ProtectedRoute hasAccess={canUsePeople} isLoggingIn={!isLoggedIn}><AdminPage><PeopleView userRole={userRole || 'user'} /></AdminPage></ProtectedRoute>} />
              <Route path="people/:customerId" element={<ProtectedRoute hasAccess={canUsePeople} isLoggingIn={!isLoggedIn}><AdminPage><CustomerProfilePage /></AdminPage></ProtectedRoute>} />
              {/* Tags are one tab of People; the standalone page was a second door to the same screen. */}
              <Route path="contact-tags" element={<Navigate to={carryQuery("/admin/people?tags=edit", location.search)} replace />} />

              {/* Management: admin, owner. Canonical route is /admin/stock;
                  /admin/inventory redirects to it (query string preserved for ?panel= deep links). */}
              <Route path="stock" element={
                <ProtectedRoute hasAccess={new URLSearchParams(location.search).get('view') === 'drafts' ? hasCatalogBundle : canManageInventory} isLoggingIn={!isLoggedIn}>
                  <AdminPage>
                    <InventoryView
                      key={JSON.stringify([scopeAccount, scopeUser])}
                      canReviewDrafts={hasCatalogBundle}
                      products={products}
                      isLoading={loading}
                      isError={productsError}
                      error={productsErrorObj}
                      onAddClick={() => navigate({ pathname: location.pathname, search: `?${withParam(new URLSearchParams(location.search), 'bring', '1')}` })}
                      onRefresh={refetchProducts}
                      onProductsChanged={reconcileProducts}
                      onProductDeleted={removeProduct}
                      externalCategory={inventoryCategory}
                      externalSearchQuery={inventorySearchQuery}
                      onSearchQueryChange={setInventorySearchQuery}
                      onCategoryChange={handleInventoryCategoryChange}
                      activeAccountName={activeMembership?.account_name || ''}
                      externalShowOptions={inventoryOptionsOpen}
                      onOptionsToggle={setInventoryOptionsOpen}
                    />
                    <BringInDoor onStockSheet={() => setIsImportOpen(true)} />
                    <TagListDoor />
                    <ArCreateDoor />
                  </AdminPage>
                </ProtectedRoute>
              } />
              <Route path="stock/words" element={<ProtectedRoute hasAccess={canManageInventory} isLoggingIn={!isLoggedIn}><AdminPage><YourWordsView key={JSON.stringify([scopeAccount, scopeUser])} /></AdminPage></ProtectedRoute>} />
              {/* The shelf walk: say how much there is of each tea and take its photo in one go. */}
              <Route path="stock/walk" element={<ProtectedRoute hasAccess={canManageInventory} isLoggingIn={!isLoggedIn}><AdminPage><ShelfWalkView key={JSON.stringify([scopeAccount, scopeUser])} /></AdminPage></ProtectedRoute>} />
              <Route path="inventory" element={<Navigate to={carryQuery("/admin/stock", location.search)} replace />} />
              <Route path="intake" element={<ProtectedRoute hasAccess={canManageInventory} isLoggingIn={!isLoggedIn}><AdminPage><IntakeWorkspace onRefresh={refetchProducts} rates={rates} /></AdminPage></ProtectedRoute>} />
              {/* Today folded into Your Table (Adrian, 2026-12-02). */}
              <Route path="dashboard" element={<Navigate to={carryQuery("/account", location.search)} replace />} />
              <Route path="vendors/:vendorId" element={<ProtectedRoute hasAccess={canManageInventory} isLoggingIn={!isLoggedIn}><AdminPage><VendorProfileView /></AdminPage></ProtectedRoute>} />
              <Route path="products/:id/story" element={<ProtectedRoute hasAccess={hasCatalogBundle} isLoggingIn={!isLoggedIn}><AdminPage>
                <ProductStoryView sales={hasSellBundle ? {
                  products, showToast,
                  onSuccess: () => { void queryClient.invalidateQueries({ queryKey: ['orders', scopeAccount] }); },
                } : undefined} />
              </AdminPage></ProtectedRoute>} />
              {/* Purchases live in Curate (bringing tea in) and the audit in Settings
                  since 2026-09-29; both were People tabs. Same gates as before. */}
              <Route path="purchase-orders" element={<ProtectedRoute hasAccess={isOwnerTier || hasStockBundle} isLoggingIn={!isLoggedIn}><AdminPage><PurchaseOrdersPage /></AdminPage></ProtectedRoute>} />
              <Route path="purchase-orders/map" element={<ProtectedRoute hasAccess={isOwnerTier} isLoggingIn={!isLoggedIn}><AdminPage><LogisticsMapPage /></AdminPage></ProtectedRoute>} />
              <Route path="audit" element={<ProtectedRoute hasAccess={isOwnerTier || hasMembersBundle} isLoggingIn={!isLoggedIn}><AdminPage><PeopleAuditView /></AdminPage></ProtectedRoute>} />
              <Route path="team" element={<Navigate to={carryQuery("/admin/access", location.search)} replace />} />
              {/* The Manage list calls this room Members, so /admin/members is a
                  natural address to type. The page lives at /admin/access. */}
              <Route path="members" element={<Navigate to={carryQuery("/admin/access", location.search)} replace />} />
              {/* The admin copy of the launch playbook was retired: it repeated the
                  Launch Center step for step, but kept its ticks in the browser, so
                  it could tell someone they were done when they were not. The public
                  page it shared a component with is untouched. Anyone holding the old
                  link lands on the checklist that reads live data instead. */}
              <Route path="launch-playbook" element={<Navigate to={carryQuery("/admin/account-settings", location.search)} replace />} />
              <Route path="access" element={<ProtectedRoute hasAccess={hasMembersBundle} isLoggingIn={!isLoggedIn}><AdminPage><AccessView /></AdminPage></ProtectedRoute>} />
              <Route path="access/platform" element={<ProtectedRoute hasAccess={!!platformRole} isLoggingIn={!isLoggedIn}><AdminPage><PlatformAccessView /></AdminPage></ProtectedRoute>} />
              <Route path="currency" element={<ProtectedRoute hasAccess={!!platformRole} isLoggingIn={!isLoggedIn}><AdminPage><CurrencyRatesView /></AdminPage></ProtectedRoute>} />
              <Route path="mcp-tokens" element={<ProtectedRoute hasAccess={isOwnerTier} isLoggingIn={!isLoggedIn}><AdminPage><MCPTokensView /></AdminPage></ProtectedRoute>} />
              <Route path="oauth-consent" element={<ProtectedRoute hasAccess={isOwnerTier} isLoggingIn={!isLoggedIn}><AdminPage><OAuthConsentView /></AdminPage></ProtectedRoute>} />
              {/* A signed-in host who is not a shop owner connects their own assistant on the site's page instead. */}
              <Route path="oauth-consent/:requestId" element={isLoggedIn && !isOwnerTier ? <HostConsentRedirect /> : <ProtectedRoute hasAccess={isOwnerTier} isLoggingIn={!isLoggedIn}><AdminPage><OAuthConsentView /></AdminPage></ProtectedRoute>} />
              <Route path="tasting-notes" element={<ProtectedRoute hasAccess={hasPublishBundle} isLoggingIn={!isLoggedIn}><AdminPage><CustomerNotesView /></AdminPage></ProtectedRoute>} />
              <Route path="catalog-review/teas/:groupId?" element={<ProtectedRoute hasAccess={isOwnerTier} isLoggingIn={!isLoggedIn}><Suspense fallback={null}><CatalogTeaReading /></Suspense></ProtectedRoute>} />
              <Route path="stock/gallery-proposals/:stockId/:proposalId?" element={<ProtectedRoute hasAccess={isOwnerTier} isLoggingIn={!isLoggedIn}><Suspense fallback={null}><StockGalleryProposal /></Suspense></ProtectedRoute>} />
              <Route path="yixing/*" element={<ProtectedRoute hasAccess={isOwnerTier} isLoggingIn={!isLoggedIn}><Suspense fallback={null}><OwnerYixing /></Suspense></ProtectedRoute>} />
              <Route path="wisdom" element={<ProtectedRoute hasAccess={hasPublishBundle} isLoggingIn={!isLoggedIn}><AdminPage><WisdomView /></AdminPage></ProtectedRoute>} />
              {/* Network hub, single page with tabbed surfaces */}
              <Route path="network" element={<ProtectedRoute hasAccess={canUseNetwork} isLoggingIn={!isLoggedIn}><AdminPage><NetworkLanding /></AdminPage></ProtectedRoute>} />
              {/* Legacy destination routes redirect into the hub with their tab */}
              <Route path="network/catalog" element={<Navigate to={carryQuery("/admin/network?tab=catalog", location.search)} replace />} />
              <Route path="network/suggestions" element={<Navigate to={carryQuery("/admin/network?tab=suggestions", location.search)} replace />} />
              <Route path="network/wholesale" element={<Navigate to={carryQuery("/admin/activity?tab=wholesale", location.search)} replace />} />
              <Route path="network/adoptions" element={<Navigate to={carryQuery("/admin/network?tab=adoptions", location.search)} replace />} />
              {/* Deep sub-pages keep their own URLs */}
              <Route path="network/listings/:listingId" element={<ProtectedRoute hasAccess={canUseNetwork} isLoggingIn={!isLoggedIn}><AdminPage><PartnerListingEdit /></AdminPage></ProtectedRoute>} />
              <Route path="network/wholesale/new" element={<ProtectedRoute hasAccess={hasSellBundle} isLoggingIn={!isLoggedIn}><AdminPage><WholesaleOrderDraft /></AdminPage></ProtectedRoute>} />
              <Route path="network/wholesale/:orderId" element={<ProtectedRoute hasAccess={hasSellBundle} isLoggingIn={!isLoggedIn}><AdminPage><WholesaleOrderDraft /></AdminPage></ProtectedRoute>} />
              <Route path="network/wholesale/:orderId/timeline" element={<ProtectedRoute hasAccess={hasSellBundle || hasStockBundle} isLoggingIn={!isLoggedIn}><AdminPage><WholesaleOrderTimeline /></AdminPage></ProtectedRoute>} />
              <Route path="account-settings" element={<ProtectedRoute hasAccess={isOwnerTier} isLoggingIn={!isLoggedIn}><AdminPage><AccountSettingsView /></AdminPage></ProtectedRoute>} />
              <Route path="platform" element={<ProtectedRoute hasAccess={!!platformRole} isLoggingIn={!isLoggedIn}><AdminPage><PlatformAdminView /></AdminPage></ProtectedRoute>} />
              <Route path="platform/audit-log" element={<ProtectedRoute hasAccess={!!platformRole} isLoggingIn={!isLoggedIn}><AdminPage><PlatformAuditLogPage /></AdminPage></ProtectedRoute>} />
              <Route path="platform/all-stock" element={<ProtectedRoute hasAccess={!!platformRole} isLoggingIn={!isLoggedIn}><AdminPage><MovementStockView /></AdminPage></ProtectedRoute>} />
              <Route path="magazine" element={<ProtectedRoute hasAccess={hasPublishBundle} isLoggingIn={!isLoggedIn}><AdminPage><MagazineView /></AdminPage></ProtectedRoute>} />
              <Route path="contributors" element={<ProtectedRoute hasAccess={isOwnerTier} isLoggingIn={!isLoggedIn}><Navigate to={carryQuery("/admin/people?tab=hosts", location.search)} replace /></ProtectedRoute>} />
              {/* A tab of Sales for whoever sells as well; someone who only publishes keeps the page (Adrian, 2026-12-25). */}
              <Route path="collections" element={<ProtectedRoute hasAccess={hasPublishBundle} isLoggingIn={!isLoggedIn}>{hasSellBundle ? <Navigate to={salesPathFromCollections(location.search)} replace /> : <AdminPage><CollectionsView /></AdminPage>}</ProtectedRoute>} />
              <Route path="collections/inbound/:pubId" element={<ProtectedRoute hasAccess={hasPublishBundle} isLoggingIn={!isLoggedIn}><AdminPage><InboundCollectionView /></AdminPage></ProtectedRoute>} />
              <Route path="collections/:id" element={<ProtectedRoute hasAccess={hasPublishBundle} isLoggingIn={!isLoggedIn}><AdminPage><CollectionEditView /></AdminPage></ProtectedRoute>} />

              {/* Legacy routes, redirect to new unified views */}
              <Route path="catalog" element={
                activeMembership?.is_platform_account
                  ? <Navigate to={carryQuery("/admin/stock", location.search)} replace />
                  : <ProtectedRoute hasAccess={hasCatalogBundle} isLoggingIn={!isLoggedIn}><AdminPage><CatalogView /></AdminPage></ProtectedRoute>
              } />
              <Route path="teaware" element={<Navigate to={carryQuery("/admin/stock", location.search)} replace />} />
              <Route path="personal" element={<Navigate to={carryQuery("/admin/stock", location.search)} replace />} />
              <Route path="customers" element={<Navigate to={carryQuery("/admin/people", location.search)} replace />} />
              <Route path="sources" element={<Navigate to={carryQuery("/admin/people", location.search)} replace />} />
              <Route path="orders" element={<Navigate to={carryQuery("/admin/activity?tab=orders", location.search)} replace />} />
              <Route path="records" element={<Navigate to={carryQuery("/admin/activity?tab=log", location.search)} replace />} />
              {/* The only control in the app labelled Settings used to land on
                  Contacts, which answers a different question entirely. It goes
                  to the shop's own settings now, which is what the word means
                  here. */}
              <Route path="settings" element={<Navigate to={carryQuery("/admin/account-settings", location.search)} replace />} />

              {/* Absolute on purpose. Under React Router 7 a relative target inside a
                  splat route resolves against the whole unmatched path, so "home"
                  from /admin/members went to /admin/members/home, which matched
                  this route again and grew /home/home/home forever. */}
              <Route path="*" element={<Navigate to={carryQuery("/admin/stock", location.search)} replace />} />
          </Routes>
        </div>


        {/* --- REGISTRY MANIFEST DRAWER --- */}
        <CartPanel
          mode="admin"
          isOpen={isCartOpen}
          onClose={() => setIsCartOpen(false)}
          cart={cart}
          setCart={setCart}
          onClearCart={clearCart}
          onSuccess={refetchProducts}
          rates={rates}
          showToast={showToast}
        />

        {isImportOpen && (
          <Suspense fallback={<ViewFallback />}>
            <CsvImportModal key={JSON.stringify([scopeAccount, scopeUser])} isOpen onClose={() => setIsImportOpen(false)} onComplete={refetchProducts} />
          </Suspense>
        )}

        <UndoKey say={showToast} />
        <CommandPalette onAddProduct={() => navigate(canManageInventory ? '/admin/stock?bring=1' : '/admin/compass?tab=library&bring=1')} externalOpen={isCommandPaletteOpen} onOpenChange={setIsCommandPaletteOpen} />

      </main>
    </div>
  );
};

interface AdminAppProps {
  onAccountClick?: () => void;
  onSearchClick?: () => void;
  onCartClick?: () => void;
}

const AdminApp = ({ onAccountClick, onSearchClick, onCartClick }: AdminAppProps) => (
  <ErrorBoundary>
    <ToastProvider>
      <AdminContent onAccountClick={onAccountClick} onSearchClick={onSearchClick} onCartClick={onCartClick} />
    </ToastProvider>
  </ErrorBoundary>
);


/** The host's own connection page, for a person with no shop to approve for. */
function HostConsentRedirect() {
  const { requestId = '' } = useParams<{ requestId: string }>();
  const location = useLocation();
  const target = `/connect/${encodeURIComponent(requestId)}`;
  return <Navigate to={carryQuery(target, location.search)} replace />;
}

export default AdminApp;
