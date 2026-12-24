import React from 'react';
import { ImmersiveRoot } from '../../pages/read/readRoomFrame';
import './teaSpaceCover.css';

/**
 * The tea space bands' cover and the type it is set in (TeaSpaceBands.tsx
 * re-exports all of it). Kept apart, with its styles in teaSpaceCover.css,
 * so a page's loading outline draws this very cover from the first download
 * and the page lands on it without moving.
 */

/** The bands' ground without its reveal: what a loading outline stands on (TeaSpaceRoot adds the reveal). */
export const TeaSpaceGround: React.FC<{ children: React.ReactNode; padNav?: boolean }> = ({ children, padNav }) => (
  <ImmersiveRoot>
    <div className={`tsb${padNav ? ' pb-nav-gap' : ''}`}>{children}</div>
  </ImmersiveRoot>
);

/** Spaced gold capitals over a heading. */
export const BandKicker: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <span className="tsb-kicker">{children}</span>
);

/** A title with its italic gold end: "Open a" + "tea space". */
export const Titled: React.FC<{ title: string; italic?: string }> = ({ title, italic }) => (
  <>
    {title}
    {italic && <>{' '}<em className="tsb-gi">{italic}</em></>}
  </>
);

/** A short silent film (.mp4 or .webm) in place of a photograph. */
export const isBandFilm = (src: string) => /\.(mp4|webm)(\?.*)?$/i.test(src);

/**
 * A photograph at the bands' one grade, or a short film when `src` is one
 * (Adrian, 2026-12-06: the Hidden Treasure walk-in): silent and looping like a
 * moving photograph, held on its first frame for people who ask for less motion.
 */
export const BandImage: React.FC<{ src: string; position?: string; alt?: string; eager?: boolean; testId?: string }> = ({ src, position, alt = '', eager, testId }) => (
  isBandFilm(src) ? (
    <video
      src={src}
      data-testid={testId}
      aria-label={alt || undefined}
      aria-hidden={alt ? undefined : true}
      autoPlay={!(typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)}
      muted
      loop
      playsInline
      preload={eager ? 'auto' : 'metadata'}
      className="tsb-img"
      style={position ? { objectPosition: position } : undefined}
    />
  ) : <img
    src={src}
    data-testid={testId}
    alt={alt}
    loading={eager ? 'eager' : 'lazy'}
    decoding="async"
    className="tsb-img"
    style={position ? { objectPosition: position } : undefined}
  />
);

/**
 * The cover: the photograph is the whole top of the page with the title set
 * over it. `media` takes another frame in place of `src` (the owner's
 * editable photo on /advise); `back` sits top-left over the photograph.
 */
export const CoverBand: React.FC<{
  src?: string;
  position?: string;
  media?: React.ReactNode;
  kicker?: React.ReactNode;
  title: string;
  italic?: string;
  lede?: React.ReactNode;
  back?: React.ReactNode;
  /** Slides the photograph up under a sticky bar above it. */
  underBar?: boolean;
  /** A shorter cover, for a section front whose doors start on the first screen. */
  short?: boolean;
  /** One line under the lede saying what the photograph is, with its link. */
  credit?: React.ReactNode;
}> = ({ src, position, media, kicker, title, italic, lede, back, underBar, short, credit }) => (
  <section className={`tsb-cover${underBar ? ' tsb-cover-under-bar' : ''}${short ? ' tsb-cover-short' : ''}`}>
    <div className="tsb-cover-photo" aria-hidden={media ? undefined : true}>
      {media ?? (src && <BandImage src={src} position={position} eager />)}
    </div>
    <div className="tsb-cover-shade" aria-hidden="true" />
    {back && <div className="tsb-cover-back">{back}</div>}
    <header className={`tsb-wrap tsb-cover-words${short ? '' : ' pb-nav-gap'}`} data-reveal="text">
      {kicker && <BandKicker>{kicker}</BandKicker>}
      <h1 className="tsb-title"><Titled title={title} italic={italic} /></h1>
      {lede && <p className="tsb-lede">{lede}</p>}
      {credit && <p className="tsb-meta tsb-cover-credit">{credit}</p>}
    </header>
  </section>
);
