import React from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { TYPOGRAPHY_CLASSES } from '../../designTokens';
import { mediaUrl } from '../../lib/mediaUrl';
import { Icons } from '../../components/Icons';
import { recapPath } from '../../lib/publicSitConnections';
import { teaTableOpen } from '../../lib/teaTable';
import { teaTableApi } from '../../lib/teaTableApi';
import { teaTableKey, type TeaTableItem } from '../../lib/teaTableContract';
import { teaHousesOpen } from '../../lib/teaHouses';
import { useTeaHouseWork } from '../../lib/teaHousesApi';
import { teaHousePagePath } from '../../lib/teaHousesContract';
import { homeDoorsLaunchFour } from './homeDoors';
import EditablePhoto from '../read/EditablePhoto';
import { useLiveStoryEdit } from '../read/storyEdit';

/**
 * Home's Launch 4 parts (slice K7 of
 * https://github.com/storyoftheleaf/teajia/blob/4eb502f99c40509176472e9fede440243d23e3ef/todo/plans/guests-and-tea-masters-launch-4-run.md; the order is in
 * https://github.com/storyoftheleaf/teajia/blob/4eb502f99c40509176472e9fede440243d23e3ef/todo/plans/guests-and-tea-masters.md, "Home"). HomeV2Page shows them only
 * with HOME_BAR_OPEN on; closed, Home is exactly as it was.
 *
 * Each strip is shown only when it has something real, and is never filled
 * with made-up items. No counts anywhere.
 */

/** Today's four lines under the opener. */
export const HOME_LINES_TODAY = [
  { accent: 'Source', rest: ' your tea.', to: '/shop' },
  { accent: 'Discover', rest: ' the stories.', to: '/read' },
  { accent: 'Deepen', rest: ' your practice.', to: '/read/lessons' },
  { accent: 'Create', rest: ' the spaces to share.', to: '/advise' },
] as const;

export { homeDoorsLaunchFour } from './homeDoors';

/** The site's own home photographs, named once: the plates in HomeV2Page and the door pictures below both use them. */
export const HOME_PHOTO = {
  bowl: '/home/porcelain-bowl.webp',
  pots: '/home/teapots-sepia.webp',
  pour: '/home/pour-hands.webp',
} as const;

/** The small picture beside each door, by its word: Adrian's own photographs, one a door (2026-11-29). */
const DOOR_PICTURE: Record<string, { url: string; x?: number; y?: number } | undefined> = {
  Discover: { url: '/photos/home/door-discover.webp' },
  Source: { url: '/photos/home/door-source.webp' },
  Deepen: { url: '/photos/home/door-deepen.webp' },
  Create: { url: '/photos/home/door-create.webp' },
};

/**
 * The four doors as the page's contents (Adrian chose this direction,
 * 2026-11-29): under the opener, one row a door, numbered, each with its few
 * words and a small picture. One column on a phone, two from lg. The number
 * is drawn by a counter, so a door's text stays its word and its words.
 */
export const HomeFourDoors: React.FC<{ className?: string }> = ({ className = '' }) => {
  // While Adrian edits the page's photos, a door is a plain row, so a tap on its picture edits it instead of leaving.
  const editingPhotos = useLiveStoryEdit();
  return (
  <nav aria-label="Homepage destinations" data-testid="home-four-doors" className={`grid grid-cols-1 lg:grid-cols-2 lg:gap-x-14 [counter-reset:door] ${className}`}>
    {homeDoorsLaunchFour().map(door => {
      const picture = DOOR_PICTURE[door.accent];
      const Row = editingPhotos ? 'div' : Link;
      return (
        <Row
          key={door.accent}
          to={door.to}
          data-glide
          className="group grid grid-cols-[1.75rem_minmax(0,1fr)_5.25rem] lg:grid-cols-[2.25rem_minmax(0,1fr)_7.5rem] items-center gap-x-3 border-b border-tea-border py-5 lg:py-7 [counter-increment:door] before:content-[counter(door,lower-roman)] before:font-display before:italic before:text-ui-18 before:text-tea-gold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tea-gold/40 focus-visible:ring-offset-2 focus-visible:ring-offset-tea-bg"
        >
          <span className="min-w-0">
            <span data-glide="title" className="type-door-title block text-tea-text transition-colors duration-300 group-hover:text-tea-gold">{door.accent}</span>{' '}
            <span className="type-door-words mt-1 block break-words text-tea-text-sec">{door.words}</span>
          </span>
          <span
            aria-hidden={editingPhotos ? undefined : true}
            className={`relative aspect-square w-full overflow-hidden bg-tea-surface ${picture ? 'block' : "type-door-mark flex items-center justify-center text-tea-gold"}`}
          >
            {picture && (
              <EditablePhoto slot={`door-${door.accent.toLowerCase()}`} alt={`${door.accent} door`} fill compact placeholderBg="var(--tea-surface)" defaultPhoto={picture} imgClassName="saturate-[.85]" />
            )}
          </span>
        </Row>
      );
    })}
  </nav>
  );
};

const STRIP_LINK = 'group block min-w-0 rounded-md border border-tea-border bg-tea-surface p-4 hover:border-tea-gold focus-visible:outline-tea-gold';

