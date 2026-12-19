import { WhatThereIs, tableDoors } from '../components/teaTable/WhatThereIs';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft } from 'lucide-react';
import { api, hasToken } from '../lib/api';
import { authPagePath } from '../lib/authNavigation';
import { useAppStore } from '../lib/store';
import { MY_SEATS_KEY, pastSeatPath } from '../lib/mySeatsTypes';
import { fetchMySeats } from '../lib/mySeatsApi';
import { TYPOGRAPHY_CLASSES } from '../designTokens';
import { useAdminBack } from '../admin/hooks/useAdminBack';
import { LoadFailed } from '../components/shared/LoadFailed';
import { MemberSitsJourney } from '../components/account/MemberSitsJourney';
import { KeptSetupsArchive } from '../components/account/KeptSetupsArchive';
import { SessionReflectionArchive } from '../components/account/SessionReflectionArchive';
import { LedgerBlock, LedgerGo, LedgerRow, LedgerTile, dayMark, dayWords } from '../components/AccountPanel/ledger/ledgerParts';
import { wisdomPlaceLink, wisdomTypeLink } from '../components/vendors/vendorLinks';
import type { JourneyImpression, JourneyMarkedTea } from '../types/events';

/** What Your sits reads from GET /api/me/journey: the words and teas of the sits themselves. */
interface SitsTeaRecord {
  teaTypeMap?: Record<string, number>;
  regionMap?: Record<string, number>;
  favorites?: string[];
  favoriteTeas?: JourneyMarkedTea[];
  impressions?: JourneyImpression[];
}

/** The names in a tally, most met first, without the numbers. */
function namesByUse(tally: Record<string, number> | undefined): string[] {
  return Object.entries(tally ?? {}).sort(([, a], [, b]) => b - a).map(([name]) => name);
}

const wordLink = 'tap-target underline decoration-tea-border underline-offset-4 hover:text-tea-gold-lt';
const sitPath = (slug: string) => `/event/${encodeURIComponent(slug)}`;

/** Names in a line, each opening its Wisdom page when one is written. */
function WisdomNames({ names, linkFor }: { names: string[]; linkFor: (name: string) => { href: string } | null }) {
  return (
    <>
      {names.map((name, index) => {
        const link = linkFor(name);
        return (
          <span key={name}>
            {index > 0 && ', '}
            {link ? <Link to={link.href} className={wordLink}>{name}</Link> : name}
          </span>
        );
      })}
    </>
  );
}

function monthYear(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
}

/**
 * Your sits (`/account/sits`): where a person has sat. Journey folded into it
 * on 2026-12-02 (Adrian), keeping only what nothing else shows: the tables
 * you were at, your private sits and hosted tables, saved setups, private
 * reflections, and the words and teas from those tables. Samples live at
 * /account/samples and the journal at /account/journal. No marks, no counts.
 */
