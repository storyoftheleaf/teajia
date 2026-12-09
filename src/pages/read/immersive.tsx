/**
 * Superseded 2026-09-20: the Read section is no longer an always-dark surface
 * by decision. Adrian: "I think the read can be moved into light if someone
 * switches into light mode." The always-dark decision recorded below (and in
 * COLOR_RULES.md's "The Read section, decided" section) stood from round nine
 * until today; it is replaced by this one. The reasoning about WHY a palette
 * lives here at all, and WHY the oxidation scale and the liquor-colour dots
 * stay literal, is still correct and kept below. What changed is the premise
 * that this palette does not participate in the site theme: it now does.
 *
 * `C` keeps its shape. Seventeen article files, plus the editing chrome
 * (StoryEditorBar, EditablePhoto, PlateRow, storyEdit), read `C.bg`, `C.gold`,
 * `C.ink` and so on unchanged. What changed is what each entry resolves to:
 * every field below is now a CSS custom property reference (`--tj-read-*`,
 * declared in card-utilities.css), with the dark value pinned to the exact
 * literal this file has always used and a light value drawn from the site's
 * own light tokens (parchment ground, espresso ink, aged-bronze gold). Dark
 * mode is therefore pixel-identical to before; light mode now repaints
 * instead of showing a night read on white.
 *
 * `@color-literals` stays on this file and on every file in this directory,
 * not as a blanket exemption anymore but for the reason it was always the
 * narrower, real one: the colours that ARE art direction. The oxidation scale
 * in LeafToLiquor is a gradient from green leaf to black leaf; the six dots
 * beside the six colours of tea are what those teas look like; several
 * articles open on a one-off atmospheric hero gradient tuned to that piece.
 * Those are measurements of an object or a staged backdrop, in the same sense
 * a liquor colour is, and they do not have a light variant any more than a
 * photograph does. The recurring structural gradients (the bordered inset
 * card, the photo placeholder plate) are NOT that: they are chrome, reused
 * across a dozen files, so they now route through `--tj-read-card-*` /
 * `--tj-read-plate-*` / `--tj-read-empty-from` instead.
 *
 * Three conditions still apply, so this stays a decision rather than a
 * loophole:
 *
 *   1. New colour goes in `C` or `ACCENTS` here, or in the `--tj-read-*`
 *      block in card-utilities.css if it needs its own light/dark pair. A
 *      read page that needs a hue the system does not have adds it once,
 *      rather than typing a hex into a component.
 *   2. Text pairs are still measured, against this palette's own background,
 *      in BOTH modes now. Dark: `C.dim` (#8c7f6a) on `C.bg` (#14100b) is
 *      4.83:1, and 4.50:1 on the card ground. It was #80735f at 4.09:1,
 *      under the floor on every caption and label, until 2026-09-29; body
 *      and navigation take `C.taupe` (10.6:1) or `C.warm`. Light: `--tea-
 *      text-dim` on `--tea-bg` measures 7.4:1, `--tea-text-sec` higher still,
 *      both above the dark-mode floor because parchment has more headroom
 *      than espresso does at the dim end.
 *   3. The marker exempts a file that exists. lint-colors.sh blocks this
 *      directory, so a NEW file here fails until someone writes the marker
 *      and means it, for a colour that is genuinely data about the object
 *      rather than page chrome.
 *
 * The alternative was to leave 363 lines sitting in a non-blocking notice that
 * nobody was ever going to read, which is not a decision, it is a backlog.
 */
/**
 * ╔══════════════════════════════════════════════════════════════════╗
 * ║  IMMERSIVE READER, shared primitives                             ║
 * ║                                                                   ║
 * ║  The espresso-and-gold scrolling article system for the Read      ║
 * ║  section. Ported pixel-faithfully from the Claude Design mockups  ║
 * ║  (tea-article-redesign). These are full-page vertical reads with  ║
 * ║  drop caps, marginalia, pull quotes, scroll-reveal fade-ups, a    ║
 * ║  reading-progress bar, a grain texture, and a gold accent that    ║
 * ║  can shift to copper / jade / claret.                             ║
 * ║                                                                   ║
 * ║  Distinct from the 4:5 paginated carousel at /article/:slug.      ║
 * ║  Imagery is elegant typographic / SVG plates, built to be        ║
 * ║  swapped for real photography later.                              ║
 * ╚══════════════════════════════════════════════════════════════════╝
 */
