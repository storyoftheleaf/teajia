import React, { useMemo } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ChevronRight } from 'lucide-react';
import { publicEventsQuery } from '../lib/publicEventsQuery';
import type { TeaEvent } from '../types/events';
import { PageHeader } from '../components/shared/PageHeader';
import { Button } from '../components/shared/Button';
import { useStepParam } from '../hooks/useStepParam';
import { recapPath } from '../lib/publicSitConnections';
import { sessionClock } from '../../shared/sessionClock';
import { SitPiece } from '../components/teaTable/TablePieces';
import { contactPath } from '../lib/contact';
import { WhatThereIs, tableDoors, useSitsOnTheTable } from '../components/teaTable/WhatThereIs';

/** With no table ahead, this many of the newest sits lead as whole pieces. */
const LEAD_SITS = 3;
// The Contact page (WhatsApp, email, a note on the page): a mail link does nothing in an in-app browser or on a phone with no mail set up.
const ASK_FOR_A_SEAT = contactPath('a seat at a table');

// ── Date helpers ─────────────────────────────────────────────────────────────
// The table's own clock, the one the invitation shows (shared/sessionClock.ts).
// The list used to print the viewer's clock with no name, so a guest abroad
// read one hour here and another on the invitation.
function formatDate(dateStr: string, timeZone?: string) {
  const clock = sessionClock(dateStr, timeZone);
  const d = new Date(dateStr);
  const zone = clock && timeZone ? timeZone : undefined;
  const part = (options: Intl.DateTimeFormatOptions) => {
    try { return new Intl.DateTimeFormat('en-US', { timeZone: zone, ...options }).format(d); }
    catch { return new Intl.DateTimeFormat('en-US', options).format(d); }
  };
  return {
    num:   part({ day: 'numeric' }),
    month: part({ month: 'short' }).toUpperCase(),
    time:  clock?.hour ?? part({ hour: 'numeric', minute: '2-digit', hour12: true }),
    // Named only when it is not the viewer's own clock.
    zone:  clock && viewerClockDiffers(d, timeZone) ? clock.zone : null,
  };
}

function viewerClockDiffers(at: Date, timeZone?: string): boolean {
  if (!timeZone) return false;
  try {
    const wall = (zone?: string) => new Intl.DateTimeFormat('en-US', { timeZone: zone, dateStyle: 'short', timeStyle: 'short' }).format(at);
    return wall(timeZone) !== wall();
  } catch {
    return false;
  }
}

// ── List row card (§8, divide-y list rows) ──────────────────────────────────
interface EventRowProps {
  event: TeaEvent & { seatsRemaining?: number; confirmedCount?: number };
  isPast: boolean;
  /** Where the row opens; a session's own page unless said (a past one opens its recap). */
  to?: string;
}

const EventRow: React.FC<EventRowProps> = React.memo(({ event, isPast, to }) => {
  const navigate = useNavigate();
  const { num, month, time, zone } = formatDate(event.eventDate, event.timezone);
  const seats = event.seatsRemaining ?? (event.totalCapacity - (event.confirmedCount ?? 0));
  const isFull = !isPast && seats <= 0;

  const detail =
    event.areaHint ?? event.locationName ?? (event.moodHints && event.moodHints.length > 0 ? event.moodHints.join(' · ') : null);

  return (
    <button
      onClick={() => navigate(to ?? `/event/${event.slug}`)}
      className="group w-full flex items-center gap-4 py-5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tea-gold/40 rounded-md transition-colors"
    >
      {/* Date column */}
      <div className="shrink-0 w-14 flex flex-col items-center justify-center">
        <span className="label-caps text-tea-text-dim">{month}</span>
        <span
          className="text-ui-26 leading-none text-tea-text mt-0.5"
          style={{ fontFamily: 'var(--font-display)', fontWeight: 300 }}
        >
          {num}
        </span>
        <span className="num text-ui-10 text-tea-text-dim mt-1 whitespace-nowrap">{time}</span>
        {zone && <span className="text-ui-10 text-tea-text-dim whitespace-nowrap">{zone}</span>}
      </div>

      {/* Body column */}
      <div className="flex-1 min-w-0">
        <span
          className="block text-ui-17 text-tea-text leading-snug truncate"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          {event.title}
        </span>
        {detail && (
          <p className="text-ui-13 text-tea-text-sec truncate mt-0.5">
            {detail}
          </p>
        )}
      </div>

      {/* Status pill */}
      <div className="shrink-0">
        {isPast ? (
          <span className="inline-flex px-2 py-0.5 rounded-full text-ui-10 uppercase tracking-[0.15em] bg-tea-elevated text-tea-text-dim">
            Past
          </span>
        ) : isFull ? (
          <span className="inline-flex px-2 py-0.5 rounded-full text-ui-10 uppercase tracking-[0.15em] bg-tea-elevated text-tea-text-dim">
            Full
          </span>
        ) : (
          <span className="inline-flex px-2 py-0.5 rounded-full text-ui-10 uppercase tracking-[0.15em] bg-tea-gold/10 text-tea-readgold">
            Upcoming
          </span>
        )}
      </div>

      <ChevronRight className="shrink-0 w-4 h-4 text-tea-text-dim group-hover:text-tea-text-sec transition-colors" />
    </button>
  );
});
EventRow.displayName = 'EventRow';

