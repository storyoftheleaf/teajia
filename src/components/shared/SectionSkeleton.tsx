import React from 'react';
import { motion } from 'framer-motion';
import { TYPOGRAPHY_CLASSES } from '../../designTokens';
import { pageTitleFor, sectionWord } from '../../lib/pageTitles';

interface SectionSkeletonProps {
  variant?: 'grid' | 'list' | 'hero' | 'shop' | 'magazine' | 'page' | 'tea' | 'article';
}

/** One outline shape. `.shimmer-warm` carries the soft gold sweep that says words are on their way. */
const ShimmerBar: React.FC<{ className?: string; style?: React.CSSProperties }> = ({ className = '', style }) => (
  <div className={`shimmer-warm ${className}`} style={style} />
);

/** A paragraph in outline: full lines and a short last one. */
const OutlineParagraph: React.FC<{ lines?: number }> = ({ lines = 4 }) => (
  <div className="flex flex-col gap-3">
    {Array.from({ length: lines }).map((_, i) => (
      <ShimmerBar key={i} className="h-3" style={{ width: i === lines - 1 ? '58%' : `${100 - (i % 3) * 3}%` }} />
    ))}
  </div>
);

/**
 * A page waiting for its code or its words, drawn as the outline of what is
 * coming instead of the breathing emblem (Adrian, 2026-12-15: "I like the
 * flashing of the words so you could tell the words are loading").
 *
 * Its name comes first: the page's title and its section word paint at once,
 * from what the device last saw, the site's own words or the tapped link
 * (src/lib/pageTitles.ts; Adrian, 2026-12-15, "it should start by loading
 * the actual title name"). The rest holds back for a moment (`.outline-in`)
 * so a fast open shows only the title, then shows where the words will land.
 * It keeps the page's height, and `h-full` keeps the InventoryView height
 * chain whole where it is a fallback.
 */
const PageShape: React.FC<{ variant: 'page' | 'tea' | 'article'; title?: string | null }> = ({ variant, title: given }) => {
  const path = typeof window === 'undefined' ? '/' : window.location.pathname;
  const title = given ?? pageTitleFor(path);
  const section = sectionWord(path);
  const eyebrow = section && section !== title ? section : null;
  return (
    <div data-page-outline="" className="h-full w-full min-h-[45vh] px-4 pt-8 md:px-6 lg:px-10 max-w-3xl" role="status" aria-busy="true" aria-label={title ? `Opening ${title}` : 'Loading'}>
      {variant === 'article' && <ShimmerBar className="outline-in w-full aspect-[4/3] md:aspect-[16/9] mb-8" />}
      {variant === 'tea' && <ShimmerBar className="outline-in w-40 h-40 rounded-full mx-auto mb-8" />}
      {eyebrow
        ? <p className={`${TYPOGRAPHY_CLASSES.label} text-tea-text-sec mb-3`}>{eyebrow}</p>
        : <ShimmerBar className="outline-in h-2 w-24 mb-4" />}
      {title
        ? <h1 className={`${TYPOGRAPHY_CLASSES.h1} mb-5`}>{title}</h1>
        : <ShimmerBar className="outline-in h-8 w-3/5 mb-5" />}
      <div className="outline-in">
        {variant === 'tea'
          ? <><ShimmerBar className="h-3 w-2/5 mb-6" /><ShimmerBar className="h-11 w-40 mb-10" /></>
          : <ShimmerBar className="h-4 w-4/5 mb-10" />}
        <OutlineParagraph />
        <div className="h-8" />
        <OutlineParagraph lines={3} />
      </div>
    </div>
  );
};

/**
 * A page of words on its way: section fronts and other pages. Pass `title`
 * when the page already knows its own name (a room waiting on its data);
 * otherwise the outline finds it (src/lib/pageTitles.ts).
 */
export const PageOutline: React.FC<{ title?: string | null }> = ({ title }) => <PageShape variant="page" title={title} />;
/** A tea's own page on its way: the cup, its name, the order line. */
export const TeaOutline: React.FC<{ title?: string | null }> = ({ title }) => <PageShape variant="tea" title={title} />;
/** A story on its way: the opening photograph, then its words. */
export const ArticleOutline: React.FC<{ title?: string | null }> = ({ title }) => <PageShape variant="article" title={title} />;

const SkeletonCard: React.FC = () => (
  <div className="flex flex-col gap-2 animate-[fadeIn_0.2s_ease-out]">
    <ShimmerBar className="aspect-[3/4] w-full" />
    <ShimmerBar className="h-4 w-3/4" />
    <ShimmerBar className="h-3 w-1/2" />
  </div>
);

