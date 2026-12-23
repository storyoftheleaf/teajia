// The UX preview answers its own API calls; it must be in place before anything fetches.
import './pages/preview/uxCurateStock/installStub';
import { shouldRetryQuery } from './lib/serviceAvailability';
import { rememberFailedModule } from './lib/recoverFromChunkError';
import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { PageLinks } from './lib/pageLinks';
import { QueryClient } from '@tanstack/react-query';
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import { createSyncStoragePersister } from '@tanstack/query-sync-storage-persister';
import { HelmetProvider } from 'react-helmet-async';
import App from './App';
import { ThemeProvider } from './context/ThemeContext';
const LibraryPreviewPage = import.meta.env.DEV ? React.lazy(() => import('./pages/LibraryPreviewPage')) : null;
import { AUTH_TOKEN_CHANGED_EVENT } from './lib/api';
import { captureAfterSitCredential } from './lib/afterSitAccess';
import { shouldPersistQueryKey } from './lib/queryPersistence';
import { COMMERCE_CHANGED_EVENT, refreshCommerceQueries, type CommerceChange } from './lib/refreshCommerce';
import { captureOrderViaFromLocation } from './lib/orderVia';
import { sweepEndedWays } from './lib/keptWay';
import { startStoreProductFetch } from './lib/storefrontApi';
import { resolveInventoryStoreSlug } from './lib/publicProductNavigation';
import { useAppStore } from './lib/store';
import './styles/tailwind.css';
import './styles/card-utilities.css';

// A failed preload reports a non-bubbling error on its link.
window.addEventListener('error', rememberFailedModule, true);
captureAfterSitCredential();
// A way in kept on this phone leaves once its session has ended, on any visit
// to the site, not only when a guest page is opened again (src/lib/keptWay.ts).
void sweepEndedWays();

// A tea's page opened from a link asks for its tea now, alongside the page's
// code, so the outline gives way to the tea a second or so sooner.
(() => {
  const match = /^\/shop\/product\/([^/]+)\/?$/.exec(window.location.pathname);
  if (!match) return;
  try {
    const address = decodeURIComponent(match[1]);
    const store = resolveInventoryStoreSlug(new URLSearchParams(window.location.search), useAppStore.getState().shopStoreSlug);
    startStoreProductFetch(store, address);
  } catch { /* a malformed address: the page reports it */ }
})();

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 60 * 5, // 5 minutes
      gcTime: 1000 * 60 * 60 * 24, // 24h — kept on disk
      refetchOnWindowFocus: false,
      retry: shouldRetryQuery,
      retryDelay: attemptIndex => Math.min(500 * (2 ** attemptIndex), 2_000),
    },
  },
});

// Old snapshots may contain invoices and attendees from before private query
// filtering existed. Delete that snapshot before the provider can hydrate it.
const queryStorage = (() => {
  try { return window.localStorage; } catch { return undefined; }
})();
try { queryStorage?.removeItem('teajia-query-cache'); } catch { /* storage blocked */ }

const persister = createSyncStoragePersister({
  storage: queryStorage,
  key: 'teajia-public-query-cache',
  throttleTime: 1000,
});

// Token replacement, expiry, account switch, and logout all discard private
// in-memory results. A late response belongs to its old, detached query.
window.addEventListener(AUTH_TOKEN_CHANGED_EVENT, () => queryClient.clear());
window.addEventListener(COMMERCE_CHANGED_EVENT, event => {
  const change = (event as CustomEvent<CommerceChange>).detail;
  if (!change?.queriesInvalidated) void refreshCommerceQueries(queryClient, change?.accountId, {
    changedProductIds: change?.productIds,
    kind: change?.kind,
  });
});

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error("Could not find root element to mount to");
}

// Launch 1: a thank-you tea link opened in a new tab carries ?via= (src/lib/orderVia.ts).
captureOrderViaFromLocation();

const root = ReactDOM.createRoot(rootElement);
root.render(
  <React.StrictMode>
    <HelmetProvider>
      <PersistQueryClientProvider
        client={queryClient}
        persistOptions={{
          persister,
          maxAge: 1000 * 60 * 60 * 24, // 24h
          // A snapshot saved before scores were taken off public reads is
          // dropped, not restored (Adrian, 2026-11-26: a score is personal).
          buster: 'scores-personal-2026-11-26',
          dehydrateOptions: {
            shouldDehydrateQuery: (q) => {
              return q.state.status === 'success' && shouldPersistQueryKey(q.queryKey);
            },
          },
        }}
      >
        <BrowserRouter>
          <PageLinks />
          {LibraryPreviewPage && window.location.pathname === '/dev/library-preview'
            ? <ThemeProvider><React.Suspense fallback={<p>Loading Library preview…</p>}><LibraryPreviewPage /></React.Suspense></ThemeProvider>
            : <App />}
        </BrowserRouter>
      </PersistQueryClientProvider>
    </HelmetProvider>
  </React.StrictMode>
);