// ── Skeleton row ─────────────────────────────────────────────────────────────
const EventRowSkeleton: React.FC = () => (
  <div className="flex items-center gap-4 py-5 animate-pulse">
    <div className="shrink-0 w-14 flex flex-col items-center gap-1.5">
      <div className="h-2 w-8 bg-tea-elevated rounded-md" />
      <div className="h-6 w-8 bg-tea-elevated rounded-md" />
      <div className="h-2 w-10 bg-tea-elevated rounded-md" />
    </div>
    <div className="flex-1 space-y-2">
      <div className="h-4 w-2/3 bg-tea-elevated rounded-md" />
      <div className="h-3 w-1/2 bg-tea-elevated rounded-md" />
    </div>
    <div className="h-5 w-16 bg-tea-elevated rounded-full" />
  </div>
);

// ── Filter tabs (§6, bottom-border underline) ──────────────────────────────
type Filter = 'upcoming' | 'past';

interface FilterTabsProps {
  active: Filter;
  onChange: (f: Filter) => void;
  counts: { upcoming: number; past: number };
}

const FilterTabs: React.FC<FilterTabsProps> = ({ active, onChange, counts }) => {
  const tabs: { id: Filter; label: string; count: number }[] = [
    { id: 'upcoming', label: 'Upcoming', count: counts.upcoming },
    { id: 'past', label: 'Past', count: counts.past },
  ];
  return (
    <div className="flex gap-6 border-b border-tea-border">
      {tabs.map((t) => {
        const isActive = active === t.id;
        return (
          <button
            key={t.id}
            type="button"
            onClick={() => onChange(t.id)}
            className={`tap-target relative -mb-px pb-3 pt-1 transition-colors ${
              isActive ? 'text-tea-text' : 'text-tea-text-sec hover:text-tea-text'
            }`}
          >
            <span
              className="text-ui-13"
              style={{ fontFamily: 'var(--font-display)', fontWeight: isActive ? 500 : 400 }}
            >
              {t.label}
            </span>
            {t.count > 0 && (
              <span className="ml-2 text-ui-10 text-tea-text-dim">{t.count}</span>
            )}
            <span
              className={`absolute left-0 right-0 -bottom-px h-px transition-colors ${
                isActive ? 'bg-tea-gold' : 'bg-transparent'
              }`}
            />
          </button>
        );
      })}
    </div>
  );
};

