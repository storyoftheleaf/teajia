/**
 * The frame every lesson on Read's Lessons shelf is built in: the Read
 * reader's own parts (ImmersiveRoot, ImmersiveNav, ChapterHead, MoreFooter,
 * EditablePhoto under a StoryEditProvider), with a cover, a reading column, a
 * numbered step and a line drawing for a frame that has no photograph yet.
 *
 * A lesson is the same kind of page as a Read story, so it is drawn with the
 * same parts rather than a second set: a change to the reader reaches every
 * lesson. The Wisdom passages a lesson quotes live in wisdomPassage.tsx,
 * apart from this file, so the Lessons index and the "coming soon" page can
 * use the frame without loading the Wisdom Base.
 *
 * Photographs: every frame is an EditablePhoto, so Adrian drops a photo
 * straight onto it from the page (the one photo editor opens), and until then
 * the frame shows a quiet line drawing of what belongs there.
 */
import React from 'react';
import { Helmet } from 'react-helmet-async';
import { Link } from 'react-router-dom';
import {
  C, F, S, ImmersiveRoot, ImmersiveNav, MoreFooter, useImmersiveChrome, useReveals, useReadingProgress, ACCENTS,
  type MoreLink,
} from '../read/immersive';
import { StoryEditProvider } from '../read/storyEdit';
import EditablePhoto from '../read/EditablePhoto';
import StoryEditorBar from '../read/StoryEditorBar';

const HAIRLINE = '1px solid rgb(var(--tj-read-gold-rgb) / 0.14)';
const PLATE_BG = 'linear-gradient(160deg,var(--tj-read-plate-from),var(--tj-read-plate-to))';
const LINE = 'rgb(var(--tj-read-gold-rgb) / 0.5)';
const LINE_SOFT = 'rgb(var(--tj-read-gold-rgb) / 0.26)';

// ── Line drawings. What a frame shows until it holds a photograph. The cup is
// always the small handleless Chinese cup, never a cup with a handle. ──────
export type DrawingKind = 'leaf' | 'water' | 'mountains' | 'cup' | 'gaiwan' | 'pot' | 'table' | 'book' | 'cups';

const DRAWINGS: Record<DrawingKind, React.ReactNode> = {
  leaf: (
    <g>
      <path d="M120 60 C82 118, 84 206, 120 246 C156 206, 158 118, 120 60Z" />
      <line x1="120" y1="78" x2="120" y2="238" />
      <path d="M120 122 C104 130, 96 142, 92 158" /><path d="M120 160 C136 168, 144 180, 148 196" />
      <path d="M120 196 C106 202, 100 210, 96 222" />
    </g>
  ),
  water: (
    <g>
      <path d="M120 64 C100 104, 84 128, 84 156 C84 180, 100 198, 120 198 C140 198, 156 180, 156 156 C156 128, 140 104, 120 64Z" />
      <path d="M60 232 C80 224, 100 240, 120 232 C140 224, 160 240, 180 232" />
      <path d="M72 252 C92 244, 112 260, 132 252 C152 244, 160 254, 168 252" />
    </g>
  ),
  mountains: (
    <g>
      <path d="M24 226 L84 132 L118 180 L150 120 L216 226 Z" />
      <path d="M84 132 L96 150 L106 142" /><path d="M150 120 L164 142 L174 136" />
      <path d="M36 250 C80 240, 160 240, 204 250" />
    </g>
  ),
  cup: (
    <g>
      <path d="M72 140 L168 140 C166 190, 146 214, 120 214 C94 214, 74 190, 72 140Z" />
      <ellipse cx="120" cy="140" rx="48" ry="9" />
      <path d="M100 214 L102 224 L138 224 L140 214" />
      <path d="M112 116 C106 104, 118 96, 112 84" /><path d="M128 116 C122 104, 134 96, 128 84" />
    </g>
  ),
  gaiwan: (
    <g>
      <path d="M78 156 L162 156 C160 196, 142 214, 120 214 C98 214, 80 196, 78 156Z" />
      <path d="M84 156 C90 138, 150 138, 156 156" />
      <path d="M112 136 C112 128, 128 128, 128 136" />
      <ellipse cx="120" cy="226" rx="62" ry="10" />
    </g>
  ),
  pot: (
    <g>
      <path d="M76 160 C76 128, 164 128, 164 160 C164 196, 142 212, 120 212 C98 212, 76 196, 76 160Z" />
      <path d="M100 136 C104 124, 136 124, 140 136" /><circle cx="120" cy="118" r="5" />
      <path d="M76 162 C58 158, 50 146, 44 134" />
      <path d="M164 150 C182 150, 186 176, 166 184" />
    </g>
  ),
  table: (
    <g>
      <path d="M30 196 L210 196" /><path d="M48 196 L48 248" /><path d="M192 196 L192 248" />
      <path d="M92 190 L148 190 C146 166, 134 156, 120 156 C106 156, 94 166, 92 190Z" />
      <path d="M50 190 L66 190 C66 178, 50 178, 50 190Z" /><path d="M174 190 L190 190 C190 178, 174 178, 174 190Z" />
    </g>
  ),
  book: (
    <g>
      <path d="M120 96 C100 84, 72 82, 52 88 L52 222 C72 216, 100 218, 120 230 C140 218, 168 216, 188 222 L188 88 C168 82, 140 84, 120 96Z" />
      <line x1="120" y1="96" x2="120" y2="230" />
      <path d="M68 116 L104 120" /><path d="M68 136 L104 140" /><path d="M136 120 L172 116" /><path d="M136 140 L172 136" />
    </g>
  ),
  cups: (
    <g>
      <path d="M52 170 L104 170 C102 198, 92 210, 78 210 C64 210, 54 198, 52 170Z" />
      <path d="M136 170 L188 170 C186 198, 176 210, 162 210 C148 210, 138 198, 136 170Z" />
      <ellipse cx="78" cy="170" rx="26" ry="5" /><ellipse cx="162" cy="170" rx="26" ry="5" />
      <path d="M36 222 L204 222" />
    </g>
  ),
};

