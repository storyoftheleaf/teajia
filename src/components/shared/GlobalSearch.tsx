import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import Fuse from 'fuse.js';
import { Link, useNavigate } from 'react-router-dom';
import { BAR_WORDS, tableDoor } from '../navSections';
import { useQuery } from '@tanstack/react-query';
import { Icons } from '../Icons';
import { PORCELAIN_PIECE } from '../../pages/home/magazinePiece';
import { useStories } from '../../context/StoryContext';
import { useInventory } from '../../context/InventoryContext';
import { ContentType } from '../../types';
import { api } from '../../lib/api';
import { buildPublicProductHref } from '../../lib/publicProductNavigation';
import { useTeaSpaceRooms } from '../teaSpace/useTeaSpaceRooms';
import { isBandFilm } from '../teaSpace/TeaSpaceBands';
import { teaSpacePath } from '../../pages/teaHouses/teaSpacePath';
import { mediaUrl } from '../../lib/mediaUrl';
import { useContributors } from '../../hooks/useContributor';

/** Where a search that matched nothing leads on: the bar's own words. */
const SEARCH_DOORS: ReadonlyArray<readonly [string, string]> = [
  ['/read', BAR_WORDS.read], ['/wisdom', 'Wisdom'], [tableDoor(), BAR_WORDS.table], ['/shop', BAR_WORDS.shop],
];

// ── Result types ──────────────────────────────────────────────

interface SearchResult {
  id: string;
  type: 'product' | 'article' | 'story' | 'dbarticle' | 'event' | 'space' | 'person' | 'wisdom';
  title: string;
  subtitle: string;
  category?: string;
  teaware?: boolean;
  image?: string;
  action: () => void;
}

interface DbArticleLite {
  id: string;
  slug: string;
  title: string;
  subtitle?: string;
  excerpt?: string;
  hero_image?: string;
  published_at?: string;
  /** Where the hit opens, when it is not a /article/:slug story. */
  to?: string;
}

/** The featured article is a /read piece, not a stored story, so search lists it by hand. */
const FEATURED_ARTICLE: DbArticleLite = {
  id: PORCELAIN_PIECE.slug,
  slug: PORCELAIN_PIECE.slug,
  title: PORCELAIN_PIECE.title,
  subtitle: PORCELAIN_PIECE.dek,
  excerpt: 'Yan Jinwen, porcelain restorer, lacquer, gold mending, old tea ware',
  to: PORCELAIN_PIECE.to,
};

interface PublicEventLite {
  id: string;
  slug: string;
  title: string;
  subtitle?: string;
  description?: string;
  starts_at?: string;
  hero_image?: string;
  venue_name?: string;
}

/** A space's first still photograph, ready to show. */
const stillOf = (photos: string[]): string | undefined => {
  const still = photos.find(src => !isBandFilm(src));
  return still ? mediaUrl(still) : undefined;
};

// ── Component ─────────────────────────────────────────────────

interface GlobalSearchProps {
  isOpen: boolean;
  onClose: () => void;
}