/** Shop product card skeleton, matches the list accordion layout */
const ShopCardSkeleton: React.FC = () => (
  <div className="flex items-center py-3 px-2 gap-3 border-b border-tea-border animate-pulse">
    <div className="flex-1 min-w-0 flex flex-col gap-1.5">
      <ShimmerBar className="h-5 w-2/5" />
      <div className="flex items-center gap-2">
        <ShimmerBar className="h-3 w-10" />
        <ShimmerBar className="h-3 w-20" />
      </div>
    </div>
    <div className="flex items-center gap-3 shrink-0">
      <ShimmerBar className="h-4 w-14" />
      <ShimmerBar className="h-5 w-5 rounded-full" />
    </div>
  </div>
);

/** Magazine article card skeleton, matches the 2-column grid card layout */
const MagazineCardSkeleton: React.FC = () => (
  <div className="flex flex-col gap-2 animate-pulse">
    <ShimmerBar className="aspect-[3/4] w-full rounded-md" />
    <ShimmerBar className="h-4 w-4/5" />
    <ShimmerBar className="h-3 w-3/5" />
    <ShimmerBar className="h-3 w-1/3" />
  </div>
);

export const SectionSkeleton: React.FC<SectionSkeletonProps> = ({ variant = 'grid' }) => {
  if (variant === 'page' || variant === 'tea' || variant === 'article') return <PageShape variant={variant} />;
  if (variant === 'hero') {
    return (
      <motion.div
        className="px-4 pt-4"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0, filter: 'blur(4px)', scale: 0.98 }}
        transition={{ duration: 0.25 }}
      >
        <ShimmerBar className="w-full aspect-[4/3] md:aspect-video mb-8 rounded-xl" />
        <ShimmerBar className="h-8 w-64 mb-4" />
        <ShimmerBar className="h-4 w-48 mb-8" />
        <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <SkeletonCard key={i} />
          ))}
        </div>
      </motion.div>
    );
  }

  if (variant === 'list') {
    return (
      <motion.div
        className="px-4 pt-4"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0, filter: 'blur(4px)' }}
        transition={{ duration: 0.25 }}
      >
        <ShimmerBar className="h-10 w-full mb-4" />
        {Array.from({ length: 8 }).map((_, i) => (
          <div key={i} className="flex items-center gap-4 py-3 border-b border-tea-border">
            <ShimmerBar className="w-12 h-12 rounded-md flex-shrink-0" />
            <div className="flex-1 flex flex-col gap-1.5">
              <ShimmerBar className="h-4 w-3/5" />
              <ShimmerBar className="h-3 w-2/5" />
            </div>
            <ShimmerBar className="h-4 w-16 flex-shrink-0" />
          </div>
        ))}
      </motion.div>
    );
  }

  if (variant === 'shop') {
    return (
      <motion.div
        className="px-4 pt-4"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0, filter: 'blur(4px)' }}
        transition={{ duration: 0.25 }}
      >
        <div className="flex items-center justify-between mb-4">
          <ShimmerBar className="h-3 w-20" />
        </div>
        <ShimmerBar className="h-3 w-16 mb-2" />
        {Array.from({ length: 6 }).map((_, i) => (
          <ShopCardSkeleton key={i} />
        ))}
      </motion.div>
    );
  }

  if (variant === 'magazine') {
    return (
      <motion.div
        className="px-4 pt-4"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0, filter: 'blur(4px)' }}
        transition={{ duration: 0.25 }}
      >
        <div className="flex gap-4 mb-8">
          <ShimmerBar className="h-4 w-16" />
          <ShimmerBar className="h-4 w-16" />
        </div>
        <div className="grid grid-cols-2 2xl:grid-cols-3 gap-4 md:gap-6">
          {Array.from({ length: 6 }).map((_, i) => (
            <MagazineCardSkeleton key={i} />
          ))}
        </div>
      </motion.div>
    );
  }

  // Default grid
  return (
    <motion.div
      className="px-4 pt-4"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, filter: 'blur(4px)' }}
      transition={{ duration: 0.25 }}
    >
      <ShimmerBar className="h-10 w-full mb-6" />
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4 md:gap-6">
        {Array.from({ length: 8 }).map((_, i) => (
          <SkeletonCard key={i} />
        ))}
      </div>
    </motion.div>
  );
};
