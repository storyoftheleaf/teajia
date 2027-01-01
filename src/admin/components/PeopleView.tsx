import { PageTop } from '../../components/shared/PageTop';
import { CapsTabs } from '../../components/shared/CapsTabs';
import React, { Suspense } from 'react';
import { Plus } from 'lucide-react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import { useStepParam } from '../../hooks/useStepParam';
import { CustomersView } from './CustomersView';
import { SourcesView } from './SourcesView';
import { lazyPreload } from '../../lib/lazyWithRetry';
import { useAppStore } from '../store';
import { useAppStore as useMainStore, selectHasBundle, selectIsOwnerTier } from '../../lib/store';

// Hosts moved in from Publish, and tags became words over the customer list
// (Adrian, 2026-12-25). Earlier moves: todo/plans/archive/manage-regroup.md.
// Team was a deprecated copy of Members; Audit moved to Settings; Purchase
// Orders moved to Curate. Their old tab links forward to where they live now.
type PeopleTab = 'customers' | 'sources' | 'hosts' | 'sellers';
const MOVED_TABS: Record<string, string> = {
  team: '/admin/access',
  audit: '/admin/audit',
  'purchase-orders': '/admin/purchase-orders',
  tags: '/admin/people?tags=edit',
};

// The host editor carries the photo tools, so it is not part of opening the list.
const ContributorsView = lazyPreload(() => import('../views/ContributorsView').then(m => ({ default: m.ContributorsView })));
const SellersView = lazyPreload(() => import('../views/SellersView').then(m => ({ default: m.SellersView })));

interface PeopleViewProps {
  userRole: string;
  /** List of roles that can see the Sources tab */
  sourcesAccess?: string[];
}

export const PeopleView: React.FC<PeopleViewProps> = ({
  userRole,
  sourcesAccess = ['owner'],
}) => {
  const { isDevAdmin } = useAppStore();
  const effectiveRole = userRole || (isDevAdmin ? 'owner' : 'user');
  // The role handed down here is the global account type, and everyone invited
  // to run a shop carries the ordinary one, so four of these six tabs went
  // missing for the very people who own the shop. Their standing in this shop
  // is the question that belongs here.
  const ownsThisShop = useMainStore(selectIsOwnerTier);
  const hasStockAccess = useMainStore(s => selectHasBundle(s, 'stock'));

  const canSeeSources = ownsThisShop || hasStockAccess || sourcesAccess.includes(effectiveRole);
  // The same people the Manage list and the old Hosts address let in.
  const canSeeHosts = ownsThisShop || effectiveRole === 'owner' || effectiveRole === 'admin';

  // People who sell their own teas through Teajia: Teajia's owner alone.
  const ownsTeajia = useMainStore(state => state.platformRole === 'platform_owner');

  const tabs: { id: PeopleTab; label: string; visible: boolean }[] = [
    { id: 'customers', label: 'Customers', visible: true },
    { id: 'sources',   label: 'Suppliers', visible: canSeeSources },
    { id: 'hosts',     label: 'Hosts',  visible: canSeeHosts },
    { id: 'sellers',   label: 'Sellers', visible: ownsTeajia },
  ];

  const visibleTabs = tabs.filter(t => t.visible);
  const [searchParams] = useSearchParams();
  const [, openHost] = useStepParam('host');
  const rawTabParam = searchParams.get('tab');
  const movedTo = rawTabParam ? MOVED_TABS[rawTabParam] : undefined;
  const rawTab = rawTabParam as PeopleTab | null;
  const fallback = visibleTabs[0]?.id || 'customers';
  const activeTab: PeopleTab = rawTab && visibleTabs.find(t => t.id === rawTab) ? rawTab : fallback;
  // Each tab is a step in history (CLAUDE.md, "Back and forward").
  const [, stepTab] = useStepParam('tab', activeTab);
  const setActiveTab = (tab: PeopleTab) => stepTab(tab, { only: true });

  if (movedTo) return <Navigate to={movedTo} replace />;

  return (
    <div className="fit-sheet h-full flex flex-col overflow-y-auto bg-tea-bg">
      <div className="mx-auto w-full max-w-7xl flex-shrink-0 px-4 md:px-6 lg:px-10">
        <PageTop
          room
          className="!mb-0"
          title="People"
          tabs={<CapsTabs ariaLabel="People" tabs={visibleTabs} active={activeTab} onChange={setActiveTab} />}
          aside={activeTab === 'hosts' ? (
            <button type="button" onClick={() => openHost('new')} className="btn-secondary tap-target"><Plus size={13} aria-hidden /> New host</button>
          ) : activeTab === 'customers' && ownsThisShop && (
            <Link to="/admin/access?add=1" className="btn-secondary tap-target"><Plus size={13} aria-hidden /> Invite</Link>
          )}
        />
      </div>

      <div className="fit-sheet-body flex-1">
        {activeTab === 'customers' && <CustomersView />}
        {activeTab === 'sources' && canSeeSources && <SourcesView />}
        {activeTab === 'hosts' && <Suspense fallback={null}><ContributorsView /></Suspense>}
        {activeTab === 'sellers' && <Suspense fallback={null}><SellersView /></Suspense>}
      </div>
    </div>
  );
};
