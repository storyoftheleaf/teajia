/**
 * The five chip kinds as quiet links, each to every section of its kind
 * (/wisdom/kind/:kind). Kept apart from that page so the Wisdom front page
 * can show the row without loading every section.
 */
import React from 'react';
import { Link } from 'react-router-dom';
import { CHIP_KINDS, type ChipKind } from '../../wisdom/reference/depths';

const KINDS = Object.keys(CHIP_KINDS) as ChipKind[];

export const ChipKindRow: React.FC<{ active?: ChipKind }> = ({ active }) => (
  <nav aria-label="Read by kind" className="flex flex-wrap gap-x-6 gap-y-1">
    {KINDS.map(kind => (
      <Link
        key={kind}
        to={`/wisdom/kind/${kind}`}
        aria-current={kind === active ? 'page' : undefined}
        className={`tea-opener__chip !px-0 ${kind === active ? 'text-tea-text' : ''}`}
      >
        <span className="tea-opener__mark" aria-hidden>{CHIP_KINDS[kind].mark}</span>
        {CHIP_KINDS[kind].name}
      </Link>
    ))}
  </nav>
);
