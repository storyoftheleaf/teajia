import { Suspense, type ComponentType } from 'react';
import { Route } from 'react-router-dom';
import { ErrorBoundary } from '../../admin/components/ErrorBoundary';
import { EmblemLoader } from '../../components/shared/EmblemLoader';
import { lazyPreload } from '../../lib/lazyWithRetry';
import { teaHousesOpen } from '../../lib/teaHouses';

/**
 * The Tea Houses section's routes, kept out of App.tsx, which is past its
 * length ceiling. Visit (K5 part one), Overview, Build, Work and each
 * house's portfolio page (K5 part two) are behind TEA_HOUSES_OPEN. Closed,
 * none is registered, so each address answers exactly as an address that
 * does not exist (A4 review, finding 12).
 */
const TeaHousesVisitPage = lazyPreload(() => import('../TeaHousesVisitPage'), EmblemLoader);
export const TeaHousesOverviewPage = lazyPreload(() => import('./TeaHousesOverviewPage'), EmblemLoader);
const TeaHousesBuildPage = lazyPreload(() => import('./TeaHousesBuildPage'), EmblemLoader);
const TeaHousesWorkPage = lazyPreload(() => import('./TeaHousesWorkPage'), EmblemLoader);
const TeaHousePortfolioPage = lazyPreload(() => import('./TeaHousePortfolioPage'), EmblemLoader);
const TeaSpaceIdeasPage = lazyPreload(() => import('./TeaSpaceIdeasPage'), EmblemLoader);
const TeaSpacePage = lazyPreload(() => import('./TeaSpacePage'), EmblemLoader);

const page = (Page: ComponentType) => <ErrorBoundary><Suspense fallback={<EmblemLoader />}><Page /></Suspense></ErrorBoundary>;

/** Called inside the site's <Routes>, as `{teaHouseRoutes()}`. */
export function teaHouseRoutes() {
  if (!teaHousesOpen()) return [];
  return [
    <Route key="visit" path="/tea-houses/visit" element={page(TeaHousesVisitPage)} />,
    <Route key="overview" path="/tea-houses" element={page(TeaHousesOverviewPage)} />,
    <Route key="ideas" path="/tea-houses/ideas" element={page(TeaSpaceIdeasPage)} />,
    <Route key="space" path="/tea-houses/space/:id" element={page(TeaSpacePage)} />,
    <Route key="build" path="/tea-houses/build" element={page(TeaHousesBuildPage)} />,
    <Route key="work" path="/tea-houses/work" element={page(TeaHousesWorkPage)} />,
    <Route key="house" path="/tea-houses/work/:slug" element={page(TeaHousePortfolioPage)} />,
  ];
}
