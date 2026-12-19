import { Suspense, type ComponentType } from 'react';
import { Navigate, Route } from 'react-router-dom';
import { ErrorBoundary } from '../../admin/components/ErrorBoundary';
import { PageOutline } from '../../components/shared/SectionSkeleton';
import { TeaSpacesOutline } from '../../components/shared/sectionOutlines';
import { lazyPreload } from '../../lib/lazyWithRetry';
import { teaHousesOpen } from '../../lib/teaHouses';

/**
 * The Tea Houses section's routes, kept out of App.tsx, which is past its
 * length ceiling. Visit (K5 part one), Overview, Build, Work and each
 * house's portfolio page (K5 part two) are behind TEA_HOUSES_OPEN. Closed,
 * none is registered, so each address answers exactly as an address that
 * does not exist (A4 review, finding 12).
 */
export const TeaHousesOverviewPage = lazyPreload(() => import('./TeaHousesOverviewPage'), TeaSpacesOutline);
const TeaHousesBuildPage = lazyPreload(() => import('./TeaHousesBuildPage'), PageOutline);
const TeaHousesWorkPage = lazyPreload(() => import('./TeaHousesWorkPage'), PageOutline);
const TeaHousePortfolioPage = lazyPreload(() => import('./TeaHousePortfolioPage'), PageOutline);
const TeaSpaceIdeasPage = lazyPreload(() => import('./TeaSpaceIdeasPage'), PageOutline);
const TeaSpacePage = lazyPreload(() => import('./TeaSpacePage'), PageOutline);

const page = (Page: ComponentType, Outline: ComponentType = PageOutline) => <ErrorBoundary><Suspense fallback={<Outline />}><Page /></Suspense></ErrorBoundary>;

/** Called inside the site's <Routes>, as `{teaHouseRoutes()}`. */
export function teaHouseRoutes() {
  if (!teaHousesOpen()) return [];
  return [
    // Visit a tea space folded into the tea spaces page (Adrian, 2026-12-16).
    <Route key="visit" path="/tea-houses/visit" element={<Navigate to="/tea-houses" replace />} />,
    <Route key="overview" path="/tea-houses" element={page(TeaHousesOverviewPage, TeaSpacesOutline)} />,
    <Route key="ideas" path="/tea-houses/ideas" element={page(TeaSpaceIdeasPage)} />,
    <Route key="space" path="/tea-houses/space/:id" element={page(TeaSpacePage)} />,
    <Route key="build" path="/tea-houses/build" element={page(TeaHousesBuildPage)} />,
    <Route key="work" path="/tea-houses/work" element={page(TeaHousesWorkPage)} />,
    <Route key="house" path="/tea-houses/work/:slug" element={page(TeaHousePortfolioPage)} />,
  ];
}
