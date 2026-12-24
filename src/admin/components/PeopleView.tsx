import { PageTop } from '../../components/shared/PageTop';
import { CapsTabs } from '../../components/shared/CapsTabs';
import React from 'react';
import { Navigate, useSearchParams } from 'react-router-dom';
import { useStepParam } from '../../hooks/useStepParam';
import { CustomersView } from './CustomersView';
import { SourcesView } from './SourcesView';
import { ContactTagsView } from '../views/ContactTagsView';
import { useAppStore } from '../store';
import { useAppStore as useMainStore, selectHasBundle, selectIsOwnerTier } from '../../lib/store';

// Customers, Suppliers and Tags since 2026-09-29 (todo/plans/archive/manage-regroup.md).
// Team was a deprecated copy of Members; Audit moved to Settings; Purchase
// Orders moved to Curate. Their old tab links forward to where they live now.
type PeopleTab = 'customers' | 'sources' | 'tags';
const MOVED_TABS: Record<string, string> = {
  team: '/admin/access',
  audit: '/admin/audit',
  'purchase-orders': '/admin/purchase-orders',
};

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

  const tabs: { id: PeopleTab; label: string; visible: boolean }[] = [
    { id: 'customers', label: 'Customers', visible: true },
    { id: 'sources',   label: 'Suppliers', visible: canSeeSources },
    { id: 'tags',      label: 'Tags',   visible: true },
  ];

  const visibleTabs = tabs.filter(t => t.visible);
  const [searchParams, setSearchParams] = useSearchParams();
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
        />
      </div>

      <div className="fit-sheet-body flex-1">
        {activeTab === 'customers' && <CustomersView />}
        {activeTab === 'sources' && canSeeSources && <SourcesView />}
        {activeTab === 'tags' && <ContactTagsView embedded />}
      </div>
    </div>
  );
};