import React, { useEffect, useRef, useState, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { Link, useLocation } from 'react-router-dom';
import { isArticleVisible, useIsReadOwner, useReadPublishState } from './publishGate';
import type { ReadPublishOverrides } from './articleLive';
import PublishControl from './PublishControl';
import { usePublicationChecking } from './PublicationCheck';

// The share sheet is the magazine's own, loaded only when someone asks for it,
// so a reader who never shares never downloads it.
const SharePanel = React.lazy(() =>
  import('../../components/article/SharePanel').then((m) => ({ default: m.SharePanel })),
);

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

export const ACCENTS = ['#a8874d', '#b06a3c', '#6f8f6a', '#9a5246'] as const;

// Grain SVG data-URI (matches the mockup's fractal-noise overlay).
const grainUri =
  "data:image/svg+xml,%3Csvg viewBox='0 0 200 200' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='4' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E";

export function grainCss(baseFreq = '0.8', size = 120): React.CSSProperties {
  const uri = `data:image/svg+xml,%3Csvg viewBox='0 0 200 200' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='${baseFreq}' numOctaves='4'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E`;
  return {
    position: 'absolute',
    inset: 0,
    opacity: 0.07,
    mixBlendMode: 'overlay',
    backgroundImage: `url("${uri}")`,
    backgroundSize: `${size}px`,
  };
}

// ─── Accent application ──────────────────────────────────────────────────────
// Every page mounts with `accent === ACCENTS[0]` (AccentSwatches is retired
// as a no-op, so nothing ever calls this with a different value today). That
// literal is the sentinel for "no explicit accent chosen": applying it would
// force `--tj-gold` to the fixed dark bronze on documentElement's inline
// style, which wins over the theme-aware `--tj-read-gold-default` fallback in
// C.gold and pins the reader's gold to dark-mode bronze even on a light page.
// Skipping the no-op case lets C.gold fall through to the fallback and follow
// theme; a genuine accent override (should the swatch ever come back) still
// applies exactly as before.
export function applyAccent(g: string) {
  if (g === ACCENTS[0]) {
    clearAccent();
    return;
  }
  const root = document.documentElement;
  root.style.setProperty('--tj-gold', g);
  root.style.setProperty('--tj-gold-lt', `color-mix(in oklab, ${g} 68%, #f0e6d0)`);
}

export function clearAccent() {
  const root = document.documentElement;
  root.style.removeProperty('--tj-gold');
  root.style.removeProperty('--tj-gold-lt');
}

// ─── Scroll reveal hook ──────────────────────────────────────────────────────
// Returns a ref to attach to the article root. Any descendant carrying
// `data-reveal` fades + lifts in as it enters the viewport. `deps` lets a
// caller re-arm the observer after switching directions.
export function useReveals(deps: React.DependencyList = []) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    // A reader who has asked their device for less motion gets every block
    // at rest from the start, and so does a browser with no observer.
    const reduced = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced || typeof IntersectionObserver === 'undefined') {
      root.querySelectorAll<HTMLElement>('[data-reveal]').forEach((el) => {
        el.style.opacity = '1';
        el.style.transform = 'none';
      });
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => {
          if (e.isIntersecting) {
            (e.target as HTMLElement).style.opacity = '1';
            (e.target as HTMLElement).style.transform = 'none';
            (e.target as HTMLElement).style.filter = 'none';
            io.unobserve(e.target);
          }
        });
      },
      { threshold: 0.08, rootMargin: '0px 0px -7% 0px' },
    );
    const raf = requestAnimationFrame(() => {
      root.querySelectorAll<HTMLElement>('[data-reveal]').forEach((el) => {
        if (el.dataset.tjRevealed) return;
        el.dataset.tjRevealed = '1';
        // Two authored kinds, opted into with a value. A photograph "develops":
        // it settles from a touch larger and darker, slowly, like a print coming
        // up in the tray. Words simply appear, without moving. A bare
        // data-reveal keeps the fade-and-lift every other read page uses.
        const kind = el.dataset.reveal;
        const ease = 'cubic-bezier(0.16,1,0.3,1)';
        if (kind === 'photo') {
          el.style.opacity = '0.35';
          el.style.transform = 'scale(1.035)';
          el.style.filter = 'brightness(0.55)';
          el.style.transition = `opacity 1600ms ${ease}, transform 1800ms ${ease}, filter 1800ms ${ease}`;
        } else if (kind === 'text') {
          el.style.opacity = '0';
          el.style.transition = `opacity 700ms ${ease}`;
        } else {
          el.style.opacity = '0';
          el.style.transform = 'translateY(26px)';
          el.style.transition =
            'opacity 900ms cubic-bezier(0.22,0.61,0.36,1), transform 900ms cubic-bezier(0.22,0.61,0.36,1)';
        }
        io.observe(el);
      });
    });
    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return rootRef;
}