export const LessonDrawing: React.FC<{ kind: DrawingKind }> = ({ kind }) => (
  <svg viewBox="0 0 240 300" preserveAspectRatio="xMidYMid meet" aria-hidden="true" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }}>
    <g fill="none" stroke={LINE} strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round">{DRAWINGS[kind]}</g>
    <circle cx="120" cy="40" r="2.6" fill={LINE_SOFT} />
  </svg>
);

/** A photo frame that shows a line drawing until Adrian places a photograph. */
export const LessonPhoto: React.FC<{ slot: string; drawing: DrawingKind; alt: string; aspect?: string; caption?: string; defaultPhoto?: string }> = ({
  slot, drawing, alt, aspect = '4/3', caption, defaultPhoto,
}) => (
  <figure data-reveal style={{ margin: '0 auto', maxWidth: 640, padding: '0 1.5rem' }}>
    <div style={{ position: 'relative', aspectRatio: aspect, border: HAIRLINE, borderRadius: 3, overflow: 'hidden', background: PLATE_BG }}>
      <EditablePhoto
        slot={slot}
        alt={alt}
        fill
        placeholderBg={PLATE_BG}
        placeholder={<LessonDrawing kind={drawing} />}
        defaultPhoto={defaultPhoto ? { url: defaultPhoto } : undefined}
      />
    </div>
    {caption && <figcaption style={{ fontFamily: F.body, fontStyle: 'italic', fontSize: 'var(--fs-ui-13)', lineHeight: 1.5, color: C.dim, marginTop: '0.75rem' }}>{caption}</figcaption>}
  </figure>
);

// ── Reading column ──────────────────────────────────────────────────────────
export const Prose: React.FC<{ children: React.ReactNode; lead?: boolean }> = ({ children, lead = false }) => (
  <div data-reveal style={{ maxWidth: 640, margin: '0 auto', padding: '0 1.5rem' }}>
    <div style={{ fontFamily: F.body, fontSize: lead ? S.lead : S.body, lineHeight: 1.75, color: C.warm }} className="tj-lesson-prose">
      {children}
    </div>
  </div>
);

/** A link inside lesson prose, in the reader's gold. */
export const ProseLink: React.FC<{ to: string; children: React.ReactNode }> = ({ to, children }) => (
  <Link to={to} className="tj-explore-link" style={{ color: C.gold, textDecoration: 'underline', textDecorationColor: 'rgb(var(--tj-read-gold-rgb) / 0.4)', textUnderlineOffset: 3 }}>
    {children}
  </Link>
);

