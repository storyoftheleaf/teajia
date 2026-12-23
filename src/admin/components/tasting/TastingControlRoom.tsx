import { useState } from 'react';
import { useNavigate, useParams, useLocation } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient, type UseQueryResult } from '@tanstack/react-query';
import { ChevronLeft } from 'lucide-react';
import { api } from '../../../lib/api';
import {
  STATUS_PILL_BASE,
  STATUS_PILL_VARIANTS,
} from '../../constants';
import { ShareScreen } from './ShareScreen';
import { LiveMatrix } from './LiveMatrix';
import { usePrivateQueryScope } from '../../hooks/usePrivateQueryScope';
import { Modal } from '../../../components/shared/Modal';
import { LoadFailed } from '../../../components/shared/LoadFailed';
import { TabList, TabPanel, useTabsIds, type TabItem } from '../../../components/shared/Tabs';

type Tab = 'share' | 'live';

interface SessionEnvelope {
  session: { id: string; title?: string | null; status: 'active' | 'completed'; created_by_user_id: string; event_id?: string | null; event_title?: string | null };
}

interface HostLive {
  session: { id: string; status: 'active' | 'completed'; title?: string | null };
  teas: { id: string; tea_name: string; tea_metadata: { name?: string }; position: number }[];
  members: { user_id: string; name?: string | null; user_name?: string | null }[];
  verdicts: {
    user_id: string;
    session_tea_id: string;
    verdict?: string;
    tasting_data?: { wouldBuy?: boolean; quality?: number } | null;
    notes?: string;
  }[];
  progress: { user_id: string; completed: number; total: number }[];
}

export interface HostLiveProps {
  liveQuery: UseQueryResult<HostLive>;
  completed: boolean;
}

const TABS: TabItem[] = [
  { id: 'share', label: 'Share' },
  { id: 'live', label: 'Live' },
];