/**
 * Show at once every fading block from `target` down through the next screen
 * and a half. A jump from the contents lands on the words, not on blank space
 * waiting for the fade to catch up.
 */
export function revealFrom(target: HTMLElement) {
  const top = target.getBoundingClientRect().top;
  const reach = top + window.innerHeight * 1.5;
  document.querySelectorAll<HTMLElement>('[data-reveal]').forEach((el) => {
    const r = el.getBoundingClientRect();
    if (r.bottom >= top - 40 && r.top <= reach) {
      el.style.transition = 'none';
      el.style.opacity = '1';
      el.style.transform = 'none';
      el.style.filter = 'none';
    }
  });
}

// ─── Reading progress hook ───────────────────────────────────────────────────
// Drives the gold bar under the nav. Optional `onScroll` lets a page hook in
// extra scroll-linked work (e.g. the Thread's drawing line).
export function useReadingProgress(onScroll?: () => void) {
  const [pct, setPct] = useState(0);
  useEffect(() => {
    const handle = () => {
      const h = document.documentElement;
      const max = h.scrollHeight - h.clientHeight;
      const p = max > 0 ? (h.scrollTop || document.body.scrollTop) / max : 0;
      setPct(Math.max(0, Math.min(1, p)) * 100);
      onScroll?.();
    };
    window.addEventListener('scroll', handle, { passive: true });
    handle();
    return () => window.removeEventListener('scroll', handle);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return pct;
}

// ─── Page-level effects ──────────────────────────────────────────────────────
// Locks the site background to the reader's own ground while an immersive
// read is mounted, and injects the keyframes the designs rely on. Restores
// everything on unmount. `C.bg` is a `var(--tj-read-bg)` reference now, not a
// literal, so this repaints on its own the moment the theme class flips; no
// extra listener needed.
export function useImmersiveChrome(accent: string) {
  useEffect(() => {
    const prevBg = document.body.style.background;
    const prevHtmlBg = document.documentElement.style.background;
    const prevOverscroll = document.documentElement.style.overscrollBehaviorY;
    document.body.style.background = C.bg;
    document.documentElement.style.background = C.bg;
    // Stop the browser's native pull-to-refresh from firing when a reader drags
    // down from the top of the article. These are document-scrolled long-reads;
    // the overscroll should do nothing, not reload the page.
    document.documentElement.style.overscrollBehaviorY = 'contain';
    applyAccent(accent);

    const style = document.createElement('style');
    style.setAttribute('data-tj-immersive', '');
    style.textContent = `
      @keyframes tjFloat{ 0%,100%{ transform:translateY(0); } 50%{ transform:translateY(7px); } }
      @keyframes tjFloatX{ 0%,100%{ transform:translate(-50%,0); } 50%{ transform:translate(-50%,7px); } }
      @keyframes tjFade{ from{ opacity:0; } to{ opacity:1; } }
      @keyframes tjBreath{ 0%,100%{ transform:scale(0.72); opacity:0.45; } 50%{ transform:scale(1); opacity:1; } }
      .tj-immersive ::selection{ background:rgb(var(--tj-read-gold-rgb) / 0.28); color:var(--tj-read-cream); }
      .tj-tabs{ scrollbar-width:none; }
      .tj-tabs::-webkit-scrollbar{ display:none; }
      .tj-morecard{ transition:border-color 240ms; }
      .tj-morecard:hover{ border-color:rgb(var(--tj-read-gold-rgb) / 0.4) !important; }
      .tj-share{ transition:color 200ms; }
      .tj-share:hover, .tj-share:focus-visible{ color:var(--tj-read-ink) !important; }
      .tj-tab:hover{ color:var(--tj-read-ink) !important; }
      .tj-explore-link{ transition:color 200ms; }
      .tj-explore-link:hover{ color:var(--tj-gold, var(--tj-read-gold-default)) !important; }
    `;
    document.head.appendChild(style);

    return () => {
      document.body.style.background = prevBg;
      document.documentElement.style.background = prevHtmlBg;
      document.documentElement.style.overscrollBehaviorY = prevOverscroll;
      clearAccent();
      style.remove();
    };
    // accent re-applied separately below so changing it doesn't tear down chrome
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    applyAccent(accent);
  }, [accent]);
}

// ─── Root wrapper ────────────────────────────────────────────────────────────
export const ImmersiveRoot: React.FC<{
  children: React.ReactNode;
  rootRef?: React.Ref<HTMLDivElement>;
  onClickCapture?: React.MouseEventHandler<HTMLDivElement>;
}> = ({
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

// ─── Share ───────────────────────────────────────────────────────────────────
// One button, two places: the right end of the top bar, and the close of the
// piece above "More from". Both open the same sheet. The title is read off the
// page's own <title> at the moment of the press, because every Read piece
// already sets it and a second copy here would drift from it.
//
// A piece that knows more about itself (its object, its person's line) says so
// through ReadShareContext; one that does not gets a card of its title alone.
export type ReadShare = {
  title: string;
  image?: string;
  line?: { text: string; who?: string };
};
export const ReadShareContext = React.createContext<ReadShare | null>(null);

function readShareArticle(pathname: string, known: ReadShare | null) {
  const title = known?.title ?? (document.title.replace(/\s*·\s*Teajia\s*$/, '').trim() || 'Teajia');
  const slug = pathname.replace(/\/+$/, '').split('/').pop() || 'read';
  // A piece with no line of its own still has the description the edge wrote
  // into the page, but only trust it when it was written for this address: a
  // page reached by clicking through keeps the first page's head.
  const ogUrl = document.querySelector('meta[property="og:url"]')?.getAttribute('content') ?? '';
  const described = !known?.line && ogUrl.replace(/\/+$/, '').endsWith(pathname.replace(/\/+$/, ''));
  const subtitle = described ? document.querySelector('meta[property="og:description"]')?.getAttribute('content') ?? undefined : undefined;
  return { id: slug, slug, title, subtitle, kicker: 'Teajia · Read', image: known?.image, line: known?.line };
}

// On a phone, Share goes straight to the phone's own share menu, which lists
// the reader's real apps and people, with the card attached. The card is drawn
// ahead of the press: a phone only opens its menu while the tap is fresh, and
// drawing it after the tap can outlast that.
const isPhone = () =>
  typeof navigator !== 'undefined' && typeof navigator.share === 'function' &&
  typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
const cards = new Map<string, Blob | null>();
const drawing = new Map<string, Promise<void>>();

function prepareCard(key: string, article: ReturnType<typeof readShareArticle>) {
  if (cards.has(key) || drawing.has(key)) return;
  drawing.set(key, import('../../components/article/SharePanel')
    .then((m) => m.renderShareCard(article))
    .then((blob) => { cards.set(key, blob); })
    .catch(() => { cards.set(key, null); }));
}

export const ShareButton: React.FC<{ variant: 'bar' | 'end' }> = ({ variant }) => {
  const [open, setOpen] = useState(false);
  const shareTrigger = React.useRef<HTMLButtonElement>(null);
  const checkingPublication = usePublicationChecking();
  const { pathname } = useLocation();
  const known = React.useContext(ReadShareContext);
  // Held steady while the sheet is open: the bar re-renders on every scroll
  // tick, and a fresh object each time restarts the poster before it finishes.
  const article = React.useMemo(() => (open ? readShareArticle(pathname, known) : null), [open, pathname, known]);
  const key = `${pathname}|${known?.title ?? ''}|${known?.line?.text ?? ''}`;

  useEffect(() => {
    if (!isPhone()) return;
    const t = window.setTimeout(() => prepareCard(key, readShareArticle(pathname, known)), 1200);
    return () => window.clearTimeout(t);
  }, [key, pathname, known]);

  const press = async () => {
    if (isPhone()) {
      const a = readShareArticle(pathname, known);
      const data: ShareData = { title: a.title, text: `${a.title} · Teajia`, url: window.location.href };
      const blob = cards.get(key);
      if (blob) {
        const file = new File([blob], `teajia-${a.slug}.png`, { type: 'image/png' });
        if (typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) data.files = [file];
      }
      try { await navigator.share(data); return; }
      catch (e) { if ((e as Error).name === 'AbortError') return; }
      // The menu refused (an old phone, or the tap went stale): fall back to the sheet.
    }
    setOpen(true);
  };

  return (
    <>
      <button
        type="button"
        ref={shareTrigger}
        onClick={press}
        className="tj-share"
        data-testid={variant === 'bar' ? 'read-share-bar' : 'read-share-end'}
        style={
          variant === 'bar'
            ? { flexShrink: 0, background: 'none', border: 0, cursor: 'pointer', padding: '12px 0 12px 8px', margin: '-12px 0', fontFamily: F.mono, fontSize: 12, letterSpacing: '0.2em', textTransform: 'uppercase', color: C.taupe }
            : { background: 'none', border: 0, cursor: 'pointer', padding: '12px 0', fontFamily: F.display, fontStyle: 'italic', fontSize: 20, color: C.ink }
        }
      >
        {variant === 'bar' ? 'Share' : <>Share this story <span aria-hidden="true" style={{ color: C.gold }}>&rarr;</span></>}
      </button>
      {/* Portalled to the body: the reader is its own stacking context, which
          left the sheet underneath the phone's bottom bar. */}
      {article && !checkingPublication && createPortal(
        <React.Suspense fallback={null}>
          <SharePanel page={null} article={article} onClose={() => setOpen(false)} returnFocusTo={shareTrigger.current} />
        </React.Suspense>,
        document.body,
      )}
    </>
  );
};

// ─── Nav bar (single-article variant) ────────────────────────────────────────
export const ImmersiveNav: React.FC<{
  // The small label at the right of the bar. Optional: the conversation
  // pieces dropped theirs (2026-09-29), the cover already names the series.
  eyebrow?: string;
  /** The part being read, shown quietly at the right. A conversation fills it as the reader moves. */
  current?: string;
  progress: number;
  backTo?: string | null;
  share?: boolean;
  /** Words that sit in the bar just before Share, in the same type: the owner's Edit. */
  actions?: React.ReactNode;
}> = ({ eyebrow, current, progress, backTo = '/read', share = true, actions }) => (
  // A solid ground in the reader's own tone. It was a frosted-glass blur,
  // which smeared every photograph passing under it (2026-09-29).
  <nav
    aria-label="Article"
    style={{
      position: 'sticky',
      // Below the clock on an iPhone, where the status strip sits (App.tsx).
      top: 'env(safe-area-inset-top, 0px)',
      zIndex: 20,
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 16,
      padding: '13px clamp(18px,4vw,40px)',
      background: C.bg,
      borderBottom: '1px solid rgb(var(--tj-read-gold-rgb) / 0.12)',
    }}
  >
    {backTo === null ? <span>Teajia</span> : <Link to={backTo} aria-label="Back to Read" style={{ display: 'flex', alignItems: 'center', gap: 9, textDecoration: 'none', color: 'inherit' }}>
      <svg width="15" height="15" viewBox="0 0 15 15" fill="none">
        <path d="M9.5 3.5L5 7.5l4.5 4" stroke={C.gold} strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <span style={{ fontFamily: F.display, fontWeight: 600, fontSize: 18, letterSpacing: '0.14em', textTransform: 'uppercase', color: C.ink }}>
        Teajia
      </span>
    </Link>}
    <div style={{ display: 'flex', alignItems: 'center', gap: 'clamp(14px,2.4vw,26px)', minWidth: 0 }}>
      {current ? (
        <span aria-live="polite" style={{ fontFamily: F.display, fontStyle: 'italic', fontSize: 17, color: C.taupe, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', minWidth: 0, maxWidth: '46vw' }}>
          {current}
        </span>
      ) : eyebrow ? (
        <span style={{ fontFamily: F.mono, fontSize: 12, letterSpacing: '0.2em', textTransform: 'uppercase', color: C.dim, whiteSpace: 'nowrap' }}>
          {eyebrow}
        </span>
      ) : null}
      {actions}
      {share && <ShareButton variant="bar" />}
    </div>
    <ProgressTrack progress={progress} />
  </nav>
);

/**
 * The top bar of Read's rooms (Stories, Lessons, Wisdom): the Teajia word on
 * the left, "Read · <room>" on the right, the reading progress along the
 * foot. One bar, so the three shelves wear the same header (Adrian,
 * 2026-12-02: "wisdom needs the header like the rest in read").
 */
export const ReadRoomBar: React.FC<{ room: string; progress: number }> = ({ room, progress }) => (
  <nav style={{ position: 'sticky', top: 'env(safe-area-inset-top, 0px)', zIndex: 20, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, padding: '13px clamp(18px,4vw,44px)', background: 'rgb(var(--tj-read-bg-rgb) / 0.72)', backdropFilter: 'blur(14px)', WebkitBackdropFilter: 'blur(14px)', borderBottom: '1px solid rgb(var(--tj-read-gold-rgb) / 0.12)' }}>
    <span style={{ fontFamily: F.display, fontWeight: 600, fontSize: 18, letterSpacing: '0.14em', textTransform: 'uppercase', color: C.ink }}>Teajia</span>
    <span style={{ fontFamily: F.mono, fontSize: 10, letterSpacing: '0.2em', textTransform: 'uppercase', color: C.dim, whiteSpace: 'nowrap' }}>Read · {room}</span>
    <ProgressTrack progress={progress} />
  </nav>
);

/**
 * The masthead of a Read room's front page: the faint 茶, the spaced gold
 * eyebrow, the title with its italic gold end, and the italic line under it.
 */
export const ReadRoomMasthead: React.FC<{ eyebrow: React.ReactNode; title: string; italic: string; lede: React.ReactNode; flush?: boolean }> = ({ eyebrow, title, italic, lede, flush = false }) => (
  // `flush` drops the side padding for a page whose column already carries the room's gutter (Wisdom).
  <header style={{ position: 'relative', maxWidth: 1240, margin: '0 auto', padding: flush ? 'clamp(54px,9vw,118px) 0 clamp(34px,5vw,56px)' : 'clamp(54px,9vw,118px) clamp(24px,5vw,56px) clamp(34px,5vw,56px)', overflow: 'hidden' }}>
    <div aria-hidden="true" style={{ position: 'absolute', top: '-12%', right: '-2%', fontFamily: F.cn, fontWeight: 200, fontSize: 'min(46vw,440px)', lineHeight: 1, color: 'rgb(var(--tj-read-gold-rgb) / 0.05)', pointerEvents: 'none', userSelect: 'none' }}>茶</div>
    <div style={{ position: 'relative', maxWidth: 760 }}>
      <div style={{ fontFamily: F.mono, fontSize: 11, letterSpacing: '0.42em', textTransform: 'uppercase', color: C.gold, marginBottom: 26 }}>
        {eyebrow}
      </div>
      <h1 style={{ fontFamily: F.display, fontWeight: 500, fontSize: 'clamp(54px,10vw,124px)', lineHeight: 0.92, letterSpacing: '0.01em', color: 'var(--tj-read-cream)', margin: 0 }}>
        {title}{' '}
        <span style={{ fontStyle: 'italic', color: C.gold }}>{italic}</span>
      </h1>
      <p style={{ fontFamily: F.display, fontStyle: 'italic', fontWeight: 400, fontSize: 'clamp(19px,2.4vw,27px)', lineHeight: 1.45, color: 'var(--tj-read-taupe)', margin: '26px 0 0', maxWidth: 540 }}>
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

// ─── Chapter head ────────────────────────────────────────────────────────────
// The section break every long read uses (chosen 2026-09-29, option A of three
// on the "Article Section Breaks" canvas). "Part one" in small capitals, the
// title centred on the reading column, a short bronze rule beneath. The number
// is spelled out on purpose: a lone roman "I" beside a title reads as the word
// "I", and a numeral set far from its title reads as a stray letter.
const PART_WORDS = ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
export const partWord = (n: number) => PART_WORDS[n - 1] ?? String(n);

export const ChapterHead: React.FC<{ part: number; title: string; id?: string }> = ({ part, title, id }) => (
  <header
    id={id}
    tabIndex={id ? -1 : undefined}
    data-reveal
    style={{
      // Clears the sticky bar when a reader jumps here from the contents.
      scrollMarginTop: 72,
      maxWidth: 640,
      margin: 'clamp(80px,11vw,150px) auto clamp(40px,5vw,64px)',
      padding: '0 24px',
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      textAlign: 'center',
    }}
  >
    <span style={{ fontFamily: F.ui, fontSize: 12, fontWeight: 500, letterSpacing: '0.22em', textTransform: 'uppercase', color: C.gold }}>
      Part {partWord(part)}
    </span>
    <h2 style={{ fontFamily: F.display, fontWeight: 400, fontSize: 'clamp(36px,4.4vw,60px)', lineHeight: 1.06, color: C.cream, margin: 'clamp(14px,1.6vw,18px) 0 0', textWrap: 'balance' } as React.CSSProperties}>
      {title}
    </h2>
    <span aria-hidden="true" style={{ width: 'clamp(32px,3vw,40px)', height: 1, background: C.gold, marginTop: 'clamp(22px,2.4vw,30px)' }} />
  </header>
);

// ─── Accent tweak control (retired) ──────────────────────────────────────────
// The reader-facing accent swatch row (gold / copper / jade / claret) was
// removed by design decision: every Read page stays on the gold accent
// (ACCENTS[0], the default the pages already initialise with). The component is
// kept as a no-op so the existing call sites compile unchanged; nothing renders.
export const AccentSwatches: React.FC<{ accent: string; setAccent: (a: string) => void }> = () => null;

// ─── "More from The Art of Tea" footer ─────────────────────────────────────
export type MoreLink = { to: string; kicker: string; title: string; blurb: string };

/**
 * The rail obeys the same publish gate the route and the index obey.
 *
 * Each of the fourteen article pages carries its own hand-curated `moreLinks`
 * array, written when the piece was designed and long before ten of the
 * fourteen were held back as drafts. Nothing filtered them, so a live page
 * advertised unpublished work by title and blurb: /read/porcelain-and-tea
 * offered Earth Water Fire, The Pot That Remembers and The Rock Remembers, and
 * /read/atlas and /read/tasting both offered Ten Thousand Mornings. Each of
 * those cards was also a dead link for a visitor, landing on the not-found
 * page the route gate had started serving. (JOBC-2, prime-time audit 2026-09.)
 *
 * The filter lives here, in the one component every page renders, rather than
 * in fourteen arrays: a fifteenth page written tomorrow inherits it by using
 * the component, which is the only version of this fix that survives the next
 * article being added.
 */
export function visibleMoreLinks(links: MoreLink[], isOwner: boolean, states?: ReadPublishOverrides): MoreLink[] {
  return links.filter((l) => isArticleVisible(l.to, isOwner, states));
}

/**
 * The foot of every Read piece. It also carries Publish / Unpublish for
 * Teajia's editors (PublishControl renders nothing for anyone else), so every
 * hand-built story has the button at its end by rendering this one component.
 * The conversation template places its own control earlier, between Adrian's
 * close and the credits, and turns this one off with `publishControl={false}`.
 */
export const MoreFooter: React.FC<{ links: MoreLink[]; publishControl?: boolean }> = ({ links, publishControl = true }) => {
  const isOwner = useIsReadOwner();
  const { states } = useReadPublishState();
  const visible = visibleMoreLinks(links, isOwner, states);
  // Nothing survived the filter, so there is no related reading to offer. Show
  // no rail at all rather than a heading over an empty grid, and do not
  // backfill with whatever else happens to be live: this rail is the author's
  // own choice of what to read next, and a substitute nobody chose is not that.
  // ReadIndex's GroupBlock takes the same line with a group whose rows are all
  // drafts. A conversation piece names at least one live read in its own list
  // for exactly this reason, so its ending never goes nowhere.
  // The share line is not part of that choice, so it stays even when the rail
  // goes.
  return (
    <>
    {publishControl && <PublishControl />}
    <footer style={{ borderTop: '1px solid rgb(var(--tj-read-gold-rgb) / 0.14)', padding: 'clamp(40px,6vw,72px) clamp(20px,5vw,56px) clamp(64px,9vw,110px)' }}>
      <div style={{ maxWidth: 1180, margin: '0 auto' }}>
        <div style={{ marginBottom: visible.length ? 'clamp(40px,6vw,64px)' : 0 }}>
          <ShareButton variant="end" />
        </div>
        {visible.length > 0 && (<>
        <div style={{ fontFamily: F.ui, fontSize: 12, fontWeight: 500, letterSpacing: '0.22em', textTransform: 'uppercase', color: C.gold, marginBottom: 26 }}>
          More from The Art of Tea
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%,260px),1fr))', gap: 'clamp(14px,2vw,22px)' }}>
          {visible.map((l) => {
            // Dimmed and tagged for the owner, exactly as ReadIndex marks a
            // draft row, so the owner can tell at a glance which of these cards
            // a visitor is not being shown.
            const draft = !isArticleVisible(l.to, false, states);
            return (
              <Link
                key={l.to}
                to={l.to}
                className="tj-morecard"
                style={{
                  textDecoration: 'none',
                  color: 'inherit',
                  border: '1px solid rgb(var(--tj-read-gold-rgb) / 0.16)',
                  borderRadius: 4,
                  padding: 24,
                  background: 'linear-gradient(160deg,var(--tj-read-card-from),var(--tj-read-card-to))',
                  opacity: draft ? 0.5 : 1,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
                  <span style={{ fontFamily: F.mono, fontSize: 12, letterSpacing: '0.16em', textTransform: 'uppercase', color: C.dim }}>{l.kicker}</span>
                  {draft && (
                    <span style={{ fontFamily: F.mono, fontSize: 12, letterSpacing: '0.16em', textTransform: 'uppercase', color: C.gold, border: '1px solid rgb(var(--tj-read-gold-rgb) / 0.4)', borderRadius: 2, padding: '1px 5px', whiteSpace: 'nowrap' }}>
                      Draft
                    </span>
                  )}
                </div>
                <div style={{ fontFamily: F.display, fontSize: 25, color: C.ink, lineHeight: 1.1 }}>{l.title}</div>
                <div style={{ fontFamily: F.body, fontStyle: 'italic', fontSize: 13.5, color: C.dim, marginTop: 8 }}>{l.blurb}</div>
              </Link>
            );
          })}
        </div>
        </>)}
      </div>
    </footer>
    </>
  );
};
