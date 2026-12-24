import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Bell, Copy, Plus, Search, X } from 'lucide-react';
import { SheetOption } from '../../components/shared/BottomSheet';
import { Button } from '../../components/shared/Button';
import { CapsTabs } from '../../components/shared/CapsTabs';
import { Modal } from '../../components/shared/Modal';
import { PageTop } from '../../components/shared/PageTop';
import { useInputParam, useStepParam } from '../../hooks/useStepParam';
import { api } from '../../lib/api';
import { useAdminBack } from '../hooks/useAdminBack';
import type { TeaEvent } from '../../types/events';
import { SESSION_STATUS_PILL, STATUS_PILL_BASE, STATUS_PILL_VARIANTS } from '../constants';
import { useEvents } from '../hooks/useEventData';
import { usePrivateQueryScope } from '../hooks/usePrivateQueryScope';
import { EventForm } from './EventForm';
import { IndexFrame } from './IndexRow';
import { pickSessions, sessionRows, spacedCode, type SessionRow, type SessionTab, type TastingRecord } from './sessionRows';
import { Trouble } from './Sheet';
import { useToast } from './Toast';

const TABS: Array<{ id: SessionTab; label: string }> = [{ id: 'upcoming', label: 'Upcoming' }, { id: 'past', label: 'Past' }, { id: 'drafts', label: 'Drafts' }];
const EMPTY: Record<SessionTab, string> = { upcoming: 'Nothing coming up.', past: 'Nothing past yet.', drafts: 'No drafts.' };
const WORD = 'tap-target inline-flex items-center px-2 text-ui-13 text-tea-text-sec hover:text-tea-text transition-colors';

