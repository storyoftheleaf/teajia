import type { ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { resolveTermLabel } from '../../data/tastingTaxonomy';
import type { InventoryItem } from '../../types';
import { Button } from '../shared/Button';

/** The wheel's parts that describe the cup, in page order (worker/src/tastingFound.ts keeps the same list). */
const PARTS = ['flavor', 'aroma', 'body', 'finish', 'feeling'] as const;

/**
 * The words of the cup, fused (Adrian, 2026-12-15): the shop's own tasting
 * first, standing until it is changed, then the words other tasters keep
 * finding that it does not already hold. Unsigned: the shop's notes are the
 * tea's own, and people's words carry no names or counts.
 */
export function cupWords(item: Pick<InventoryItem, 'tasting' | 'tastingSource'>, found: { part: string; term: string }[]): string[] {
  const own = item.tastingSource === 'owner' ? item.tasting : undefined;
  const words: string[] = [];
  const seen = new Set<string>();
  const add = (term: string) => {
    const label = resolveTermLabel(term).trim();
    const key = label.toLowerCase();
    if (!label || seen.has(key)) return;
    seen.add(key);
    words.push(label);
  };
  for (const part of PARTS) for (const term of own?.[part] ?? []) add(term);
  for (const { term } of found) add(term);
  return words;
}

/**
 * The tasting place that closes a tea's facts box: what is in the cup, then
 * Add your tasting and Add to Favourites as one pair of equal buttons
 * (Adrian, 2026-12-15: the two were not lined up).
 */
export function TeaCup({ item, onTaste, written, favourite }: {
  item: InventoryItem;
  onTaste?: () => void;
  /** This reader already wrote a tasting for this tea: the button reopens it. */
  written?: boolean;
  /** Add to Favourites (FavouriteButton), set beside Add your tasting. */
  favourite?: ReactNode;
}) {
  const { data } = useQuery({
    queryKey: ['people-found', item.id],
    queryFn: () => api.peopleFound(item.id),
    staleTime: 5 * 60_000,
  });
  const words = cupWords(item, data?.found ?? []);
  if (!words.length && !onTaste && !favourite) return null;
  return (
    <div className="tea-cup" data-testid="tea-cup">
      {words.length > 0 && <>
        <p className="tea-facts__label tea-cup__label">In the cup</p>
        <p className="tea-cup__words">{words.map((word, index) => <span key={word}>{index > 0 && <span aria-hidden="true" className="tea-cup__dot"> · </span>}{word}</span>)}</p>
      </>}
      {(onTaste || favourite) && (
        <div className="tea-product-ribbon tea-cup__actions" role="group" aria-label="Your tea actions">
          {onTaste && <Button variant="quiet" onClick={onTaste}>{written ? 'Your tasting' : 'Add your tasting'}</Button>}
          {favourite}
        </div>
      )}
    </div>
  );
}
