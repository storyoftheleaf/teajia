import { ReadShelves } from '../../components/shared/ReadShelves';
import type { ReadShelfId } from '../../components/navSections';
import React from 'react';

/**
 * The frame every Read page stands in: its palette (C), faces (F) and sizes
 * (S), the dark root with its grain, the rooms' top bar and masthead, and the
 * progress track. Kept apart from immersive.tsx, which re-exports all of it,
 * so a page's loading outline (src/components/shared/sectionOutlines.tsx) can
 * draw the very same frame from the first download without the reader's
 * share sheet and publish controls.
 */

// ─── Palette ─────────────────────────────────────────────────────────────────
// Every field is a CSS custom property reference now, declared in
// card-utilities.css under `--tj-read-*`. The dark value behind each one is
// the design's exact literal, unchanged; the light value is drawn from the
// site's own light tokens, so switching into light mode repaints the reader
// instead of leaving it stranded dark. `gold` / `goldLt` keep the accent-tweak
// variable (`--tj-gold` / `--tj-gold-lt`, set by applyAccent) as the first
// fallback tier, so a per-article accent still overrides theme; the
// `--tj-read-gold-default` / `-lt-default` pair underneath IS theme-aware and
// is what a page shows once that override is absent.
export const C = {
  bg: 'var(--tj-read-bg)',
  ink: 'var(--tj-read-ink)',
  cream: 'var(--tj-read-cream)',
  warm: 'var(--tj-read-warm)',
  taupe: 'var(--tj-read-taupe)',
  dim: 'var(--tj-read-dim)',
  gold: 'var(--tj-gold, var(--tj-read-gold-default))',
  goldLt: 'var(--tj-gold-lt, var(--tj-read-gold-lt-default))',
} as const;

/**
 * The reader's faces, read from the site's own tokens rather than spelled out
 * here. Seventeen articles import this, and until now four of them also wrote
 * a font name inline instead of coming through it, which is the same
 * hand-copying that left two prices asking for a font the site never loaded.
 *
 * `mono` is no longer a monospace. The reader used to set its furniture (the
 * kicker, the running head, the section markers, the colophon, the map
 * altitudes) in a real typewriter, and that is now the same small-capital face
 * as every other label on the site. The key keeps its name because seventeen
 * files call it; the face it returns is what changed.
 */
export const F = {
  display: 'var(--font-display)',
  body: 'var(--font-body)',
  ui: 'var(--font-sans)',
  mono: 'var(--font-sans)',
  cn: "'Noto Serif SC',serif",
} as const;

/**
 * The reader's type sizes by role, read from src/styles/tokens.css (the
 * master style file). Change --fs-article-body there and every story's
 * paragraphs follow.
 */
export const S = {
  body: 'var(--fs-article-body)',
  lead: 'var(--fs-article-lead)',
  aside: 'var(--fs-article-aside)',
  heading: 'var(--fs-article-heading)',
  subheading: 'var(--fs-article-subheading)',
} as const;


// Grain SVG data-URI (matches the mockup's fractal-noise overlay).
export const grainUri =
  "data:image/svg+xml,%3Csvg viewBox='0 0 200 200' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='4' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E";

// ─── Root wrapper ────────────────────────────────────────────────────────────
export const ImmersiveRoot: React.FC<{ children: React.ReactNode; rootRef?: React.Ref<HTMLDivElement>; onClickCapture?: React.MouseEventHandler<HTMLDivElement> }> = ({
  children,
  rootRef,
  onClickCapture,
}) => (
  <div
    ref={rootRef}
    onClickCapture={onClickCapture}
    className="tj-immersive"
    style={{
      position: 'relative',
      background: C.bg,
      color: C.ink,
      fontFamily: F.body,
      // `clip` (not `hidden`) contains horizontal overflow WITHOUT making this a
      // scroll container, `overflow-x: hidden` silently kills `position: sticky`
      // for every descendant (e.g. the Reading Room's cover rail). Same visual.
      overflowX: 'clip',
      minHeight: '100vh',
    }}
  >
    {/* fixed grain texture */}
    <div
      aria-hidden="true"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 2,
        pointerEvents: 'none',
        opacity: 0.05,
        mixBlendMode: 'overlay',
        backgroundImage: `url("${grainUri}")`,
        backgroundSize: '170px',
      }}
    />
    {children}
  </div>
);

/** The three shelves' one column: the width Wisdom's reference needs, gutter included, so stepping between them never moves the left edge. */
export const ROOM_WIDTH = 'calc(78rem + 2 * clamp(24px, 5vw, 56px))';
const ROOM_GUTTER = 'clamp(24px,5vw,56px)';

/**
 * The top bar of Read's rooms: the Teajia word on the left, the three shelves
 * on the right with this one lit, the reading progress along the foot. One
 * bar, so the three shelves wear the same header (Adrian, 2026-12-02), and
 * the shelves stand in it instead of on a row of their own (2026-12-23).
 */
