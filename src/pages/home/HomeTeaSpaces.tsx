import React from 'react';
import { Link } from 'react-router-dom';
import { TYPOGRAPHY_CLASSES } from '../../designTokens';
import { mediaUrl } from '../../lib/mediaUrl';
import { TEA_SPACES_LINE, TEA_SPACES_TITLE } from '../../lib/teaHouses';
import type { PublicTeaSpace } from '../../lib/teaHousesApi';
import { teaSpacesDoor } from '../../components/navSections';
import { isBandFilm } from '../../components/teaSpace/TeaSpaceBands';
import { useTeaSpaceRooms } from '../../components/teaSpace/useTeaSpaceRooms';
import { teaSpacePath } from '../teaHouses/teaSpacePath';
import { TABLE_DOOR, TableDoorArrow } from './HomeLaunchFour';

/**
 * Home's tea spaces as named doors (Adrian picked it, 2026-12-17): the section's door, then each space as a
 * slim row with one small photograph, its area and its name. The three full plates "are very big and you
 * never get to the bottom... The main page is kind of the jump-off point"; they stay on Tea spaces
 * (/tea-houses), the Tea Table and Tables. Every word is already on the site, and the spaces come in their
 * own order.
 */
const KICKER = 'block font-sans text-ui-11 font-medium uppercase tracking-[0.12em] text-tea-text-sec';
const NAME = 'block break-words font-display text-ui-24 leading-tight text-tea-text transition-colors duration-300 group-hover:text-tea-gold-lt';
const SITE_PHOTO = /^\/photos\/tea-spaces\/[^/]+\.webp$/;

const cover = (space: PublicTeaSpace) => space.photos.find(src => !isBandFilm(src));
/** A space photo kept in the site has a 192px square copy beside it (name-sm.webp), so a door row loads ~7 KB, not ~200. */
export const doorPhoto = (src: string) => (SITE_PHOTO.test(src) && !src.endsWith('-sm.webp') ? src.replace(/\.webp$/, '-sm.webp') : mediaUrl(src));
function SpacesDoor({ className = '' }: { className?: string }) {
  const to = teaSpacesDoor();
  if (!to) return null;
  return (
    <Link to={to} className={`${TABLE_DOOR} ${className}`}>
      <div className="min-w-0">
        <h2 className={`${TYPOGRAPHY_CLASSES.h3} text-tea-text group-hover:text-tea-gold-lt`}>{TEA_SPACES_TITLE}</h2>
        <p className={`${TYPOGRAPHY_CLASSES.bodyLight} mt-1 italic text-tea-text-sec`}>{TEA_SPACES_LINE}</p>
      </div>
      <TableDoorArrow />
    </Link>
  );
}

const HomeTeaSpaces: React.FC<{ edge: string; tables: React.ReactNode }> = ({ edge, tables }) => {
  const rooms = useTeaSpaceRooms().rooms.filter(space => cover(space)).slice(0, 3);
  const frame = `${edge} mt-10 px-6 sm:px-10`;
  const pair = <div className="grid gap-x-10 sm:grid-cols-2">{tables}</div>;
  if (rooms.length === 0) return <div className={frame}>{pair}</div>;
  return (
    <section aria-label={TEA_SPACES_TITLE} data-testid="home-tea-spaces" className={frame}>
      {pair}
      <SpacesDoor />
      {/* The spaces held in one framed panel, split by hairlines (Adrian picked B, 2026-12-17: "more buttoned or contained"). */}
      <ul className="grid grid-cols-1 divide-y divide-tea-border border border-tea-border bg-tea-surface md:grid-cols-3 md:divide-x md:divide-y-0">
        {rooms.map(space => (
          <li key={space.id} className="min-w-0">
            <Link to={teaSpacePath(space.id)} className="group flex items-center gap-4 p-4 transition-colors duration-300 hover:bg-tea-elevated focus-visible:outline-tea-gold">
              <img src={doorPhoto(cover(space)!)} alt="" loading="lazy" decoding="async" width={84} height={84} className="block h-[5.25rem] w-[5.25rem] shrink-0 bg-tea-bg object-cover" />
              <span className="min-w-0 flex-1">
                {space.area && <span className={KICKER}>{space.area}</span>}
                <span className={`${NAME} mt-1`}>{space.name}</span>
              </span>
              <TableDoorArrow />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
};

export default HomeTeaSpaces;
