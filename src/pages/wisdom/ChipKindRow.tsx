/**
 * The five chip kinds as quiet links, each to every section of its kind
 * (/wisdom/kind/:kind). Kept apart from that page so the Wisdom front page
 * can show the row without loading every section; there it is plain `words`,
 * beside the section words.
 */
import React from 'react';
import { Link } from 'react-router-dom';
import { SECTION_WORD } from './frame';
import { CHIP_KINDS, type ChipKind } from '../../wisdom/reference/depths';

const KINDS = Object.keys(CHIP_KINDS) as ChipKind[];

export const ChipKindRow: React.FC<{ active?: ChipKind; words?: boolean }> = ({ active, words }) => (
  <nav aria-label="Read by kind" className={`flex flex-wrap gap-x-6 ${words ? '' : 'gap-y-1'}`}>
    {KINDS.map(kind => (
      <Link
        key={kind}
        to={`/wisdom/kind/${kind}`}
        aria-current={kind === active ? 'page' : undefined}
        className={words ? SECTION_WORD(false) : `tea-opener__chip !px-0 ${kind === active ? 'text-tea-text' : ''}`}
      >
        {!words && <span className="tea-opener__mark" aria-hidden>{CHIP_KINDS[kind].mark}</span>}
        {CHIP_KINDS[kind].name}
      </Link>
    ))}
  </nav>
);