/**
 * The two ways to a table, set as type on a hairline rather than as boxes
 * (they read as empty form fields): a title, its one italic line, and the
 * arrow that says it goes somewhere. HomeV2Page sets the pair side by side.
 */
export const TABLE_DOOR = 'group flex min-w-0 items-start justify-between gap-4 border-t border-tea-border py-5 focus-visible:outline-tea-gold';

export const TableDoorArrow: React.FC = () => (
  <Icons.Next aria-hidden="true" className="mt-1.5 h-4 w-4 shrink-0 text-tea-text-dim transition-transform duration-300 group-hover:translate-x-1 group-hover:text-tea-gold-lt" />
);

/** The door beside "Host a table": the sessions coming up, at tables and tea houses. */
export const ComeToATable: React.FC = () => (
  <div data-testid="home-come-to-a-table" className="min-w-0">
  <Link to="/events" className={TABLE_DOOR}>
    <div className="min-w-0">
      <h2 className={`${TYPOGRAPHY_CLASSES.h3} text-tea-text group-hover:text-tea-gold-lt`}>Come to a table</h2>
      <p className={`${TYPOGRAPHY_CLASSES.bodyLight} mt-1 italic text-tea-text-sec`}>The sessions coming up, at tables and tea houses.</p>
    </div>
    <TableDoorArrow />
  </Link>
  </div>
);

function pieceLine(item: TeaTableItem): { to: string; title: string; by: string | null } {
  if (item.kind === 'recap') {
    return { to: recapPath(item.slug), title: item.title, by: item.host ? `Hosted by ${item.host}` : null };
  }
  return { to: item.tea.path, title: item.tea.name, by: `Tasted by ${item.person.name}` };
}

/** What happened at the tables: the latest three pieces on the Tea Table, while it is open and has any. */
export const FromTheTeaTable: React.FC<{ edge: string }> = ({ edge }) => {
  const open = teaTableOpen();
  const { data } = useQuery({
    queryKey: ['tea-table', 'home'],
    queryFn: ({ signal }) => teaTableApi.page('all', null, signal),
    enabled: open,
    staleTime: 0,
    retry: false,
  });
  if (!open || !data) return null;
  // Only what happened at a table: a "Does anyone know this tea?" question is not a piece here.
  const pieces = [...data.held, ...data.items].filter((item): item is TeaTableItem => item.kind !== 'question').slice(0, 3);
  if (pieces.length === 0) return null;
  return (
    <section aria-labelledby="home-tea-table-heading" data-testid="home-tea-table" className={`${edge} mt-[var(--space-8)] px-6 sm:px-10`}>
      <h2 id="home-tea-table-heading" className={`${TYPOGRAPHY_CLASSES.h3} text-tea-text`}>What happened at the tables</h2>
      <ul className="mt-[var(--space-3)] grid gap-[var(--space-3)] md:grid-cols-3">
        {pieces.map(item => {
          const line = pieceLine(item);
          return (
            <li key={teaTableKey(item)} className="min-w-0">
              <Link to={line.to} className={STRIP_LINK}>
                <span className={`${TYPOGRAPHY_CLASSES.h3} block break-words text-tea-text group-hover:text-tea-gold`}>{line.title}</span>
                {line.by && <span className={`${TYPOGRAPHY_CLASSES.accountMeta} mt-1 block break-words`}>{line.by}</span>}
              </Link>
            </li>
          );
        })}
      </ul>
      <Link to="/tea-table" className={`${TYPOGRAPHY_CLASSES.link} tap-target mt-[var(--space-2)] inline-flex items-center`}>More on the Tea Table</Link>
    </section>
  );
};

/** Tea houses as Adrian's portfolio: up to three houses in his order, while the portfolio is open and shows any. */
export const TeaHousesStrip: React.FC<{ edge: string }> = ({ edge }) => {
  const { data } = useTeaHouseWork();
  if (!teaHousesOpen()) return null;
  const houses = (data?.houses ?? []).slice(0, 3);
  if (houses.length === 0) return null;
  return (
    <section aria-labelledby="home-tea-houses-heading" data-testid="home-tea-houses" className={`${edge} mt-[var(--space-8)] px-6 sm:px-10`}>
      <h2 id="home-tea-houses-heading" className={`${TYPOGRAPHY_CLASSES.h3} text-tea-text`}>Tea houses Adrian has worked on</h2>
      <ul className="mt-[var(--space-3)] grid gap-[var(--space-3)] md:grid-cols-3">
        {houses.map(house => (
          <li key={house.slug} className="min-w-0">
            <Link to={teaHousePagePath(house.slug)} className={STRIP_LINK}>
              {house.photograph && (
                <img src={mediaUrl(house.photograph)} alt="" loading="lazy" className="mb-3 aspect-[3/2] w-full rounded-md bg-tea-elevated object-cover" />
              )}
              <span className={`${TYPOGRAPHY_CLASSES.h3} block break-words text-tea-text group-hover:text-tea-gold`}>{house.name}</span>
              {house.place && <span className={`${TYPOGRAPHY_CLASSES.accountMeta} mt-1 block break-words`}>{house.place}</span>}
            </Link>
          </li>
        ))}
      </ul>
      <Link to="/tea-houses/work" className={`${TYPOGRAPHY_CLASSES.link} tap-target mt-[var(--space-2)] inline-flex items-center`}>All the houses</Link>
    </section>
  );
};