export const ReadRoomBar: React.FC<{ here: ReadShelfId; progress: number }> = ({ here, progress }) => (
  <header style={{ position: 'sticky', top: 'env(safe-area-inset-top, 0px)', zIndex: 20, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, padding: `0 ${ROOM_GUTTER}`, background: 'rgb(var(--tj-read-bg-rgb) / 0.72)', backdropFilter: 'blur(14px)', WebkitBackdropFilter: 'blur(14px)', borderBottom: '1px solid rgb(var(--tj-read-gold-rgb) / 0.12)' }}>
    <span style={{ fontFamily: 'var(--font-masthead)', fontWeight: 500, fontSize: 17, letterSpacing: '0.14em', textTransform: 'uppercase', color: C.ink }}>Teajia</span>
    <ReadShelves here={here} />
    <ProgressTrack progress={progress} />
  </header>
);

/**
 * The masthead of a Read room's front page: the faint 茶, the spaced gold
 * eyebrow, the title with its italic gold end, and the italic line under it.
 */
export const ReadRoomMasthead: React.FC<{ eyebrow: React.ReactNode; title: string; italic: string; lede: React.ReactNode; flush?: boolean }> = ({ eyebrow, title, italic, lede, flush = false }) => (
  // `flush` drops the side padding, and the 16px above, for a page whose column already carries them (Wisdom).
  <header style={{ position: 'relative', maxWidth: ROOM_WIDTH, margin: flush ? '-16px auto 0' : '0 auto', padding: `clamp(40px,6vw,80px) ${flush ? '0' : ROOM_GUTTER} clamp(32px,4vw,48px)`, overflow: 'hidden' }}>
    <div aria-hidden="true" style={{ position: 'absolute', top: '-12%', right: '-2%', fontFamily: F.cn, fontWeight: 200, fontSize: 'min(46vw,440px)', lineHeight: 1, color: 'rgb(var(--tj-read-gold-rgb) / 0.05)', pointerEvents: 'none', userSelect: 'none' }}>茶</div>
    <div style={{ position: 'relative', maxWidth: 760 }}>
      <div style={{ fontFamily: F.mono, fontSize: 11, letterSpacing: '0.2em', textTransform: 'uppercase', color: C.gold, marginBottom: 20 }}>
        {eyebrow}
      </div>
      <h1 style={{ fontFamily: F.display, fontWeight: 500, fontSize: 'var(--fs-band-title)', lineHeight: 0.96, letterSpacing: '0.01em', color: 'var(--tj-read-cream)', margin: 0 }}>
        {title}{' '}
        <span className="font-display-italic" style={{ fontStyle: 'italic', color: C.gold, whiteSpace: 'nowrap' }}>{italic}</span>
      </h1>
      <p style={{ fontFamily: F.display, fontStyle: 'italic', fontWeight: 400, fontSize: 'clamp(19px,2.4vw,27px)', lineHeight: 1.45, color: 'var(--tj-read-taupe)', margin: '20px 0 0', maxWidth: 540, textWrap: 'pretty' }}>
        {lede}
      </p>
    </div>
  </header>
);

export const ProgressTrack: React.FC<{ progress: number }> = ({ progress }) => (
  <div style={{ position: 'absolute', left: 0, bottom: 0, height: 2, width: '100%', background: 'rgb(var(--tj-read-gold-rgb) / 0.08)' }}>
    <div
      style={{
        height: '100%',
        width: `${progress}%`,
        background: 'var(--tea-gold)',
        opacity: 0.55,
        transition: 'width 90ms linear',
      }}
    />
  </div>
);

/**
 * The words on each Read room's masthead and rail, kept here once so the
 * room's page and its loading outline say the same thing. The eyebrow ends
 * with the room's count of pieces, which only the page knows.
 */
export const READ_ROOMS = {
  stories: {
    room: 'The Art of Tea',
    eyebrow: 'A reading room',
    title: 'The Art',
    italic: 'of Tea',
    lede: 'Long, slow pieces on the people and patience behind the world\u2019s oldest drink. Sit. The kettle is on.',
    rail: 'This issue',
  },
  lessons: {
    room: 'Lessons',
    eyebrow: 'Lessons',
    title: 'The Work',
    italic: 'of Tea',
    lede: 'Everything I wish someone had given me when I started. Take what you need.',
    rail: 'Start here',
  },
} as const;
export type ReadRoomId = keyof typeof READ_ROOMS;

/** A Read room front's contents and cover rail fold into one column on a phone, the rail first. */
export const readRoomCollapse = (room: string, rail: string) => `
  @media (max-width: 900px) {
    .${room} { grid-template-columns: minmax(0,1fr) !important; gap: 48px !important; }
    .${rail} { position: static !important; order: -1; }
  }
`;

/** The two columns of a Read room front: contents, then the cover rail. */
export const READ_ROOM_GRID: React.CSSProperties = {
  maxWidth: ROOM_WIDTH,
  margin: '0 auto',
  padding: 'clamp(20px,3vw,40px) clamp(24px,5vw,56px) clamp(40px,6vw,80px)',
  display: 'grid',
  gridTemplateColumns: 'minmax(0,1.55fr) minmax(0,1fr)',
  gap: 'clamp(36px,5vw,76px)',
  alignItems: 'start',
};

/** The small spaced capitals over the contents and the rail ("Contents", "This issue"). */
export const READ_ROOM_LABEL: React.CSSProperties = {
  fontFamily: F.ui, fontSize: 11, fontWeight: 500, letterSpacing: '0.26em', textTransform: 'uppercase', color: C.dim,
};
