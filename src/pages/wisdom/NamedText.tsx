/**
 * A Wisdom sentence whose names open their own pages: the mountain in a tree's story, the
 * tea in a town's (Adrian, 2026-12-30: "interconnect them"). Which names, and where they
 * go, is worked out from the pages themselves in wisdom/reference/mentions.ts. A page the
 * owner has hidden stays a plain word.
 */
import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { mentions, type Piece } from '../../wisdom/reference/mentions';
import { useWisdomData } from '../../wisdom/reference/wisdomData';
import { QUIET_LINK } from './frame';
import { hiddenFrom, usePublicWisdomVisibility } from './publicIndexVisibility';

export const NamedText: React.FC<{ pieces: readonly Piece[] }> = ({ pieces }) => {
  // A page that cannot be checked guards itself.
  const { states } = usePublicWisdomVisibility();
  const isHidden = useMemo(() => hiddenFrom(states), [states]);
  return (
    <>
      {pieces.map(({ text, to }, index) => (to && !isHidden({ href: to.href, at: to.id })
        ? <Link key={index} to={to.href} className={QUIET_LINK}>{text}</Link>
        : <React.Fragment key={index}>{text}</React.Fragment>))}
    </>
  );
};

/** A text in its paragraphs, each in pieces. */
export function paragraphsOf(pieces: readonly Piece[]): Piece[][] {
  const paragraphs: Piece[][] = [[]];
  for (const piece of pieces) {
    piece.text.split('\n\n').forEach((text, index) => {
      if (index) paragraphs.push([]);
      if (text) paragraphs[paragraphs.length - 1].push({ ...piece, text });
    });
  }
  return paragraphs;
}

/**
 * Words kept outside the reference pages (the Yixing clays, the old teapots), named the same way:
 * plain until the tea pages' data is here. `own` are the pages the words stand on.
 */
export const NamedParagraphs: React.FC<{ texts: readonly string[]; own?: readonly string[]; className: string }> = ({ texts, own = [], className }) => {
  const ready = useWisdomData();
  const cut = ready ? mentions().cutAll(texts, own) : texts.map(text => [{ text }]);
  return <>{texts.map((text, index) => <p key={text} className={className}><NamedText pieces={cut[index]} /></p>)}</>;
};