/** Tables and tastings, one list. `?new=1` asks which to make, `?new=table` is the table's form; both are steps. */
export const EventsManager: React.FC = () => {
  const navigate = useNavigate();
  const { showToast } = useToast();
  const scope = usePrivateQueryScope();
  const eventsQuery = useEvents();
  const tastingsQuery = useQuery<{ sessions: TastingRecord[] }>({
    queryKey: ['tasting-sessions', ...scope.key],
    enabled: scope.ready,
    retry: false,
    queryFn: () => api.sessions.list({ limit: 100 }),
    staleTime: 15_000,
  });
  const [tab, setTab] = useStepParam('tab');
  const [adding, setAdding] = useStepParam('new');
  const [search, setSearch] = useInputParam('search');
  // Closing steps back off the entry that opened it, so Back never reopens it.
  const closeNew = useAdminBack('/admin/events');
  const [duplicateDialog, setDuplicateDialog] = useState<{ event: TeaEvent; slug: string; eventDate: string; error: string | null } | null>(null);

  const events = eventsQuery.data;
  const tastings = scope.ready ? tastingsQuery.data?.sessions : undefined;
  const rows = useMemo(() => sessionRows(events ?? [], Array.isArray(tastings) ? tastings : []), [events, tastings]);
  // With no tab chosen, a search looks through all of them: a sale's session may be on any.
  const chosen = TABS.find(t => t.id === tab)?.id ?? (search.trim() ? null : 'upcoming');
  const shown = useMemo(() => pickSessions(rows, chosen, search), [rows, chosen, search]);
  const loading = !scope.ready || eventsQuery.isLoading || tastingsQuery.isLoading;
  const failed = eventsQuery.isError || tastingsQuery.isError;

  const chooseTab = (next: SessionTab) => {
    if (next !== chosen) setTab(next === 'upcoming' && !search.trim() ? null : next);
  };

  const handleDuplicate = (event: TeaEvent) => {
    setDuplicateDialog({ event, slug: `${event.slug}-copy`, eventDate: '', error: null });
  };

  const handleConfirmDuplicate = async () => {
    if (!duplicateDialog || !duplicateDialog.slug.trim() || !duplicateDialog.eventDate) return;
    try {
      await api.events.duplicate(duplicateDialog.event.id, {
        slug: duplicateDialog.slug.trim(),
        eventDate: duplicateDialog.eventDate,
      });
      void eventsQuery.refetch();
      showToast('Table duplicated', 'success');
      setDuplicateDialog(null);
    } catch (err: any) {
      const message = err.message || 'Failed to duplicate';
      setDuplicateDialog(prev => prev ? { ...prev, error: message } : null);
      showToast(message, 'error');
    }
  };

  const handleCreated = (createdEventId?: string) => {
    void eventsQuery.refetch();
    // history: refine (the finished form gives its place to the table it made)
    if (createdEventId) navigate(`/admin/events/${createdEventId}`, { replace: true });
    else closeNew();
  };

  return (
    <div className="page-column pb-nav-gap">
      <PageTop
        room
        title="Sessions"
        aside={<div className="flex items-center gap-1 sm:gap-3">
          <Button variant="plain" type="button" className={WORD} onClick={() => navigate('/admin/venues')}>Places</Button>
          <Button variant="plain" type="button" className={WORD} onClick={() => navigate('/admin/pour')}>Pour</Button>
          <button type="button" className="btn-secondary tap-target" onClick={() => setAdding('1')}><Plus size={13} aria-hidden="true" />New</button>
        </div>}
        tabs={<CapsTabs
          ariaLabel="Sessions"
          tabs={TABS.map(t => ({ ...t, count: loading ? undefined : rows.filter(row => row.tabs.includes(t.id)).length }))}
          active={chosen as SessionTab}
          onChange={chooseTab}
        />}
      />

      {(rows.length > 0 || search) && (
        <div className="relative mb-5">
          <Search size={14} className="absolute left-0 top-1/2 -translate-y-1/2 text-tea-text-dim pointer-events-none" aria-hidden="true" />
          <input
            type="text"
            value={search}
            onChange={e => setSearch(e.target.value)}
            onKeyDown={e => { if (e.key === 'Escape') setSearch(''); }}
            placeholder="Title, date, location or status"
            aria-label="Search sessions"
            className="w-full min-h-tap bg-transparent border-0 border-b border-tea-border rounded-none pl-6 pr-12 py-2 text-ui-14 font-serif text-tea-text placeholder:text-tea-text-dim focus:border-tea-gold focus:outline-none transition-colors"
          />
          {search && (
            <button type="button" onClick={() => setSearch('')} aria-label="Clear search"
              className="tap-target absolute right-0 top-1/2 -translate-y-1/2 text-tea-text-sec hover:text-tea-text transition-colors">
              <X size={13} />
            </button>
          )}
        </div>
      )}

      {eventsQuery.isError && <Trouble className="mb-4" onRetry={() => void eventsQuery.refetch()}>Couldn’t load the tables.</Trouble>}
      {tastingsQuery.isError && <Trouble className="mb-4" onRetry={() => void tastingsQuery.refetch()}>Couldn’t load the tastings.</Trouble>}

      {loading && <p role="status" className="sr-only">Loading sessions</p>}
      {loading ? (
        <IndexFrame className="bg-tea-surface">
          {Array.from({ length: 4 }).map((_, i) => (
            <li key={i} aria-hidden="true" className="flex animate-pulse items-center gap-4 border-b border-tea-border px-4 py-4 last:border-b-0">
              <div className="min-w-0 flex-1 space-y-2">
                <div className="h-4 w-2/3 rounded-md bg-tea-elevated" />
                <div className="h-3 w-1/2 rounded-md bg-tea-elevated/70" />
              </div>
            </li>
          ))}
        </IndexFrame>
      ) : shown.length > 0 ? (
        <IndexFrame className="bg-tea-surface">
          {shown.map(row => <SessionLine key={row.key} row={row} dim={chosen === null && row.tabs.includes('past')} onDuplicate={handleDuplicate} />)}
        </IndexFrame>
      ) : search ? (
        <div className="py-12 text-center">
          <p className="text-ui-14 text-tea-text-sec">Nothing matched. Try different words.</p>
          <Button variant="secondary" type="button" className="tap-target mt-4" onClick={() => setSearch('')}>Clear search</Button>
        </div>
      ) : !failed && (
        <div className="py-16 text-center">
          <p className="font-serif italic text-ui-14 text-tea-text-sec">{rows.length ? EMPTY[chosen ?? 'upcoming'] : 'No gatherings yet.'}</p>
          {chosen !== 'past' && <button type="button" className="btn-secondary tap-target mt-6" onClick={() => setAdding('1')}><Plus size={13} aria-hidden="true" />New session</button>}
        </div>
      )}

      <Modal isOpen={adding === '1'} onClose={closeNew} title="New session" variant="sheet" clearBottomNav>
        <div className="p-3">
        {/* history: refine (the choice gives its place to the form it opens) */}
        <SheetOption label="A table" hint="Guests ask for a seat and come on a day" onSelect={() => setAdding('table', { refine: true })} />
        <SheetOption label="A tasting" hint="Guests join with a code and rate each tea" onSelect={() => navigate('/admin/tasting-events/new', { replace: true /* history: refine */ })} />
        </div>
      </Modal>

      <EventForm isOpen={adding === 'table'} onClose={closeNew} onSuccess={handleCreated} />

      {/* Duplicate Slug Dialog */}
      <Modal
        isOpen={!!duplicateDialog}
        onClose={() => setDuplicateDialog(null)}
        title="Duplicate table"
        variant="center"
      >
        {duplicateDialog && (
          <>
            <div className="px-6 pt-4 pb-3">
              <p className="text-ui-12 text-tea-text-dim">Choose a unique slug and a new date for the duplicate.</p>
            </div>
            <div className="px-6 pb-4 space-y-3">
              <input
                type="text"
                value={duplicateDialog.slug}
                onChange={e => setDuplicateDialog(prev => prev ? { ...prev, slug: e.target.value, error: null } : null)}
                className="w-full bg-tea-surface border border-tea-border rounded-md px-3 py-2 text-ui-14 text-tea-text font-mono placeholder:text-tea-text-dim focus:border-tea-gold focus:ring-2 focus:ring-tea-gold/30 focus:outline-none transition-colors"
                placeholder="event-slug"
                aria-label="Duplicate table slug"
                autoFocus
                onKeyDown={e => { if (e.key === 'Enter') handleConfirmDuplicate(); }}
              />
              <input
                type="datetime-local"
                value={duplicateDialog.eventDate}
                onChange={e => setDuplicateDialog(prev => prev ? { ...prev, eventDate: e.target.value, error: null } : null)}
                className="w-full bg-tea-surface border border-tea-border rounded-md px-3 py-2 text-ui-14 text-tea-text focus:border-tea-gold focus:ring-2 focus:ring-tea-gold/30 focus:outline-none transition-colors"
                aria-label="Duplicate table date"
              />
              {duplicateDialog.error && (
                <p role="alert" className="text-ui-12 text-tea-text-sec">{duplicateDialog.error}</p>
              )}
            </div>
            <div className="flex justify-between gap-2 px-6 py-4 border-t border-tea-border">
              <button type="button" onClick={() => setDuplicateDialog(null)} className="tap-target px-2 text-ui-12 text-tea-text-sec hover:text-tea-text transition-colors">Cancel</button>
              <button type="button" onClick={handleConfirmDuplicate} disabled={!duplicateDialog.slug.trim() || !duplicateDialog.eventDate} className="btn-primary tap-target">Duplicate</button>
            </div>
          </>
        )}
      </Modal>
    </div>
  );
};

