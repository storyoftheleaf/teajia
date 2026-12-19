import React from 'react';
import { Search } from 'lucide-react';
import { useFindStep } from '../../hooks/useFindStep';

/**
 * Find a tea from Home (UX upgrade 2, Adrian chose it 2026-11-29): the last
 * row of the four doors, in their columns and hairline, a glass where their
 * numeral stands. It opens the site's one search, the GlobalSearch App owns:
 * open is a step in the address (?find=1), so Back closes it.
 */
export const HomeFind: React.FC<{ className?: string }> = ({ className = '' }) => {
  const { openFind } = useFindStep();
  return (
    <div className={className} data-testid="home-find">
      <button
        type="button"
        onClick={() => openFind()}
        className="group grid w-full grid-cols-[1.75rem_minmax(0,1fr)] items-center gap-x-3 border-b border-tea-border py-5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tea-gold/40 focus-visible:ring-offset-2 focus-visible:ring-offset-tea-bg lg:grid-cols-[2.25rem_minmax(0,1fr)] lg:py-7"
      >
        <Search aria-hidden="true" strokeWidth={1.5} className="h-4 w-4 text-tea-gold" />
        <span className="type-subtitle text-tea-text-sec transition-colors duration-300 group-hover:text-tea-gold">Find a tea, a story or a place</span>
      </button>
    </div>
  );
};
