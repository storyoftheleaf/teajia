import { ArrowRight } from '@phosphor-icons/react/dist/csr/ArrowRight';
import { TYPOGRAPHY_CLASSES } from '../../designTokens';
import { visiblePublicFavorites } from './profileDomain';
import type { ProfileFavorite } from './types';
import { SoldOutLine } from '../people/PersonTastings';

interface PublicFavoritesCollectionProps {
  contributorName: string;
  favorites: ProfileFavorite[];
  compact?: boolean;
}

export function PublicFavoritesCollection({ favorites, compact = false }: PublicFavoritesCollectionProps) {
  const visible = visiblePublicFavorites(favorites);

  // No selection published: the block is not drawn.
  if (visible.length === 0) return null;

  const Heading = compact ? 'h3' : 'h2';
  const shown = compact ? visible.slice(0, 4) : visible;
  return (
    <ol className="divide-y divide-tea-border border-y border-tea-border">
      {shown.map((favorite, index) => {
        const tea = favorite.tea;
        return (
          <li key={favorite.tea_profile_id} className="grid gap-5 py-7 sm:grid-cols-[96px_minmax(0,1fr)] sm:items-start md:gap-8 md:py-9">
            <div className={`${index % 2 === 1 ? 'sm:translate-y-3' : ''} aspect-[4/5] overflow-hidden rounded-md border border-tea-border bg-tea-surface`}>
              {tea.image_url ? (
                <img src={tea.image_url} alt="" className="h-full w-full object-cover" loading="lazy" />
              ) : (
                <div className="flex h-full items-end p-3">
                  <span className={`${TYPOGRAPHY_CLASSES.label} text-tea-text-dim`}>{tea.type || 'Tea'}</span>
                </div>
              )}
            </div>
            <div className="min-w-0 sm:pt-1">
              <p className={`${TYPOGRAPHY_CLASSES.label} text-tea-text-dim`}>
                {tea.type || 'Tea'}{tea.year ? ` · ${tea.year}` : ''}{tea.origin ? ` · ${tea.origin}` : ''}
              </p>
              {tea.public_path ? (
                <a href={tea.public_path} className="tap-target group mt-2 inline-flex max-w-full items-center gap-3 text-tea-text transition-colors hover:text-tea-gold">
                  <span className={`${TYPOGRAPHY_CLASSES.h2} truncate`}>{tea.name}</span>
                  <ArrowRight size={19} className="shrink-0 transition-transform group-hover:translate-x-1" aria-hidden="true" />
                </a>
              ) : (
                <Heading className={`${TYPOGRAPHY_CLASSES.h2} mt-2 truncate text-tea-text`}>{tea.name}</Heading>
              )}
              {tea.chinese_name && <p className="mt-1 font-display text-ui-17 text-tea-text-sec">{tea.chinese_name}</p>}
              {tea.sold_out && <div className="mt-3"><SoldOutLine productId={tea.product_id} name={tea.name} /></div>}
              {favorite.note && (
                <blockquote className={`${TYPOGRAPHY_CLASSES.bodyLight} mt-4 max-w-[54ch] border-l border-tea-gold pl-4 text-tea-text-sec`}>
                  {favorite.note}
                </blockquote>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