export function TastingControlRoom() {
  const { sessionId } = useParams<{ sessionId: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();
  const scope = usePrivateQueryScope();
  const tabsId = useTabsIds();
  const [confirmComplete, setConfirmComplete] = useState(false);

  // Derived from the URL: no separate state, so browser back/forward stays in sync.
  const tab: Tab = location.pathname.endsWith('/live') ? 'live' : 'share';

  const { data, isLoading, isError, refetch } = useQuery<SessionEnvelope>({
    queryKey: ['session', sessionId, ...scope.key],
    queryFn: () => api.sessions.get(sessionId!),
    enabled: !!sessionId && scope.ready,
    staleTime: 5_000,
  });

  // A host on another device can end the tasting while this room is open.
  const session = scope.ready ? data?.session : undefined;
  const liveQuery = useQuery<HostLive>({
    queryKey: ['tasting-host-live', sessionId, ...scope.key],
    queryFn: () => api.sessions.hostLive(sessionId!),
    enabled: !!sessionId && !!session && !isError,
    staleTime: 0,
    refetchInterval: query => session?.status === 'completed' || query.state.data?.session.status === 'completed'
      ? false : tab === 'share' ? 5_000 : 7_000,
  });
  const isCompleted = session?.status === 'completed' || liveQuery.data?.session.status === 'completed';

  const completeMutation = useMutation({
    mutationFn: () => api.sessions.complete(sessionId!),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['session', sessionId] });
      queryClient.invalidateQueries({ queryKey: ['tasting-sessions'] });
      queryClient.invalidateQueries({ queryKey: ['tasting-host-live', sessionId] });
      setConfirmComplete(false);
    },
    onError: async () => {
      // A lost reply may still have ended the tasting. Check before offering a retry.
      const latest = await refetch();
      if (latest.data?.session.status === 'completed') setConfirmComplete(false);
    },
  });

  if (!sessionId) return null;

  const setTab = (next: string) => {
    const base = `/admin/tasting-events/${sessionId}`;
    const target = next === 'live' ? `${base}/live` : base;
    // A history entry, so browser back returns to the other view.
    if (target !== location.pathname) navigate(target);
  };

  return (
    <div className="fit-sheet h-full flex flex-col overflow-y-auto bg-tea-bg">
      {/* Title bar, narrow chrome */}
      <header className="shrink-0 px-4 md:px-6 lg:px-10 max-w-5xl w-full mx-auto h-16 flex items-end pb-3 gap-3">
        <button
          type="button"
          onClick={() => navigate('/admin/tasting-events')}
          className="text-tea-text-sec hover:text-tea-text inline-flex items-center gap-1 tap-target -ml-1"
        >
          <ChevronLeft size={16} aria-hidden="true" />
          <span className="text-ui-13">Tasting events</span>
        </button>
        <div className="flex-1 min-w-0 flex items-baseline gap-3 justify-end">
          <h1 className="h2 text-tea-text truncate" aria-busy={isLoading}>
            {isLoading ? 'Loading…' : session?.title || 'Tasting'}
          </h1>
          {isCompleted && (
            <span className={`${STATUS_PILL_BASE} ${STATUS_PILL_VARIANTS.archived}`}>
              Completed
            </span>
          )}
        </div>
      </header>

      {session?.event_id && session.event_title && (
        <p className="px-4 md:px-6 lg:px-10 pb-2 max-w-5xl w-full mx-auto text-ui-13 text-tea-text-sec break-words">
          RSVP event · {session.event_title}
        </p>
      )}

      {/* Tab strip */}
      <TabList
        tabs={TABS}
        activeId={tab}
        onChange={setTab}
        ariaLabel="Tasting control room sections"
        baseId={tabsId}
        className="shrink-0 px-4 md:px-6 lg:px-10 max-w-5xl w-full mx-auto"
      />

      {/* Body */}
      <div className="fit-sheet-body flex-1">
        {isError && <LoadFailed sentence="The tasting couldn’t be loaded." onRetry={() => void refetch()} className="px-4 py-3" />}
        <TabPanel tabId="share" baseId={tabsId} isActive={tab === 'share'}>
          {session && !isError && <ShareScreen sessionId={sessionId} liveQuery={liveQuery} completed={isCompleted} />}
        </TabPanel>
        <TabPanel tabId="live" baseId={tabsId} isActive={tab === 'live'}>
          {session && !isError && <LiveMatrix liveQuery={liveQuery} completed={isCompleted} />}
        </TabPanel>
      </div>

      {session && !isError && !isCompleted && (
        <footer className="shrink-0 border-t border-tea-border bg-tea-bg">
          <div className="px-4 md:px-6 lg:px-10 max-w-5xl w-full mx-auto py-3 flex items-center justify-end pb-nav-gap lg:pb-3">
            <button
              type="button"
              onClick={() => { completeMutation.reset(); setConfirmComplete(true); }}
              className="btn-quiet tap-target"
            >
              Complete tasting
            </button>
          </div>
        </footer>
      )}

      <Modal
        isOpen={confirmComplete && !!session && !isCompleted}
        onClose={() => { if (!completeMutation.isPending) setConfirmComplete(false); }}
        title="End the session for everyone?"
        variant="center"
        hideClose
        initialFocus="container"
        disableBackdropClose
      >
        <div className="px-6 pb-6 pt-2">
          <p className="text-ui-13 text-tea-text-sec mb-6">
            Guests can reopen their own tasting notes after the session ends. New verdicts close when you end the session.
          </p>
          {completeMutation.isError && (
            <p role="alert" className="text-ui-13 text-tea-text mb-3">Couldn’t confirm the tasting ended. Try again.</p>
          )}
          <div className="flex items-center justify-between gap-2 pt-4 border-t border-tea-border">
            <button
              type="button"
              onClick={() => setConfirmComplete(false)}
              disabled={completeMutation.isPending}
              className="btn-quiet tap-target"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={completeMutation.isPending}
              onClick={() => completeMutation.mutate()}
              className="btn-primary tap-target"
            >
              {completeMutation.isPending ? 'Ending…' : 'End session'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
