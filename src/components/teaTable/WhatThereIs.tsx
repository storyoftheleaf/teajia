import { Fragment, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useContributors } from '../../hooks/useContributor';
import { teaTableOpen } from '../../lib/teaTable';
import { teaTableApi } from '../../lib/teaTableApi';
import type { TeaTableRecap } from '../../lib/teaTableContract';
import { TEA_SPACES_TITLE } from '../../lib/teaHouses';
import { teaSpacesDoor } from '../navSections';
import { useTeaSpaceRooms } from '../teaSpace/useTeaSpaceRooms';
import { PeoplePiece, SitPiece, SpacePiece } from './TablePieces';

// Adrian, 2026-12-16: "I never want anything to be feeling empty or like a
// ghost town because it's not active... you can see this almost is a profile
// or portfolio of how cool it was in the past." A page whose own list is empty
// says nothing about that. It opens on what there is: the sits that are on the
// Tea table, the rooms where tables are set, and the people who pour, each a
// door onward. Newest first and the shown spaces in their own order; nothing
// is picked or counted. With nothing at all to show it draws nothing.

/** The sits on the Tea table, newest first, held ones leading. One list for every page that shows them. */
export function useSitsOnTheTable(wanted = true): TeaTableRecap[] {
  const { data } = useQuery({
    queryKey: ['tea-table', 'page', 'sessions', null],
    queryFn: ({ signal }) => teaTableApi.page('sessions', null, signal),
    enabled: wanted && teaTableOpen(),
    staleTime: 5 * 60_000,
    retry: false,
  });
  return useMemo(() => {
    const seen = new Set<string>();
    return [...(data?.held ?? []), ...(data?.items ?? [])].flatMap(item => {
      if (item.kind !== 'recap' || seen.has(item.slug)) return [];
      seen.add(item.slug);
      return [item];
    });
  }, [data]);
}

/** A door at the foot of the filler: where it leads, and its words. */
export type OnwardDoor = readonly [to: string, label: string];

/** The section's own doors, for a member page that has nothing of its own yet. */
export function tableDoors(): OnwardDoor[] {
  const spaces = teaSpacesDoor();
  return [
    ...(teaTableOpen() ? [['/tea-table', 'The Tea Table'] as const] : []),
    ...(spaces ? [[spaces, TEA_SPACES_TITLE] as const] : []),
    ['/shop', 'The shop'],
  ];
}

export function WhatThereIs({ sits = 0, rooms = 3, people = true, doors = [], label = 'Where tables are set, and who pours', testId = 'what-there-is', className = '' }: {
  /** How many sits from the Tea table lead; none where the page already lists them. */
  sits?: number;
  /** How many of the shown rooms. */
  rooms?: number;
  people?: boolean;
  doors?: readonly OnwardDoor[];
  label?: string;
  testId?: string;
  className?: string;
}) {
  const happened = useSitsOnTheTable(sits > 0).slice(0, sits);
  const shown = useTeaSpaceRooms(rooms > 0).rooms.filter(space => space.photos.length > 0).slice(0, rooms);
  const pourers = (useContributors(people).data ?? []).slice(0, people ? 3 : 0);
  if (happened.length === 0 && shown.length === 0 && pourers.length === 0 && doors.length === 0) return null;
  return (
    <section aria-label={label} data-testid={testId} className={className}>
      {happened.map(item => <SitPiece key={item.slug} item={item} />)}
      {shown.map((space, index) => (
        <Fragment key={space.id}>
          <SpacePiece space={space} />
          {index === 0 && <PeoplePiece people={pourers} />}
        </Fragment>
      ))}
      {shown.length === 0 && <PeoplePiece people={pourers} />}
      {doors.length > 0 && (
        <nav aria-label="Onward" className="mt-12 flex flex-wrap justify-center gap-x-6 gap-y-3 border-t border-tea-border pt-8">
          {doors.map(([to, words]) => <Link key={to} to={to} className="tap-target font-display text-ui-24 text-tea-text hover:text-tea-gold">{words}</Link>)}
        </nav>
      )}
    </section>
  );
}
