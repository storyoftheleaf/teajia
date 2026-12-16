import React from 'react';
import { Link } from 'react-router-dom';
import { TYPOGRAPHY_CLASSES } from '../../designTokens';

/**
 * A photograph that is a door: the whole card is one link, the picture shown
 * whole with nothing laid over it but a small italic numeral, and the title
 * and line set beneath it like a caption (Adrian, 2026-12-16: words over busy
 * photos were hard to read). The picture eases in on hover, a gold keyline
 * draws inside its edge, and a gold "Enter" with a growing line is the cue.
 * One part for every place that offers a few choices by their pictures: the
 * ways in on Offerings (StartHerePage).
 *
 * `photo` is the picture node (it fills the picture box); pass its image the
 * `PHOTO_CARD_IMG` classes so it eases in with the card.
 */
export const PHOTO_CARD_IMG = 'scale-[1.04] transition-transform duration-[1400ms] ease-out group-hover:scale-[1.12] motion-reduce:transform-none';

const FOCUS = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tea-gold/50 focus-visible:ring-offset-2 focus-visible:ring-offset-tea-bg';

export const PhotoCard: React.FC<{
  to: string;
  photo: React.ReactNode;
  title: React.ReactNode;
  line?: React.ReactNode;
  kicker?: React.ReactNode;
  numeral?: string;
  /** Height of the picture box; the words sit below it. */
  heightClass?: string;
  cue?: string;
  cueShown?: boolean;
  testId?: string;
}> = ({ to, photo, title, line, kicker, numeral, heightClass = 'h-44', cue = 'Enter', cueShown = false, testId }) => (
  <Link to={to} data-testid={testId} className={`group block rounded-md ${FOCUS}`}>
    <span className={`relative isolate block overflow-hidden rounded-md ${heightClass}`}>
      {photo}
      <span aria-hidden="true" className="pointer-events-none absolute inset-2 scale-[.97] rounded-md border border-tea-gold opacity-0 transition-all duration-500 group-hover:scale-100 group-hover:opacity-60 group-focus-visible:scale-100 group-focus-visible:opacity-60" />
      {numeral && <span aria-hidden="true" className="absolute left-4 top-3 font-display text-ui-18 italic text-tea-gold-lt [text-shadow:0_1px_3px_rgb(var(--tea-bg-rgb)/0.9)]">{numeral}</span>}
    </span>
    <span className="block px-1 pb-2 pt-3">
      {kicker && <span className="label-caps mb-2 block text-tea-gold-lt">{kicker}</span>}
      <span className={`${TYPOGRAPHY_CLASSES.h2} block font-normal text-tea-text`}>{title}</span>
      {line && <span className="type-door-words mt-1 block text-tea-text-sec">{line}</span>}
      <span aria-hidden="true" className={`label-caps mt-2 flex items-center gap-2 text-tea-gold-lt transition-all duration-500 after:h-px after:w-6 after:bg-current after:transition-all after:duration-500 group-hover:after:w-10 ${cueShown ? '' : 'lg:opacity-0 lg:group-hover:opacity-100 lg:group-focus-visible:opacity-100'}`}>{cue}</span>
    </span>
  </Link>
);
