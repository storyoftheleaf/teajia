import React from 'react';
import { Helmet } from 'react-helmet-async';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { LoadFailed } from '../../components/shared/LoadFailed';
import type { Account, NetworkNextSession } from '../../types';
import { fetchNetworkStores } from '../../lib/storefrontApi';
import { SectionSkeleton } from '../../components/shared/SectionSkeleton';
import { TYPOGRAPHY_CLASSES as T } from '../../designTokens';
import { useTeaHouseWork } from '../../lib/teaHousesApi';
import { teaHousePagePath, visitPlacePath } from '../../lib/teaHousesContract';
import {
  ActionBand, Band, BandDrawing, BandRun, CoverBand, SplitBand, TeaSpaceRoot,
} from '../../components/teaSpace/TeaSpaceBands';
import { TwoCupsDrawing } from '../../components/teaSpace/drawings';
import { TeaSpaceRoomBands } from '../../components/teaSpace/TeaSpaceRooms';
import { useTeaSpaceRooms } from '../../components/teaSpace/useTeaSpaceRooms';

/**
 * Visit a tea space (one of the four ways inside "Your tea space", Adrian
 * 2026-12-02): the spaces a person can sit down at, then the ways to sit
 * (the sessions that used to sit on Open a tea space), then Take a seat.
 * The shown rooms come first, as the tea spaces front shows them
 * (`TeaSpaceRoomBands`), each opening its own page. Under them, the list of
 * houses is One list from the network
 * directory (GET /api/network/stores), which alone decides who is listed: a
 * public account that chose to be shown. Each house opens its own page at
 * /store/:slug. No map, no distance, no "near you": a list of places, in the
 * directory's own order.
 *
 * A house Adrian worked on, whose portfolio page he has shown, carries one
 * more line under it leading to that page (behind TEA_HOUSES_OPEN). A house
 * he did not work on is here all the same, without it.
 */

function sessionWhen(value: string): string | null {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'long' });
}

function ComingSession({ session }: { session: NetworkNextSession }) {
  const when = sessionWhen(session.event_date);
  return (
    <p className={`${T.bodyLight} text-tea-text-sec mt-2`} data-testid="house-next-session">
      <span className="text-tea-text-dim">Coming session: </span>
      {session.title}
      {when && <span className="text-tea-text-dim">, {when}</span>}
    </p>
  );
}

function HouseRow({ house, hasPortfolio }: { house: Account; hasPortfolio: boolean }) {
  const place = [house.location_city, house.location_country].filter(Boolean).join(', ');
  return (
    <li className="flex flex-col gap-1 border-b border-tea-border pb-4">
      <Link
        to={visitPlacePath(house.slug, hasPortfolio)}
        className="group flex flex-col sm:flex-row gap-4 sm:gap-8 pt-6 pb-2"
      >
        {house.cover_image_url && (
          <img
            src={house.cover_image_url}
            alt=""
            loading="lazy"
            className="tsb-house-img w-full sm:w-56 aspect-[3/2] object-cover bg-tea-elevated flex-shrink-0"
          />
        )}
        <div className="min-w-0 flex-1">
          <h2 className="tsb-way-title break-words group-hover:text-tea-gold transition-colors">{house.name}</h2>
          {place && <p className={`${T.bodyLight} text-tea-text-dim mt-1`}>{place}</p>}
          {house.tagline && <p className={`${T.body} text-tea-text-sec mt-2 break-words`}>{house.tagline}</p>}
          {house.next_session && <ComingSession session={house.next_session} />}
        </div>
      </Link>
      {hasPortfolio && (
        <Link
          to={teaHousePagePath(house.slug)}
          className={`${T.link} tap-target inline-flex items-center self-start px-4`}
          data-testid="house-portfolio-link"
        >
          Adrian's part in this house
        </Link>
      )}
    </li>
  );
}

export const WAYS_TO_SIT = [
  { title: 'An open sit', line: 'Come on a set date and share tea with whoever is at the table.' },
  { title: 'A private session', line: 'Book a time for yourself or a few friends.' },
  { title: 'Practice setup', line: 'Two hours or more, and you leave with what you need to brew at home.' },
  { title: 'A private gathering', line: 'Your occasion, up to twenty-four people across two rooms.' },
];

function WaysToSit() {
  return (
    <BandRun>
      <SplitBand title="Ways to sit" level={2} headingId="ways-to-sit" media={<BandDrawing small><TwoCupsDrawing /></BandDrawing>}>
        <ul className="tsb-list">
          {WAYS_TO_SIT.map(way => (
            <li key={way.title}>
              <p className="tsb-way-title">{way.title}</p>
              <p className="mt-1">{way.line}</p>
            </li>
          ))}
        </ul>
      </SplitBand>
    </BandRun>
  );
}

export default function TeaHousesVisitPage() {
  const { data: houses = [], isLoading, isError, refetch } = useQuery<Account[]>({
    queryKey: ['network', 'stores'],
    queryFn: fetchNetworkStores,
    staleTime: 1000 * 60 * 5,
  });
  const work = useTeaHouseWork();
  const withPortfolio = new Set((work.data?.houses ?? []).map(house => house.slug));
  const { rooms } = useTeaSpaceRooms();

  return (
    <TeaSpaceRoot testId="tea-houses-visit">
      <Helmet>
        <title>Visit a tea space · Teajia</title>
        <meta
          name="description"
          content="Places to sit for tea, each kept by its own host. Open tables, private visits, practice setup and gatherings."
        />
      </Helmet>

      <CoverBand
        src="/start/open-a-space-row-1.webp"
        position="50% 55%"
        kicker="Your tea space"
        title="Visit a"
        italic="tea space"
        lede="Places to sit for tea, each kept by its own host."
      />

      <TeaSpaceRoomBands spaces={rooms} />

      <Band>
        {isLoading && <SectionSkeleton variant="grid" />}

        {isError && (
          <LoadFailed className="justify-center py-12" sentence="The tea spaces could not be loaded just now." onRetry={() => void refetch()} />
        )}

        {!isLoading && !isError && houses.length === 0 && rooms.length === 0 && (
          <div className="py-6" data-testid="visit-empty">
            <p className="tsb-line">No tea spaces are listed yet. The ways to sit below are open now.</p>
          </div>
        )}

        {houses.length > 0 && (
          <ul className="tsb-houses" aria-label="Tea spaces">
            {houses.map(house => <HouseRow key={house.id} house={house} hasPortfolio={withPortfolio.has(house.slug)} />)}
          </ul>
        )}
      </Band>

      <WaysToSit />

      <ActionBand
        src="/read/porcelain-and-tea/cup-on-wood.jpg"
        position="50% 50%"
        title="Take a"
        italic="seat"
        to="/events"
        testId="visit-take-a-seat"
      />
    </TeaSpaceRoot>
  );
}
