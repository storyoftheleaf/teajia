import React from 'react';
import { Link } from 'react-router-dom';
import { TYPOGRAPHY_CLASSES } from '../../designTokens';

/**
 * A photograph that is a door: the whole card is one link, its title and line
 * set over the photograph's lower end, a small italic numeral at the top, and
 * a gold "Enter" with a growing line as the cue. The picture eases in on
 * hover and a gold keyline draws inside the edge. One part for every place
 * that offers a few choices by their pictures: the ways in on Offerings
 * (StartHerePage) and the rooms on Tea table (TeaSpaceRooms).
 *
 * `photo` is the picture node (it fills the card); pass its image the
 * `PHOTO_CARD_IMG` classes so it eases in with the card.
 */
export const PHOTO_CARD_IMG = 'scale-[1.04] transition-transform duration-[1400ms] ease-out group-hover:scale-[1.12] motion-reduce:transform-none';

const FOCUS = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tea-gold/50 focus-visible:ring-offset-2 focus-visible:ring-offset-tea-bg';

export const PhotoCard: React.FC<{
  to: string;
  photo: React.ReactNode;
  title: React.ReactNode;
  line?: React.ReactNode;
  /** Small gold capitals over the title (a room's area). */
  kicker?: React.ReactNode;
  /** The small italic numeral at the top left (i, ii, iii). */
  numeral?: string;
  /** The card's height classes; the default suits a row of three. */
  heightClass?: string;
  /** The cue word under the line. */
  cue?: string;
  /** Shade only the lower end, so more of the photograph shows (a room to look into). */
  lightShade?: boolean;
  /** Keep the cue shown on desktop too, rather than only on hover. */
  cueShown?: boolean;
  testId?: string;
}> = ({ to, photo, title, line, kicker, numeral, heightClass = 'h-56', cue = 'Enter', cueShown = false, lightShade = false, testId }) => (
  <Link to={to} data-testid={testId} className={`group relative isolate block overflow-hidden rounded-md ${heightClass} ${FOCUS}`}>
    {photo}
    <span aria-hidden="true" className={`absolute inset-0 -z-10 bg-gradient-to-b ${lightShade ? 'from-transparent from-55% via-tea-bg/45 via-80% to-tea-bg/90' : 'from-transparent from-20% via-tea-bg/50 via-60% to-tea-bg/95'}`} />
    <span aria-hidden="true" className="pointer-events-none absolute inset-2 scale-[.97] rounded-md border border-tea-gold opacity-0 transition-all duration-500 group-hover:scale-100 group-hover:opacity-60 group-focus-visible:scale-100 group-focus-visible:opacity-60" />
    {numeral && <span aria-hidden="true" className="absolute left-5 top-4 font-display text-ui-18 italic text-tea-gold-lt">{numeral}</span>}
    <span className="photo-card-words absolute inset-0 flex flex-col justify-end p-5">
      {kicker && <span className="label-caps mb-2 block text-tea-gold-lt">{kicker}</span>}
      <span className={`${TYPOGRAPHY_CLASSES.h2} block font-normal text-tea-text`}>{title}</span>
      {line && <span className="type-door-words mt-1 block text-tea-text-sec">{line}</span>}
      <span aria-hidden="true" className={`label-caps mt-3 flex items-center gap-2 text-tea-gold-lt transition-all duration-500 after:h-px after:w-6 after:bg-current after:transition-all after:duration-500 group-hover:after:w-10 ${cueShown ? '' : 'lg:translate-y-1.5 lg:opacity-0 lg:group-hover:translate-y-0 lg:group-hover:opacity-100 lg:group-focus-visible:translate-y-0 lg:group-focus-visible:opacity-100'}`}>{cue}</span>
    </span>
  </Link>
);
