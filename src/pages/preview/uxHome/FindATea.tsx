// Upgrade 2: find any tea, story or place by typing, straight from home.
// The site's own search (GlobalSearch, the one behind the desktop rail's
// search and Cmd+K), opened from a field under the doors. Open is a step in
// the address (?find=1), so Back closes it.
import React from 'react';
import { Search } from 'lucide-react';
import { GlobalSearch } from '../../../components/shared/GlobalSearch';
import { useStepParam } from '../../../hooks/useStepParam';

export const FindATea: React.FC<{ className?: string }> = ({ className = '' }) => {
  const [find, setFind] = useStepParam('find');
  return (
    <div className={className} data-testid="home-find">
      <button
        type="button"
        onClick={() => setFind('1')}
        className="tap-target flex w-full items-center gap-3 border-b border-tea-border py-3 text-left text-tea-text-sec hover:text-tea-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tea-gold/40"
      >
        <Search aria-hidden="true" className="h-5 w-5 shrink-0 text-tea-gold" />
        <span className="font-body text-ui-16 italic">Find a tea, a story or a place</span>
      </button>
      <GlobalSearch isOpen={find === '1'} onClose={() => window.history.back()} />
    </div>
  );
};