export default function YourSitsPage() {
  const back = useAdminBack('/account');
  const { pathname, search } = useLocation();
  const signedIn = hasToken();
  const seats = useQuery({ queryKey: MY_SEATS_KEY, queryFn: fetchMySeats, enabled: signedIn, staleTime: 60_000, retry: false });
  const userId = useAppStore(state => state.activeUserId);
  const record = useQuery<SitsTeaRecord>({
    queryKey: ['sit-tea-record', userId],
    queryFn: () => api.me.sitTeas(),
    enabled: signedIn && !!userId,
    staleTime: 60_000,
    retry: false,
  });

  // Signed out, the sign-in door, which comes back here, as every other account page does.
  if (!signedIn) return <Navigate replace to={authPagePath('signin', pathname + search)} />;

  const past = seats.data?.past ?? [];
  const impressions = record.data?.impressions ?? [];
  // One chip per tea name; an older answer has the names only.
  const marked = [...new Map((record.data?.favoriteTeas ?? (record.data?.favorites ?? []).map(name => ({ name } as JourneyMarkedTea)))
    .map(tea => [tea.name, tea])).values()];
  const kinds = namesByUse(record.data?.teaTypeMap);
  const places = namesByUse(record.data?.regionMap);
  const nothingYet = seats.isSuccess && past.length === 0 && record.isSuccess && impressions.length === 0 && marked.length === 0;

  return (
    <div className="page-bleed min-h-screen bg-tea-bg">
      <div className="max-w-3xl mx-auto px-4 md:px-6 pt-6 pb-nav-gap">
        <button type="button" onClick={back} className="btn-quiet tap-target" aria-label="Back">
          <ArrowLeft size={14} /> Back
        </button>
        <h1 className={`${TYPOGRAPHY_CLASSES.h1} mt-4`}>Your tables</h1>

        {seats.isError && <LoadFailed className="mt-6" sentence="We could not open your tables just now." onRetry={() => void seats.refetch()} />}
        {past.length > 0 && (
          <LedgerBlock id="your-sits" label="Where you sat">
            <ul className="m-0 list-none p-0" data-testid="your-sits-past">
              {past.map(seat => {
                const to = pastSeatPath(seat);
                return (
                  <LedgerRow
                    key={seat.id}
                    tile={<LedgerTile photo={seat.photo} mark={dayMark(seat.event_date, seat.timezone)} />}
                    title={seat.title}
                    meta={[dayWords(seat.event_date, seat.timezone), seat.host ? `with ${seat.host}` : null, seat.area].filter(Boolean).join(' · ')}
                    to={to}
                    end={<LedgerGo to={to}>Open</LedgerGo>}
                  />
                );
              })}
            </ul>
          </LedgerBlock>
        )}

        <MemberSitsJourney />
        <KeptSetupsArchive />
        <SessionReflectionArchive />

        {record.isError && <LoadFailed className="mt-6" sentence="We could not open your tasting words just now." onRetry={() => void record.refetch()} />}
        {impressions.length > 0 && (
          <LedgerBlock id="your-words" label="Your words at the table">
            <ul className="m-0 list-none p-0">
              {impressions.map((imp, i) => (
                <li key={`${imp.eventTitle}-${imp.teaName}-${i}`} className="border-b border-tea-border py-4">
                  <p className={`${TYPOGRAPHY_CLASSES.subtitle} m-0`}>“{imp.text}”</p>
                  <p className="m-0 mt-1 flex flex-wrap gap-x-1.5 text-ui-12 text-tea-text-sec">
                    {imp.teaPath ? <Link to={imp.teaPath} className={wordLink}>{imp.teaName}</Link> : <span>{imp.teaName}</span>}
                    {imp.eventTitle && <span aria-hidden="true">·</span>}
                    {imp.eventTitle && (imp.eventSlug ? <Link to={sitPath(imp.eventSlug)} className={wordLink}>{imp.eventTitle}</Link> : <span>{imp.eventTitle}</span>)}
                    {monthYear(imp.date) && <span><span aria-hidden="true">· </span>{monthYear(imp.date)}</span>}
                  </p>
                </li>
              ))}
            </ul>
          </LedgerBlock>
        )}

        {marked.length > 0 && (
          <LedgerBlock id="marked-at-the-table" label="Teas you marked at the table">
            <ul className="m-0 flex list-none flex-wrap gap-2 p-0 pt-3">
              {marked.map(tea => (
                <li key={tea.name} className="rounded-full border border-tea-border bg-tea-surface px-3 py-1 font-display text-ui-14 text-tea-text">
                  {tea.teaPath ? <Link to={tea.teaPath} className="tap-target hover:text-tea-gold-lt">{tea.name}</Link> : tea.name}
                </li>
              ))}
            </ul>
          </LedgerBlock>
        )}

        {(kinds.length > 0 || places.length > 0) && (
          <LedgerBlock id="teas-met" label="Teas you have met">
            <dl className="m-0 divide-y divide-tea-border">
              {kinds.length > 0 && (
                <div className="flex flex-wrap gap-x-4 gap-y-1 py-3">
                  <dt className="w-24 shrink-0 text-ui-12 text-tea-text-sec">Kinds</dt>
                  <dd className="m-0 min-w-0 flex-1 text-ui-14 text-tea-text"><WisdomNames names={kinds} linkFor={wisdomTypeLink} /></dd>
                </div>
              )}
              {places.length > 0 && (
                <div className="flex flex-wrap gap-x-4 gap-y-1 py-3">
                  <dt className="w-24 shrink-0 text-ui-12 text-tea-text-sec">From</dt>
                  <dd className="m-0 min-w-0 flex-1 text-ui-14 text-tea-text"><WisdomNames names={places} linkFor={name => wisdomPlaceLink(name)} /></dd>
                </div>
              )}
            </dl>
          </LedgerBlock>
        )}

        {nothingYet && (
          <div data-testid="your-tables-onward">
            <WhatThereIs sits={2} rooms={2} doors={tableDoors()} />
            <p className="mt-10 text-center">
              <Link to="/events" className="btn-primary tap-target">Find a table</Link>
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
