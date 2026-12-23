import { PageTop } from '../../components/shared/PageTop';
import { CapsTabs } from '../../components/shared/CapsTabs';
import React, { useMemo } from 'react';
import { Navigate, useSearchParams } from 'react-router-dom';
import { useStepParam } from '../../hooks/useStepParam';
import { useShallow } from 'zustand/react/shallow';

import { useAppStore, selectHasBundle } from '../../lib/store';
import { CatalogBrowse } from './CatalogBrowse';
import { SuggestionsInbox } from './SuggestionsInbox';
import { AdoptionQueue } from './AdoptionQueue';

// ─────────────────────────────────────────────────────────────────────────────
// Network hub, single page that holds the four working surfaces as tabs.
//
// One sidebar entry, one URL, one place. Catalog / Suggestions / Wholesale /
// Adoptions live here as text-link tabs. Deep sub-pages (an open wholesale
// order, a listing edit) remain on their own routes and link back here.
// ─────────────────────────────────────────────────────────────────────────────

// Wholesale moved to Sales on 2026-09-29 (todo/plans/archive/manage-regroup.md); an
// old ?tab=wholesale link forwards there.
type NetworkTab = 'catalog' | 'suggestions' | 'adoptions';

interface TabSpec {
  id: NetworkTab;
  label: string;
  visible: boolean;
}

export const NetworkLanding: React.FC = () => {
  const { memberships, activeAccountId, platformRole } = useAppStore(
    useShallow(s => ({
      memberships: s.memberships,
      activeAccountId: s.activeAccountId,
      platformRole: s.platformRole,
    })),
  );

  const hasCatalog = selectHasBundle({ memberships, activeAccountId, platformRole }, 'catalog');
  const hasSell = selectHasBundle({ memberships, activeAccountId, platformRole }, 'sell');
  const isPlatform = !!platformRole;

  const tabs: TabSpec[] = useMemo(() => [
    { id: 'catalog',     label: 'Catalog',     visible: hasCatalog },
    { id: 'suggestions', label: 'Suggestions', visible: hasCatalog },
    { id: 'adoptions',   label: 'Adoptions',   visible: isPlatform },
  ], [hasCatalog, hasSell, isPlatform]);

  const visibleTabs = tabs.filter(t => t.visible);
  const fallback: NetworkTab = visibleTabs[0]?.id ?? 'catalog';

  const [searchParams, setSearchParams] = useSearchParams();
  const rawTab = searchParams.get('tab') as NetworkTab | null;
  const activeTab: NetworkTab =
    rawTab && visibleTabs.find(t => t.id === rawTab) ? rawTab : fallback;

  const [, stepTab] = useStepParam('tab', activeTab);

  if (rawTab === ('wholesale' as NetworkTab)) return <Navigate to="/admin/activity?tab=wholesale" replace />;
  const setActiveTab = (tab: NetworkTab) => {
    stepTab(tab, { only: true }); // a step in history (CLAUDE.md, "Back and forward")
  };

  return (
    <div className="pb-nav-gap-lg">

      <div className="mx-auto max-w-3xl px-4 md:px-8">
        <PageTop
          room
          className="!mb-8"
          title="Network"
          line="Teas other houses keep, which you can carry in your own shop."
          tabs={visibleTabs.length > 0 && <CapsTabs ariaLabel="Network sections" tabs={visibleTabs} active={activeTab} onChange={setActiveTab} />}
        />
      </div>

      {/* Active tab content, each surface rendered embedded so its own header
          padding doesn't double up with the hub container's. */}
      <div>
        {visibleTabs.length === 0 && (
          <p className="px-4 md:px-8 max-w-2xl mx-auto font-body italic text-ui-15 text-tea-text-sec leading-[1.7]">
            Your account doesn't yet have the bundles that open the network's
            working surfaces. Ask your owner about Catalog or Sell.
          </p>
        )}
        {activeTab === 'catalog'     && hasCatalog && <CatalogBrowse embedded />}
        {activeTab === 'suggestions' && hasCatalog && <SuggestionsInbox embedded />}
        {activeTab === 'adoptions'   && isPlatform && <AdoptionQueue embedded />}
      </div>
    </div>
  );
};

export default NetworkLanding;
