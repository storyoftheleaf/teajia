/**
 * A Wisdom text set in its own paragraphs. Only a much bigger story opens on its
 * beginning, with Read more for the rest; a short one is always whole (Adrian,
 * 2026-12-29). With `pieces` the names in it open their own pages (NamedText). Used under a bush's name (StrainNames) and in a page's sections
 * (ReferenceFactSections).
 */
import React, { useState } from 'react';
import type { Piece } from '../../wisdom/reference/mentions';
import { NamedText, paragraphsOf } from './NamedText';
import { CELL_CLASS, FACT_CLASS, QUIET_LINK } from './wisdomShared';

export const LONG_STORY_WORDS = 200;

export function useFoldedStory(text: string, name: string, pieces: readonly Piece[] = [{ text }]) {
  const [open, setOpen] = useState(false);
  const paragraphs = paragraphsOf(pieces);
  const isLong = paragraphs.length > 1 && text.split(/\s+/).length > LONG_STORY_WORDS;
  const whole = !isLong || open;
  return {
    whole,
    story: (whole ? paragraphs : paragraphs.slice(0, 1)).map((paragraph, index) => (
      <p key={index} className={`${FACT_CLASS} text-tea-text m-0 min-w-0 break-words [&+p]:mt-3`}><NamedText pieces={paragraph} /></p>
    )),
    readMore: isLong && (
      <button type="button" aria-expanded={open} aria-label={`${open ? 'Read less' : 'Read more'} about ${name}`}
        className={`${CELL_CLASS} ${QUIET_LINK} min-h-tap`} onClick={() => setOpen(value => !value)}>
        {open ? 'Read less' : 'Read more'}
      </button>
    ),
  };
}
