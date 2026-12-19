import React, { Suspense, useEffect, useRef, useState } from 'react';
import { Navigate } from 'react-router-dom';
import LessonsIndex, { lessonRow } from './LessonsIndex';
import { useSubViewNavigation } from '../../hooks/useSubViewNavigation';
import { useScrollRestoration } from '../../hooks/useScrollRestoration';
import { lazyWithRetry } from '../../lib/lazyWithRetry';
import { PageOutline } from '../../components/shared/SectionSkeleton';
import { useIsReadOwner } from '../read/publishGate';
import { LESSON_STATE } from './lessonsLive';
import { LessonComingSoon } from './lessonFrame';

/**
 * Read's Lessons shelf at /read/lessons: the index (LessonsIndex) and the
 * lessons themselves as ?v= sub-views. This was Craft's hub (LearnHub) until
 * Craft left the bar on 2026-11-27; the sub-views and their addresses moved
 * from /craft?v= to /read/lessons?v= unchanged.
 *
 * Each lesson is a Read page in Read's own frame (lessonFrame.tsx), and each
 * answers to its row's state in lessonsLive.ts: a live lesson opens for
 * everyone; a soon or draft lesson opens only for Teajia's editors, and a
 * visitor who reaches its address finds its name and "coming soon".
 *
 * Tea Spaces (?v=spaces) moved to Tea spaces at /tea-houses/ideas
 * (2026-12-02), and the old address forwards there. Shared Wisdom (?v=wisdom)
 * was sample quotes, not words people shared, and is deleted (Adrian,
 * 2026-12-02); its old address forwards to Lessons. The glossary moved to the Wisdom
 * Base, so ?v=glossary forwards to /wisdom/glossary.
 */
type LearnView = 'overview' | 'course' | 'brewing' | 'glossary' | 'reading' | 'journeys' | 'wisdom' | 'spaces';

// Each lesson's chunk loads only when its address is opened, so the index
// never carries the Wisdom passages the lessons quote.
const SixFoundations = lazyWithRetry(() => import('./SixFoundations'));
const BrewingByType = lazyWithRetry(() => import('./BrewingByType'));
const ThreeJourneys = lazyWithRetry(() => import('./ThreeJourneys'));
const ReadingAndListening = lazyWithRetry(() => import('./ReadingAndListening'));

/** The row of the index (and of lessonsLive.ts) each lesson answers to. */
export const LESSON_VIEWS: Record<'course' | 'brewing' | 'journeys' | 'reading', string> = {
  course: 'foundations',
  brewing: 'brew-by-type',
  journeys: 'journeys',
  reading: 'reading',
};

const KNOWN_VIEWS = new Set<string>(['course', 'brewing', 'glossary', 'reading', 'journeys', 'wisdom', 'spaces']);

/** A lesson opens for everyone once live, and for Teajia's editors before that. */
const LessonGate: React.FC<{ view: keyof typeof LESSON_VIEWS; children: React.ReactNode }> = ({ view, children }) => {
  const isOwner = useIsReadOwner();
  const key = LESSON_VIEWS[view];
  const live = (LESSON_STATE[key] ?? 'draft') === 'live';
  if (!live && !isOwner) {
    const row = lessonRow(key);
    return <LessonComingSoon title={row?.title ?? 'Lessons'} dek={row?.dek ?? ''} />;
  }
  return <Suspense fallback={<PageOutline />}>{children}</Suspense>;
};

export const LessonsHub: React.FC = () => {
  // URL-synced sub-view navigation, browser back works properly
  const { currentView, isSubView } = useSubViewNavigation<LearnView>('v', 'overview');

  // Restore scroll position when returning to the overview
  useScrollRestoration('scroll-learn', { useWindow: true });

  // Transition animation state (visual only, doesn't affect navigation)
  const [isTransitioning, setIsTransitioning] = useState(false);
  const prevView = useRef<LearnView>(currentView);

  const reducedMotion = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Crossfade transition when view changes, no blank flash
  useEffect(() => {
    if (prevView.current !== currentView) {
      if (!reducedMotion) {
        setIsTransitioning(true);
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            setIsTransitioning(false);
          });
        });
      }
      prevView.current = currentView;
    }
  }, [currentView, reducedMotion]);

  // A ?v= value this build no longer has a view for (playlists, videos,
  // visual-guides, from an old link or bookmark) falls back to the landing
  // rather than rendering nothing.
  const isKnownSubView = isSubView && KNOWN_VIEWS.has(currentView);

  const renderSubView = () => {
    switch (currentView) {
      case 'course':
        return <LessonGate view="course"><SixFoundations /></LessonGate>;
      case 'brewing':
        return <LessonGate view="brewing"><BrewingByType /></LessonGate>;
      case 'journeys':
        return <LessonGate view="journeys"><ThreeJourneys /></LessonGate>;
      case 'reading':
        return <LessonGate view="reading"><ReadingAndListening /></LessonGate>;
      case 'glossary':
        return <Navigate to="/wisdom/glossary" replace />;
      case 'wisdom':
        // Shared Wisdom was sample quotes, deleted (Adrian, 2026-12-02); an old link lands on Lessons.
        return <Navigate to="/read/lessons" replace />;
      case 'spaces':
        // Moved to Tea spaces (2026-12-02); an old link lands on its new home.
        return <Navigate to="/tea-houses/ideas" replace />;
      default:
        return null;
    }
  };

  return (
    <div className="w-full animate-[fadeIn_0.5s_ease-out]">
      {/* LessonsIndex and every lesson carry their own <Helmet> and their own
          bar, as every Read page does. */}
      <div className={`transition-opacity ${reducedMotion ? '' : 'duration-300'} ${isTransitioning ? 'opacity-0' : 'opacity-100'}`}>
        {isKnownSubView ? renderSubView() : <LessonsIndex />}
      </div>
    </div>
  );
};

export default LessonsHub;