/** A small heading inside a part, in the reader's small capitals. */
export const Kicker: React.FC<{ children: React.ReactNode; id?: string }> = ({ children, id }) => (
  <h3 id={id} data-reveal style={{ maxWidth: 640, margin: 'clamp(2.5rem,6vw,4rem) auto 1rem', padding: '0 1.5rem', fontFamily: F.ui, fontWeight: 500, fontSize: 'var(--fs-ui-12)', letterSpacing: '0.22em', textTransform: 'uppercase', color: C.gold, scrollMarginTop: 72 }}>
    {children}
  </h3>
);

/** One numbered step of a guided tasting. */
export const LessonStep: React.FC<{ n: number; title: React.ReactNode; children: React.ReactNode }> = ({ n, title, children }) => (
  <section data-reveal style={{ maxWidth: 640, margin: 'clamp(2rem,5vw,3rem) auto 0', padding: '0 1.5rem', display: 'grid', gridTemplateColumns: 'auto minmax(0,1fr)', gap: 'clamp(14px,3vw,24px)', alignItems: 'start' }}>
    <span aria-hidden="true" style={{ fontFamily: F.display, fontStyle: 'italic', fontSize: 'var(--fs-ui-36)', lineHeight: 1, color: C.gold, minWidth: '1.4em', textAlign: 'right' }}>{n}</span>
    <div style={{ minWidth: 0, borderTop: HAIRLINE, paddingTop: '0.9rem' }}>
      <h4 style={{ fontFamily: F.display, fontWeight: 400, fontSize: 'var(--fs-ui-26)', lineHeight: 1.15, color: C.cream, margin: 0 }}>{title}</h4>
      <div style={{ fontFamily: F.body, fontSize: S.body, lineHeight: 1.7, color: C.warm, marginTop: '0.6rem' }} className="tj-lesson-prose">{children}</div>
    </div>
  </section>
);

/** A line of someone's own words, with who said it and where. */
export const LessonQuote: React.FC<{ children: React.ReactNode; who: string; from?: { to: string; title: string } }> = ({ children, who, from }) => (
  <blockquote data-reveal style={{ maxWidth: 640, margin: 'clamp(2.5rem,6vw,4rem) auto', padding: '0 1.5rem', textAlign: 'center' }}>
    <p style={{ fontFamily: F.display, fontStyle: 'italic', fontWeight: 400, fontSize: 'clamp(22px,3.4vw,32px)', lineHeight: 1.34, color: C.ink, margin: 0 }}>{children}</p>
    <footer style={{ fontFamily: F.ui, fontSize: 'var(--fs-ui-11)', letterSpacing: '0.2em', textTransform: 'uppercase', color: C.dim, marginTop: '1.2rem' }}>
      {who}{from && <>{' · '}<ProseLink to={from.to}>{from.title}</ProseLink></>}
    </footer>
  </blockquote>
);

// ── Cover ───────────────────────────────────────────────────────────────────
type CoverProps = { kicker: string; title: string; italic: string; lede: React.ReactNode; drawing: DrawingKind; photo?: string; /** focal point of the photo, top to bottom, 0..1 */ photoY?: number };