// ── Page ─────────────────────────────────────────────────────────────────────
const EventsPage: React.FC = () => {
  const { data: rawEvents = [], isPending, isError, isFetching, refetch } = useQuery({
    ...publicEventsQuery,
    networkMode: 'always',
    select: (events) => {
      if (!Array.isArray(events)) throw new Error('Invalid sessions response');
      return events;
    },
  });

  const events: TeaEvent[] = useMemo(() => {
    return rawEvents.map((ev) => {
      // Worker may return snake_case keys, cast to index signature for the shim
      const raw = ev as unknown as Record<string, unknown>;
      return {
        ...ev,
        flyerImageUrl:  ev.flyerImageUrl  ?? (raw['flyer_image_url']  as string | undefined),
        eventDate:      ev.eventDate      ?? (raw['event_date']       as string),
        locationName:   ev.locationName   ?? (raw['location_name']    as string | undefined),
        areaHint:       ev.areaHint       ?? (raw['area_hint']        as string | undefined),
        moodHints:      Array.isArray(ev.moodHints) ? ev.moodHints : (raw['mood_hints'] ? (typeof raw['mood_hints'] === 'string' ? JSON.parse(raw['mood_hints']) : raw['mood_hints'] as string[]) : undefined),
        totalCapacity:  ev.totalCapacity  ?? (raw['total_capacity']   as number),
        seatsRemaining: ev.seatsRemaining ?? (raw['seats_remaining']  as number | undefined),
        confirmedCount: ev.confirmedCount ?? (raw['confirmed_count']  as number | undefined),
      } as TeaEvent;
    });
  }, [rawEvents]);

  // The tab is a step in the address, so Back returns to it (home board, events-1).
  const [show, setShow] = useStepParam('show', 'upcoming');
  const filter: Filter = show === 'past' ? 'past' : 'upcoming';
  const setFilter = (next: Filter) => setShow(next === 'upcoming' ? null : next);

  // Past sessions are the ones with a published recap, read from the Tea
  // Table's own list, and each opens its recap (home board, events-3).
  const recaps = useSitsOnTheTable();

  const { upcoming, past, recapSlugs } = useMemo(() => {
    const now = Date.now();
    const up: TeaEvent[] = [];
    const pa: TeaEvent[] = [];
    for (const ev of events) {
      const t = new Date(ev.eventDate).getTime();
      if (Number.isFinite(t) && t < now) pa.push(ev);
      else up.push(ev);
    }
    up.sort((a, b) => new Date(a.eventDate).getTime() - new Date(b.eventDate).getTime());
    pa.sort((a, b) => new Date(b.eventDate).getTime() - new Date(a.eventDate).getTime());
    const recapSlugs = new Set(recaps.map(r => r.slug));
    for (const r of recaps) {
      pa.push({ slug: r.slug, title: r.title, eventDate: r.session_date, areaHint: r.host ? `Hosted by ${r.host}` : undefined } as TeaEvent);
    }
    const pastRows = pa.filter((ev, i) => !recapSlugs.has(ev.slug) || pa.findIndex(o => o.slug === ev.slug) === i);
    pastRows.sort((a, b) => new Date(b.eventDate).getTime() - new Date(a.eventDate).getTime());
    return { upcoming: up, past: pastRows, recapSlugs };
  }, [events, recaps]);

  // Adrian, 2026-12-16: "if you go to tables upcoming and there's nothing
  // upcoming, that's kind of sad... This is not an event calendar." With no
  // table ahead there is nothing to switch between, so the tab row and any
  // empty sentence go, and the page opens on what happened: the newest sits
  // as they stand on the Tea table, the rest of the past tables as rows, then
  // the rooms and the people. `?show=past` still opens, on the same page.
  const settled = !isPending && !isError;
  const quiet = settled && upcoming.length === 0;
  const isPastView = filter === 'past' || quiet;
  const led = quiet ? recaps.slice(0, LEAD_SITS) : [];
  const ledSlugs = new Set(led.map(item => item.slug));
  const visible = (isPastView ? past : upcoming).filter(ev => !ledSlugs.has(ev.slug));

  return (
    <div
      className="min-h-screen bg-tea-bg pb-nav-gap-lg"
      style={{ paddingTop: 'env(safe-area-inset-top, 0px)' }}
    >
      <PageHeader title="Tables" />

      <div className="px-4 md:px-6 lg:px-10 max-w-3xl mx-auto">
        {/* Filter tabs */}
        {!quiet && (
          <div className="mb-2">
            <FilterTabs
              active={filter}
              onChange={setFilter}
              counts={{ upcoming: upcoming.length, past: past.length }}
            />
          </div>
        )}

        {led.length > 0 && (
          <section aria-label="Tables that happened" data-testid="sessions-happened">
            {led.map(item => <SitPiece key={item.slug} item={item} />)}
          </section>
        )}

        {/* List */}
        <div className={`divide-y divide-tea-border ${led.length > 0 && visible.length > 0 ? 'mt-10' : ''}`}>
          {isPending ? (
            <div role="status">
              <span className="sr-only">Loading sessions</span>
              <EventRowSkeleton />
              <EventRowSkeleton />
              <EventRowSkeleton />
            </div>
          ) : isError ? (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-md border border-tea-border px-3 py-2 mt-3">
              <p role="alert" className="flex-1 basis-40 text-ui-14 text-tea-text-sec">
                Could not load sessions.
              </p>
              <Button type="button" variant="secondary" size="sm" disabled={isFetching} onClick={() => void refetch()}>
                Try again
              </Button>
            </div>
          ) : (
            visible.map((ev) => (
              <EventRow key={ev.slug} event={ev} isPast={isPastView}
                to={isPastView && recapSlugs.has(ev.slug) ? recapPath(ev.slug) : undefined} />
            ))
          )}
        </div>

        {/* Nothing ahead, or nothing behind: the rooms where tables are set and who pours. */}
        {settled && (quiet || visible.length === 0) && <WhatThereIs testId="sessions-what-there-is" doors={tableDoors()} />}

        {/* "Come to a table" at the foot of every page lands here, so a quiet
            day still has a way forward. */}
        {quiet && (
          <p className="mt-12 text-center">
            <Link className="btn-primary" to={ASK_FOR_A_SEAT}>Ask for a seat</Link>
          </p>
        )}

        {/* The join screen takes the six-digit code a host reads out at a
            session. It had no door; this is it. */}
        <p className="mt-10 text-center text-ui-13 text-tea-text-sec">
          At a table?{' '}
          <Link to="/join" className="inline-block py-3 -my-3 text-tea-gold hover:text-tea-gold-lt transition-colors">
            Enter its code
          </Link>
        </p>
      </div>
    </div>
  );
};

export default EventsPage;
