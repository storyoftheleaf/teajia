/**
 * The tea space bands (Adrian, 2026-12-02, option 2 of "Open a tea space:
 * three looks": "I feel like two is great. Let's build it that way. Take
 * steps to make it feel even more elite.").
 *
 * One page language for Open a tea space (/advise) and the three ways in
 * beside it (/for-your-space, /store-launch-playbook, /tea-houses/visit): a
 * full-bleed photograph with the title set over it, then edge-to-edge bands
 * that alternate photograph and line drawing, each step with a large italic
 * numeral, and a full-bleed closing action. On desktop a split band halves,
 * picture one side and words the other, and the sides swap band by band
 * inside a `BandRun`.
 *
 * Restraint is the look: one hairline weight, spaced gold capitals for every
 * kicker, Cormorant Garamond large, photographs at one low-key grade, and a
 * slow reveal on scroll (useReveals: photographs develop, words fade; at rest
 * from the start for a reader who asked for less motion).
 *
 * The Tea spaces front page (/tea-houses) adds `BandDoors`, a band's doors
 * as picture cards, and `BandRows`, a list of short records between
 * hairlines.
 *
 * Styles: teaSpace.css; sizes: the --fs-band-* and --band-* tokens in
 * src/styles/tokens.css; colours: the --tj-read-* reader palette, so the
 * bands repaint with the theme.
 */
import React from 'react';
import { Link } from 'react-router-dom';
import { ACCENTS, ImmersiveRoot, useImmersiveChrome, useReveals } from '../../pages/read/immersive';
import './teaSpace.css';

/** The page around the bands: the reader's ground, grain and reveal. */
export const TeaSpaceRoot: React.FC<{
  children: React.ReactNode;
  /** Re-arms the reveal when the page's rows change (an owner signing in). */
  revealDeps?: React.DependencyList;
  testId?: string;
  /** Clears the mobile bottom bar after the last band. */
  padNav?: boolean;
}> = ({ children, revealDeps = [], testId, padNav }) => {
  useImmersiveChrome(ACCENTS[0]);
  const rootRef = useReveals(revealDeps);
  return (
    <ImmersiveRoot rootRef={rootRef}>
      <div className={`tsb${padNav ? ' pb-nav-gap' : ''}`} data-testid={testId}>{children}</div>
    </ImmersiveRoot>
  );
};

/** Spaced gold capitals over a heading. */
export const BandKicker: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <span className="tsb-kicker">{children}</span>
);

/** A title with its italic gold end: "Open a" + "tea space". */
const Titled: React.FC<{ title: string; italic?: string }> = ({ title, italic }) => (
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
    <header className="tsb-wrap tsb-cover-words" data-reveal="text">
      {kicker && <BandKicker>{kicker}</BandKicker>}
      <h1 className="tsb-title"><Titled title={title} italic={italic} /></h1>
      {lede && <p className="tsb-lede">{lede}</p>}
      {credit && <p className="tsb-meta tsb-cover-credit">{credit}</p>}
    </header>
  </section>
);

/**
 * A band of its own: plain ground or the drawn (card) ground, a hairline on
 * top, the words inside the gutter. `centered` sets a short intro band.
 */
export const Band: React.FC<{
  children: React.ReactNode;
  drawn?: boolean;
  centered?: boolean;
  kicker?: React.ReactNode;
  heading?: React.ReactNode;
  headingId?: string;
  label?: string;
  testId?: string;
  /** An anchor to jump to from within the page. */
  id?: string;
}> = ({ children, drawn, centered, kicker, heading, headingId, label, testId, id }) => (
  <section id={id} className={`tsb-band${drawn ? ' tsb-drawn' : ''}${centered ? ' tsb-centered' : ''}`} aria-labelledby={headingId} aria-label={label} data-testid={testId}>
    <div className="tsb-wrap tsb-band-in" data-reveal="text">
      {kicker && <BandKicker>{kicker}</BandKicker>}
      {heading && <h2 id={headingId} className="tsb-heading">{heading}</h2>}
      {children}
    </div>
  </section>
);

/** A run of split bands whose picture and words swap sides on desktop. */
export const BandRun: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className="tsb-run">{children}</div>
);

/** The picture half of a split band: a photograph. */
export const BandPhoto: React.FC<{ src: string; position?: string; media?: React.ReactNode }> = ({ src, position, media }) => (
  <div className="tsb-media tsb-media-photo" data-reveal="photo">
    {media ?? <BandImage src={src} position={position} />}
  </div>
);

/** The picture half of a split band: a line drawing on the drawn ground. */
export const BandDrawing: React.FC<{ children: React.ReactNode; wide?: boolean; small?: boolean }> = ({ children, wide, small }) => (
  <div className="tsb-media tsb-media-drawn">
    <div className={`tsb-drawing${wide ? ' tsb-drawing-wide' : ''}${small ? ' tsb-drawing-small' : ''}`} data-reveal>{children}</div>
  </div>
);

/**
 * One split band: the words (a large italic numeral when it is a step, a
 * kicker when it is not) and a picture half, `BandPhoto` or `BandDrawing`.
 */
