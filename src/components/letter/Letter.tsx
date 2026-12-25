/**
 * The letter: one voice speaking to one reader, set like the Porcelain and Tea
 * story (Adrian, 2026-12-25, his pick from three looks). A photograph half the
 * page beside the title, words in one column, and photographs set into it.
 *
 * Two pages are written in it: a space Teajia set up (TeaSpacePage, from the
 * space's own `letter`) and a client's proposal (ProposalPage). Both stand on
 * TeaSpaceRoot, so the ground, the reveal and the grade are the bands' own.
 *
 * Styles: letter.css; sizes: the --fs-band-* tokens and --fs-letter-body.
 */
import React from 'react';
import { Link } from 'react-router-dom';
import { BandImage, BandKicker, Titled } from '../teaSpace/CoverBand';
import type { LetterPart } from '../../lib/teaHousesApi';
import { mediaUrl } from '../../lib/mediaUrl';
import './letter.css';

/** The photograph and the title: side by side on desktop, one over the other on a phone. */
export const LetterCover: React.FC<{
  src: string; kicker: React.ReactNode; title: string; italic?: string; lede?: React.ReactNode; back?: React.ReactNode;
}> = ({ src, kicker, title, italic, lede, back }) => (
  <header className="ltr-cover">
    <div className="ltr-cover-photo" data-reveal="photo"><BandImage src={src} position="50% 70%" eager /></div>
    {back && <div className="ltr-cover-back">{back}</div>}
    <div className="ltr-cover-words" data-reveal="text">
      <BandKicker>{kicker}</BandKicker>
      <h1 className="tsb-title"><Titled title={title} italic={italic} /></h1>
      {lede && <p className="ltr-lede">{lede}</p>}
    </div>
  </header>
);

/** A passage in the letter's one column. `close` keeps it near the passage above. */
export const LetterWords: React.FC<{
  kicker?: React.ReactNode; lead?: React.ReactNode; text?: React.ReactNode; close?: boolean; children?: React.ReactNode; testId?: string;
}> = ({ kicker, lead, text, close, children, testId }) => (
  <section className={`ltr-words${close ? ' ltr-close' : ''}`} data-reveal="text" data-testid={testId}>
    {kicker && <h2 className="tsb-kicker">{kicker}</h2>}
    {lead && <p className="ltr-lead">{lead}</p>}
    {text && <p className="ltr-text">{text}</p>}
    {children}
  </section>
);

/** A photograph set into the letter: to the page's edge, beside a line, or wide with its line under it. */
export const LetterPhoto: React.FC<{
  src: string; shape: 'band' | 'beside' | 'wide'; kicker?: string; heading?: string | null; line?: string | null; flip?: boolean; children?: React.ReactNode;
}> = ({ src, shape, kicker, heading, line, flip, children }) => (
  <section className={`ltr-photo ltr-${shape}${flip ? ' ltr-flip' : ''}`}>
    <div className="ltr-frame" data-reveal="photo"><BandImage src={src} alt={heading ?? line ?? ''} /></div>
    {(heading || line || children) && (
      <div className="ltr-caption" data-reveal="text">
        {kicker && <BandKicker>{kicker}</BandKicker>}
        {heading && <h2 className="ltr-heading">{heading}</h2>}
        {line && <p>{line}</p>}
        {children}
      </div>
    )}
  </section>
);

/** A whole letter from its parts, photographs of one shape changing sides as they come. */
export const LetterParts: React.FC<{ parts: readonly LetterPart[] }> = ({ parts }) => (
  <>
    {parts.map((part, index) => {
      if (part.kind === 'words') {
        return <LetterWords key={index} close={parts[index - 1]?.kind === 'words'} kicker={part.kicker} lead={part.lead} text={part.text} />;
      }
      if (part.shape === 'cover') return null;
      const before = parts.slice(0, index).filter(other => other.kind === 'photo' && other.shape === part.shape).length;
      return (
        <LetterPhoto key={index} src={mediaUrl(part.photo)} shape={part.shape} heading={part.heading} line={part.line}
          flip={part.shape === 'band' ? before % 2 === 1 : before % 2 === 0} />
      );
    })}
  </>
);

/** The end: what to do next, one button and one quieter way. An address with a scheme opens outside the site. */
export const LetterEnd: React.FC<{
  kicker?: React.ReactNode; title?: string; italic?: string; line?: string; first: LetterAction; second: LetterAction; signed?: string; testId?: string;
}> = ({ kicker, title, italic, line, first, second, signed, testId }) => (
  <section className="ltr-words ltr-end" data-reveal="text" data-testid={testId}>
    {kicker && <BandKicker>{kicker}</BandKicker>}
    {title && <h2 className="ltr-end-title"><Titled title={title} italic={italic} /></h2>}
    {line && <p className="ltr-text">{line}</p>}
    <div className="ltr-actions">
      <LetterButton className="btn-primary" {...first} />
      <LetterButton className="btn-quiet" {...second} />
    </div>
    {signed && <p className="ltr-signed">{signed}</p>}
  </section>
);

type LetterAction = { label: string; to: string };
const LetterButton: React.FC<LetterAction & { className: string }> = ({ label, to, className }) => (
  to.startsWith('https://')
    ? <a className={className} href={to} target="_blank" rel="noopener noreferrer">{label}</a>
    : <Link className={className} to={to}>{label}</Link>
);
