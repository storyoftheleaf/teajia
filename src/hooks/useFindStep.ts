import { useStepParam } from './useStepParam';

/**
 * Home's find row opens the site's one search (the GlobalSearch App owns) by
 * putting ?find=1 in the address, so Back closes it. `closeFind` is a no-op
 * unless the search was opened that way.
 */
export function useFindStep() {
  const [find, setFind] = useStepParam('find');
  const closeFind = () => {
    if (find !== '1') return;
    // Opened here, Back closes it; opened from a shared link, close in place.
    const idx = (window.history.state as { idx?: number } | null)?.idx ?? 0;
    if (idx > 0) window.history.back(); else setFind(null, { refine: true });
  };
  return { findOpen: find === '1', openFind: () => setFind('1'), closeFind };
}