export const SplitBand: React.FC<{
  numeral?: number;
  kicker?: React.ReactNode;
  title: React.ReactNode;
  /** h2 for a band that heads its own part of the page, h3 for a step. */
  level?: 2 | 3;
  headingId?: string;
  children?: React.ReactNode;
  media: React.ReactNode;
  /** On a phone the picture comes before the words (a room shown by its photograph). Desktop sides are unchanged. */
  photoFirst?: boolean;
}> = ({ numeral, kicker, title, level = 3, headingId, children, media, photoFirst }) => {
  const Heading = level === 2 ? 'h2' : 'h3';
  return (
    <section className={`tsb-band tsb-split${photoFirst ? ' tsb-split-photo-first' : ''}`} aria-labelledby={headingId}>
      <div className={`tsb-words${numeral ? ' tsb-numbered' : ''}`} data-reveal="text">
        {numeral !== undefined && <span className="tsb-numeral" aria-hidden="true">{numeral}</span>}
        <div className="tsb-words-in">
          {kicker && <BandKicker>{kicker}</BandKicker>}
          <Heading id={headingId} className={numeral ? 'tsb-step-title' : 'tsb-heading'}>{title}</Heading>
          {children}
        </div>
      </div>
      {media}
    </section>
  );
};

/** A step's own line under its title. */
export const BandLine: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <p className="tsb-line">{children}</p>
);

/** A list of short lines between hairlines, or numbered with small italic numerals. */
export const BandList: React.FC<{ items: readonly React.ReactNode[]; numbered?: boolean; label?: string }> = ({ items, numbered, label }) => {
  const List = numbered ? 'ol' : 'ul';
  return (
    <List className="tsb-list" aria-label={label}>
      {items.map((item, i) => (
        <li key={i} className={numbered ? 'tsb-list-numbered' : undefined}>
          {numbered && <span className="tsb-list-n" aria-hidden="true">{i + 1}</span>}
          <span className="tsb-list-text">{item}</span>
        </li>
      ))}
    </List>
  );
};

/**
 * The closing action: a full-bleed photograph with the action set over it.
 * Give `onClick` (a button), `to` (a link in the site) or `href` (a link out)
 * and the whole photographed head is the action; `children` sit under it on
 * the ground (a form, a second link). `corner` is a small drawing top-right.
 */
export const ActionBand: React.FC<{
  src: string;
  position?: string;
  kicker?: React.ReactNode;
  title: string;
  italic?: string;
  line?: React.ReactNode;
  onClick?: () => void;
  to?: string;
  href?: string;
  ariaLabel?: string;
  testId?: string;
  corner?: React.ReactNode;
  headingId?: string;
  children?: React.ReactNode;
}> = ({ src, position, kicker, title, italic, line, onClick, to, href, ariaLabel, testId, corner, headingId, children }) => {
  const words = (
    <>
      {kicker && <BandKicker>{kicker}</BandKicker>}
      <span className="tsb-action-title" id={headingId} role={onClick || to || href ? undefined : 'heading'} aria-level={onClick || to || href ? undefined : 2}>
        <Titled title={title} italic={italic} />
      </span>
      {line && <span className="tsb-action-line">{line}</span>}
    </>
  );
  const headClass = 'tsb-wrap tsb-action-head';
  let head: React.ReactNode;
  if (onClick) {
    head = <button type="button" className={`${headClass} tsb-action-control`} aria-label={ariaLabel} onClick={onClick} data-testid={testId}>{words}</button>;
  } else if (to) {
    head = <Link to={to} className={`${headClass} tsb-action-control`} aria-label={ariaLabel} data-testid={testId}>{words}</Link>;
  } else if (href) {
    head = <a href={href} target="_blank" rel="noreferrer" className={`${headClass} tsb-action-control`} aria-label={ariaLabel} data-testid={testId}>{words}</a>;
  } else {
    head = <div className={headClass} data-testid={testId}>{words}</div>;
  }
  return (
    <section className="tsb-band tsb-action" aria-labelledby={headingId}>
      <div className="tsb-action-photo" data-reveal="photo" aria-hidden="true">
        <BandImage src={src} position={position} />
      </div>
      <div className="tsb-action-shade" aria-hidden="true" />
      {corner && <div className="tsb-action-corner" aria-hidden="true">{corner}</div>}
      {head}
      {children && <div className="tsb-wrap tsb-action-more">{children}</div>}
    </section>
  );
};

/** A door's picture: a photograph, or a line drawing on the drawn ground. */
export type BandDoorPicture = { photo: string; position?: string } | { drawing: React.ReactNode };

/**
 * A band's doors as picture cards: each a photograph or a line drawing over
 * its name, the whole card the link. One column on a phone, up to three on
 * desktop; a lone door runs the band's width.
 */
export const BandDoors: React.FC<{
  doors: readonly { to: string; label: string; picture: BandDoorPicture }[];
  label?: string;
}> = ({ doors, label }) => (
  <ul className="tsb-doors" aria-label={label}>
    {doors.map((door) => (
      <li key={door.to}>
        <Link to={door.to} className="tsb-door">
          {'photo' in door.picture ? (
            <span className="tsb-door-pic" aria-hidden="true">
              <BandImage src={door.picture.photo} position={door.picture.position} />
            </span>
          ) : (
            <span className="tsb-door-pic tsb-door-drawn" aria-hidden="true">
              <span className="tsb-door-drawing">{door.picture.drawing}</span>
            </span>
          )}
          <span className="tsb-door-title">{door.label}</span>
        </Link>
      </li>
    ))}
  </ul>
);

/** Short records between hairlines: a house and its spaces, a host's space. */
export const BandRows: React.FC<{ children: React.ReactNode; label?: string }> = ({ children, label }) => (
  <ul className="tsb-rows" aria-label={label}>{children}</ul>
);
