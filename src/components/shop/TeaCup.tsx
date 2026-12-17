import type { ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { resolveTermLabel } from '../../data/tastingTaxonomy';
import type { InventoryItem } from '../../types';
import { Button } from '../shared/Button';
import { TeaCup as TeaCupIcon } from '../TeaCupIcon';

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
 * The tasting place of a tea: what is in the cup, then Taste, Keep and Share
 * as one row of equal buttons (Adrian, 2026-12-15: the two were not lined up;
 * 2026-12-17: "Taste", not "Add your tasting"). On the laptop page the words
 * go to the facts row and the buttons to the framed band under the photo, so
 * `part` draws one half only.
 */
export function TeaCup({ item, onTaste, written, favourite, share, part }: {
  item: InventoryItem;
  onTaste?: () => void;
  /** This reader already wrote a tasting for this tea: the button reopens it. */
  written?: boolean;
  /** Add to Favourites (FavouriteButton), set beside Add your tasting. */
  favourite?: ReactNode;
  /** Share, last of the three. */
  share?: ReactNode;
  /** Draw only the words or only the buttons; both when unset. */
  part?: 'words' | 'actions';
}) {
  const { data } = useQuery({
    queryKey: ['people-found', item.id],
    queryFn: () => api.peopleFound(item.id),
    staleTime: 5 * 60_000,
  });
  const words = cupWords(item, data?.found ?? []);
  const showWords = part !== 'actions' && words.length > 0;
  const showActions = part !== 'words' && Boolean(onTaste || favourite || share);
  if (!showWords && !showActions) return null;
  return (
    <div className="tea-cup" data-testid="tea-cup" data-part={part}>
      {showWords && <>
        <p className="tea-facts__label tea-cup__label">In the cup</p>
        <p className="tea-cup__words">{words.map((word, index) => <span key={word}>{index > 0 && <span aria-hidden="true" className="tea-cup__dot"> · </span>}{word}</span>)}</p>
      </>}
      {showActions && (
        <div className="tea-product-ribbon tea-cup__actions" role="group" aria-label="With this tea">
          {onTaste && <Button variant="quiet" onClick={onTaste}><TeaCupIcon aria-hidden="true" className="tea-cup__icon" size={18} strokeWidth={1.1} />{written ? 'Your taste' : 'Taste'}</Button>}
          {favourite}
          {share}
        </div>
      )}
    </div>
  );
}
