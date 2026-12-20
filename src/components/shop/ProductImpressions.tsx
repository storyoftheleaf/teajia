import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { api } from '../../lib/api';
import { TYPOGRAPHY_CLASSES } from '../../designTokens';
import { Icons } from '../Icons';

export interface ProductImpression {
  id: string;
  productId: string;
  text: string;
  attributionName: string;
  attributionDetail: string | null;
  /** The taster's own page, sent only while it is published and the quote is signed with its name. */
  attributionSlug?: string;
  publishedAt: string;
}

export function useProductImpressions(productId: string | undefined) {
  return useQuery<ProductImpression[]>({
    queryKey: ['product-impressions', productId],
    queryFn: () => api.productImpressions.list(productId!),
    enabled: Boolean(productId),
    staleTime: 0,
    refetchOnWindowFocus: true,
  });
}

/**
 * Guest words the shop published for a tea. `foldAfter` shows that many and
 * folds the rest behind "More notes"; `bare` drops the heading and frame for a
 * place that already sits inside its own (the notes above a tea's facts).
 */
export const ProductImpressions: React.FC<{ impressions: ProductImpression[]; foldAfter?: number; bare?: boolean; framedByline?: boolean }> = ({ impressions, foldAfter, bare = false, framedByline = false }) => {
  const [more, setMore] = useState(false);
  if (!impressions.length) return null;
  const shown = foldAfter && !more ? impressions.slice(0, foldAfter) : impressions;
  const list = (
    <div className="grid gap-[var(--space-3)]">
      {shown.map(impression => (
        <figure key={impression.id} className="min-w-0">
          <blockquote className={`${TYPOGRAPHY_CLASSES.subtitle} whitespace-pre-line break-words italic text-tea-text`}>
            &ldquo;{impression.text}&rdquo;
          </blockquote>
          <figcaption data-framed-byline={framedByline && impression.attributionSlug ? '' : undefined} className={`${TYPOGRAPHY_CLASSES.accountMeta} mt-[var(--space-1)] flex min-w-0 items-center gap-[var(--space-1)] text-tea-text-sec`}>
            <Icons.User aria-hidden="true" className="h-[var(--space-3)] w-[var(--space-3)] shrink-0" />
            {impression.attributionSlug ? (
              <Link to={`/people/${encodeURIComponent(impression.attributionSlug)}`} title={impression.attributionName}
                className="tap-target min-w-0 underline decoration-tea-border underline-offset-4 transition-colors hover:text-tea-text">
                <span className="truncate">{impression.attributionName}</span>
              </Link>
            ) : (
              <span className="truncate" title={impression.attributionName}>{impression.attributionName}</span>
            )}
            {impression.attributionDetail && <span>{impression.attributionDetail}</span>}
          </figcaption>
        </figure>
      ))}
      {foldAfter && impressions.length > foldAfter && (
        <button type="button" className="tea-notes__more tap-target justify-self-start" aria-expanded={more}
          onClick={() => setMore(value => !value)}>{more ? 'Fewer notes' : `More notes (${impressions.length - foldAfter})`}</button>
      )}
    </div>
  );
  if (bare) return <div aria-label="From the tasting journal" role="group" className="min-w-0">{list}</div>;
  return (
    <section aria-label="From the tasting journal" className="my-[var(--space-4)] min-w-0 border-l border-tea-border pl-[var(--space-3)]">
      <h2 className={`${TYPOGRAPHY_CLASSES.label} mb-[var(--space-1)] text-tea-text-sec`}>From the tasting journal</h2>
      {list}
    </section>
  );
};