/** One table or tasting. The words to press stand beside the row's button, never inside it. */
function SessionLine({ row, dim, onDuplicate }: { row: SessionRow; dim: boolean; onDuplicate: (event: TeaEvent) => void }) {
  const navigate = useNavigate();
  const event = row.kind === 'table' ? row.event : null;
  const requested = event?.requestedCount || 0;
  const interest = event?.interestCount || 0;
  return (
    <li className={`group relative flex flex-wrap items-center border-b border-tea-border last:border-b-0 ${dim ? 'opacity-60' : ''}`}>
      <button
        type="button"
        onClick={() => navigate(row.to)}
        aria-label={`${row.kind === 'table' ? 'Table' : 'Tasting'}, ${row.title}, ${row.status}, ${row.facts.join(', ')}`}
        className="flex min-w-0 flex-1 basis-full flex-col gap-y-1 px-4 py-4 text-left transition-colors hover:bg-tea-accent-sub focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-tea-gold/50 sm:basis-0 sm:flex-row sm:items-center sm:gap-x-4"
      >
        <span className="shrink-0 text-ui-12 text-tea-text-sec sm:w-16 sm:text-ui-13">{row.kind === 'table' ? 'Table' : 'Tasting'}</span>
        <span className="min-w-0 flex-1">
          <span className="line-clamp-2 break-words font-display text-ui-15 text-tea-text">{row.title}</span>
          <span className="mt-1 block text-ui-12 text-tea-text-dim">
            {row.facts.map(fact => <React.Fragment key={fact}>{fact} · </React.Fragment>)}
            {event ? <Seats event={event} /> : row.kind === 'tasting' && <Tasted tasting={row.tasting} />}
          </span>
          {event?.subtitle && <span className="mt-1 block truncate font-body text-ui-12 italic leading-snug text-tea-text-sec">{event.subtitle}</span>}
        </span>
      </button>

      {(requested > 0 || interest > 0) && (
        <div className="-mt-2 flex w-full items-center gap-x-4 px-4 pb-1 sm:mt-0 sm:w-auto sm:p-0 sm:pr-3">
          {requested > 0 && (
            <button type="button" onClick={() => navigate(`${row.to}?tab=requests`)} title={`${requested} pending requests`}
              className="tap-target flex items-center gap-1 text-ui-11 text-tea-gold hover:text-tea-gold-lt transition-colors">
              <Bell size={11} className="shrink-0" aria-hidden="true" />
              {requested} pending
            </button>
          )}
          {interest > 0 && (
            <button type="button" onClick={() => navigate(`${row.to}?tab=interest`)} title="Interest signups"
              className="tap-target text-ui-11 text-tea-text-sec hover:text-tea-text transition-colors">
              {interest} interested
            </button>
          )}
        </div>
      )}

      {/* On a phone the state stands at the right of the first line, so the title keeps the whole width. */}
      <div className="absolute right-3 top-1 flex items-center gap-x-1 sm:static sm:gap-x-2 sm:pr-3">
        <span className={`${STATUS_PILL_BASE} ${STATUS_PILL_VARIANTS[SESSION_STATUS_PILL[row.status] ?? 'draft']}`}>{row.status}</span>
        {event ? (
          <button type="button" onClick={() => onDuplicate(event)} title="Duplicate table" aria-label={`Duplicate ${event.title}`}
            className="tap-target w-8 justify-center text-tea-text-dim opacity-100 transition-colors hover:text-tea-text-sec sm:opacity-0 sm:focus-visible:opacity-100 sm:group-hover:opacity-100">
            <Copy size={13} aria-hidden="true" />
          </button>
        ) : <span className="tap-target w-8" aria-hidden="true" />}
      </div>
    </li>
  );
}

function Seats({ event }: { event: TeaEvent }) {
  const left = Math.max(0, event.totalCapacity - (event.confirmedCount || 0));
  const waiting = event.waitlistCount || 0;
  return (
    <span className={`tabular-nums ${left ? 'text-tea-text-sec' : 'text-tea-error'}`}>
      {left ? `${left}/${event.totalCapacity} seats` : 'Full'}
      {waiting > 0 && <span className="ml-1 text-tea-text-dim">+{waiting}</span>}
    </span>
  );
}

function Tasted({ tasting }: { tasting: TastingRecord }) {
  return (
    <>
      {tasting.tea_count} {tasting.tea_count === 1 ? 'tea' : 'teas'} · {tasting.member_count} {tasting.member_count === 1 ? 'guest' : 'guests'}
      {tasting.join_code && <> · <span className="whitespace-nowrap tabular-nums text-tea-text-sec">code {spacedCode(tasting.join_code)}</span></>}
    </>
  );
}
