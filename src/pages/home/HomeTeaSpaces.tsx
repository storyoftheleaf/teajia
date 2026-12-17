import React from 'react';
import { Link } from 'react-router-dom';
import { TYPOGRAPHY_CLASSES } from '../../designTokens';
import { mediaUrl } from '../../lib/mediaUrl';
import { TEA_SPACES_TITLE } from '../../lib/teaHouses';
import type { PublicTeaSpace } from '../../lib/teaHousesApi';
import { teaSpacesDoor } from '../../components/navSections';
import { isBandFilm } from '../../components/teaSpace/TeaSpaceBands';
import { useTeaSpaceRooms } from '../../components/teaSpace/useTeaSpaceRooms';
import { teaSpacePath } from '../teaHouses/teaSpacePath';
import { TABLE_DOOR, TableDoorArrow } from './HomeLaunchFour';

/**
 * PREVIEW, local only (HomePage reads ?homeSections=1|2|3 in DEV): three compact ways for Home to show the
 * tea spaces. Adrian, 2026-12-17: the three full plates "are very big and you never get to the bottom... The
 * main page is kind of the jump-off point." The full plates stay where they already are: Tea spaces
 * (/tea-houses), the Tea Table and Tables. Every word here is already on the site; the spaces come in their
 * own order, and nothing is picked.
 *
 *   1  Named doors: each space a slim row with one small photograph, its area and its name.
 *   2  One line: the section's name and the spaces' names as links, no photographs.
 *   3  One space shown: the first space in Adrian's order as a single photograph, beside the doors.
 */
export type HomeSpacesLook = 1 | 2 | 3;

const KICKER = 'block font-sans text-ui-11 font-medium uppercase tracking-[0.12em] text-tea-text-sec';
const NAME = 'block break-words font-display text-ui-24 leading-tight text-tea-text transition-colors duration-300 group-hover:text-tea-gold-lt';
/** The words under the section's name on its own page preview (functions/_middleware.ts, DOOR_META). */
const SPACES_LINE = 'Rooms made for sitting with tea, in homes and in tea houses.';

const cover = (space: PublicTeaSpace) => space.photos.find(src => !isBandFilm(src));

function SpacesDoor({ className = '' }: { className?: string }) {
  const to = teaSpacesDoor();
  if (!to) return null;
  return (
    <Link to={to} className={`${TABLE_DOOR} ${className}`}>
      <div className="min-w-0">
        <h2 className={`${TYPOGRAPHY_CLASSES.h3} text-tea-text group-hover:text-tea-gold-lt`}>{TEA_SPACES_TITLE}</h2>
        <p className={`${TYPOGRAPHY_CLASSES.bodyLight} mt-1 italic text-tea-text-sec`}>{SPACES_LINE}</p>
      </div>
      <TableDoorArrow />
    </Link>
  );
}

const HomeTeaSpaces: React.FC<{ look: HomeSpacesLook; edge: string; tables: React.ReactNode }> = ({ look, edge, tables }) => {
  const rooms = useTeaSpaceRooms().rooms.filter(space => cover(space)).slice(0, 3);
  const frame = `${edge} mt-10 px-6 sm:px-10`;
  const pair = <div className="grid gap-x-10 sm:grid-cols-2">{tables}</div>;
  if (rooms.length === 0) return <div className={frame}>{pair}</div>;

  if (look === 1) {
    return (
      <section aria-label={TEA_SPACES_TITLE} data-testid="home-tea-spaces" className={frame}>
        {pair}
        <SpacesDoor />
        <ul className="grid grid-cols-1 md:grid-cols-3 md:gap-x-10">
          {rooms.map(space => (
            <li key={space.id} className="min-w-0">
              <Link to={teaSpacePath(space.id)} className="group grid grid-cols-[5.25rem_minmax(0,1fr)] items-center gap-x-4 border-t border-tea-border py-4 focus-visible:outline-tea-gold">
                <img src={mediaUrl(cover(space))} alt="" loading="lazy" className="block aspect-square w-full bg-tea-surface object-cover saturate-[.85]" />
                <span className="min-w-0">
                  {space.area && <span className={KICKER}>{space.area}</span>}
                  <span className={`${NAME} mt-1`}>{space.name}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    );
  }

  if (look === 2) {
    const to = teaSpacesDoor();
    return (
      <section aria-label={TEA_SPACES_TITLE} data-testid="home-tea-spaces" className={frame}>
        {pair}
        <div className="flex flex-wrap items-baseline gap-x-6 gap-y-1 border-t border-tea-border py-5">
          <h2 className={`${TYPOGRAPHY_CLASSES.h3} text-tea-text`}>
            {to ? <Link to={to} className="hover:text-tea-gold-lt">{TEA_SPACES_TITLE}</Link> : TEA_SPACES_TITLE}
          </h2>
          <ul className="flex min-w-0 flex-wrap gap-x-6 gap-y-1">
            {rooms.map(space => (
              <li key={space.id} className="min-w-0">
                <Link to={teaSpacePath(space.id)} className={`${TYPOGRAPHY_CLASSES.bodyLight} tap-target italic text-tea-text-sec underline decoration-tea-border underline-offset-4 hover:text-tea-gold-lt`}>{space.name}</Link>
              </li>
            ))}
          </ul>
        </div>
      </section>
    );
  }

  const first = rooms[0];
  return (
    <section aria-label={TEA_SPACES_TITLE} data-testid="home-tea-spaces" className={`${frame} grid gap-x-10 gap-y-6 md:grid-cols-2 md:items-start`}>
      <Link to={teaSpacePath(first.id)} className="group block min-w-0 focus-visible:outline-tea-gold" aria-label={`${first.name}: see the space`}>
        <img src={mediaUrl(cover(first))} alt="" loading="lazy" className="block aspect-[3/2] w-full bg-tea-surface object-cover saturate-[.85]" />
        <span className={`${KICKER} mt-4`}>A tea space{first.area ? <> · {first.area}</> : null}</span>
        <span className={`${NAME} mt-1`}>{first.name}</span>
        {first.line && <span className={`${TYPOGRAPHY_CLASSES.bodyLight} mt-1 block italic text-tea-text-sec`}>{first.line}</span>}
      </Link>
      <div className="min-w-0">
        {tables}
        <SpacesDoor />
      </div>
    </section>
  );
};

export default HomeTeaSpaces;
