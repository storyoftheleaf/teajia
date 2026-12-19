import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useInventory } from '../../context/InventoryContext';
import { InventoryItem } from '../../types';
import { buildPublicProductHref } from '../../lib/publicProductNavigation';

/**
 * ProductReferences, shared "quiet footnote" colophon primitive for
 * linking network-level content (Magazine articles, Learn modules,
 * Advise projects) to referenced teas. Renders nothing if there is
 * nothing to link.
 *
 * Editorial, not promotional:
 * - No buy buttons, no price, no CTAs
 * - Italic tea name, descriptor, small eyebrow label
 * - Single click into the /shop/product/<id> product page
 *
 * Two shapes:
 * - Hook `useProductReferences(...)`, headless, returns resolved
 *   `InventoryItem[]`. Use when the surrounding layout is custom.
 * - `<ProductReferences>`, full "colophon" layout (centered, bordered
 *   top rule, eyebrow label). Use for long-form editorial surfaces
 *   like the Reader bottom.
 */

export interface UseProductReferencesOptions {
  /** Unique stable id for the fetch, used as part of the react-query key */
  sourceId: string;
  /** React-query key namespace, e.g. `article-products`, `module-products` */
  queryKey: string;
  /** Function that returns a list of product objects with at least `{ id }` */
  fetcher: (sourceId: string) => Promise<Array<{ id: string }>>;
  /** Fallback product id(s) to use if the fetcher returns zero rows */
  fallbackIds?: string[];
}

/**
 * Headless hook, returns the resolved, deduped list of InventoryItems
 * for a given article/module/project id. Rendering is the caller's job.
 */
export function useProductReferences({
  sourceId,
  queryKey,
  fetcher,
  fallbackIds,
}: UseProductReferencesOptions): InventoryItem[] {
  const { inventory } = useInventory();

  const { data: fetched } = useQuery<Array<{ id: string }>>({
    queryKey: ['public-xref', queryKey, sourceId],
    queryFn: async () => {
      const result = await fetcher(sourceId);
      return Array.isArray(result) ? result : [];
    },
    staleTime: 1000 * 60 * 5,
    enabled: !!sourceId,
  });

  return useMemo(() => {
    const ids: string[] = [];
    const fetchedIds = (fetched || [])
      .map(p => p.id)
      .filter((id): id is string => typeof id === 'string' && id.length > 0);

    if (fetchedIds.length > 0) {
      ids.push(...fetchedIds);
    } else if (fallbackIds && fallbackIds.length > 0) {
      ids.push(...fallbackIds);
    }

    const seen = new Set<string>();
    const resolved: InventoryItem[] = [];
    for (const id of ids) {
      if (seen.has(id)) continue;
      seen.add(id);
      const item = inventory.find(p => p.id === id);
      if (item) resolved.push(item);
    }
    return resolved;
  }, [fetched, fallbackIds, inventory]);
}

export interface ProductReferencesProps extends UseProductReferencesOptions {
  /** Label shown above the list, e.g. "Teas in this piece" */
  label: string;
  /** Optional extra classes for the outer container */
  className?: string;
}

export const ProductReferences: React.FC<ProductReferencesProps> = ({
  label,
  className = '',
  ...options
}) => {
  const products = useProductReferences(options);
  return <ProductReferenceList label={label} className={className} references={products.map(product => ({
    id: product.id,
    name: product.name,
    detail: [product.type, product.origin, product.year].filter(part => !!part && String(part).trim().length > 0).join(' \u00b7 '),
    href: buildPublicProductHref({ id: product.id, slug: product.slug }),
  }))} />;
};

export function ProductReferenceList({ label, references, className = '', clientNavigation = false }: {
  label: string;
  references: ReadonlyArray<{ id: string; name: string; detail: string; href: string }>;
  className?: string;
  clientNavigation?: boolean;
}) {
  if (references.length === 0) return null;

  return (
    <section aria-label={label} className={`border-t border-tea-border pt-5 mt-8 max-w-xl mx-auto px-6 ${className}`}>
      <p className="text-ui-10 uppercase tracking-[0.18em] text-tea-text-dim mb-3">
        {label}
      </p>
      <ul className="space-y-1.5">
        {references.map(({ id, name, detail, href }) => {
          const props = {
            'data-glide': true,
            onClick: (event: React.MouseEvent) => event.stopPropagation(),
            className: 'tap-target group inline-flex max-w-full flex-wrap items-baseline gap-x-2 font-serif text-ui-13 leading-snug text-tea-text hover:text-tea-gold transition-colors',
            children: <>
              <span className="min-w-0 max-w-full break-words italic" data-glide="title">{name}</span>
              {detail && (
                <>
                  <span className="text-tea-text-dim">&middot;</span>
                  <span className="min-w-0 max-w-full break-words not-italic text-tea-text-sec">{detail}</span>
                </>
              )}
            </>,
          };
          return <li key={id}>{clientNavigation ? <Link to={href} {...props} /> : <a href={href} {...props} />}</li>;
        })}
      </ul>
    </section>
  );
}

export default ProductReferences;