const LessonCover: React.FC<CoverProps> = ({ kicker, title, italic, lede, drawing, photo, photoY = 0.5 }) => (
  <header style={{ position: 'relative', minHeight: 'clamp(30rem,82vh,52rem)', display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', overflow: 'hidden', borderBottom: HAIRLINE }}>
    <div className="tj-lesson-photo" style={{ position: 'absolute', inset: 0, background: PLATE_BG }}>
      <EditablePhoto
        slot="cover"
        alt=""
        fill
        placeholderBg={PLATE_BG}
        placeholder={<div style={{ position: 'absolute', top: '6%', right: '4%', width: 'min(52vw,420px)', aspectRatio: '4/5', opacity: 0.7 }}><LessonDrawing kind={drawing} /></div>}
        defaultPhoto={photo ? { url: photo, y: photoY } : undefined}
      />
    </div>
    <div aria-hidden="true" style={{ position: 'absolute', inset: 0, background: 'linear-gradient(90deg, rgb(var(--tj-read-bg-rgb) / 0.78), transparent 62%), linear-gradient(0deg, rgb(var(--tj-read-bg-rgb) / 0.94), transparent 56%)' }} />
    <div style={{ position: 'relative', zIndex: 1, padding: '0 clamp(1.5rem,6vw,5.25rem) clamp(3rem,9vw,7rem)', maxWidth: 1000 }}>
      <div style={{ fontFamily: F.mono, fontSize: 'var(--fs-ui-11)', letterSpacing: '0.36em', textTransform: 'uppercase', color: C.gold, marginBottom: 26 }}>{kicker}</div>
      <h1 style={{ fontFamily: F.display, fontWeight: 400, fontSize: 'clamp(48px,8.4vw,108px)', lineHeight: 0.98, letterSpacing: '-0.01em', color: C.cream, margin: 0 }}>
        {title}<br /><span style={{ fontStyle: 'italic', color: C.gold }}>{italic}</span>
      </h1>
      <p style={{ fontFamily: F.body, fontStyle: 'italic', fontSize: 'clamp(16px,2.1vw,21px)', lineHeight: 1.5, color: C.taupe, margin: '26px 0 0', maxWidth: 540 }}>{lede}</p>
    </div>
  </header>
);

// ── The page ────────────────────────────────────────────────────────────────
const LESSON_STYLE = `
  .tj-lesson-prose p { margin: 0 0 1.1em; }
  .tj-lesson-prose p:last-child { margin-bottom: 0; }
  .tj-lesson-photo img { filter: saturate(0.85); }
`;

export interface LessonPageProps {
  /** The story-photo slug every frame on this lesson saves under. */
  slug: string;
  title: string;
  description: string;
  cover: CoverProps;
  more: MoreLink[];
  children: React.ReactNode;
}

export const LessonPage: React.FC<LessonPageProps> = ({ slug, title, description, cover, more, children }) => {
  useImmersiveChrome(ACCENTS[0]);
  const rootRef = useReveals([]);
  const progress = useReadingProgress();
  return (
    <StoryEditProvider slug={slug}>
      <ImmersiveRoot rootRef={rootRef}>
        <Helmet>
          <title>{`${title} · Lessons · Teajia`}</title>
          <meta name="description" content={description} />
        </Helmet>
        <style>{LESSON_STYLE}</style>
        <ImmersiveNav eyebrow="Lessons" progress={progress} backTo="/read/lessons" />
        <article style={{ position: 'relative', zIndex: 1 }}>
          <LessonCover {...cover} />
          {children}
          <div style={{ height: 'clamp(4rem,9vw,7rem)' }} />
          <MoreFooter links={more} />
        </article>
      </ImmersiveRoot>
      <StoryEditorBar />
    </StoryEditProvider>
  );
};

/**
 * What a visitor finds at a lesson's address while it is not live: its name,
 * "coming soon", and the way back to Lessons. Nothing of the lesson itself.
 */
export const LessonComingSoon: React.FC<{ title: string; dek: string }> = ({ title, dek }) => {
  useImmersiveChrome(ACCENTS[0]);
  return (
    <ImmersiveRoot>
      <Helmet><title>{`${title} · Lessons · Teajia`}</title></Helmet>
      <ImmersiveNav eyebrow="Lessons" progress={0} backTo="/read/lessons" />
      <section aria-label={`${title}, coming soon`} style={{ position: 'relative', zIndex: 1, maxWidth: 640, margin: '0 auto', padding: 'clamp(5rem,14vw,10rem) 1.5rem', textAlign: 'center' }}>
        <div style={{ fontFamily: F.mono, fontSize: 'var(--fs-ui-11)', letterSpacing: '0.3em', textTransform: 'uppercase', color: C.gold }}>Coming soon</div>
        <h1 style={{ fontFamily: F.display, fontWeight: 400, fontSize: 'clamp(40px,7vw,72px)', lineHeight: 1, color: C.cream, margin: '1.2rem 0 0' }}>{title}</h1>
        <p style={{ fontFamily: F.body, fontStyle: 'italic', fontSize: S.aside, lineHeight: 1.5, color: C.taupe, margin: '1.2rem 0 0' }}>{dek}</p>
        <p style={{ marginTop: '2.5rem' }}><ProseLink to="/read/lessons">Back to Lessons</ProseLink></p>
      </section>
    </ImmersiveRoot>
  );
};