export const GlobalSearch: React.FC<GlobalSearchProps> = ({ isOpen, onClose }) => {
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();
  const { stories } = useStories();
  const { inventory } = useInventory(isOpen);

  // Focus input when opened
  useEffect(() => {
    if (isOpen) {
      setQuery('');
      // Delay focus slightly for animation
      const t = setTimeout(() => inputRef.current?.focus(), 80);
      return () => clearTimeout(t);
    }
  }, [isOpen]);

  // App owns the search shortcut. This dialog only handles Escape.
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  // Lock body scroll when open
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden';
      return () => { document.body.style.overflow = ''; };
    }
  }, [isOpen]);

  // Published stories only (legacy localStorage source)
  const publishedStories = useMemo(
    () => stories.filter(s => s.status === 'published'),
    [stories]
  );

  // Pull live data sources from React Query, these reuse the cache populated
  // by Magazine + Events pages, so opening search doesn't trigger duplicate
  // network requests on warm caches.
  const { data: dbArticlesRaw } = useQuery({
    queryKey: ['articles', 'published', 'search'],
    queryFn: () => api.articles.listPublished(50, 0),
    staleTime: 5 * 60 * 1000,
    enabled: isOpen,
  });
  const dbArticles: DbArticleLite[] = useMemo(() => {
    const d: any = dbArticlesRaw;
    const stored: DbArticleLite[] = !d ? [] : Array.isArray(d) ? d : (d.articles || []);
    return [FEATURED_ARTICLE, ...stored];
  }, [dbArticlesRaw]);

  const { data: publicEventsRaw } = useQuery({
    queryKey: ['events', 'public', 'search'],
    queryFn: () => api.events.listPublic(),
    staleTime: 5 * 60 * 1000,
    enabled: isOpen,
  });
  const publicEvents: PublicEventLite[] = useMemo(() => {
    const d: any = publicEventsRaw;
    if (!d) return [];
    if (Array.isArray(d)) return d;
    return (d.events || []) as PublicEventLite[];
  }, [publicEventsRaw]);

  // Tea spaces and people come from the lists their own pages already hold,
  // read only once search is open so a page load does not fetch them.
  const { rooms, work } = useTeaSpaceRooms(isOpen);
  const spaces = useMemo(() => [...rooms, ...work], [rooms, work]);
  const { data: people = [] } = useContributors(isOpen);

  // The Wisdom Base answers with its own search, fetched only once search is
  // open so its records stay out of the first download.
  const { data: searchWisdom } = useQuery({
    queryKey: ['wisdom', 'search-holdings'],
    queryFn: () => import('../../pages/wisdom/wisdomShared').then(m => m.searchHoldings),
    staleTime: Infinity,
    enabled: isOpen,
  });

  // Build fuse indexes
  const productFuse = useMemo(
    () =>
      new Fuse(inventory, {
        keys: [
          { name: 'name', weight: 2 },
          { name: 'variant', weight: 1.5 },
          { name: 'type', weight: 1 },
          { name: 'description', weight: 0.5 },
          { name: 'tags', weight: 0.8 },
        ],
        threshold: 0.35,
        includeScore: true,
        ignoreLocation: true,
      }),
    [inventory]
  );

  const storyFuse = useMemo(
    () =>
      new Fuse(publishedStories, {
        keys: [
          { name: 'title', weight: 2 },
          { name: 'subtitle', weight: 1 },
          { name: 'description', weight: 0.5 },
        ],
        threshold: 0.35,
        includeScore: true,
        ignoreLocation: true,
      }),
    [publishedStories]
  );

  const dbArticleFuse = useMemo(
    () =>
      new Fuse(dbArticles, {
        keys: [
          { name: 'title', weight: 2 },
          { name: 'subtitle', weight: 1 },
          { name: 'excerpt', weight: 0.5 },
        ],
        threshold: 0.35,
        includeScore: true,
        ignoreLocation: true,
      }),
    [dbArticles]
  );

  const eventFuse = useMemo(
    () =>
      new Fuse(publicEvents, {
        keys: [
          { name: 'title', weight: 2 },
          { name: 'subtitle', weight: 1 },
          { name: 'description', weight: 0.5 },
          { name: 'venue_name', weight: 0.8 },
        ],
        threshold: 0.35,
        includeScore: true,
        ignoreLocation: true,
      }),
    [publicEvents]
  );

  const spaceFuse = useMemo(
    () =>
      new Fuse(spaces, {
        keys: [
          { name: 'name', weight: 2 },
          { name: 'line', weight: 1 },
          { name: 'area', weight: 0.8 },
        ],
        threshold: 0.35,
        includeScore: true,
        ignoreLocation: true,
      }),
    [spaces]
  );

  const personFuse = useMemo(
    () =>
      new Fuse(people, {
        keys: [
          { name: 'display_name', weight: 2 },
          { name: 'chinese_name', weight: 2 },
          { name: 'business_name', weight: 1 },
          { name: 'role', weight: 0.8 },
          { name: 'own_line', weight: 0.5 },
        ],
        threshold: 0.3,
        includeScore: true,
        ignoreLocation: true,
      }),
    [people]
  );

  const navigateAndClose = useCallback(
    (path: string) => {
      navigate(path);
      onClose();
    },
    [navigate, onClose]
  );

  // Search results
  const results: SearchResult[] = useMemo(() => {
    if (!query.trim()) return [];

    const productHits = productFuse.search(query, { limit: 5 }).map(r => {
      const item = r.item;
      return {
        id: `product-${item.id}`,
        type: 'product' as const,
        title: item.name,
        // The name is already the title: a variant that only repeats it is left out, and so is
        // an origin an import filled in as "Unknown". Teaware sits under its own heading, so its
        // line says what it is made of rather than "Teaware" again.
        subtitle: [
          item.variant !== item.name ? item.variant : '',
          item.category === 'ware' ? item.material : item.type,
          item.origin,
        ].filter(part => part && part !== 'Unknown').join(' · '),
        category: item.category === 'ware' ? 'Teaware' : item.type,
        teaware: item.category === 'ware',
        image: item.image,
        // Plain navigation to the real product page (cold load, no modal).
        action: () => navigateAndClose(buildPublicProductHref({ id: item.id, slug: item.slug })),
      };
    });

    const storyHits = storyFuse.search(query, { limit: 5 }).map(r => {
      const story = r.item;
      const storyType =
        story.type === ContentType.Article
          ? 'article'
          : 'story';
      return {
        id: `story-${story.id}`,
        type: storyType as 'article' | 'story',
        title: story.title,
        subtitle: story.subtitle || story.description?.slice(0, 80) || '',
        category: story.type === ContentType.Article ? 'Article' : story.type === ContentType.PhotoEssay ? 'Photo Essay' : story.type,
        image: story.thumbnailUrl,
        // Navigate to /magazine to set section context, then dispatch the
        // existing openArticle CustomEvent that App.tsx listens for, same
        // contract used by AlcoveCard's "From the journal" links.
        action: () => {
          navigate('/read');
          window.dispatchEvent(new CustomEvent('openArticle', { detail: { story } }));
          onClose();
        },
      };
    });

    const dbArticleHits = dbArticleFuse.search(query, { limit: 5 }).map(r => {
      const a = r.item;
      return {
        id: `dbarticle-${a.id}`,
        type: 'dbarticle' as const,
        title: a.title,
        subtitle: a.subtitle || a.excerpt?.slice(0, 80) || '',
        category: 'Article',
        image: a.hero_image,
        action: () => navigateAndClose(a.to ?? `/article/${encodeURIComponent(a.slug)}`),
      };
    });

    const eventHits = eventFuse.search(query, { limit: 5 }).map(r => {
      const ev = r.item;
      return {
        id: `event-${ev.slug}`,
        type: 'event' as const,
        title: ev.title,
        subtitle: [ev.subtitle, ev.venue_name].filter(Boolean).join(' . ') || ev.description?.slice(0, 80) || '',
        category: 'Session',
        image: ev.hero_image,
        action: () => navigateAndClose(`/event/${encodeURIComponent(ev.slug)}`),
      };
    });

    const spaceHits = spaceFuse.search(query, { limit: 4 }).map(r => {
      const space = r.item;
      return {
        id: `space-${space.id}`,
        type: 'space' as const,
        title: space.name,
        subtitle: space.line || '',
        category: 'Tea space',
        image: stillOf(space.photos),
        action: () => navigateAndClose(teaSpacePath(space.id)),
      };
    });

    const personHits = personFuse.search(query, { limit: 4 }).map(r => {
      const person = r.item;
      return {
        id: `person-${person.id}`,
        type: 'person' as const,
        title: person.display_name,
        subtitle: [person.chinese_name, person.role || person.business_name].filter(Boolean).join(' · '),
        category: 'People',
        image: person.avatar_url || person.card_image_url || undefined,
        action: () => navigateAndClose(`/people/${encodeURIComponent(person.id)}`),
      };
    });

    const wisdomHits = (searchWisdom?.(query, 5) ?? []).map(hit => ({
      id: `wisdom-${hit.to}`,
      type: 'wisdom' as const,
      title: hit.name,
      subtitle: [hit.chineseName, hit.holding, hit.where].filter(Boolean).join(' · '),
      category: 'Wisdom',
      action: () => navigateAndClose(hit.to),
    }));

    return [...productHits, ...dbArticleHits, ...storyHits, ...eventHits, ...spaceHits, ...personHits, ...wisdomHits];
  }, [query, productFuse, storyFuse, dbArticleFuse, eventFuse, spaceFuse, personFuse, searchWisdom, navigateAndClose, navigate, onClose]);

  // Group results by type. Legacy localStorage Stories are surfaced under their
  // own heading so it is clear they aren't synced with the server.
  const groupedResults = useMemo(() => {
    const groups: { label: string; items: SearchResult[] }[] = [];
    const products = results.filter(r => r.type === 'product');
    const dbArticles = results.filter(r => r.type === 'dbarticle');
    const stories = results.filter(r => r.type === 'story' || r.type === 'article');
    const events = results.filter(r => r.type === 'event');

    const teaware = products.filter(r => r.teaware);
    const teas = products.filter(r => !r.teaware);
    if (teas.length > 0) groups.push({ label: 'Teas', items: teas });
    if (teaware.length > 0) groups.push({ label: 'Teaware', items: teaware });
    if (dbArticles.length > 0) groups.push({ label: 'Articles', items: dbArticles });
    if (events.length > 0) groups.push({ label: 'Tables', items: events });
    const of = (type: SearchResult['type']) => results.filter(r => r.type === type);
    if (of('space').length > 0) groups.push({ label: 'Tea spaces', items: of('space') });
    if (of('person').length > 0) groups.push({ label: 'People', items: of('person') });
    if (of('wisdom').length > 0) groups.push({ label: 'Wisdom', items: of('wisdom') });
    if (stories.length > 0) groups.push({ label: 'Your journal', items: stories });
    return groups;
  }, [results]);

  // Keyboard navigation
  const [activeIndex, setActiveIndex] = useState(-1);
  useEffect(() => { setActiveIndex(-1); }, [query]);

  const flatResults = useMemo(() => groupedResults.flatMap(g => g.items), [groupedResults]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex(i => Math.min(i + 1, flatResults.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex(i => Math.max(i - 1, -1));
    } else if (e.key === 'Enter' && activeIndex >= 0 && flatResults[activeIndex]) {
      e.preventDefault();
      flatResults[activeIndex].action();
    }
  };

  let flatIndex = -1;

  // One quiet sheet: the whole screen on a phone, a hairline panel on a
  // laptop. Serif words, hairlines between rows, a picture only when the
  // result has one, and key hints only where there is a keyboard.
  return (
    <AnimatePresence>
    {isOpen && (
    <div
      className="fixed inset-0 z-modal flex items-start justify-center sm:px-4 sm:pt-24"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Search"
    >
      {/* Backdrop */}
      <div className="absolute inset-0 bg-tea-bg/80 backdrop-blur-sm" />

      {/* Sheet */}
      <motion.div
        className="relative flex h-full w-full flex-col overflow-hidden bg-tea-bg sm:h-auto sm:max-w-xl sm:rounded-md sm:border sm:border-tea-border sm:shadow-2xl"
        onClick={e => e.stopPropagation()}
        initial={{ opacity: 0, y: -16 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -8, transition: { duration: 0.15, ease: 'easeOut' } }}
        transition={{ duration: 0.3, ease: [0.4, 0, 0.2, 1] }}
      >
        {/* The line you type on */}
        <div className="mx-6 flex shrink-0 items-center gap-3 border-b border-tea-border pb-3 pt-6 transition-colors duration-300 focus-within:border-tea-gold sm:pt-5">
          <Icons.Search aria-hidden="true" strokeWidth={1.5} className="h-5 w-5 shrink-0 text-tea-gold" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={e => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Find a tea, a story or a place"
            aria-label="Search"
            className="min-w-0 flex-1 bg-transparent font-display text-ui-20 text-tea-text outline-none placeholder:italic placeholder:text-tea-text-sec focus-visible:!animate-none focus-visible:!shadow-none"
            autoComplete="off"
            spellCheck={false}
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close search"
            className="tap-target -mr-3 shrink-0 text-tea-text-sec transition-colors hover:text-tea-text"
          >
            <Icons.Close aria-hidden="true" strokeWidth={1.5} className="h-5 w-5" />
          </button>
        </div>

        {/* Results */}
        <div className="min-h-0 flex-1 overflow-y-auto px-6 pb-nav-gap sm:max-h-[55vh] sm:flex-none">
          {query.trim() !== '' && results.length === 0 && (
            <>
              <p className="pt-8 font-body text-ui-16 italic text-tea-text-sec">
                Nothing matched. Try different words.
              </p>
              {/* Never a dead end: the shelves and the table are one tap away. */}
              <nav aria-label="Onward" className="flex flex-wrap gap-x-6 gap-y-1 pb-8 pt-4" data-testid="search-onward">
                {SEARCH_DOORS.map(([to, words]) => (
                  <Link key={to} to={to} onClick={onClose} className="tap-target font-display text-ui-24 text-tea-text hover:text-tea-gold">{words}</Link>
                ))}
              </nav>
            </>
          )}

          {groupedResults.map(group => (
            <section key={group.label} aria-label={group.label}>
              <h2 className="type-label pb-1 pt-6 text-tea-gold">{group.label}</h2>
              {group.items.map(item => {
                flatIndex++;
                const isActive = flatIndex === activeIndex;
                const idx = flatIndex; // capture for hover
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={item.action}
                    onMouseEnter={() => setActiveIndex(idx)}
                    className="group flex min-h-14 w-full items-center gap-4 border-b border-tea-border py-3 text-left"
                  >
                    <span className="min-w-0 flex-1">
                      <span className={`block truncate font-display text-ui-20 transition-colors duration-150 ${isActive ? 'text-tea-gold' : 'text-tea-text'}`}>
                        {item.title}
                      </span>
                      {item.subtitle && (
                        <span className="mt-0.5 block truncate font-body text-ui-14 text-tea-text-sec">{item.subtitle}</span>
                      )}
                    </span>
                    {item.image && (
                      <img src={item.image} alt="" loading="lazy" className="h-11 w-11 shrink-0 bg-tea-surface object-cover" />
                    )}
                  </button>
                );
              })}
            </section>
          ))}
        </div>

        {/* Key hints, only where there is a keyboard and a mouse */}
        {results.length > 0 && (
          <p className="mx-6 hidden shrink-0 gap-5 py-3 font-sans text-ui-12 text-tea-text-sec [@media(hover:hover)_and_(pointer:fine)]:flex">
            <span>↑↓ move</span>
            <span>↵ open</span>
            <span>esc close</span>
          </p>
        )}
      </motion.div>
    </div>
    )}
    </AnimatePresence>
  );
};
