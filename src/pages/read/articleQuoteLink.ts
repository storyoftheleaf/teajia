import { useMemo } from 'react';
import { useLocation } from 'react-router-dom';
import { articleReturnLink, focusArticleTarget } from './articleReturnLink';

const reachedQuotes = new Set<string>();
const MAX_REACHED_QUOTES = 128;

/** A new link opens the quotation once. Back restores that entry's later reading position. */
export function useArticleQuoteLink() {
  const { hash, key } = useLocation();
  const hasReturnLink = Boolean(articleReturnLink(key));
  return useMemo(() => {
    let id: string;
    try { id = decodeURIComponent(hash.slice(1)); } catch { id = ''; }
    const entry = key + '#' + id;
    return {
      id,
      // Returning through a tea or byline carries a later place in this entry.
      pending: id.startsWith('quote-') && !reachedQuotes.has(entry) && !hasReturnLink,
      markReached() {
        reachedQuotes.add(entry);
        if (reachedQuotes.size > MAX_REACHED_QUOTES) {
          const oldest = reachedQuotes.values().next().value;
          if (oldest !== undefined) reachedQuotes.delete(oldest);
        }
      },
    };
  }, [hash, key, hasReturnLink]);
}


export function focusArticleQuote(target: HTMLElement, reached: () => void, center = false) {
  return focusArticleTarget(target, reached, center
    ? () => target.scrollIntoView({ block: 'center', behavior: 'instant' })
    : undefined);
}
