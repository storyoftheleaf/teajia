/**
 * A Wisdom sentence whose names open their own pages: the mountain in a tree's story, the
 * tea in a town's (Adrian, 2026-12-30: "interconnect them"). Which names, and where they
 * go, is worked out from the pages themselves in wisdom/reference/mentions.ts. A page the
 * owner has hidden stays a plain word.
 */
import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../lib/api';
import type { Piece } from '../../wisdom/reference/mentions';
import { QUIET_LINK } from './frame';
import { hiddenFrom } from './publicIndexVisibility';

type IsHidden = ReturnType<typeof hiddenFrom>;
const NONE_HIDDEN: IsHidden = () => false;
let asked: Promise<IsHidden> | null = null;

/** The pages the owner has hidden, asked once for every sentence on the site. A page that cannot be checked guards itself. */
function useHidden(): IsHidden {
  const [isHidden, setHidden] = useState<IsHidden>(() => NONE_HIDDEN);
  useEffect(() => {
    let live = true;
    asked ??= api.publicWisdom.states().then(data => hiddenFrom(data.states), () => { asked = null; return NONE_HIDDEN; });
    void asked.then(found => { if (live) setHidden(() => found); });
    return () => { live = false; };
  }, []);
  return isHidden;
}

export const NamedText: React.FC<{ pieces: readonly Piece[] }> = ({ pieces }) => {
  const isHidden = useHidden();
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
